"""Trains the learned Gem Merchants player (games/merchants/net.js) with JAX on CPU.

The games are played in Node by selfplay.js with the same net.js the browser uses; this script only does the
learning. Two stages:

  1. Imitation warm start: learn to copy the hand-written Hard bot (policy) and to predict who wins (value).
  2. PPO self-play: play against itself, older copies of itself and the hand-written bots, and improve on wins.

    pip install jax optax numpy
    python tools/merchants-nn/train.py bc   --games 20000 --out runs/bc
    python tools/merchants-nn/train.py ppo  --init runs/bc --iters 300 --out runs/ppo
    python tools/merchants-nn/train.py eval --w runs/ppo/best --games 2000
    python tools/merchants-nn/train.py export --w runs/ppo/best      # -> games/merchants/net-weights.js
    python tools/merchants-nn/train.py ppo  --init games/merchants/net-weights.js --out runs/more   # keep training the shipped player

Weights on disk: <prefix>.json ({layers:[{in,out}]}) + <prefix>.bin (float32 W (out x in), b for each layer).
"""
import argparse, json, os, subprocess, sys, time, pathlib, base64
import numpy as np
import jax, jax.numpy as jnp, optax

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
NIN, NA = 669, 72
HIDDEN = [256, 256]
WORKERS = os.cpu_count() or 4


# ------------------------------------------------------------------ weights
def init_params(key):
    sizes = [NIN] + HIDDEN + [NA + 1]
    ps = []
    for i in range(len(sizes) - 1):
        key, k = jax.random.split(key)
        scale = np.sqrt(2.0 / sizes[i]) * (0.1 if i == len(sizes) - 2 else 1.0)
        ps.append({'W': jax.random.normal(k, (sizes[i + 1], sizes[i])) * scale, 'b': jnp.zeros(sizes[i + 1])})
    return ps

def save(ps, prefix, meta=None):
    pathlib.Path(prefix).parent.mkdir(parents=True, exist_ok=True)
    layers = [{'in': int(p['W'].shape[1]), 'out': int(p['W'].shape[0])} for p in ps]
    with open(prefix + '.json', 'w') as f: json.dump({'layers': layers, 'meta': meta or {}}, f)
    with open(prefix + '.bin', 'wb') as f:
        for p in ps:
            f.write(np.asarray(p['W'], np.float32).tobytes()); f.write(np.asarray(p['b'], np.float32).tobytes())

def load(prefix):
    if prefix.endswith('.js'):      # the shipped int8 file (games/merchants/net-weights.js): continue training from it
        txt = open(prefix).read(); w = json.loads(txt[txt.index('{', txt.index('MerchantsNetWeights')):txt.rindex('}') + 1])
        ps = []
        for L in w['layers']:
            q = np.frombuffer(base64.b64decode(L['q']), np.int8).reshape(L['out'], L['in']).astype(np.float32)
            ps.append({'W': jnp.asarray(q * np.asarray(L['scale'], np.float32)[:, None]), 'b': jnp.asarray(np.asarray(L['b'], np.float32))})
        return ps
    meta = json.load(open(prefix + '.json'))
    a = np.fromfile(prefix + '.bin', np.float32); o = 0; ps = []
    for L in meta['layers']:
        n = L['in'] * L['out']; W = a[o:o + n].reshape(L['out'], L['in']); o += n
        b = a[o:o + L['out']]; o += L['out']
        ps.append({'W': jnp.asarray(W), 'b': jnp.asarray(b)})
    return ps


# ------------------------------------------------------------------ model
def forward(ps, x):
    h = x
    for p in ps[:-1]: h = jax.nn.relu(h @ p['W'].T + p['b'])
    out = h @ ps[-1]['W'].T + ps[-1]['b']
    return out[:, :NA], jnp.tanh(out[:, NA])

def masked_logp(logits, mask):
    logits = jnp.where(mask, logits, -1e9)
    return jax.nn.log_softmax(logits, axis=-1)


