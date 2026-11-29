/* Ascent — the rules, written in the standard game shape (see "The standard game shape" in README.md).
   Pure: no DOM, no Firebase, no clock, no names of its own. Works in the browser (window.Ascent)
   and in Node (require('./logic.js')), so it can be tested and played headless.

   State (plain JSON, safe to store in a Firestore room):
     numPlayers, board{"r_c":{level, pawn:{p,idx}|null}}, players[{alive, pawns:[{r,c}|null, ..]}],
     placementSeq, placementIndex, currentPlayer, phase, movedPos, winner, winReason, log[{text,win}]
   phase: 'placement' -> 'selectPawn' (move) -> 'selectBuild' -> next player ... -> 'gameover'.
   The page may also set phase 'selectMove' while a player has a pawn picked up; for the rules
   that is still the move phase.

   Moves:  {t:'place', r, c}   {t:'move', pawn:0|1, r, c}   {t:'build', r, c}
*/
(function(root){
  var SIZE = 5, MOVE = {selectPawn:1, selectMove:1};

  function key(r,c){ return r+'_'+c; }
  function emptyBoard(){
    var b = {};
    for(var r=0;r<SIZE;r++) for(var c=0;c<SIZE;c++) b[key(r,c)] = {level:0, pawn:null};
    return b;
  }
  function neighbors(r,c){
    var out = [];
    for(var dr=-1;dr<=1;dr++) for(var dc=-1;dc<=1;dc++){
      if(!dr && !dc) continue;
      var nr = r+dr, nc = c+dc;
      if(nr>=0 && nr<SIZE && nc>=0 && nc<SIZE) out.push({r:nr, c:nc});
    }
    return out;
  }
  function cell(s,r,c){ return s.board[key(r,c)]; }
  function tileName(r,c){ return 'ABCDE'[c] + (r+1); }
  function ordinal(n){ return n===1?'1st':n===2?'2nd':n===3?'3rd':n+'th'; }
  function nameOf(s,p){ return (s.players[p] && s.players[p].name) || ('Player '+(p+1)); }
  function log(s, text, win){ s.log.push({text:text, win:!!win}); }

  // ---- helpers the page and the computer player also use ----
  function movesForPawn(s, p, idx){
    var pos = s.players[p].pawns[idx];
    if(!pos) return [];
    var cur = cell(s, pos.r, pos.c).level;
    return neighbors(pos.r, pos.c).filter(function(t){
      var x = cell(s, t.r, t.c);
      return !x.pawn && x.level<4 && x.level<=cur+1;
    });
  }
  function buildsFrom(s, r, c){
    return neighbors(r,c).filter(function(t){ var x = cell(s, t.r, t.c); return !x.pawn && x.level<4; });
  }
  function canMove(s, p){
    if(!s.players[p].alive) return false;
    for(var i=0;i<s.players[p].pawns.length;i++) if(movesForPawn(s, p, i).length) return true;
    return false;
  }

  // ---- the standard shape ----
  function setup(n){
    var players = [], seq = [];
    for(var i=0;i<n;i++) players.push({alive:true, pawns:[null,null]});
    for(var round=0; round<2; round++) for(var p=0;p<n;p++) seq.push(p);
    return {numPlayers:n, board:emptyBoard(), players:players, placementSeq:seq, placementIndex:0,
            currentPlayer:0, phase:'placement', movedPos:null, winner:null, winReason:'',
            log:[{text:'New site opened. Placement begins.', win:false}]};
  }

  function turn(s){
    if(s.phase==='placement') return s.placementSeq[s.placementIndex];
    if(MOVE[s.phase] || s.phase==='selectBuild') return s.currentPlayer;
    return -1;
  }

  function legalMoves(s, seat){
    if(seat!==undefined && seat!==turn(s)) return [];
    var out = [];
    if(s.phase==='placement'){
      for(var r=0;r<SIZE;r++) for(var c=0;c<SIZE;c++) if(!cell(s,r,c).pawn) out.push({t:'place', r:r, c:c});
    } else if(MOVE[s.phase]){
      var p = s.currentPlayer;
      s.players[p].pawns.forEach(function(_, idx){
        movesForPawn(s, p, idx).forEach(function(t){ out.push({t:'move', pawn:idx, r:t.r, c:t.c}); });
      });
    } else if(s.phase==='selectBuild'){
      buildsFrom(s, s.movedPos.r, s.movedPos.c).forEach(function(t){ out.push({t:'build', r:t.r, c:t.c}); });
    }
    return out;
  }

  function declareWin(s, p, reason){
    s.winner = p; s.winReason = reason; s.phase = 'gameover';
    log(s, nameOf(s,p)+' wins — '+reason+'.', true);
  }
  // hand the turn to the next player who can move; players who can't are out
  function nextTurn(s, from){
    var p = from;
    for(var loops=0; loops<=s.numPlayers; loops++){
      if(s.players[p].alive){
        if(canMove(s, p)){ s.currentPlayer = p; s.phase = 'selectPawn'; s.movedPos = null; return; }
        s.players[p].alive = false;
        log(s, nameOf(s,p)+' has no legal move and is out.');
        var alive = s.players.filter(function(x){ return x.alive; });
        if(alive.length===1){ declareWin(s, s.players.indexOf(alive[0]), 'last builder standing'); return; }
      }
      p = (p+1) % s.numPlayers;
    }
  }

  // Mutates s. Returns an error string, or undefined when the move was made.
  // It trusts that the move is legal; SG.rules.play() checks that first.
  function applyMove(s, m){
    var p = turn(s);
    if(m.t==='place'){
      var idx = s.players[p].pawns[0]===null ? 0 : 1;
      s.players[p].pawns[idx] = {r:m.r, c:m.c};
      cell(s, m.r, m.c).pawn = {p:p, idx:idx};
      log(s, nameOf(s,p)+' placed pawn '+(idx===0?'A':'B')+' at '+tileName(m.r,m.c)+'.');
      s.placementIndex++;
      if(s.placementIndex >= s.placementSeq.length) nextTurn(s, 0);
      return;
    }
    if(m.t==='move'){
      var from = s.players[p].pawns[m.pawn];
      cell(s, from.r, from.c).pawn = null;
      cell(s, m.r, m.c).pawn = {p:p, idx:m.pawn};
      s.players[p].pawns[m.pawn] = {r:m.r, c:m.c};
      var lv = cell(s, m.r, m.c).level;
      log(s, nameOf(s,p)+' moved pawn '+(m.pawn===0?'A':'B')+' to '+tileName(m.r,m.c)+' (storey '+lv+').');
      if(lv>=3){ declareWin(s, p, 'reached the '+ordinal(lv)+' storey'); return; }
      s.movedPos = {r:m.r, c:m.c};
      if(!buildsFrom(s, m.r, m.c).length){ log(s, 'No legal tile to build on. Turn passes.'); nextTurn(s, (p+1) % s.numPlayers); return; }
      s.phase = 'selectBuild';
      return;
    }
    if(m.t==='build'){
      var t = cell(s, m.r, m.c);
      t.level += 1;
      log(s, nameOf(s,p)+' built storey '+t.level+' at '+tileName(m.r,m.c)+(t.level>=4?' — capped.':'.'));
      nextTurn(s, (p+1) % s.numPlayers);
      return;
    }
    return 'Unknown move.';
  }

  function winner(s){
    if(s.winner===null || s.winner===undefined) return null;
    return {seats:[s.winner], text:nameOf(s, s.winner)+' wins — '+s.winReason+'.'};
  }

  var Ascent = {
    id:'ascent', title:'Ascent', minPlayers:2, maxPlayers:3,
    setup:setup, turn:turn, legalMoves:legalMoves, applyMove:applyMove, winner:winner,
    // extras for the page and the computer player
    key:key, emptyBoard:emptyBoard, neighbors:neighbors, movesForPawn:movesForPawn, buildsFrom:buildsFrom, tileName:tileName
  };
  if(typeof module!=='undefined' && module.exports) module.exports = Ascent; else root.Ascent = Ascent;
})(this);
