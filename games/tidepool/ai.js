/* Tidepool computer player. Pure (no DOM). TidepoolAI.choose(state, level) -> move.
   It scores a reef by how crowded each Pearl is and by how many creatures each side can still move
   (a creature that holds the reef together, or has a crab on its back, is stuck).
     easy   = any sensible move: looks one move ahead with a lot of noise
     normal = looks at every move and at your best answer to the good ones
     hard   = searches as deep as it can in about a second */
(function(root){
  var T = typeof module!=='undefined' && module.exports ? require('./logic.js') : root.Tidepool;
  var FREE = {pearl:4, crab:9, shrimp:4, eel:9, seahorse:4, urchin:0};          // worth of a creature that is free to move
  var CROWD = [0, 6, 16, 32, 58, 110, 10000];
  var now = typeof performance!=='undefined' ? function(){ return performance.now(); } : function(){ return Date.now(); };

  function copy(s){
    return {pieces:s.pieces.map(function(x){ return {id:x.id, p:x.p, k:x.k, q:x.q, r:x.r, z:x.z}; }),
      hands:s.hands.map(function(h){ var o = {}; for(var k in h) o[k] = h[k]; return o; }),
      current:s.current, turns:s.turns.slice(), quiet:s.quiet, last:s.last, winner:s.winner, endBy:s.endBy};
  }

  // hexes the reef can't lose without splitting (articulation points)
  function hinges(f){
    var ks = Object.keys(f.h), num = {}, low = {}, cut = {}, n = 0;
    function go(k, parent){
      num[k] = low[k] = ++n; var kids = 0, x = f.top[k];
      for(var d=0;d<6;d++){
        var j = T.key(x.q+T.DIRS[d][0], x.r+T.DIRS[d][1]); if(!f.h[j] || j===parent) continue;
        if(num[j]) low[k] = Math.min(low[k], num[j]);
        else { kids++; go(j, k); low[k] = Math.min(low[k], low[j]); if(parent!==null && low[j]>=num[k]) cut[k] = 1; }
      }
      if(parent===null && kids>1) cut[k] = 1;
    }
    if(ks.length) go(+ks[0], null);
    return cut;
  }

  // the reef seen by player p: positive is good
  function score(s, p){
    if(s.winner!==null && s.winner!==undefined) return s.winner===2 ? 0 : (s.winner===p ? 10000 : -10000);
    var f = T.field(s), cut = hinges(f), v = [0,0], i, d;
    for(i=0;i<s.pieces.length;i++){
      var x = s.pieces[i], k = T.key(x.q, x.r);
      if(f.top[k]!==x) continue;
      if(x.k!=='urchin' && (f.h[k]>1 || !cut[k])){
        var gaps = 0; for(d=0;d<6;d++) if(!f.h[T.key(x.q+T.DIRS[d][0], x.r+T.DIRS[d][1])]) gaps++;
        if(x.k==='shrimp' || x.k==='crab' || gaps>1) v[x.p] += FREE[x.k];
      }
      if(x.k==='crab' && f.h[k]>1) v[x.p] += 8;
    }
    for(i=0;i<2;i++){
      var q = T.pearlOf(s, i); if(!q) continue;
      var n = 0, foes = 0;
      for(d=0;d<6;d++){ var kk = T.key(q.q+T.DIRS[d][0], q.r+T.DIRS[d][1]); if(f.h[kk]){ n++; if(f.top[kk].p!==i) foes++; } }
      v[i] -= CROWD[n] + foes*3;
      if(f.top[T.key(q.q,q.r)]!==q) v[i] -= 22;                                  // somebody sits on it
    }
    // creatures still in hand can only come down near your own, so they count a little less than free ones
    for(i=0;i<2;i++) for(var kd in s.hands[i]) v[i] += s.hands[i][kd]*(FREE[kd]*0.55);
    return v[p] - v[1-p];
  }

  // drop placements that are the same idea twice, to keep the tree small: fine as all are legal anyway
  function moves(s, deep){
    var list = T.legalMoves(s);
    if(!deep || list.length<50) return list;
    var rival = T.pearlOf(s, 1-s.current);
    return list.filter(function(m, i){ return m.t!=='place' || i%2===0 || (rival && dist(m, rival)<=2); });
  }
  function dist(a, b){ var dq = a.q-b.q, dr = a.r-b.r; return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq+dr)); }

  function ranked(s, deep){
    var p = s.current;
    return moves(s, deep).map(function(m){ var c = copy(s); T.play(c, m); return {m:m, s:c, v:score(c, p)}; }).sort(function(a, b){ return b.v-a.v; });
  }
  var limit = 0, OUT = {};
  function search(s, depth, a, b){
    if(s.winner!==null && s.winner!==undefined) return s.winner===2 ? 0 : (s.winner===s.current ? 1 : -1)*(10000+depth);
    if(now()>limit) throw OUT;
    var list = ranked(s, true), best = -Infinity;
    var width = depth>1 ? 14 : 1;                                                // at the last step the best score is simply the first
    for(var i=0;i<list.length && i<width;i++){
      var c = list[i], v;
      if(c.s.winner!==null) v = c.s.winner===2 ? 0 : (c.s.winner===s.current ? 1 : -1)*(10000+depth);
      else if(depth<=1) v = c.v;
      else v = -search(c.s, depth-1, -b, -a);
      if(v>best) best = v;
      if(v>a) a = v;
      if(a>=b) break;
    }
    return best;
  }

  function choose(state, level, opts){
    opts = opts || {};
    var rnd = opts.rnd || Math.random, s = copy(state), list = ranked(s, false);
    if(list.length<2) return list[0] ? list[0].m : null;
    var p = s.current, win = list.find(function(x){ return x.s.winner===p; });
    if(win) return win.m;
    // the first creatures: any quiet opening will do, but not the Pearl or the crabs straight away
    if(s.turns[p]<2){
      var open = list.filter(function(x){ return x.m.t==='place' && ['shrimp','seahorse','eel'].indexOf(x.m.k)>=0; });
      if(open.length && (s.turns[p]===0 || level==='easy')) return open[Math.floor(rnd()*open.length)].m;
    }
    if(level==='easy'){
      list.forEach(function(x){ x.v += (rnd()+rnd()-1)*26; });
      return list.sort(function(a, b){ return b.v-a.v; })[0].m;
    }
    var hard = level==='hard', cand = list.slice(0, hard ? 26 : 16);
    limit = now() + (opts.ms || (hard ? 1100 : 450));
    cand.forEach(function(x){ x.v += rnd()*2; });
    for(var depth=1; depth<=(hard ? 5 : 1); depth++){
      var a = -Infinity, got = [];
      try{
        for(var i=0;i<cand.length;i++){
          var x = cand[i], v = x.s.winner!==null ? x.v : -search(x.s, depth, -Infinity, -a + 1);
          got.push({m:x.m, s:x.s, v:v + rnd()*(hard ? .5 : 6)}); if(v>a) a = v;
        }
      }catch(e){ if(e!==OUT) throw e; if(got.length>4 && got.some(function(g){ return g.m===cand[0].m; })) cand = got.sort(function(a, b){ return b.v-a.v; }).concat(cand.slice(got.length)); break; }
      cand = got.sort(function(a, b){ return b.v-a.v; });
      if(cand[0].v>9000) break;
    }
    return cand[0].m;
  }

  var TidepoolAI = {choose:choose, score:score};
  if(typeof module!=='undefined' && module.exports) module.exports = TidepoolAI; else root.TidepoolAI = TidepoolAI;
})(this);
