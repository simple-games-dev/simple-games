/* Brink — the rules, in the standard game shape (see "The standard game shape" in README.md).
   Pure: no DOM, no Firebase, no clock. Works in the browser (window.Brink) and in Node.

   The idea: everyone stands on a floating 7x7 platform. Each turn you take two steps. Walking into
   pieces shoves the whole row along, if your piece plus your own pieces lined up right behind it
   are at least as many as the row. Anything shoved off the edge falls. At the end of round 6 the
   outer ring crumbles away, at the end of round 10 the next one (3x3 left). Last player with pieces
   on the platform wins; after round 15, most pieces wins. Each round starts one seat further on.

   State (plain JSON):
     n, N, tiles[N*N] (1 = solid, 0 = gone), pieces[{id,p,r,c,alive}], cur, step (0|1), round, slot (place in this round's order),
     out[n], kos[n] (pieces this player knocked off), winner (null | [seats]), winText, moveNo,
     names (set by the page), log[{text,win}], fx (what the last move did, for the page's animation)

   Moves:  {t:'step', id, d}   d = 0 up, 1 right, 2 down, 3 left       {t:'end'}  (skip the 2nd step)
*/
(function(root){
  var N = 7;
  var DIRS = [[-1,0],[0,1],[1,0],[0,-1]];
  var DIR_NAMES = ['up','right','down','left'];
  var COLLAPSE = [6, 10];              // at the end of these rounds ring 0, then ring 1 falls away (3x3 left)
  var END_ROUND = 15;                  // after this round, most pieces wins (then most knock-offs)
  var ROTATE = true;                   // each round starts one seat further on, so nobody always moves last
  var STEPS = 2;
  var LOG_MAX = 40;

  function ring(r,c){ return Math.min(r, c, N-1-r, N-1-c); }
  function onBoard(r,c){ return r>=0 && c>=0 && r<N && c<N; }
  function nameOf(s,p){ return (s.names && s.names[p]) || ('Player '+(p+1)); }
  function log(s, text, win){ s.log.push({text:text, win:!!win}); if(s.log.length>LOG_MAX) s.log.splice(0, s.log.length-LOG_MAX); }
  function cellName(r,c){ return 'ABCDEFG'[c]+(N-r); }

  // which piece stands on each tile (-1 = none): index into s.pieces
  function occupancy(s){
    var occ = new Array(N*N); for(var i=0;i<N*N;i++) occ[i] = -1;
    s.pieces.forEach(function(pc, k){ if(pc.alive) occ[pc.r*N+pc.c] = k; });
    return occ;
  }
  function solid(s, r, c){ return onBoard(r,c) && s.tiles[r*N+c]===1; }

  // What happens if piece k steps in direction d? null = not allowed, else {chain:[k...], pushers, falls:k|-1}
  function tryStep(s, occ, k, d){
    var pc = s.pieces[k], dr = DIRS[d][0], dc = DIRS[d][1];
    var tr = pc.r+dr, tc = pc.c+dc;
    if(!solid(s, tr, tc)) return null;                     // you never walk off the edge yourself
    var chain = [], r = tr, c = tc;
    while(solid(s, r, c) && occ[r*N+c]>=0){ chain.push(occ[r*N+c]); r += dr; c += dc; }
    var pushers = 1, br = pc.r-dr, bc = pc.c-dc;
    while(solid(s, br, bc) && occ[br*N+bc]>=0 && s.pieces[occ[br*N+bc]].p===pc.p){ pushers++; br -= dr; bc -= dc; }
    if(chain.length > pushers) return null;                 // the row is too heavy
    // the last piece of the row lands on (r,c): a hole or off the board means it falls
    var falls = chain.length && !solid(s, r, c) ? chain[chain.length-1] : -1;
    return {chain:chain, pushers:pushers, falls:falls};
  }

  function stepsFor(s, p){
    var out = [], occ = occupancy(s);
    s.pieces.forEach(function(pc, k){
      if(!pc.alive || pc.p!==p) return;
      for(var d=0; d<4; d++) if(tryStep(s, occ, k, d)) out.push({t:'step', id:pc.id, d:d});
    });
    return out;
  }
  function alivePieces(s, p){ var n = 0; s.pieces.forEach(function(pc){ if(pc.alive && pc.p===p) n++; }); return n; }

  // ---- starting layouts ----
  var T_SHAPES = {   // a T of four pieces on each side of the board, pointing at the centre
    bottom: [[5,2],[5,3],[5,4],[4,3]],
    left:   [[2,1],[3,1],[4,1],[3,2]],
    top:    [[1,2],[1,3],[1,4],[2,3]],
    right:  [[2,5],[3,5],[4,5],[3,4]]
  };
  function layout(n){
    if(n===2) return [[[5,1],[5,2],[5,3],[5,4],[5,5]], [[1,1],[1,2],[1,3],[1,4],[1,5]]];
    if(n===3) return [T_SHAPES.bottom, T_SHAPES.left, T_SHAPES.right];
    return [T_SHAPES.bottom, T_SHAPES.left, T_SHAPES.top, T_SHAPES.right];
  }

  function setup(n){
    var tiles = []; for(var i=0;i<N*N;i++) tiles.push(1);
    var pieces = [], id = 0, out = [], kos = [];
    layout(n).forEach(function(cells, p){
      cells.forEach(function(rc){ pieces.push({id:id++, p:p, r:rc[0], c:rc[1], alive:true}); });
      out.push(false); kos.push(0);
    });
    return {n:n, N:N, tiles:tiles, pieces:pieces, cur:0, step:0, round:1, slot:0, out:out, kos:kos,
            winner:null, winText:'', moveNo:0, names:null,
            log:[{text:'The platform hums. Shove your rivals over the edge!', win:false}], fx:null};
  }

  function turn(s){ return s.winner ? -1 : s.cur; }

  function legalMoves(s, seat){
    if(s.winner) return [];
    if(seat!==undefined && seat!==null && seat!==s.cur) return [];
    var out = stepsFor(s, s.cur);
    if(s.step>0) out.push({t:'end'});
    return out;
  }

  function finish(s, seats, text){
    s.winner = seats; s.winText = text;
    log(s, text, true);
  }
  // after anything fell: who is out, and is it over?
  function settle(s, aliveBefore){
    for(var p=0;p<s.n;p++){
      if(!s.out[p] && alivePieces(s, p)===0){ s.out[p] = true; log(s, nameOf(s,p)+' has no pieces left and is out.'); }
    }
    var alive = []; for(var q=0;q<s.n;q++) if(!s.out[q]) alive.push(q);
    if(alive.length===1){ finish(s, alive, nameOf(s, alive[0])+' wins — last one standing on the platform.'); return true; }
    if(alive.length===0){
      // everyone fell together: most pieces just before, then most knock-offs
      var best = -1, who = [];
      aliveBefore.forEach(function(x){ var v = x.n*100 + s.kos[x.p]; if(v>best){ best = v; who = [x.p]; } else if(v===best) who.push(x.p); });
      finish(s, who, who.length===1 ? nameOf(s, who[0])+' wins — the last to fall.' : 'Draw — everyone fell together.');
      return true;
    }
    return false;
  }
  function snapshotAlive(s){
    var a = []; for(var p=0;p<s.n;p++) if(!s.out[p]) a.push({p:p, n:alivePieces(s,p)}); return a;
  }

  function collapse(s, k){
    var before = snapshotAlive(s), gone = [];
    for(var r=0;r<N;r++) for(var c=0;c<N;c++) if(ring(r,c)===k) s.tiles[r*N+c] = 0;
    s.pieces.forEach(function(pc){ if(pc.alive && ring(pc.r, pc.c)===k){ pc.alive = false; gone.push(pc.id); } });
    s.fx.collapse = k; s.fx.falls = s.fx.falls.concat(gone);
    log(s, (k===0 ? 'The outer edge' : k===1 ? 'The next ring' : 'Everything but the centre')+' crumbles away'+(gone.length ? ' — '+gone.length+' piece'+(gone.length>1?'s':'')+' fell with it.' : '.'));
    return settle(s, before);
  }

  // who moves in a given slot of a round
  function seatAt(s, round, slot){ return ((ROTATE ? round-1 : 0) + slot) % s.n; }
  function hasStep(s, p){ return stepsFor(s, p).length>0; }

  // hand the turn on; a round ends when play wraps back to seat 0
  function endTurn(s){
    s.step = 0;
    for(var guard=0; guard<200; guard++){
      s.slot++;
      if(s.slot>=s.n){
        s.slot = 0;
        var k = COLLAPSE.indexOf(s.round);
        if(k>=0 && collapse(s, k)) return;
        s.round++;
        if(s.round > END_ROUND){
          var top = -1, who = [];
          for(var p=0;p<s.n;p++){ if(s.out[p]) continue; var a = alivePieces(s,p)*100 + s.kos[p]; if(a>top){ top=a; who=[p]; } else if(a===top) who.push(p); }
          finish(s, who, who.length===1 ? nameOf(s, who[0])+' wins on time — most pieces left.' : 'Draw — time ran out with nobody ahead.'); return;
        }
      }
      var next = s.cur = seatAt(s, s.round, s.slot);
      if(s.out[next]) continue;
      if(!hasStep(s, next)){ log(s, nameOf(s,next)+' is boxed in and cannot move.'); continue; }
      return;
    }
  }

  function applyMove(s, m){
    var p = s.cur;
    s.moveNo = (s.moveNo||0) + 1;
    s.fx = {n:s.moveNo, p:p, moves:[], falls:[], push:0, collapse:-1};
    if(m.t==='end'){ log(s, nameOf(s,p)+' holds position.'); endTurn(s); return; }
    if(m.t!=='step') return 'Unknown move.';
    var k = -1; s.pieces.forEach(function(pc, i){ if(pc.id===m.id) k = i; });
    if(k<0) return 'No such piece.';
    var occ = occupancy(s), res = tryStep(s, occ, k, m.d);
    if(!res) return 'That step is not allowed.';
    var dr = DIRS[m.d][0], dc = DIRS[m.d][1], before = snapshotAlive(s);
    // move the row first (farthest piece first), then the mover
    for(var i=res.chain.length-1; i>=0; i--){
      var q = s.pieces[res.chain[i]];
      q.r += dr; q.c += dc;
      s.fx.moves.push({id:q.id, r:q.r, c:q.c});
    }
    var me = s.pieces[k]; me.r += dr; me.c += dc;
    s.fx.moves.push({id:me.id, r:me.r, c:me.c});
    s.fx.push = res.chain.length;
    if(res.falls>=0){
      var f = s.pieces[res.falls]; f.alive = false; s.fx.falls.push(f.id);
      if(f.p!==p) s.kos[p]++;
      log(s, nameOf(s,p)+' shoved '+(f.p===p ? 'their own piece' : nameOf(s,f.p)+"'s piece")+' off the platform!');
      if(settle(s, before)) return;
    } else if(res.chain.length){
      log(s, nameOf(s,p)+' shoved '+res.chain.length+' piece'+(res.chain.length>1?'s':'')+' '+DIR_NAMES[m.d]+'.');
    }
    s.step++;
    if(s.step>=STEPS || !hasStep(s, p)) endTurn(s);
  }

  function winner(s){
    if(!s.winner) return null;
    return {seats:s.winner.slice(), text:s.winText};
  }

  // rounds until ring k falls (0 = it falls at the end of this round), or -1 if it never will
  function roundsUntil(s, k){ return k<COLLAPSE.length ? COLLAPSE[k]-s.round : -1; }
  function nextCollapse(s){ for(var k=0;k<COLLAPSE.length;k++) if(COLLAPSE[k]>=s.round) return k; return -1; }

  var Brink = {
    id:'brink', title:'Brink', minPlayers:2, maxPlayers:4,
    setup:setup, turn:turn, legalMoves:legalMoves, applyMove:applyMove, winner:winner,
    // extras for the page and the computer player
    N:N, DIRS:DIRS, COLLAPSE:COLLAPSE, seatAt:seatAt, cfg:function(o){ if(o.collapse) COLLAPSE.splice(0, COLLAPSE.length, ...o.collapse); if(o.end) END_ROUND = o.end; if(o.rotate!==undefined) ROTATE = o.rotate; }, STEPS:STEPS, ring:ring, occupancy:occupancy, tryStep:tryStep,
    alivePieces:alivePieces, roundsUntil:roundsUntil, nextCollapse:nextCollapse, cellName:cellName, solid:solid
  };
  if(typeof module!=='undefined' && module.exports) module.exports = Brink; else root.Brink = Brink;
})(this);
