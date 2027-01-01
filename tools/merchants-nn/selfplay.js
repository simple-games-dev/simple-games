/* Plays Gem Merchants games headless and writes the learner's decisions to disk for train.py.
   The learner uses games/merchants/net.js, the exact code the browser runs, with float32 weights.

     node selfplay.js <weightsPrefix|none> <games> <outPrefix> [options as JSON]
   options: {opp: {self:.4, hard:.3, normal:.1, snap:.2}, snaps:['prefix',...], counts:{2:.8,3:.1,4:.1},
             teacher:'hard'  (imitation data: the hand-written bot moves and we record its choices),
             temp:1, greedy:false, eval:'hard' (only play learner vs that bot, report wins, write nothing)}

   Output (one row per learner decision that had more than one legal action):
     <out>.obs.f32  N x NIN     <out>.mask.u8  N x NA     <out>.act.i16  <out>.logp.f32  <out>.val.f32
     <out>.traj.i32 (trajectory id: one per game and learner seat)   <out>.rew.f32 (final result on every row:
     +1 sole winner, 0 shared win, -1 otherwise)   <out>.json summary */
const fs = require('fs'), path = require('path');
const R = require('../../games/merchants/logic.js');
const NET = require('../../games/merchants/net.js');
const B = require('./baseline.js');

function loadF32(prefix){
  const meta = JSON.parse(fs.readFileSync(prefix + '.json', 'utf8'));
  const buf = fs.readFileSync(prefix + '.bin'), all = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength/4);
  let o = 0;
  const layers = meta.layers.map(L=>{ const W = all.slice(o, o+L.in*L.out); o += L.in*L.out; const b = all.slice(o, o+L.out); o += L.out; return {in:L.in, out:L.out, W, b}; });
  return {layers};
}
function mkNet(w){ NET.load(w); const n = {layers: w.layers.map(L=>({n:L.in, m:L.out, W:L.W, b:L.b}))}; return n; }

const [,, wPrefix, gamesArg, outPrefix, optArg] = process.argv;
const opt = Object.assign({opp:{self:1}, counts:{2:1}, temp:1, snaps:[]}, optArg ? JSON.parse(optArg) : {});
const learner = wPrefix && wPrefix!=='none' ? mkNet(loadF32(wPrefix)) : null;
const snaps = opt.snaps.map(p=> mkNet(loadF32(p)));
const G = +gamesArg;
const NIN = NET.NIN, NA = NET.NA;

function pickKey(dist){ let u = Math.random(), last; for(const k in dist){ last = k; u -= dist[k]; if(u<=0) return k; } return last; }

// sample from the masked softmax; returns {a, logp, v}
function act(netw, s, seat, temp, greedy){
  const mk = NET.mask(s, seat), x = NET.encode(s, seat), out = NET.forward(x, netw);
  let mx = -Infinity, n = 0, a = -1;
  for(let i=0;i<NA;i++) if(mk.mask[i]){ n++; if(out.logits[i]>mx){ mx = out.logits[i]; a = i; } }
  let sum = 0; const p = new Float64Array(NA);
  for(let i=0;i<NA;i++) if(mk.mask[i]){ p[i] = Math.exp((out.logits[i]-mx)/temp); sum += p[i]; }
  if(!greedy){ let u = Math.random()*sum; for(let i=0;i<NA;i++) if(mk.mask[i]){ a = i; u -= p[i]; if(u<=0) break; } }
  return {a, logp: Math.log(p[a]/sum), v: out.value, x, mask: mk.mask, move: mk.moves[a], n};
}

const rows = {obs:[], mask:[], act:[], logp:[], val:[], traj:[], rew:[]};
let trajId = 0;
const summary = {games:0, wins:0, losses:0, shared:0, byOpp:{}, rows:0, plies:0};

