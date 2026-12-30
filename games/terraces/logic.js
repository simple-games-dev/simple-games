/* Terraces — stack a hilltop city from three-hex tiles, in the standard game shape.
   Kinds: 0 homes, 1 markets, 2 watchtowers, 3 temples, 4 gardens, 5 quarry, 10+k = plaza of kind k (stars: STARS[k]).
   A tile is {k:[3 kinds]}; it covers a hex, its neighbour in direction d and the one in direction d+1.
   State: city[{h:[{q,r,k,z:height,i:tile}]}] (top hexes only), stone[], market[{k:'a,b,c'}], deck[], round, rounds, t.
   Move: {t:'put', m:market index (costs that many stones), q, r, d} */
(function(root){
  var K = typeof module!=='undefined' && module.exports ? require('../../shared/sg-logic.js') : root.SGLogic;
  var D = [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]], STARS = [1,2,2,2,3], NAMES = ['Homes','Markets','Watchtowers','Temples','Gardens'];
  function kinds(t){ return t.k.split(',').map(Number); }
  function setup(n, o){
    var s = K.base(n, o), T, i; s.rounds = (o && o.rounds) || 10; T = n*s.rounds+2; s.deck = [];
    for(i=0;i<T;i++){ var a = [], w = [0,0,0,0,1,1,1,2,2,2,3,3,4,4]; for(var j=0;j<3;j++) a.push(K.rand(s)<.2 ? 5 : w[K.int(s, w.length)]); if(a[0]===5 && a[1]===5) a[1] = w[K.int(s, w.length)]; if(i%10<3) a[K.int(s, 3)] = 10+(i%5+Math.floor(i/10))%5; s.deck.push({k:a.join(',')}); }
    K.shuffle(s, s.deck); s.market = s.deck.splice(0, n+2);
    s.city = K.range(n).map(function(){ return {h:[{q:0,r:0,k:10,z:1,i:0}].concat([0,2,4].map(function(d){ return {q:D[d][0], r:D[d][1], k:5, z:1, i:0}; }))}; });
    s.stone = K.range(n).map(function(p){ return 1+p; }); s.round = 1; s.t = 0; s.cnt = 0; K.log(s, s.rounds+' tiles each. '+K.name(s, 0)+' builds first.'); return s;
  }
  function index(h){ var m = {}; h.forEach(function(x){ m[x.q+','+x.r] = x; }); return m; }
  function spot(ix, q, r, d){       // null, or {z, cells, under}
    var c = [[q,r],[q+D[d][0], r+D[d][1]],[q+D[(d+1)%6][0], r+D[(d+1)%6][1]]], u = c.map(function(x){ return ix[x[0]+','+x[1]]; });
    if(u.every(function(x){ return !x; })) return c.some(function(x){ return D.some(function(e){ return ix[(x[0]+e[0])+','+(x[1]+e[1])]; }); }) ? {z:1, cells:c, under:[]} : null;
    if(!u.every(Boolean) || u[0].z!==u[1].z || u[1].z!==u[2].z || (u[0].i===u[1].i && u[1].i===u[2].i)) return null; return {z:u[0].z+1, cells:c, under:u};
  }
  function anchors(h){ var m = {}; h.forEach(function(x){ m[x.q+','+x.r] = [x.q, x.r]; D.forEach(function(e){ var a = [x.q+e[0], x.r+e[1]]; m[a[0]+','+a[1]] = a; D.forEach(function(f){ var b = [a[0]+f[0], a[1]+f[1]]; m[b[0]+','+b[1]] = b; }); }); }); return Object.keys(m).map(function(k){ return m[k]; }); }
  function spots(h){ var ix = index(h), out = []; anchors(h).forEach(function(a){ for(var d=0;d<6;d++){ var s = spot(ix, a[0], a[1], d); if(s) out.push({q:a[0], r:a[1], d:d}); } }); return out; }
  function isLegal(s, m, seat){ return !s.over && !!m && m.t==='put' && !(seat>=0 && seat!==s.t) && !!s.market[m.m] && m.m<=s.stone[s.t] && m.d>=0 && m.d<6 && !!D[m.d] && !!spot(index(s.city[s.t].h), m.q, m.r, m.d); }
  function legalMoves(s, seat){ if(s.over || (seat>=0 && seat!==s.t)) return []; var sp = spots(s.city[s.t].h), out = []; for(var m=0;m<s.market.length && m<=s.stone[s.t];m++) sp.forEach(function(x){ out.push({t:'put', m:m, q:x.q, r:x.r, d:x.d}); }); return out; }
  function lay(h, tile, m){ var s = spot(index(h), m.q, m.r, m.d), k = kinds(tile), id = 1+Math.max.apply(null, h.map(function(x){ return x.i; })), keep = h.filter(function(x){ return s.under.indexOf(x)<0; }); return {h:keep.concat(s.cells.map(function(c, i){ return {q:c[0], r:c[1], k:k[i], z:s.z, i:id}; })), q:s.under.filter(function(x){ return x.k===5; }).length, z:s.z}; }
  function score(h){
    var ix = index(h), pt = [0,0,0,0,0], st = [0,0,0,0,0], seen = {};
    function nb(x){ return D.map(function(e){ return ix[(x.q+e[0])+','+(x.r+e[1])]; }); }
    h.forEach(function(x){
      if(x.k>=10){ st[x.k-10] += STARS[x.k-10]; return; } if(x.k===5) return; var n = nb(x);
      if(x.k===1 && !n.some(function(y){ return y && y.k===1; })) pt[1] += x.z; if(x.k===2 && n.some(function(y){ return !y; })) pt[2] += x.z; if(x.k===3 && n.every(Boolean)) pt[3] += x.z; if(x.k===4) pt[4] += x.z;
      if(x.k===0 && !seen[x.q+','+x.r]){ var g = 0, q = [x]; seen[x.q+','+x.r] = 1; while(q.length){ var y = q.pop(); g += y.z; nb(y).forEach(function(z){ if(z && z.k===0 && !seen[z.q+','+z.r]){ seen[z.q+','+z.r] = 1; q.push(z); } }); } pt[0] = Math.max(pt[0], g); }
    });
    return {pt:pt, st:st, tot:pt.reduce(function(a, v, i){ return a+v*st[i]; }, 0)};
  }
  function applyMove(s, m){
    var p = s.t, tile = s.market.splice(m.m, 1)[0], r = lay(s.city[p].h, tile, m); s.stone[p] += r.q-m.m; s.city[p].h = r.h; K.ev(s, 'put', {p:p, z:r.z, q:r.q}); K.log(s, K.name(s, p)+(r.z>1 ? ' builds on level '+r.z : ' widens the city')+(r.q ? ' and gains '+r.q+' stone'+(r.q>1?'s':'') : '')+'.');
    s.cnt++; if(s.cnt%s.n===0){ if(s.round>=s.rounds){ s.sum = s.city.map(function(c){ return score(c.h); }); s.total = s.sum.map(function(x, i){ return x.tot+s.stone[i]; }); K.finishBest(s, s.total, [s.stone]); return; } s.round++; s.market = s.market.concat(s.deck.splice(0, s.n)); s.t = (s.round-1)%s.n; return; }
    s.t = (p+1)%s.n;
  }
  function view(s){ var v = K.clone(s); delete v.rng; delete v.deck; return v; }
  function bot(v, p, level){
    var h = v.city[p].h, sp = spots(h), left = v.rounds-v.round, noise = level==='easy' ? 9 : level==='hard' ? .2 : 3, best = null, bs = -1e9, t0 = Date.now();
    function val(h, stone){ var s = score(h), t = 0, f = left/(v.rounds||1); s.pt.forEach(function(x, i){ t += x*(s.st[i]*(1-f*.35)+f*1.1)+s.st[i]*f*2.2; }); if(level!=='easy' && f>0){ var ix = index(h); h.forEach(function(x){ if(x.k===3){ var n = D.filter(function(e){ return ix[(x.q+e[0])+','+(x.r+e[1])]; }).length; t += n*.16*x.z*(s.st[3]*.6+.5); } if(x.k===5) t += .25; }); } return t+stone*(1+f*.5); }
    for(var m=0;m<v.market.length && m<=v.stone[p];m++) for(var i=0;i<sp.length;i++){ if(Date.now()-t0>900) break; if(level==='easy' && Math.random()<.5) continue; var x = sp[i], r = lay(h, v.market[m], x), sc = val(r.h, v.stone[p]-m+r.q)+Math.random()*noise; if(sc>bs){ bs = sc; best = {t:'put', m:m, q:x.q, r:x.r, d:x.d}; } }
    return best || legalMoves(v, p)[0];
  }
  var G = {id:'terraces', title:'Terraces', minPlayers:2, maxPlayers:4, setup:setup, turn:function(s){ return s.over ? -1 : s.t; }, legalMoves:legalMoves, isLegal:isLegal, applyMove:applyMove, winner:K.winner, view:view, bot:bot, D:D, STARS:STARS, NAMES:NAMES, kinds:kinds, spots:spots, spot:spot, index:index, lay:lay, score:score, randomGames:40};
  if(typeof module!=='undefined' && module.exports) module.exports = G; else root.Terraces = G;
})(this);
