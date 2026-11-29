/* Embers — the rules, in the standard game shape (see "The standard game shape" in README.md).
   Pure: no DOM, no Firebase, no clock. Works in the browser (window.Embers) and in Node.

   Each player has a few torch-bearers on a square board. A turn is two moves:
     1. move one of your torch-bearers any distance in a straight line (8 directions, like a chess queen),
        never through or onto anything;
     2. from where it landed, it throws an ember the same way (straight line, nothing in between)
        and that square burns for the rest of the game.
   Nobody is ever captured. If you can't move any torch-bearer at the start of your turn, you lose.
   Every turn burns a square, so the game always ends, and it can't be a draw.

   State (plain JSON): size, cells[size*size] (-1 empty, 0/1 torch-bearer, 2 burnt), current,
     phase 'move'|'burn'|'over', moved {r,c}|null, from {r,c}|null, turnNo, winner null|0|1, log[{text,win}]
   Moves: {t:'move', fr, fc, r, c}   {t:'burn', r, c}
*/
(function(root){
  var DIRS = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
  var EMPTY = -1, BURNT = 2;
  // starting squares per board size (seat 0 at the bottom, seat 1 mirrored at the top)
  var LAYOUTS = {
    6: [[5,1],[5,4],[3,0],[3,5]].slice(0,2),
    8: [[7,2],[7,5],[5,0],[5,7]],
    10:[[9,3],[9,6],[6,0],[6,9]]
  };

  function inB(s,r,c){ return r>=0 && c>=0 && r<s.size && c<s.size; }
  function at(s,r,c){ return s.cells[r*s.size+c]; }
  function sqName(s,r,c){ return String.fromCharCode(97+c) + (s.size-r); }
  function nameOf(s,p){ return (s.players && s.players[p] && s.players[p].name) || ('Player '+(p+1)); }
  function log(s,text,win){ s.log.push({text:text, win:!!win}); if(s.log.length>80) s.log.splice(0, s.log.length-80); }

  // every empty square reachable in a straight line from (r,c)
  function rays(s, r, c){
    var out = [];
    for(var d=0; d<8; d++){
      var a = r+DIRS[d][0], b = c+DIRS[d][1];
      while(inB(s,a,b) && at(s,a,b)===EMPTY){ out.push({r:a, c:b}); a += DIRS[d][0]; b += DIRS[d][1]; }
    }
    return out;
  }
  function pieces(s, p){
    var out = [];
    for(var i=0;i<s.cells.length;i++) if(s.cells[i]===p) out.push({r:(i/s.size)|0, c:i%s.size});
    return out;
  }
  function canMove(s, p){
    return pieces(s,p).some(function(q){ return rays(s,q.r,q.c).length>0; });
  }

  function setup(n, opts){
    opts = opts || {};
    var size = LAYOUTS[opts.size] ? opts.size : 8, cells = [];
    for(var i=0;i<size*size;i++) cells.push(EMPTY);
    LAYOUTS[size].forEach(function(p){
      cells[p[0]*size+p[1]] = 0;
      cells[(size-1-p[0])*size+p[1]] = 1;
    });
    return {size:size, cells:cells, current:0, phase:'move', moved:null, from:null, turnNo:1,
            winner:null, log:[{text:'The field is dry. Bottom side moves first.', win:false}]};
  }
  function turn(s){ return s.phase==='over' ? -1 : s.current; }
  function legalMoves(s, seat){
    if(turn(s)<0 || (seat!==undefined && seat!==turn(s))) return [];
    var out = [];
    if(s.phase==='move'){
      pieces(s, s.current).forEach(function(q){
        rays(s,q.r,q.c).forEach(function(t){ out.push({t:'move', fr:q.r, fc:q.c, r:t.r, c:t.c}); });
      });
    } else if(s.phase==='burn'){
      rays(s, s.moved.r, s.moved.c).forEach(function(t){ out.push({t:'burn', r:t.r, c:t.c}); });
    }
    return out;
  }
  function applyMove(s, m){
    var p = turn(s);
    if(p<0) return 'The game is over.';
    if(m.t==='move' && s.phase==='move'){
      s.cells[m.fr*s.size+m.fc] = EMPTY;
      s.cells[m.r*s.size+m.c] = p;
      s.from = {r:m.fr, c:m.fc}; s.moved = {r:m.r, c:m.c}; s.phase = 'burn';
      return;   // a piece that just moved can always throw back where it came from, so burn always has a target
    }
    if(m.t==='burn' && s.phase==='burn'){
      s.cells[m.r*s.size+m.c] = BURNT;
      log(s, nameOf(s,p)+': '+sqName(s,s.from.r,s.from.c)+'→'+sqName(s,s.moved.r,s.moved.c)+', burned '+sqName(s,m.r,m.c)+'.');
      s.lastBurn = {r:m.r, c:m.c};
      var q = 1-p;
      if(!canMove(s, q)){
        s.phase = 'over'; s.winner = p; s.moved = null;
        log(s, nameOf(s,q)+' is walled in. '+nameOf(s,p)+' wins!', true);
        return;
      }
      s.current = q; s.phase = 'move'; s.turnNo++;
      return;
    }
    return 'Unknown move.';
  }
  function winner(s){
    if(s.winner===null || s.winner===undefined) return null;
    return {seats:[s.winner], text:nameOf(s,s.winner)+' wins — '+nameOf(s,1-s.winner)+' has nowhere left to go.'};
  }

  var Embers = {
    id:'embers', title:'Embers', minPlayers:2, maxPlayers:2, SIZES:[6,8,10],
    setup:setup, turn:turn, legalMoves:legalMoves, applyMove:applyMove, winner:winner,
    rays:rays, pieces:pieces, canMove:canMove, sqName:sqName, DIRS:DIRS, EMPTY:EMPTY, BURNT:BURNT
  };
  if(typeof module!=='undefined' && module.exports) module.exports = Embers; else root.Embers = Embers;
})(this);
