/* Supernova — computer player. Works in the browser (window.SupernovaAI) and in Node (require('./ai.js')).
   Tries every cell on a copy of the board, lets the chain reaction run, and scores the result:
   orbs owned, cells one orb from bursting (good when no rival can set them off first, bad when a
   rival's loaded cell sits next door), corners and edges (they burst sooner), long chains of loaded cells.
     easy   = often random, otherwise the best looking cell
     normal = best cell, with some noise and the odd slip
     hard   = best cell after checking the next player's best answer */
(function(root){
  var Nova = root.Supernova || (typeof require!=='undefined' ? require('./logic.js') : null);
  var W = {orb:1, corner:3, edge:2, loaded:2.2, vulnerable:5, chain:2, slipN:0.2, noiseN:1.5, noiseH:0.2, hardK:8};

  function copy(g){
    return {n:g.n, W:g.W, H:g.H, voids:g.voids, cap:g.cap, owner:g.owner.slice(), orbs:g.orbs.slice(),
            placed:g.placed.slice(), out:g.out.slice()};
  }
  var NB = {};
  function nbOf(g){
    var k = g.W+'x'+g.H+':'+g.seed;
    if(!NB[k]){ var a = []; for(var i=0;i<g.W*g.H;i++) a.push(g.voids[i] ? [] : Nova.neighbors(g.W, g.H, g.voids, i)); NB[k] = a; }
    return NB[k];
  }
  function place(S, i, p){
    S.orbs[i]++; S.owner[i] = p; S.placed[p]++;
    Nova.resolve(S, p, false);
    return S;
  }

  function evaluate(S, me, nb){
    var T = S.W*S.H, score = 0, mine = 0, theirs = 0, seen = {}, i;
    for(i=0;i<T;i++){
      if(S.voids[i] || S.owner[i]<0) continue;
      if(S.owner[i]!==me){ theirs += S.orbs[i]; continue; }
      mine += S.orbs[i];
      var cap = S.cap[i], vul = false;
      nb[i].forEach(function(j){ if(S.owner[j]>=0 && S.owner[j]!==me && S.orbs[j]===S.cap[j]-1){ score -= W.vulnerable - cap; vul = true; } });
      if(!vul){
        if(cap===2) score += W.corner; else if(cap===3) score += W.edge;
        if(S.orbs[i]===cap-1) score += W.loaded;
      }
    }
    if(mine===0) return -1e6;
    if(theirs===0){ var everyone = true; for(var q=0;q<S.n;q++) if(q!==me && !S.out[q] && S.placed[q]===0) everyone = false; if(everyone) return 1e6; }
    // groups of loaded cells go off together: worth more than their parts
    for(i=0;i<T;i++){
      if(seen[i] || S.owner[i]!==me || S.orbs[i]!==S.cap[i]-1) continue;
      var size = 0, st = [i]; seen[i] = 1;
      while(st.length){ var x = st.pop(); size++; nb[x].forEach(function(y){ if(!seen[y] && S.owner[y]===me && S.orbs[y]===S.cap[y]-1){ seen[y] = 1; st.push(y); } }); }
      if(size>1) score += W.chain*size;
    }
    return score + W.orb*mine - W.orb*0.6*theirs;
  }

  function movesFor(S, p){
    var out = [];
    for(var i=0;i<S.W*S.H;i++) if(!S.voids[i] && (S.owner[i]===-1 || S.owner[i]===p)) out.push(i);
    return out;
  }
  function nextSeat(S, p){ for(var k=1;k<=S.n;k++){ var q = (p+k)%S.n; if(!S.out[q]) return q; } return p; }

  function pick(g, seat, level, rnd){
    rnd = rnd || Math.random;
    var legal = Nova.legalMoves(g, seat);
    if(!legal.length) return null;
    if(level==='easy' && rnd()<0.4) return legal[Math.floor(rnd()*legal.length)];
    var nb = nbOf(g), base = copy(g);
    var cands = movesFor(base, seat).map(function(i){ var S = place(copy(g), i, seat); return {i:i, S:S, sc:evaluate(S, seat, nb)}; });
    cands.sort(function(a,b){ return b.sc-a.sc; });
    if(level==='hard' && cands[0].sc<1e5){
      var q = nextSeat(base, seat), top = cands.slice(0, W.hardK);
      top.forEach(function(c){
        if(q===seat) return;
        var worst = Infinity;
        movesFor(c.S, q).forEach(function(j){
          var S2 = place(copy(c.S), j, q), v = evaluate(S2, seat, nb);
          if(v<worst) worst = v;
        });
        c.sc = worst===Infinity ? c.sc : worst;
      });
      cands = top.sort(function(a,b){ return b.sc-a.sc; });
    }
    var noise = level==='hard' ? W.noiseH : W.noiseN;
    cands.forEach(function(c){ if(Math.abs(c.sc)<1e5) c.sc += rnd()*noise; });
    cands.sort(function(a,b){ return b.sc-a.sc; });
    var choice = cands[0];
    if(level==='normal' && cands.length>3 && rnd()<W.slipN && choice.sc<1e5) choice = cands[1 + Math.floor(rnd()*3)];
    if(level==='easy' && cands.length>4 && rnd()<0.35) choice = cands[Math.floor(rnd()*Math.min(8, cands.length))];
    return {t:'place', i:choice.i};
  }

  var SupernovaAI = {pick:pick, W:W, evaluate:evaluate};
  if(typeof module!=='undefined' && module.exports) module.exports = SupernovaAI; else root.SupernovaAI = SupernovaAI;
})(this);
