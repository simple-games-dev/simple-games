/* Caravan Duel — two-player trading rules in the standard game shape. Best of three rounds.
   Goods 0 diamonds, 1 gold, 2 silver, 3 silk, 4 spice, 5 leather; 6 = camel.
   State: market[5], deck[], hands[{c}], herd[], tok[{v:[…]}] (goods tokens, best first), bon[{v}] (bonus for 3, 4, 5+), money[], bonus[], sold[], seals[], round, t.
   Moves: {t:'take', i}  {t:'camels'}  {t:'swap', m:[market indexes], h:[goods from hand], c:camels}  {t:'sell', g, n} */
(function(root){
  var K = typeof module!=='undefined' && module.exports ? require('../../shared/sg-logic.js') : root.SGLogic;
  var QTY = [6,6,6,8,8,10,11], TOK = [[7,7,5,5,5],[6,6,5,5,5],[5,5,5,5,5],[5,3,3,2,2,1,1],[5,3,3,2,2,1,1],[4,3,2,1,1,1,1,1,1]], BON = [[3,3,2,2,2,1,1],[6,6,5,5,4,4],[10,10,9,8,8]], NAMES = ['diamonds','gold','silver','silk','spice','leather','camels'];
  function sortH(a){ return a.sort(function(x,y){ return x-y; }); }
  function deal(s){
    var d = []; QTY.forEach(function(q, g){ for(var i=0;i<q-(g===6?3:0);i++) d.push(g); }); K.shuffle(s, d);
    s.market = [6,6,6,d.pop(),d.pop()]; s.hands = [{c:[]},{c:[]}]; s.herd = [0,0];
    for(var i=0;i<10;i++){ var g = d.pop(); if(g===6) s.herd[i%2]++; else s.hands[i%2].c.push(g); }
    s.hands.forEach(function(h){ sortH(h.c); }); s.deck = d; s.tok = TOK.map(function(v){ return {v:v.slice()}; }); s.bon = BON.map(function(v){ return {v:K.shuffle(s, v.slice())}; });
    s.money = [0,0]; s.bonus = [0,0]; s.nb = [0,0]; s.sold = [0,0];
  }
  function setup(n, o){ var s = K.base(n, o); s.seals = [0,0]; s.need = (o && o.need) || 2; s.round = 1; s.t = 0; deal(s); K.log(s, 'Round 1. '+K.name(s, 0)+' opens the market.'); return s; }
  function cnt(a, g){ return a.filter(function(x){ return x===g; }).length; }
  function minSell(g){ return g<3 ? 2 : 1; }
  function isLegal(s, m, seat){
    if(s.over || !m || (seat>=0 && seat!==s.t)) return false; var p = s.t, h = s.hands[p].c;
    if(m.t==='take') return s.market[m.i]!==undefined && s.market[m.i]!==6 && h.length<7;
    if(m.t==='camels') return s.market.indexOf(6)!==-1;
    if(m.t==='sell') return m.g>=0 && m.g<6 && m.n===(m.n|0) && m.n>=minSell(m.g) && m.n<=cnt(h, m.g);
    if(m.t!=='swap' || !Array.isArray(m.m) || !Array.isArray(m.h) || m.m.length<2 || m.c!==(m.c|0) || m.c<0) return false;
    if(m.m.length!==m.h.length+m.c || m.c>s.herd[p] || h.length+m.c>7) return false;
    if(!m.m.every(function(i, k){ return s.market[i]!==undefined && s.market[i]!==6 && m.m.indexOf(i)===k; })) return false;
    var want = m.m.map(function(i){ return s.market[i]; });
    return m.h.every(function(g){ return cnt(m.h, g)<=cnt(h, g) && want.indexOf(g)===-1; });       // giving and taking the same good is pointless and not allowed
  }
  function legalMoves(s, seat){
    if(s.over || (seat>=0 && seat!==s.t)) return []; var out = [], h = s.hands[s.t].c, i, g, n;
    for(i=0;i<5;i++) if(s.market[i]!==undefined) out.push({t:'take', i:i}); out.push({t:'camels'});
    for(g=0;g<6;g++) for(n=minSell(g);n<=cnt(h, g);n++) out.push({t:'sell', g:g, n:n});
    var ix = K.range(5).filter(function(i){ return s.market[i]!==undefined && s.market[i]!==6; });
    for(var b=1;b<(1<<ix.length);b++){
      var m = ix.filter(function(_, k){ return b>>k&1; }), k = m.length; if(k<2) continue; var want = m.map(function(i){ return s.market[i]; });
      for(var c=Math.min(k, s.herd[s.t]);c>=0;c--){ var need = k-c, free = h.filter(function(g){ return want.indexOf(g)===-1; }).sort(function(x,y){ return cnt(h,x)-cnt(h,y) || y-x; }); if(free.length>=need) out.push({t:'swap', m:m, h:free.slice(0, need), c:c}); }
    }
    return out.filter(function(m){ return isLegal(s, m, seat); });
  }
  function refill(s){ while(s.market.length<5 && s.deck.length) s.market.push(s.deck.pop()); }
  function endRound(s){
    var bonusCamel = s.herd[0]===s.herd[1] ? -1 : s.herd[0]>s.herd[1] ? 0 : 1, tot = [0,1].map(function(p){ return s.money[p]+s.bonus[p]+(p===bonusCamel?5:0); });
    var w = K.best(tot, [s.nb, s.sold])[0]; s.seals[w]++; s.sum = {tot:tot, camel:bonusCamel, w:w, round:s.round};
    K.log(s, 'Round '+s.round+': '+K.name(s,0)+' '+tot[0]+', '+K.name(s,1)+' '+tot[1]+'. '+K.name(s, w)+' earns a seal.', true); K.ev(s, 'round', {w:w});
    if(s.seals[w]>=s.need){ K.finish(s, [w], K.name(s, w)+' becomes the royal trader ('+s.seals[w]+' seal'+(s.seals[w]>1?'s':'')+').'); return; }
    s.round++; deal(s); s.t = 1-w;
  }
  function applyMove(s, m){
    var p = s.t, h = s.hands[p].c, who = K.name(s, p);
    if(m.t==='take'){ var g = s.market.splice(m.i, 1)[0]; h.push(g); K.log(s, who+' takes '+NAMES[g]+'.'); K.ev(s, 'take', {p:p, g:[g]}); }
    if(m.t==='camels'){ var k = cnt(s.market, 6); s.herd[p] += k; s.market = s.market.filter(function(x){ return x!==6; }); K.log(s, who+' leads away '+k+' camel'+(k>1?'s':'')+'.'); K.ev(s, 'take', {p:p, g:[6]}); }
    if(m.t==='swap'){
      var got = m.m.map(function(i){ return s.market[i]; }), give = m.h.slice(); for(var i=0;i<m.c;i++) give.push(6);
      m.m.forEach(function(i, k){ s.market[i] = give[k]; }); m.h.forEach(function(g){ h.splice(h.indexOf(g), 1); }); s.herd[p] -= m.c; got.forEach(function(g){ h.push(g); });
      K.log(s, who+' swaps for '+got.map(function(g){ return NAMES[g]; }).join(', ')+'.'); K.ev(s, 'take', {p:p, g:got});
    }
    if(m.t==='sell'){
      for(var j=0;j<m.n;j++) h.splice(h.indexOf(m.g), 1); var t = s.tok[m.g].v.splice(0, m.n), v = t.reduce(function(a,b){ return a+b; }, 0), b = 0; s.money[p] += v; s.sold[p] += t.length;
      if(m.n>=3){ var bp = s.bon[Math.min(5, m.n)-3].v; if(bp.length){ b = bp.pop(); s.bonus[p] += b; s.nb[p]++; } }
      K.log(s, who+' sells '+m.n+' '+NAMES[m.g]+' for '+v+(b?' plus a secret bonus':'')+'.'); K.ev(s, 'sell', {p:p, g:m.g, n:m.n, v:v});
    }
    sortH(h); refill(s);
    if(s.market.length<5 || s.tok.filter(function(t){ return !t.v.length; }).length>=3){ endRound(s); return; }
    s.t = 1-p;
  }
  function view(s, seat){ var v = K.clone(s); delete v.rng; v.left = s.deck.length; delete v.deck; v.bon = s.bon.map(function(b){ return {n:b.v.length}; });
    if(!s.over){ v.hands = s.hands.map(function(h, p){ return p===seat ? {c:h.c.slice()} : {n:h.c.length}; }); v.bonus = s.bonus.map(function(b, p){ return p===seat ? b : -1; }); } return v; }
  // value of a hand: what it could sell for soon, with a premium for collections
  function handVal(v, h){
    var t = 0; for(var g=0;g<6;g++){ var n = cnt(h, g); if(!n) continue; var tk = v.tok[g].v; for(var i=0;i<n;i++) t += (tk[i]||0)*(n>=minSell(g) ? .82 : .6); t += [0,0,.7,2,4.2,7][Math.min(5,n)]; } return t;
  }
  function bot(v, me, level){
    var h = v.hands[me].c, noise = level==='easy' ? 5 : level==='hard' ? .2 : 1.5, best = null, bs = -1e9, base = handVal(v, h);
    legalMoves(v, me).forEach(function(m){
      var sc = 0, h2 = h.slice(), left = v.market.slice();
      if(m.t==='sell'){ for(var j=0;j<m.n;j++) h2.splice(h2.indexOf(m.g), 1); var a = v.tok[m.g].v.slice(0, m.n).reduce(function(x,y){ return x+y; }, 0); var w = {tok:v.tok.map(function(t, g){ return {v:g===m.g ? t.v.slice(m.n) : t.v}; })};
        sc = a + [0,0,0,2,5,9][Math.min(5,m.n)] + handVal(w, h2) - base + (h.length>=6 ? 1.5 : 0) + (m.g<3 ? 1 : 0); if(m.n===1) sc -= 1.3; if(v.left<8) sc += 2; }
      if(m.t==='take'){ h2.push(v.market[m.i]); left.splice(m.i, 1); sc = handVal(v, h2)-base + .3; }
      if(m.t==='camels'){ var k = cnt(v.market, 6); sc = .7*k + (v.herd[me]<3 ? .8 : -.3) - k*.75; left = left.filter(function(x){ return x!==6; }); }
      if(m.t==='swap'){ m.m.forEach(function(i){ h2.push(v.market[i]); }); m.h.forEach(function(g){ h2.splice(h2.indexOf(g), 1); }); sc = handVal(v, h2)-base - m.c*.8; m.m.forEach(function(i, k){ left[i] = k<m.h.length ? m.h[k] : 6; }); if(h2.length>6) sc -= .6; }
      if(level==='hard') for(var g=0;g<3;g++){ var c = cnt(left, g); if(c>1) sc -= c*.8; }        // don't leave a pile of treasure for the rival
      sc += Math.random()*noise; if(sc>bs){ bs = sc; best = m; }
    });
    return best;
  }
  var G = {id:'caravan', title:'Caravan Duel', minPlayers:2, maxPlayers:2, setup:setup, turn:function(s){ return s.over ? -1 : s.t; }, legalMoves:legalMoves, isLegal:isLegal, applyMove:applyMove, winner:K.winner, view:view, bot:bot, minSell:minSell, NAMES:NAMES, cnt:cnt};
  if(typeof module!=='undefined' && module.exports) module.exports = G; else root.Caravan = G;
})(this);
