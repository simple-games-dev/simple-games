/* Tile Rummy — the classic numbered-tile rummy in the standard game shape. 106 tiles: 1–13 in four colours, twice, and two jokers.
   Tile ids 0–103: colour floor(id%52/13), number id%13+1. 104 and 105 are jokers.
   State: table[{t:[ids]}], racks[{c:[ids]}], pool[ids], opened[], passes, t.
   Moves: {t:'draw'} (or pass when the pool is empty)   {t:'play', sets:[[ids], …]} = the whole table after your turn. */
(function(root){
  var K = typeof module!=='undefined' && module.exports ? require('../../shared/sg-logic.js') : root.SGLogic;
  function col(id){ return id>103 ? -1 : Math.floor(id%52/13); } function num(id){ return id>103 ? 0 : id%13+1; }
  // a set of tiles in any order -> {order, sum, kind} or null
  function valid(ids){
    var n = ids.length, r = ids.filter(function(i){ return i<104; }), j = ids.filter(function(i){ return i>103; }); if(n<3 || !r.length) return null;
    var nums = r.map(num), cs = r.map(col), uniq = function(a){ return a.every(function(x, i){ return a.indexOf(x)===i; }); };
    if(n<=4 && nums.every(function(x){ return x===nums[0]; }) && uniq(cs)) return {kind:'group', order:r.slice().sort(function(a,b){ return col(a)-col(b); }).concat(j), sum:nums[0]*n};
    if(!cs.every(function(c){ return c===cs[0]; }) || !uniq(nums) || n>13) return null;
    var lo = Math.min.apply(null, nums), hi = Math.max.apply(null, nums); if(hi-lo+1>n) return null;
    var by = {}; r.forEach(function(i){ by[num(i)] = i; }); var a = [], q = j.slice(), x; for(x=lo;x<=hi;x++) a.push(by[x]!==undefined ? by[x] : q.pop());
    while(q.length){ if(hi<13){ a.push(q.pop()); hi++; } else { a.unshift(q.pop()); lo--; } } var s = 0; for(x=lo;x<=hi;x++) s += x; return {kind:'run', order:a, sum:s};
  }
  function setup(n, o){
    var s = K.base(n, o); s.pool = K.shuffle(s, K.range(106)); s.racks = K.range(n).map(function(){ return {c:s.pool.splice(0, 14)}; }); s.table = []; s.opened = K.range(n).map(function(){ return false; }); s.t = 0; s.passes = 0; s.fresh = [];
    K.log(s, K.name(s, 0)+' starts. Your first tiles must add up to 30.'); return s;
  }
  function sig(a){ return a.slice().sort(function(x,y){ return x-y; }).join(','); }
  function why(s, sets, p){           // '' when this table is allowed
    var all = [], rack = s.racks[p].c, old = {}; sets.forEach(function(x){ all = all.concat(x); });
    if(!all.every(function(x, i){ return x===(x|0) && x>=0 && x<106 && all.indexOf(x)===i; })) return 'Something is wrong with the tiles.';
    s.table.forEach(function(x){ x.t.forEach(function(i){ old[i] = 1; }); });
    if(!Object.keys(old).every(function(i){ return all.indexOf(+i)!==-1; })) return 'Tiles from the table have to stay on the table.';
    var mine = all.filter(function(i){ return !old[i]; }); if(!mine.every(function(i){ return rack.indexOf(i)!==-1; })) return 'Those are not your tiles.';
    if(!mine.length) return 'Put down at least one tile.'; if(!sets.every(function(x){ return valid(x); })) return 'Every set needs three or more tiles that fit together.';
    if(!s.opened[p]){
      var have = s.table.map(function(x){ return sig(x.t); }), nu = sets.filter(function(x){ var k = have.indexOf(sig(x)); if(k===-1) return true; have.splice(k, 1); return false; });
      if(have.length) return 'Before your first 30 points you can\'t touch the sets on the table.'; var sum = nu.reduce(function(a, x){ return a+valid(x).sum; }, 0); if(sum<30) return 'Your first sets add up to '+sum+'. You need 30.';
    }
    return '';
  }
  function isLegal(s, m, seat){ if(s.over || !m || (seat>=0 && seat!==s.t)) return false; if(m.t==='draw') return true; return m.t==='play' && Array.isArray(m.sets) && m.sets.every(Array.isArray) && !why(s, m.sets, s.t); }
  function rackSum(c){ return c.reduce(function(a, i){ return a+(i>103 ? 30 : num(i)); }, 0); }
  function end(s, w){ s.left = s.racks.map(function(r){ return rackSum(r.c); }); var pot = s.left.reduce(function(a,b){ return a+b; }, 0)-s.left[w]*s.n; K.finish(s, [w], K.name(s, w)+(s.racks[w].c.length ? ' has the lightest rack and wins' : ' plays the last tile and wins')+' with '+Math.max(0, pot)+' points.'); }
  function applyMove(s, m){
    var p = s.t, r = s.racks[p];
    if(m.t==='draw'){
      if(s.pool.length){ r.c.push(s.pool.pop()); s.passes = 0; K.log(s, K.name(s, p)+' draws a tile.'); K.ev(s, 'draw', {p:p}); }
      else { s.passes++; K.log(s, K.name(s, p)+' passes.'); if(s.passes>=s.n){ var v = s.racks.map(function(x){ return -rackSum(x.c); }); end(s, K.best(v)[0]); return; } }
      s.t = (p+1)%s.n; return;
    }
    var on = {}; s.table.forEach(function(x){ x.t.forEach(function(i){ on[i] = 1; }); }); s.fresh = [];
    s.table = m.sets.map(function(x){ return {t:valid(x).order}; }); s.table.forEach(function(x){ x.t.forEach(function(i){ if(!on[i]) s.fresh.push(i); }); });
    r.c = r.c.filter(function(i){ return s.fresh.indexOf(i)===-1; }); s.opened[p] = true; s.passes = 0; K.log(s, K.name(s, p)+' puts down '+s.fresh.length+' tile'+(s.fresh.length>1?'s':'')+'.'); K.ev(s, 'play', {p:p, n:s.fresh.length});
    if(!r.c.length){ end(s, p); return; } s.t = (p+1)%s.n;
  }
  function view(s, seat){ var v = K.clone(s); delete v.rng; v.left2 = s.pool.length; v.pool = []; if(!s.over) v.racks = s.racks.map(function(r, p){ return p===seat ? {c:r.c.slice()} : {n:r.c.length}; }); return v; }
  // every set that can be made from these tiles (one copy of each tile is enough)
  function setsFrom(c){
    var out = [], by = {}, js = c.filter(function(i){ return i>103; }), a, b; c.forEach(function(i){ if(i<104) by[col(i)+'-'+num(i)] = i; });
    var g = function(k, n){ return by[k+'-'+n]; };
    for(var n=1;n<=13;n++){ var f = [0,1,2,3].map(function(k){ return g(k, n); }).filter(function(x){ return x!==undefined; }); if(f.length===4) out.push(f); if(f.length>=3) for(a=0;a<f.length;a++){ if(f.length===3){ out.push(f); break; } out.push(f.filter(function(_, i){ return i!==a; })); } if(js.length) for(a=0;a<f.length;a++) for(b=a+1;b<f.length;b++) out.push([f[a], f[b], js[0]]); }
    for(var k=0;k<4;k++) for(a=1;a<=11;a++){ var run = [], used = 0; for(b=a;b<=13;b++){ var x = g(k, b); if(x===undefined){ if(used<js.length && run.length) x = js[used++]; else break; } run.push(x); if(run.length>=3 && x<104) out.push(run.slice()); else if(run.length===3) out.push(run.slice()); } }
    return out;
  }
  function pack(c, budget){          // most tiles that can go down as fresh sets
    var S = setsFrom(c), best = {n:0, sets:[]}, nodes = 0, sz = function(x){ return x.length - x.filter(function(i){ return i>103; }).length*1.5; };
    (function rec(i, used, sets, n){ if(n>best.n) best = {n:n, sets:sets.slice()}; if(nodes++>budget) return; for(var k=i;k<S.length;k++){ if(S[k].some(function(x){ return used[x]; })) continue; S[k].forEach(function(x){ used[x] = 1; }); sets.push(S[k]); rec(k+1, used, sets, n+sz(S[k])); sets.pop(); S[k].forEach(function(x){ delete used[x]; }); } })(0, {}, [], 0);
    return best.sets;
  }
  function plan(v, p, level){
    var rack = v.racks[p].c.slice(), sets = pack(rack, level==='easy' ? 60 : 4000), take = function(x){ rack.splice(rack.indexOf(x), 1); };
    if(!v.opened[p]){ if(sets.reduce(function(a, x){ return a+valid(x).sum; }, 0)<30){ sets = pack(rack, 20000); if(sets.reduce(function(a, x){ return a+valid(x).sum; }, 0)<30) return null; } }
    sets.forEach(function(x){ x.forEach(take); }); var tb = v.table.map(function(x){ return x.t.slice(); }).concat(sets), put = sets.length>0; if(!v.opened[p]) return {t:'play', sets:tb};
    for(var go=true, guard=0; go && guard++<40;){
      go = false;
      for(var i=0;i<rack.length && !go;i++) for(var k=0;k<tb.length && !go;k++){ var t = rack[i];
        if(valid(tb[k].concat([t])) && (t<104 || rack.length<=2)){ tb[k] = valid(tb[k].concat([t])).order; take(t); go = true; break; }
        if(level!=='easy' && t<104 && tb[k].length>=5){ var o = valid(tb[k]); if(o.kind==='run') for(var c=2;c<o.order.length-1;c++){ var L = o.order.slice(0, c).concat([t]), R = o.order.slice(c); if(valid(L) && valid(R) && L.length>2 && R.length>2){ tb[k] = L; tb.push(R); take(t); go = true; break; } } } }
      if(level==='easy' || go || (level==='normal' && Math.random()<.6)) { put = put || go; continue; }
      // borrow one spare tile from the table for two of ours
      for(k=0;k<tb.length && !go;k++) if(tb[k].length>=4) for(var y=0;y<tb[k].length && !go;y++){ var b = tb[k][y], rest = tb[k].filter(function(_, z){ return z!==y; }); if(!valid(rest)) continue;
        for(i=0;i<rack.length && !go;i++) for(var j=i+1;j<rack.length;j++) if(valid([b, rack[i], rack[j]])){ var pr = [rack[i], rack[j]]; tb[k] = rest; tb.push([b].concat(pr)); pr.forEach(take); go = true; break; } }
      put = put || go;
    }
    return put ? {t:'play', sets:tb} : null;
  }
  function bot(v, p, level){ var m = plan(v, p, level||'normal'); if(m && v.opened[p] && Math.random()<(level==='easy' ? .35 : level==='normal' ? .18 : 0)) m = null; return m && !why(v, m.sets, p) ? m : {t:'draw'}; }
  function legalMoves(s, seat){ if(s.over || (seat>=0 && seat!==s.t)) return []; var m = plan(s, s.t, 'easy'); return m && !why(s, m.sets, s.t) ? [{t:'draw'}, m] : [{t:'draw'}]; }
  var G = {id:'tilerummy', title:'Tile Rummy', minPlayers:2, maxPlayers:4, setup:setup, turn:function(s){ return s.over ? -1 : s.t; }, legalMoves:legalMoves, isLegal:isLegal, applyMove:applyMove, winner:K.winner, view:view, bot:bot, valid:valid, why:why, col:col, num:num, rackSum:rackSum, randomGames:60};
  if(typeof module!=='undefined' && module.exports) module.exports = G; else root.TileRummy = G;
})(this);
