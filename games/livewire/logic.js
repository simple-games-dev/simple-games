/* Live Wire — the rules, in the standard game shape (see "The standard game shape" in README.md).
   A connection game on a diamond of hexagons. Pure: no DOM, no Firebase, no clock.
   Works in the browser (window.LiveWire) and in Node (require('./logic.js')).

   Seat 0 wires TOP to BOTTOM, seat 1 wires LEFT to RIGHT. Take turns placing one node on any
   empty hex. The first to join their two edges with an unbroken chain wins. A hex board can
   never be filled without someone connecting, so there are no draws.
   Swap rule: right after the very first node, the second player may "swap" — take that node
   (mirrored to their own direction) instead of placing one. That keeps the first move honest.

   State (plain JSON): size, cells[size*size] (-1 empty, 0, 1), current, moveCount, swapped,
     last {r,c}|null, winner null|0|1, winPath [idx..], log[{text,win}]
   Moves: {t:'place', r, c}   {t:'swap'}
*/
(function(root){
  var SIZES = [7, 9, 11];
  var DIRS = [[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0]];

  function idx(s, r, c){ return r*s.size + c; }
  function inB(s, r, c){ return r>=0 && c>=0 && r<s.size && c<s.size; }
  function neighbors(s, i){
    var r = (i/s.size)|0, c = i%s.size, out = [];
    for(var d=0; d<6; d++){ var a = r+DIRS[d][0], b = c+DIRS[d][1]; if(inB(s,a,b)) out.push(a*s.size+b); }
    return out;
  }
  // A cell name like "C5": columns are letters, rows are numbers
  function cellName(s, r, c){ return String.fromCharCode(65+c) + (r+1); }
  function nameOf(s, p){ return (s.players && s.players[p] && s.players[p].name) || ('Player '+(p+1)); }
  function log(s, text, win){ s.log.push({text:text, win:!!win}); if(s.log.length>80) s.log.splice(0, s.log.length-80); }

  // Is seat p's start edge joined to its far edge? Returns the chain (shortest, through p's nodes) or null.
  function findPath(s, p){
    var n = s.size, prev = {}, q = [], seen = {};
    for(var k=0; k<n; k++){
      var i = p===0 ? idx(s,0,k) : idx(s,k,0);
      if(s.cells[i]===p){ q.push(i); seen[i] = 1; prev[i] = -1; }
    }
    for(var h=0; h<q.length; h++){
      var cur = q[h], r = (cur/n)|0, c = cur%n;
      if((p===0 && r===n-1) || (p===1 && c===n-1)){
        var path = []; while(cur!==-1){ path.push(cur); cur = prev[cur]; }
        return path.reverse();
      }
      var nb = neighbors(s, cur);
      for(var j=0; j<nb.length; j++){ var x = nb[j]; if(!seen[x] && s.cells[x]===p){ seen[x] = 1; prev[x] = cur; q.push(x); } }
    }
    return null;
  }

  function setup(n, opts){
    opts = opts || {};
    var size = SIZES.indexOf(opts.size)>=0 ? opts.size : 9;
    var cells = []; for(var i=0; i<size*size; i++) cells.push(-1);
    return {size:size, cells:cells, current:0, moveCount:0, swapped:false, last:null,
            winner:null, winPath:[], log:[{text:'Fresh '+size+'×'+size+' board. The first player opens.', win:false}]};
  }
  function turn(s){ return (s.winner===null || s.winner===undefined) ? s.current : -1; }
  function legalMoves(s, seat){
    if(turn(s)<0) return [];
    if(seat!==undefined && seat!==turn(s)) return [];
    var out = [];
    for(var i=0; i<s.cells.length; i++) if(s.cells[i]<0) out.push({t:'place', r:(i/s.size)|0, c:i%s.size});
    if(s.moveCount===1 && !s.swapped) out.push({t:'swap'});
    return out;
  }
  function applyMove(s, m){
    var p = turn(s);
    if(p<0) return 'The game is over.';
    if(m.t==='swap'){
      var at = s.cells.findIndex(function(v){ return v===0; });
      if(at<0 || s.moveCount!==1) return 'Nothing to swap.';
      var r = (at/s.size)|0, c = at%s.size;
      s.cells[at] = -1; s.cells[idx(s,c,r)] = 1;     // mirror across the long diagonal so it points the new owner's way
      s.swapped = true; s.moveCount++; s.last = {r:c, c:r}; s.current = 0;
      log(s, nameOf(s,1)+' swapped — the opening node is theirs now ('+cellName(s,c,r)+').');
      return;
    }
    if(m.t==='place'){
      if(!inB(s, m.r, m.c) || s.cells[idx(s,m.r,m.c)]>=0) return 'That hex is taken.';
      s.cells[idx(s,m.r,m.c)] = p; s.moveCount++; s.last = {r:m.r, c:m.c};
      log(s, nameOf(s,p)+' wired '+cellName(s,m.r,m.c)+'.');
      var path = findPath(s, p);
      if(path){ s.winner = p; s.winPath = path; log(s, nameOf(s,p)+' closed the circuit!', true); return; }
      s.current = 1-p;
      return;
    }
    return 'Unknown move.';
  }
  function winner(s){
    if(s.winner===null || s.winner===undefined) return null;
    return {seats:[s.winner], text:nameOf(s,s.winner)+' wins — the circuit is closed.'};
  }

  var LiveWire = {
    id:'livewire', title:'Live Wire', minPlayers:2, maxPlayers:2, SIZES:SIZES,
    setup:setup, turn:turn, legalMoves:legalMoves, applyMove:applyMove, winner:winner,
    neighbors:neighbors, findPath:findPath, cellName:cellName, DIRS:DIRS
  };
  if(typeof module!=='undefined' && module.exports) module.exports = LiveWire; else root.LiveWire = LiveWire;
})(this);
