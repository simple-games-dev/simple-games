/* Plays random games with a rules file in the standard game shape, to catch rule bugs.
   Usage:  node tools/check-rules.js games/ascent/logic.js [games/other/logic.js ...]
   Fails if a rules object is missing a piece, if a listed legal move is refused, if a game
   never ends, or if the state stops being plain JSON (Firestore needs that). */
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const win = {};
vm.runInContext(fs.readFileSync(path.join(root, 'shared/sg.js'), 'utf8'),
  vm.createContext({window: win, document: {readyState: 'loading', addEventListener(){}}}));
const SG = win.SG;

const files = process.argv.slice(2);
if(!files.length){ console.log('Usage: node tools/check-rules.js games/<name>/logic.js ...'); process.exit(1); }
let failed = false;
function nestedArray(x, at, inArr){
  if(!x || typeof x!=='object') return '';
  if(Array.isArray(x)){ if(inArr) return at; for(let i=0;i<x.length;i++){ const r = nestedArray(x[i], at+'['+i+']', true); if(r) return r; } return ''; }
  for(const k of Object.keys(x)){ const r = nestedArray(x[k], at+'.'+k, false); if(r) return r; }
  return '';
}
for(const f of files){
  const game = SG.rules.check(require(path.resolve(f)));
  for(let n = game.minPlayers; n <= game.maxPlayers; n++){
    const ends = {}; let longest = 0;
    for(let i = 0; i < (game.randomGames || 300); i++){
      const r = SG.rules.playout(game, n, {}, {maxPlies: game.randomPlies || 2000});
      if(!r.result){ console.error(`✖ ${game.id} (${n} players): game did not end after ${r.plies} moves`); failed = true; break; }
      const back = JSON.parse(JSON.stringify(r.state));
      if(JSON.stringify(back) !== JSON.stringify(r.state)){ console.error(`✖ ${game.id}: state is not plain JSON`); failed = true; break; }
      const nested = nestedArray(r.state, 'state');
      if(nested){ console.error(`✖ ${game.id}: ${nested} is an array inside an array, which Firestore refuses`); failed = true; break; }
      longest = Math.max(longest, r.plies);
      const k = r.result.seats.length ? 'won by seat ' + r.result.seats.join('+') : 'nobody won';
      ends[k] = (ends[k] || 0) + 1;
    }
    console.log(`✔ ${game.id} (${n} players): random games, longest ${longest} moves,`, ends);
  }
}
process.exit(failed ? 1 : 0);