# ------------------------------------------------------------------ data from selfplay.js
def run_selfplay(wprefix, games, outdir, opts, workers=WORKERS):
    pathlib.Path(outdir).mkdir(parents=True, exist_ok=True)
    procs = []
    per = [games // workers + (1 if i < games % workers else 0) for i in range(workers)]
    for i in range(workers):
        if per[i] == 0: continue
        out = f'{outdir}/w{i}'
        procs.append((out, subprocess.Popen(['node', str(HERE / 'selfplay.js'), wprefix or 'none', str(per[i]), out, json.dumps(opts)])))
    outs = []
    for out, p in procs:
        if p.wait() != 0: raise RuntimeError('selfplay failed')
        outs.append(out)
    return outs

def read_rows(outs):
    D = {k: [] for k in ['obs', 'mask', 'act', 'logp', 'val', 'traj', 'rew']}
    off = 0; summ = []
    for o in outs:
        summ.append(json.load(open(o + '.json')))
        if not os.path.exists(o + '.act.i16'): continue
        act = np.fromfile(o + '.act.i16', np.int16).astype(np.int32); n = len(act)
        D['act'].append(act)
        D['obs'].append(np.fromfile(o + '.obs.f32', np.float32).reshape(n, NIN))
        D['mask'].append(np.fromfile(o + '.mask.u8', np.uint8).reshape(n, NA).astype(bool))
        D['logp'].append(np.fromfile(o + '.logp.f32', np.float32))
        D['val'].append(np.fromfile(o + '.val.f32', np.float32))
        t = np.fromfile(o + '.traj.i32', np.int32)
        D['traj'].append(t + off); off += (t.max() + 1) if n else 0
        D['rew'].append(np.fromfile(o + '.rew.f32', np.float32))
    D = {k: np.concatenate(v) if v else np.zeros(0) for k, v in D.items()}
    return D, summ

def merge_summ(summ):
    tot = {}
    for s in summ:
        for k, v in s.get('byOpp', {}).items():
            t = tot.setdefault(k, {'g': 0, 'w': 0, 'l': 0, 't': 0})
            for kk in t: t[kk] += v[kk]
    return tot

def gae(D, lam=0.95):
    """gamma = 1, the only reward is the result at the end of each trajectory."""
    n = len(D['act']); adv = np.zeros(n, np.float32); ret = np.zeros(n, np.float32)
    order = np.lexsort((np.arange(n), D['traj']))
    tr = D['traj'][order]; v = D['val'][order]; r = D['rew'][order]
    bounds = np.flatnonzero(np.diff(tr)) + 1
    for seg in np.split(np.arange(n), bounds):
        last = 0.0; nextv = 0.0
        for j in seg[::-1]:
            reward = r[j] if j == seg[-1] else 0.0
            delta = reward + nextv - v[j]
            last = delta + lam * last
            adv[order[j]] = last; ret[order[j]] = last + v[j]
            nextv = v[j]
    return adv, ret


# ------------------------------------------------------------------ losses
def bc_loss(ps, x, m, a, z, vcoef):
    logits, v = forward(ps, x)
    lp = masked_logp(logits, m)
    nll = -jnp.take_along_axis(lp, a[:, None], 1)[:, 0]
    return nll.mean() + vcoef * ((v - z) ** 2).mean(), (nll.mean(), ((v - z) ** 2).mean())

def ppo_loss(ps, x, m, a, oldlp, adv, ret, clip, vcoef, ecoef):
    logits, v = forward(ps, x)
    lp = masked_logp(logits, m)
    la = jnp.take_along_axis(lp, a[:, None], 1)[:, 0]
    ratio = jnp.exp(la - oldlp)
    pg = -jnp.minimum(ratio * adv, jnp.clip(ratio, 1 - clip, 1 + clip) * adv).mean()
    p = jnp.exp(lp)
    ent = -(jnp.where(m, p * lp, 0.0)).sum(-1).mean()
    vl = ((v - ret) ** 2).mean()
    kl = (oldlp - la).mean()
    return pg + vcoef * vl - ecoef * ent, (pg, vl, ent, kl)

def make_step(lossfn, opt):
    @jax.jit
    def step(ps, st, *args):
        (l, aux), g = jax.value_and_grad(lossfn, has_aux=True)(ps, *args)
        up, st = opt.update(g, st, ps)
        return optax.apply_updates(ps, up), st, l, aux
    return step


# ------------------------------------------------------------------ evaluation
def evaluate(wprefix, games, vs='hard', counts=None, tmp='/tmp/mnn_eval'):
    outs = run_selfplay(wprefix, games, tmp, {'eval': vs, 'counts': counts or {'2': 1}})
    t = merge_summ([json.load(open(o + '.json')) for o in outs])
    return t


# ------------------------------------------------------------------ commands
def cmd_bc(a):
    print('generating imitation games...', flush=True)
    t0 = time.time()
    outs = run_selfplay(None, a.games, a.tmp + '/bc', {'teacher': a.teacher, 'counts': json.loads(a.counts)})
    D, _ = read_rows(outs)
    n = len(D['act']); print(f'{n} decisions from {a.games} games in {time.time()-t0:.0f}s', flush=True)
    ps = load(a.init) if a.init else init_params(jax.random.PRNGKey(a.seed))
    opt = optax.chain(optax.clip_by_global_norm(1.0), optax.adamw(a.lr, weight_decay=1e-5)); st = opt.init(ps)
    step = make_step(lambda p, x, m, ac, z: bc_loss(p, x, m, ac, z, 0.5), opt)
    rng = np.random.default_rng(a.seed)
    perm = rng.permutation(n); nval = min(20000, n // 10); val, tr = perm[:nval], perm[nval:]
    X, M, A, Z = (jnp.asarray(D[k]) for k in ['obs', 'mask', 'act', 'rew'])
    for ep in range(a.epochs):
        rng.shuffle(tr)
        for i in range(0, len(tr) - a.batch + 1, a.batch):
            idx = tr[i:i + a.batch]
            ps, st, l, aux = step(ps, st, X[idx], M[idx], A[idx], Z[idx])
        logits, v = forward(ps, X[val])
        acc = float((jnp.argmax(jnp.where(M[val], logits, -1e9), -1) == A[val]).mean())
        print(f'epoch {ep}: train nll {float(aux[0]):.3f} vmse {float(aux[1]):.3f} | val acc {acc:.3f} vmse {float(((v-Z[val])**2).mean()):.3f}', flush=True)
    save(ps, a.out, {'stage': 'bc', 'teacher': a.teacher})
    print('vs hard:', evaluate(a.out, a.eval_games), flush=True)


def cmd_ppo(a):
    out = pathlib.Path(a.out); out.mkdir(parents=True, exist_ok=True)
    ps = load(a.init) if a.init else init_params(jax.random.PRNGKey(a.seed))
    opt = optax.chain(optax.clip_by_global_norm(0.5), optax.adam(a.lr)); st = opt.init(ps)
    step = make_step(lambda p, *z: ppo_loss(p, *z, 0.2, a.vcoef, a.ecoef), opt)
    cur = str(out / 'cur'); save(ps, cur)
    snaps = []
    log = open(out / 'log.txt', 'a')
    best_rate = -1.0
    if a.resume_best is not None: best_rate = a.resume_best
    rng = np.random.default_rng(a.seed)
    for it in range(a.start, a.start + a.iters):
        t0 = time.time()
        opts = {'opp': json.loads(a.opp), 'counts': json.loads(a.counts), 'snaps': snaps[-a.keep:], 'temp': 1.0}
        outs = run_selfplay(cur, a.games, a.tmp + '/ppo', opts)
        D, summ = read_rows(outs)
        t1 = time.time()
        adv, ret = gae(D)
        n = len(D['act'])
        X, M, A, LP = (jnp.asarray(D[k]) for k in ['obs', 'mask', 'act', 'logp'])
        ADV = jnp.asarray((adv - adv.mean()) / (adv.std() + 1e-8)); RET = jnp.asarray(ret)
        stop = False
        for ep in range(a.epochs):
            perm = rng.permutation(n)
            kls = []
            for i in range(0, n - a.batch + 1, a.batch):
                idx = perm[i:i + a.batch]
                ps, st, l, aux = step(ps, st, X[idx], M[idx], A[idx], LP[idx], ADV[idx], RET[idx])
                kls.append(float(aux[3]))
            if np.mean(kls) > a.target_kl: stop = True; break
        save(ps, cur)
        tot = merge_summ(summ)
        rates = {k: round(v['w'] / max(1, v['g']), 3) for k, v in tot.items()}
        line = (f'it {it} rows {n} play {t1-t0:.0f}s train {time.time()-t1:.0f}s ep {ep+1} pg {float(aux[0]):.3f} vl {float(aux[1]):.3f} '
                f'ent {float(aux[2]):.3f} kl {float(aux[3]):.4f} winrates {rates}')
        print(line, flush=True); log.write(line + '\n'); log.flush()
        if (it + 1) % a.snap_every == 0:
            sp = str(out / f'snap{it+1}'); save(ps, sp); snaps.append(sp)
        if (it + 1) % a.eval_every == 0:
            ev = evaluate(cur, a.eval_games)
            r = ev.get('hard2', {}); rate = r.get('w', 0) / max(1, r.get('g', 1))
            line = f'  EVAL it {it+1} greedy vs hard (2p): {ev}  rate {rate:.3f}'
            print(line, flush=True); log.write(line + '\n'); log.flush()
            if rate > best_rate:
                best_rate = rate; save(ps, str(out / 'best'), {'it': it + 1, 'rate_vs_hard': rate})


def cmd_eval(a):
    for vs in a.vs.split(','):
        for c in a.counts_list.split(','):
            print(vs, c, evaluate(a.w, a.games, vs, {c: 1}), flush=True)


def cmd_export(a):
    """int8 weights, one scale per output row, as a static script for the browser."""
    ps = load(a.w); meta = json.load(open(a.w + '.json')).get('meta', {})
    layers = []
    for p in ps:
        W = np.asarray(p['W'], np.float32); sc = np.abs(W).max(1) / 127.0; sc[sc == 0] = 1e-8
        q = np.clip(np.round(W / sc[:, None]), -127, 127).astype(np.int8)
        layers.append({'in': int(W.shape[1]), 'out': int(W.shape[0]), 'q': base64.b64encode(q.tobytes()).decode(),
                       'scale': [float(f'{s:.6g}') for s in sc], 'b': [float(f'{b:.6g}') for b in np.asarray(p['b'])]})
    meta.update(json.loads(a.meta) if a.meta else {})
    body = json.dumps({'meta': meta, 'layers': layers}, separators=(',', ':'))
    target = pathlib.Path(a.target)
    target.write_text('/* Weights of the learned Gem Merchants player (see net.js and tools/merchants-nn/). Generated by\n'
                      '   tools/merchants-nn/train.py export: int8, one scale per output row. Do not edit by hand. */\n'
                      'window.MerchantsNetWeights = ' + body + ';\n')
    print(f'wrote {target} ({target.stat().st_size/1024:.0f} KB)')


if __name__ == '__main__':
    P = argparse.ArgumentParser(); sub = P.add_subparsers(dest='cmd', required=True)
    p = sub.add_parser('bc')
    p.add_argument('--games', type=int, default=20000); p.add_argument('--teacher', default='hard')
    p.add_argument('--counts', default='{"2":0.8,"3":0.1,"4":0.1}'); p.add_argument('--init')
    p.add_argument('--epochs', type=int, default=8); p.add_argument('--batch', type=int, default=1024)
    p.add_argument('--lr', type=float, default=1e-3); p.add_argument('--seed', type=int, default=0)
    p.add_argument('--eval-games', type=int, default=1000); p.add_argument('--out', default='runs/bc')
    p.add_argument('--tmp', default='/tmp/mnn')
    p = sub.add_parser('ppo')
    p.add_argument('--init'); p.add_argument('--out', default='runs/ppo'); p.add_argument('--iters', type=int, default=100)
    p.add_argument('--start', type=int, default=0); p.add_argument('--games', type=int, default=800)
    p.add_argument('--opp', default='{"self":0.4,"hard":0.3,"normal":0.05,"snap":0.25}')
    p.add_argument('--counts', default='{"2":0.8,"3":0.1,"4":0.1}')
    p.add_argument('--epochs', type=int, default=4); p.add_argument('--batch', type=int, default=2048)
    p.add_argument('--lr', type=float, default=1e-4); p.add_argument('--vcoef', type=float, default=0.5)
    p.add_argument('--ecoef', type=float, default=0.005); p.add_argument('--target-kl', type=float, default=0.03)
    p.add_argument('--snap-every', type=int, default=10); p.add_argument('--keep', type=int, default=5)
    p.add_argument('--eval-every', type=int, default=10); p.add_argument('--eval-games', type=int, default=1000)
    p.add_argument('--resume-best', type=float); p.add_argument('--seed', type=int, default=0)
    p.add_argument('--tmp', default='/tmp/mnn')
    p = sub.add_parser('eval')
    p.add_argument('--w', required=True); p.add_argument('--games', type=int, default=2000)
    p.add_argument('--vs', default='hard,normal'); p.add_argument('--counts-list', default='2')
    p = sub.add_parser('export')
    p.add_argument('--w', required=True); p.add_argument('--meta')
    p.add_argument('--target', default=str(ROOT / 'games' / 'merchants' / 'net-weights.js'))
    a = P.parse_args()
    {'bc': cmd_bc, 'ppo': cmd_ppo, 'eval': cmd_eval, 'export': cmd_export}[a.cmd](a)
