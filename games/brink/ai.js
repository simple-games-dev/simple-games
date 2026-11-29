/* Brink — computer player. Works in the browser (window.BrinkAI) and in Node (require('./ai.js')).
   It plans whole turns (both steps) on a small copy of the board and scores the result:
   pieces left, pieces about to fall with the crumbling edge, pieces standing next to a drop with an
   enemy able to shove them, distance from the edge and friends close by (a row of two can't be
   shoved by a single piece).
     easy   = often random, otherwise the best single step
     normal = best whole turn, with some noise and the odd slip
     hard   = best whole turn after checking the next player's best answer
   pick(state, seat, level) returns one move in the rules' format; it is called again for the 2nd step. */
(function(root){
  var Brink = root.Brink || (typeof require!=='undefined' ? require('./logic.js') : null);
  var N = Brink.N, DIRS = Brink.DIRS, COLLAPSE = Brink.COLLAPSE;
  var RING = []; for(var i=0;i<N*N;i++) RING.push(Brink.ring((i/N)|0, i%N));

  var W = {piece:120, doomed:110, exposed:34, threat:16, ring:5, friend:3.5, slipN:0.18, noiseN:6, noiseH:0.5, hardK:10};

  function snap(g){
    var occ = new Int8Array(N*N).fill(-1), tiles = new Int8Array(N*N);
    for(var i=0;i<N*N;i++) tiles[i] = g.tiles[i];
    g.pieces.forEach(function(pc){ if(pc.alive) occ[pc.r*N+pc.c] = pc.p; });
    return {occ:occ, tiles:tiles, n:g.n, round:g.round, slot:g.slot, out:g.out.slice()};
  }
  function solid(S, r, c){ return r>=0 && c>=0 && r<N && c<N && S.tiles[r*N+c]===1; }

  // one step on the copy; returns the new copy or null when not allowed
  function step(S, from, d){
    var p = S.occ[from], dr = DIRS[d][0], dc = DIRS[d][1], r0 = (from/N)|0, c0 = from%N;
    var tr = r0+dr, tc = c0+dc;
    if(!solid(S, tr, tc)) return null;
    var len = 0, r = tr, c = tc;
    while(solid(S, r, c) && S.occ[r*N+c]>=0){ len++; r += dr; c += dc; }
    if(len){
      var pushers = 1, br = r0-dr, bc = c0-dc;
      while(solid(S, br, bc) && S.occ[br*N+bc]===p){ pushers++; br -= dr; bc -= dc; }
      if(len>pushers) return null;
    }
    var occ = S.occ.slice(), fell = -1;
    if(len){
      var lr = tr+dr*(len-1), lc = tc+dc*(len-1);
      if(!solid(S, r, c)) fell = occ[lr*N+lc]; else occ[r*N+c] = occ[lr*N+lc];
      for(var k=len-1;k>0;k--){ var ar = tr+dr*k, ac = tc+dc*k; occ[ar*N+ac] = occ[(ar-dr)*N+(ac-dc)]; }
    }
    occ[tr*N+tc] = p; occ[from] = -1;
    return {occ:occ, tiles:S.tiles, n:S.n, round:S.round, slot:S.slot, out:S.out, fell:fell};
  }
  function stepsOf(S, p){
    var out = [];
    for(var i=0;i<N*N;i++){ if(S.occ[i]!==p) continue; for(var d=0;d<4;d++){ var T = step(S, i, d); if(T) out.push({from:i, d:d, S:T}); } }
    return out;
  }
  // the turn of seat p is over: if the round ends here, the edge may crumble
  function endTurn(S, p){
    if(S.slot<S.n-1) return {occ:S.occ, tiles:S.tiles, n:S.n, round:S.round, slot:S.slot+1, out:S.out};
    var k = COLLAPSE.indexOf(S.round), occ = S.occ, tiles = S.tiles;
    if(k>=0){
      occ = S.occ.slice(); tiles = S.tiles.slice();
      for(var i=0;i<N*N;i++) if(RING[i]===k){ tiles[i] = 0; occ[i] = -1; }
    }
    return {occ:occ, tiles:tiles, n:S.n, round:S.round+1, slot:0, out:S.out};
  }
  function nextK(S){ for(var k=0;k<COLLAPSE.length;k++) if(COLLAPSE[k]>=S.round) return k; return 99; }

  // score of copy S for player me, seen right after `mover` finished a turn
  function evaluate(S, me, mover){
    var n = S.n, cnt = [], i, d;
    for(i=0;i<n;i++) cnt.push(0);
    var k = nextK(S), left = k<COLLAPSE.length ? COLLAPSE[k]-S.round : 99, score = 0;
    var still = {};   // seats still to move before this round ends
    for(var sl=S.slot; sl<n; sl++) still[Brink.seatAt(S, S.round, sl)] = 1;
    for(i=0;i<N*N;i++){
      var p = S.occ[i]; if(p<0) continue;
      cnt[p]++;
      var mine = p===me, sgn = mine ? 1 : -1 / Math.max(1, n-1);
      // will this piece go down with the edge before its owner can move it?
      if(RING[i]<=k && left===0 && !still[p]) { score -= sgn*W.doomed; continue; }
      if(RING[i]<=k && left<=1) score -= sgn*W.doomed*(left===0 ? 0.6 : 0.18);
      score += sgn*RING[i]*W.ring;
      var r = (i/N)|0, c = i%N, friends = 0;
      for(d=0;d<4;d++){
        var nr = r+DIRS[d][0], nc = c+DIRS[d][1];
        if(solid(S,nr,nc) && S.occ[nr*N+nc]===p) friends++;
        // standing next to a drop: who is behind me, on the far side?
        if(!solid(S, nr, nc)){
          var br = r-DIRS[d][0], bc = c-DIRS[d][1];
          if(!solid(S, br, bc)) continue;
          var q = S.occ[br*N+bc];
          if(q>=0 && q!==p) score -= sgn*(mine ? W.exposed : W.threat*2);            // an enemy is right there
          else if(q<0){
            // an enemy piece one step from that spot could walk in and shove next turn
            for(var e=0;e<4;e++){ var er = br+DIRS[e][0], ec = bc+DIRS[e][1]; if(solid(S,er,ec) && S.occ[er*N+ec]>=0 && S.occ[er*N+ec]!==p){ score -= sgn*(mine ? W.exposed*0.45 : W.threat); break; } }
          }
        }
      }
      score += sgn*Math.min(friends,2)*W.friend;
    }
    var others = 0, best = 0, alive = 0;
    for(i=0;i<n;i++){ if(i===me) continue; others += cnt[i]; if(cnt[i]>best) best = cnt[i]; if(cnt[i]>0) alive++; }
    if(cnt[me]===0) return -1e6;
    if(alive===0) return 1e6;
    score += W.piece*cnt[me] - W.piece*(n===2 ? others : 0.55*best + 0.45*others/(n-1));
    return score;
  }

  // every whole turn for p from S (first step, then a second step or stopping)
  function turnsOf(S, p){
    var out = [];
    stepsOf(S, p).forEach(function(a){
      out.push({a:a, b:null, S:endTurn(a.S, p)});
      stepsOf(a.S, p).forEach(function(b){ out.push({a:a, b:b, S:endTurn(b.S, p)}); });
    });
    return out;
  }
  function nextSeat(S, p){ for(var k=1;k<=S.n;k++){ var q = (p+k)%S.n; if(!S.out[q]) return q; } return p; }
  function aliveCount(S, q){ var c = 0; for(var i=0;i<N*N;i++) if(S.occ[i]===q) c++; return c; }

  function bestReplyScore(S, me, q){
    if(aliveCount(S, q)===0) return evaluate(S, me, q);
    var worst = Infinity, replies = turnsOf(S, q);
    if(!replies.length) return evaluate(S, me, q);
    // the opponent picks what is best for them; we score that position for us
    var pick = null, top = -Infinity;
    for(var j=0;j<replies.length;j++){ var v = evaluate(replies[j].S, q, q); if(v>top){ top = v; pick = replies[j]; } }
    worst = evaluate(pick.S, me, q);
    return worst;
  }

  function toMove(g, from, d){
    var r = (from/N)|0, c = from%N, id = -1;
    g.pieces.forEach(function(pc){ if(pc.alive && pc.r===r && pc.c===c) id = pc.id; });
    return {t:'step', id:id, d:d};
  }

  function pick(g, seat, level, rnd){
    rnd = rnd || Math.random;
    var S = snap(g), me = seat;
    var legal = Brink.legalMoves(g, seat);
    if(!legal.length) return null;
    if(level==='easy' && rnd()<0.45) return legal[Math.floor(rnd()*legal.length)];

    var cands;
    if(g.step===0 && level!=='easy') cands = turnsOf(S, me);
    else {
      cands = stepsOf(S, me).map(function(a){ return {a:a, b:null, S:endTurn(a.S, me)}; });
      if(g.step>0) cands.push({a:null, b:null, S:endTurn(S, me)});
    }
    if(!cands.length) return legal[0];
    cands.forEach(function(t){ t.sc = evaluate(t.S, me, me); });
    cands.sort(function(x,y){ return y.sc-x.sc; });
    if(level==='hard'){
      var q = nextSeat(S, me);
      var top = cands.slice(0, W.hardK);
      top.forEach(function(t){ if(t.sc<1e5 && q!==me) t.sc = bestReplyScore(t.S, me, q) + t.sc*0.15; });
      cands = top.sort(function(x,y){ return y.sc-x.sc; });
    }
    var noise = level==='hard' ? W.noiseH : W.noiseN;
    cands.forEach(function(t){ if(Math.abs(t.sc)<1e5) t.sc += rnd()*noise; });
    cands.sort(function(x,y){ return y.sc-x.sc; });
    var choice = cands[0];
    if(level==='normal' && cands.length>2 && rnd()<W.slipN && choice.sc<1e5) choice = cands[1 + Math.floor(rnd()*Math.min(3, cands.length-1))];
    if(level==='easy' && cands.length>3 && rnd()<0.3) choice = cands[Math.floor(rnd()*Math.min(6, cands.length))];
    if(!choice.a) return {t:'end'};
    return toMove(g, choice.a.from, choice.a.d);
  }

  var BrinkAI = {pick:pick, W:W, evaluate:evaluate, snap:snap};
  if(typeof module!=='undefined' && module.exports) module.exports = BrinkAI; else root.BrinkAI = BrinkAI;
})(this);
