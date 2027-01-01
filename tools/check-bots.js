/* Lets the computer players play whole games through view(), exactly as they do on the site.
   Usage:  node tools/check-bots.js games/croc/logic.js [...] [--games=20] [--levels=easy,normal,hard]
   With several levels, seats take turns using them and the win share of each level is printed.
   Fails if a computer player returns nothing or an illegal move, or a game never ends. */
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), win = {};
vm.runInContext(fs.readFileSync(path.join(root, 'shared/sg.js'), 'utf8'), vm.createContext({window: win, document: {readyState: 'loading', addEventListener(){}}}));
const SG = win.SG, arg = (k, d)=> (process.argv.find(a=> a.startsWith('--'+k+'=')) || '='+d).split('=')[1];
const games = +arg('games', 20), levels = arg('levels', 'normal').split(',');
let failed = false;
for(const f of process.argv.slice(2).filter(a=> !a.startsWith('--'))){
  const G = SG.rules.check(require(path.resolve(f)));
  for(let n = G.minPlayers; n <= G.maxPlayers; n++){
    const won = {}, t0 = Date.now(); let plies = 0, slow = 0, bad = '', none = 0;
    for(let k = 0; k < games && !bad; k++){
      const s = G.setup(n, {}), lv = i=> levels[(i+k)%levels.length]; let i = 0;
      while(!G.winner(s) && i<4000){
        const t = G.turn(s), ps = []; if(t>=0) ps.push(t); else for(let p=0;p<n;p++) if(G.legalMoves(s, p).length) ps.push(p);
        const p = ps[Math.floor(Math.random()*ps.length)]; if(p===undefined){ bad = 'nobody can move'; break; }
        const a = Date.now(), m = G.bot(G.view ? G.view(s, p) : s, p, lv(p)); slow = Math.max(slow, Date.now()-a);
        const e = m ? SG.rules.play(G, s, m, p) : 'no move'; if(e){ bad = e+' '+JSON.stringify(m)+' seat '+p; break; } i++;
      }
      if(!bad && !G.winner(s)) bad = 'never ended';
      if(!bad){ plies += i; const w = G.winner(s).seats; if(!w.length) none++; w.forEach(p=> won[lv(p)] = (won[lv(p)]||0)+1/w.length); }
    }
    if(bad){ failed = true; console.error(`✖ ${G.id} (${n}): ${bad}`); }
    else console.log(`✔ ${G.id} (${n}): ${games} games, ~${Math.round(plies/games)} moves, slowest move ${slow} ms, wins ${JSON.stringify(Object.fromEntries(Object.entries(won).map(([a,b])=>[a,Math.round(b)])))}${none?', nobody won '+none:''}`);
  }
}
process.exit(failed ? 1 : 0);
