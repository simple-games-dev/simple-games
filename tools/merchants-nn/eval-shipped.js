/* Win rate of the shipped Expert (games/merchants/net-weights.js through net.js's play(), exactly what the
   page runs) against the hand-written bot. Seats are drawn at random, so who goes first is balanced.
     node tools/merchants-nn/eval-shipped.js [games=1000] [opponent=hard] [players=2] [net]   (net: no look-ahead)
   Several copies can run side by side (one per core); add up their lines. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = require('../../games/merchants/logic.js');
const NET = require('../../games/merchants/net.js');
const B = require('./baseline.js');
const win = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../games/merchants/net-weights.js'), 'utf8'), {window: win});
NET.load(win.MerchantsNetWeights);

const G = +(process.argv[2] || 1000), opp = process.argv[3] || 'hard', n = +(process.argv[4] || 2), netOnly = process.argv[5]==='net';
let w = 0, l = 0, shared = 0, ms = 0, moves = 0;
for(let g=0; g<G; g++){
  const s = R.setup(n), me = Math.floor(Math.random()*n);
  let plies = 0;
  while(s.phase==='playing' && plies++ < 2000){
    let mv;
    if(s.turnIndex===me){ const t0 = process.hrtime.bigint(); mv = netOnly ? NET.choose(s, me) : NET.play(s, me); ms += Number(process.hrtime.bigint()-t0)/1e6; moves++; }
    else mv = B.move(s, opp);
    const err = R.applyMove(s, mv, s.turnIndex);
    if(err) throw new Error(err);
  }
  if(s.winners.includes(me)) (s.winners.length===1 ? w++ : shared++); else l++;
}
console.log(JSON.stringify({opp, players:n, lookAhead:!netOnly, games:G, wins:w, losses:l, shared, winRate:+(w/G).toFixed(3), msPerMove:+(ms/moves).toFixed(2)}));
