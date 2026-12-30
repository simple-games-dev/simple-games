/* Night Bites — rules in the standard game shape. Pick one dish from your hand, pass the rest to the left, repeat. Three rounds.
   State: hands[{c:[kind]}], plate[{c:[kind | 'kN*' for a skewer dipped in chili]}], ices[], score[], sel[{i,j}|null], round, hand size.
   Move: {t:'pick', p, i, j}   j = second card when you own tongs (else -1). Everyone picks at once: turn() is -1. */
(function(root){
  var K = typeof module!=='undefined' && module.exports ? require('../../shared/sg-logic.js') : root.SGLogic;
  // kind: [copies]
  var DECK = {fry:14, ramen:14, bun:14, n1:6, n2:12, n3:8, k1:5, k2:10, k3:5, ice:10, chili:6, tongs:4}, SIZE = {2:10, 3:9, 4:8, 5:7};
  function deal(s){ s.hands = K.range(s.n).map(function(){ return {c:s.deck.splice(0, SIZE[s.n])}; }); s.plate = K.range(s.n).map(function(){ return {c:[]}; }); s.sel = K.range(s.n).map(function(){ return null; }); s.last = null; }
  function setup(n, o){
    var s = K.base(n, o), d = []; Object.keys(DECK).forEach(function(k){ for(var i=0;i<DECK[k];i++) d.push(k); });
    s.deck = K.shuffle(s, d); s.score = K.range(n).map(function(){ return 0; }); s.ices = s.score.slice(); s.round = 1; deal(s);
    K.log(s, 'Round 1. Pick your first bite.'); return s;
  }
  function hasTongs(s, p){ return s.plate[p].c.indexOf('tongs')!==-1; }
  function legalMoves(s, seat){
    var out = []; if(s.over) return out;
    for(var p=0;p<s.n;p++){ if((seat>=0 && p!==seat) || s.sel[p] || !s.hands[p].c) continue;
      var h = s.hands[p].c; h.forEach(function(_, i){ out.push({t:'pick', p:p, i:i, j:-1}); if(hasTongs(s, p)) h.forEach(function(_, j){ if(j!==i) out.push({t:'pick', p:p, i:i, j:j}); }); }); }
    return out;
  }
  var KV = {k1:1, k2:2, k3:3};
  function put(pl, k){ var w = pl.indexOf('chili'); if(KV[k] && w!==-1){ pl.splice(w, 1); pl.push(k+'*'); } else pl.push(k); }
  function count(pl, f){ return pl.filter(function(x){ return x===f; }).length; }
  function noodles(pl){ return count(pl,'n1') + 2*count(pl,'n2') + 3*count(pl,'n3'); }
  function parts(pl){      // points without the noodle contest
    var b = Math.min(5, count(pl,'bun')), sk = 0; pl.forEach(function(x){ var v = KV[x.slice(0,2)]; if(v) sk += v*(x[2]==='*' ? 3 : 1); });
    return {fry:5*Math.floor(count(pl,'fry')/2), ramen:10*Math.floor(count(pl,'ramen')/3), bun:[0,1,3,6,10,15][b], skewer:sk};
  }
  function solo(pl){ var a = parts(pl); return a.fry+a.ramen+a.bun+a.skewer; }
  function contest(v, first, second){
    var r = v.map(function(){ return 0; }), hi = Math.max.apply(null, v); if(hi<=0) return r;
    var w = K.range(v.length).filter(function(i){ return v[i]===hi; }); w.forEach(function(i){ r[i] = Math.floor(first/w.length); });
    if(w.length===1 && second){ var lo = Math.max.apply(null, v.filter(function(x){ return x<hi; }).concat([0])); if(lo>0){ var q = K.range(v.length).filter(function(i){ return v[i]===lo; }); q.forEach(function(i){ r[i] = Math.floor(second/q.length); }); } }
    return r;
  }
  function endRound(s){
    var nd = contest(s.plate.map(function(p){ return noodles(p.c); }), 6, 3), got = s.plate.map(function(p, i){ return solo(p.c)+nd[i]; });
    got.forEach(function(g, i){ s.score[i] += g; s.ices[i] += count(s.plate[i].c, 'ice'); });
    s.sum = {round:s.round, got:got, noodles:nd, plates:K.clone(s.plate)};
    K.log(s, 'Round '+s.round+': '+got.map(function(g, i){ return K.name(s, i)+' +'+g; }).join(', ')+'.', true); K.ev(s, 'round', {round:s.round});
    if(s.round<3){ s.round++; deal(s); return; }
    var ice = contest(s.ices, 6, 0); if(s.n>2){ var lo = Math.min.apply(null, s.ices), hi = Math.max.apply(null, s.ices); if(lo<hi){ var w = K.range(s.n).filter(function(i){ return s.ices[i]===lo; }); w.forEach(function(i){ ice[i] -= Math.floor(6/w.length); }); } }
    ice.forEach(function(v, i){ s.score[i] += v; }); s.iceBonus = ice; K.log(s, 'Ice cream: '+ice.map(function(v, i){ return K.name(s, i)+' '+(v>0?'+':'')+v; }).join(', ')+'.');
    K.finishBest(s, s.score, [s.ices]);
  }
  function applyMove(s, m){
    s.sel[m.p] = {i:m.i, j:m.j}; if(s.sel.some(function(x){ return !x; })) return;
    var last = [];
    s.sel.forEach(function(x, p){ var h = s.hands[p].c, a = h[x.i], b = x.j>=0 ? h[x.j] : null, pl = s.plate[p].c;
      put(pl, a); if(b){ put(pl, b); pl.splice(pl.indexOf('tongs'), 1); }
      s.hands[p].c = h.filter(function(_, i){ return i!==x.i && i!==x.j; }); if(b) s.hands[p].c.push('tongs'); last.push({a:a, b:b||''}); });
    s.last = last; s.sel = s.sel.map(function(){ return null; }); K.ev(s, 'reveal');
    if(!s.hands[0].c.length){ endRound(s); return; }
    var first = s.hands[0]; s.hands = s.hands.slice(1).concat([first]);      // hand of the player on the left comes to you
  }
  function view(s, seat){ var v = K.clone(s); delete v.rng; delete v.deck; v.hands = s.hands.map(function(h, p){ return p===seat ? h : {n:h.c.length}; }).map(K.clone); v.sel = s.sel.map(function(x, p){ return x && p!==seat ? {hid:1} : x; }); return v; }
  var W = [1.57,.19,2.68,2.83,3.02,.51,.89,5.75,1.26,2.9,.27,.91];      // found by self-play
  function worth(v, p, k, pl, w){
    w = w || W; var left = v.hands[p].c.length, n = v.n, q = pl.slice(), base = solo(q); put(q, k); var g = solo(q)-base;
    if(k==='fry') return g || (left>n ? w[0] : left>2 ? w[1] : 0);
    if(k==='ramen'){ var r = count(pl,'ramen')%3; return g ? 10 : r===1 ? (left>3 ? w[2] : .3) : (left>2*n ? w[3] : left>5 ? w[4] : 0); }
    if(k==='bun') return g + (left>3 ? w[5] : 0);
    if(KV[k]) return g*w[6];
    if(k==='chili') return left>2 ? w[7] : 0; if(k==='tongs') return left>4 ? w[8] : 0;
    if(k==='ice'){ var mine = v.ices[p]+count(pl,'ice'); return w[9] + (v.round===3 && mine<=Math.min.apply(null, v.ices) ? 2 : 0); }
    var o = K.range(n).map(function(i){ return noodles(v.plate[i].c); }), me = o[p]+(+k[1]), mx = Math.max.apply(null, o.filter(function(_, i){ return i!==p; })); return (+k[1])*w[10] + (me>=mx ? w[11] : 0);
  }
  function bot(v, p, level, _, w){
    if(level==='easy' && Math.random()<.4) return K.pick(legalMoves(v, p));
    var h = v.hands[p].c, pl = v.plate[p].c, noise = level==='easy' ? 4 : level==='hard' ? .1 : 2.2;
    var sc = h.map(function(k){ return worth(v, p, k, pl, w)+Math.random()*noise; }), i = sc.indexOf(Math.max.apply(null, sc)), j = -1;
    if(hasTongs(v, p) && h.length>1){ var q = pl.slice(); put(q, h[i]); var b = -1; h.forEach(function(k, x){ if(x===i) return; var w = worth(v, p, k, q, w); if(w>b){ b = w; j = x; } }); if(b<2.6) j = -1; }
    return {t:'pick', p:p, i:i, j:j};
  }
  var G = {id:'nightbites', title:'Night Bites', minPlayers:2, maxPlayers:5, setup:setup, turn:function(){ return -1; }, legalMoves:legalMoves, applyMove:applyMove, winner:K.winner, view:view, bot:bot, W:W, solo:solo, noodles:noodles, hasTongs:hasTongs};
  if(typeof module!=='undefined' && module.exports) module.exports = G; else root.NightBites = G;
})(this);
