/* Threefold — rules in the standard game shape. 36 cards, three of each number 1–12. On your turn turn cards over one at a time:
   the lowest or highest card of any hand, or a card in the middle. Keep going while they match. Three alike = a set.
   Three sets win, and so does the set of sevens on its own.
   State: hands[{c}], center[{v}] (v 0 = taken), shown[{w,p,i,v}], last (cards of the turn before), sets[{v}], t, known (public knowledge).
   Moves: {t:'lo', p}  {t:'hi', p}  {t:'mid', i} */
(function(root){
  var K = typeof module!=='undefined' && module.exports ? require('../../shared/sg-logic.js') : root.SGLogic;
  var HAND = {2:10, 3:9, 4:7, 5:6, 6:5};
  function setup(n, o){
    var s = K.base(n, o), d = K.shuffle(s, K.range(36).map(function(i){ return i%12+1; }));
    s.hands = K.range(n).map(function(){ return {c:d.splice(0, HAND[n]).sort(function(a,b){ return a-b; })}; });
    s.center = d.map(function(v){ return {v:v}; }); s.shown = []; s.last = null; s.sets = K.range(n).map(function(){ return {v:[]}; }); s.t = 0;
    s.seen = {mid:s.center.map(function(){ return 0; }), hand:K.range(n).map(function(){ return {v:[]}; })};      // everything ever turned over that is still in play
    K.log(s, K.name(s, 0)+' turns the first card.'); return s;
  }
  function cnt(s, p, w){ return s.shown.filter(function(x){ return x.p===p && x.w===w; }).length; }
  function len(h){ return h.c ? h.c.length : h.n; }
  function legalMoves(s, seat){
    if(s.over || (seat>=0 && seat!==s.t)) return []; var out = [];
    s.hands.forEach(function(h, p){ if(len(h) > cnt(s,p,'lo')+cnt(s,p,'hi')){ out.push({t:'lo', p:p}); out.push({t:'hi', p:p}); } });
    s.center.forEach(function(c, i){ if(c.v!==0 && !s.shown.some(function(x){ return x.w==='mid' && x.i===i; })) out.push({t:'mid', i:i}); });
    return out;
  }
  function applyMove(s, m){
    var v, x, p = s.t;
    if(m.t==='mid'){ v = s.center[m.i].v; x = {w:'mid', p:-1, i:m.i, v:v}; s.seen.mid[m.i] = v; }
    else { var h = s.hands[m.p].c, k = cnt(s, m.p, m.t); v = m.t==='lo' ? h[k] : h[h.length-1-k]; x = {w:m.t, p:m.p, i:k, v:v};
      var sh = s.seen.hand[m.p].v, now = s.shown.filter(function(y){ return y.p===m.p && y.v===v; }).length; if(sh.filter(function(y){ return y===v; }).length<=now) sh.push(v); }
    s.shown.push(x); s.last = null;
    if(s.shown[0].v!==v){
      K.ev(s, 'miss', {p:p, v:v}); K.log(s, K.name(s, p)+' turned '+s.shown.map(function(y){ return y.v; }).join(', ')+'. No luck.');
      s.last = s.shown; s.shown = []; s.t = (p+1)%s.n; return;
    }
    if(s.shown.length<3){ K.ev(s, 'match', {p:p, v:v}); return; }
    s.shown.forEach(function(y){ if(y.w==='mid'){ s.center[y.i].v = 0; s.seen.mid[y.i] = 0; } else { var a = s.hands[y.p].c, b = s.seen.hand[y.p].v; a.splice(a.indexOf(v), 1); if(b.indexOf(v)!==-1) b.splice(b.indexOf(v), 1); } });
    s.sets[p].v.push(v); s.shown = []; K.ev(s, 'set', {p:p, v:v}); K.log(s, K.name(s, p)+' completes the '+v+'s!');
    if(v===7){ K.finish(s, [p], K.name(s, p)+' found the three sevens and wins at once!'); return; }
    if(s.sets[p].v.length>=3){ K.finish(s, [p], K.name(s, p)+' has three sets and wins.'); return; }
    s.t = (p+1)%s.n;
  }
  function view(s, seat){
    var v = K.clone(s); delete v.rng; if(s.over) return v;
    v.hands = s.hands.map(function(h, p){ return p===seat ? {c:h.c.slice()} : {n:h.c.length}; });
    v.center = s.center.map(function(c, i){ return {v: c.v===0 ? 0 : s.shown.some(function(x){ return x.w==='mid' && x.i===i; }) ? c.v : -1}; });
    return v;
  }
  // plans with what is certain: own cards, and cards it has seen turned over (the easier levels forget some)
  function bot(v, me, level){
    var forget = level==='easy' ? .6 : level==='hard' ? 0 : .25, legal = legalMoves(v, me), target = v.shown.length ? v.shown[0].v : 0, h = v.hands[me].c;
    var rnd = Math.random, sure = {};
    function add(val, m, mine){ if(!mine && rnd()<forget) return; (sure[val] = sure[val]||[]).push(m); }
    legal.forEach(function(m){
      if(m.t==='mid'){ if(v.seen.mid[m.i]) add(v.seen.mid[m.i], m); return; }
      if(m.p===me){ var k = cnt(v, me, m.t); add(m.t==='lo' ? h[k] : h[h.length-1-k], m, true); return; }
      var kn = v.seen.hand[m.p].v.slice(); v.shown.forEach(function(x){ if(x.p===m.p && kn.indexOf(x.v)!==-1) kn.splice(kn.indexOf(x.v), 1); });
      if(kn.length) add(m.t==='lo' ? Math.min.apply(null, kn) : Math.max.apply(null, kn), m);
    });
    // own low chain 1,1 or 2,2: count how many of one number can be reached from the ends of the own hand
    function own(val){ var n = 0, i; for(i=0;i<h.length && h[i]===val;i++) n++; if(!n) for(i=h.length-1;i>=0 && h[i]===val;i--) n++; return n; }
    if(target){
      if(sure[target]) return sure[target][0];
      var guess = legal.filter(function(m){ return m.t==='mid' ? !v.seen.mid[m.i] : m.p!==me && (m.t==='lo' ? target<=5 : target>=8) && !v.seen.hand[m.p].v.some(function(x){ return m.t==='lo' ? x<target : x>target; }); });
      return K.pick(guess.length ? guess : legal);
    }
    var best = null, bs = -1;
    Object.keys(sure).forEach(function(k){ var val = +k, others = sure[k].filter(function(m){ return m.p!==me; }).length, sc = others + own(val) + (val===7 ? .5 : 0) + rnd()*.4; if(sc>bs){ bs = sc; best = sure[k]; } });
    if(best && (bs>=1.6 || rnd()<.5)) return best[best.length-1];
    var unknown = legal.filter(function(m){ return m.t==='mid' && !v.seen.mid[m.i]; });
    return unknown.length ? K.pick(unknown) : best ? best[0] : K.pick(legal);
  }
  var G = {id:'threefold', title:'Threefold', minPlayers:2, maxPlayers:6, setup:setup, turn:function(s){ return s.over ? -1 : s.t; }, legalMoves:legalMoves, applyMove:applyMove, winner:K.winner, view:view, bot:bot, cnt:cnt, randomPlies:200000, randomGames:20};
  if(typeof module!=='undefined' && module.exports) module.exports = G; else root.Threefold = G;
})(this);