for(let g=0; g<G; g++){
  const n = +pickKey(opt.counts);
  const s = R.setup(n);
  // who sits where: seat roles 'L' (learner, recorded), 'S<i>' (snapshot), or a bot level
  const roles = new Array(n);
  let oppKind = opt.eval ? opt.eval : opt.teacher ? 'teacher' : pickKey(opt.opp);
  if(oppKind==='snap' && !snaps.length) oppKind = 'self';
  const lseat = Math.floor(Math.random()*n);
  for(let i=0;i<n;i++){
    if(oppKind==='teacher') roles[i] = 'T';
    else if(i===lseat || oppKind==='self') roles[i] = 'L';
    else if(oppKind==='snap') roles[i] = 'S' + Math.floor(Math.random()*snaps.length);
    else roles[i] = oppKind;
  }
  const tid = roles.map(r=> (r==='L' || r==='T') ? trajId++ : -1);
  const start = rows.act.length;
  let plies = 0;
  while(s.phase==='playing' && plies<2000){
    const seat = s.turnIndex, role = roles[seat];
    let mv;
    if(role==='L' && opt.search){
      mv = NET.search(s, seat, Object.assign({net: learner}, opt.search));
    } else if(role==='L'){
      const r = act(learner, s, seat, opt.temp, !!opt.greedy || !!opt.eval);
      mv = r.move;
      if(r.n>1 && !opt.eval){ rows.obs.push(r.x); rows.mask.push(r.mask); rows.act.push(r.a); rows.logp.push(r.logp); rows.val.push(r.v); rows.traj.push(tid[seat]); rows.rew.push(seat); }
    } else if(role==='T'){
      mv = B.move(s, opt.teacher);
      const mk = NET.mask(s, seat);
      let n1 = 0; for(let i=0;i<NA;i++) n1 += mk.mask[i];
      if(n1>1){ const a = NET.actionOf(s, s.hands[seat], mv); rows.obs.push(NET.encode(s, seat)); rows.mask.push(mk.mask); rows.act.push(a); rows.logp.push(0); rows.val.push(0); rows.traj.push(tid[seat]); rows.rew.push(seat); }
    } else if(role[0]==='S'){
      mv = act(snaps[+role.slice(1)], s, seat, 1, false).move;
    } else mv = B.move(s, role);
    const err = R.applyMove(s, mv, seat);
    if(err) throw new Error('refused: ' + err + ' ' + JSON.stringify(mv));
    plies++;
  }
  summary.plies += plies;
  const res = seat=> s.phase!=='gameover' ? 0 : s.winners.includes(seat) ? (s.winners.length===1 ? 1 : 0) : -1;
  for(let i=start;i<rows.rew.length;i++) rows.rew[i] = res(rows.rew[i]);   // seat -> result
  summary.games++;
  if(oppKind!=='self' && oppKind!=='teacher'){
    const r = res(lseat), k = oppKind + n;
    summary.byOpp[k] = summary.byOpp[k] || {g:0, w:0, l:0, t:0};
    summary.byOpp[k].g++; if(r>0) summary.byOpp[k].w++; else if(r<0 && s.winners.length) summary.byOpp[k].l++; else summary.byOpp[k].t++;
  }
}
summary.rows = rows.act.length;
if(!opt.eval){
  const N = rows.act.length, obs = new Float32Array(N*NIN), mask = new Uint8Array(N*NA);
  for(let i=0;i<N;i++){ obs.set(rows.obs[i], i*NIN); mask.set(rows.mask[i], i*NA); }
  const w = (ext, arr)=> fs.writeFileSync(outPrefix + ext, Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength));
  w('.obs.f32', obs); w('.mask.u8', mask); w('.act.i16', Int16Array.from(rows.act)); w('.logp.f32', Float32Array.from(rows.logp));
  w('.val.f32', Float32Array.from(rows.val)); w('.traj.i32', Int32Array.from(rows.traj)); w('.rew.f32', Float32Array.from(rows.rew));
}
fs.writeFileSync(outPrefix + '.json', JSON.stringify(summary));
