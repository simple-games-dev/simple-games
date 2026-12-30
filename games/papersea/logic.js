/* Paper Sea — rules in the standard game shape. Collect folded-paper sea creatures; stop the round when you dare.
   Card = {k:kind, c:colour 0–7}. Kinds: crab boat fish swim shark (pairs), shell octo peng sail (sets), light shoal ice capt (multipliers), mer (mermaid).
   State: deck[], piles[{c:[cards]}×2], hands[{c}], down[{c}] (played pairs), draw[2 cards]|null, step 'draw'|'keep'|'put'|'main'|'crab', dare (seat or -1), final (turns left), score[], goal, round, t.
   Moves: {t:'deck'} {t:'pile',i} {t:'keep',i} {t:'put',i} {t:'pair',a,b} {t:'crab',i,j} {t:'end'} {t:'stop'} {t:'dare'} */
(function(root){
  var K = typeof module!=='undefined' && module.exports ? require('../../shared/sg-logic.js') : root.SGLogic;
  var CNT = {crab:9, boat:8, fish:7, swim:5, shark:5, shell:6, octo:5, peng:3, sail:2, light:1, shoal:1, ice:1, capt:1, mer:4}, GOAL = {2:40, 3:35, 4:30};
  var SET = {shell:[0,0,2,4,6,8,10], octo:[0,0,3,6,9,12], peng:[0,1,3,5], sail:[0,0,5]};
  function deal(s){
    var d = [], c = 0; Object.keys(CNT).forEach(function(k){ for(var i=0;i<CNT[k];i++) d.push({k:k, c:k==='mer' ? 8 : c++%8}); });
    K.shuffle(s, d); s.piles = [{c:[d.pop()]},{c:[d.pop()]}]; s.deck = d; s.hands = K.range(s.n).map(function(){ return {c:[]}; }); s.down = K.range(s.n).map(function(){ return {c:[]}; });
    s.draw = null; s.step = 'draw'; s.dare = -1; s.final = 0;
  }
  function setup(n, o){ var s = K.base(n, o); s.goal = (o && o.goal) || GOAL[n]; s.score = K.range(n).map(function(){ return 0; }); s.round = 1; s.t = 0; deal(s); K.log(s, 'First to '+s.goal+'. '+K.name(s,0)+' draws first.'); return s; }
  function num(a, k){ return a.filter(function(x){ return x.k===k; }).length; }
  function colours(a){ var m = [0,0,0,0,0,0,0,0]; a.forEach(function(x){ if(x.c<8) m[x.c]++; }); return m.sort(function(x,y){ return y-x; }); }
  function points(hand, down){
    var a = hand.concat(down), t = 0, m = num(a, 'mer'), col = colours(a), i;
    ['crab','boat','fish'].forEach(function(k){ t += Math.floor(num(hand,k)/2); }); t += Math.min(num(hand,'swim'), num(hand,'shark')) + down.length/2;
    Object.keys(SET).forEach(function(k){ t += SET[k][Math.min(SET[k].length-1, num(a,k))]; });
    t += num(a,'light')*num(a,'boat') + num(a,'shoal')*num(a,'fish') + 2*num(a,'ice')*num(a,'peng') + 3*num(a,'capt')*num(a,'sail');
    for(i=0;i<m;i++) t += col[i]||0; return t;
  }
  function bonus(a){ return colours(a)[0]; }
  function isPair(x, y){ return (x.k===y.k && (x.k==='crab'||x.k==='boat'||x.k==='fish')) || (x.k==='swim' && y.k==='shark') || (x.k==='shark' && y.k==='swim'); }
  function top(s, i){ var c = s.piles[i].c; return c[c.length-1]; }
  function legalMoves(s, seat){
    if(s.over || (seat>=0 && seat!==s.t)) return []; var out = [], h = s.hands[s.t].c, i, j;
    if(s.step==='draw'){ if(s.deck.length>1 || s.left>1) out.push({t:'deck'}); for(i=0;i<2;i++) if(s.piles[i].c.length) out.push({t:'pile', i:i}); if(!out.length) out.push({t:'end'}); }
    if(s.step==='keep') out = [{t:'keep', i:0}, {t:'keep', i:1}];
    if(s.step==='put') for(i=0;i<2;i++) if(!s.piles[i].c.length || s.piles[1-i].c.length) out.push({t:'put', i:i});
    if(s.step==='crab') for(i=0;i<2;i++) for(j=0;j<s.piles[i].c.length;j++) out.push({t:'crab', i:i, j:j});
    if(s.step==='main'){
      for(i=0;i<h.length;i++) for(j=i+1;j<h.length;j++) if(isPair(h[i], h[j])) out.push({t:'pair', a:i, b:j});
      out.push({t:'end'}); if(s.dare<0 && points(h, s.down[s.t].c)>=7){ out.push({t:'stop'}); out.push({t:'dare'}); }
    }
    return out;
  }
  function mermaids(s){ var p = s.t; if(num(s.hands[p].c, 'mer')===4){ K.ev(s, 'mermaids', {p:p}); K.finish(s, [p], K.name(s, p)+' gathers all four mermaids and wins on the spot!'); return true; } }
  function endRound(s, how){
    var all = s.hands.map(function(h, p){ return h.c.concat(s.down[p].c); }), pt = s.hands.map(function(h, p){ return points(h.c, s.down[p].c); }), got = pt.slice(), why = '';
    if(how==='empty'){ got = got.map(function(){ return 0; }); why = 'The deck ran dry: nobody scores.'; }
    if(how==='dare'){
      var d = s.dare, ok = pt.every(function(x, p){ return p===d || x<=pt[d]; });
      got = pt.map(function(x, p){ return ok ? (p===d ? x+bonus(all[p]) : bonus(all[p])) : (p===d ? bonus(all[p]) : x); });
      why = K.name(s, d)+(ok ? ' won the dare!' : ' lost the dare.');
    }
    got.forEach(function(g, p){ s.score[p] += g; }); s.sum = {got:got, pt:pt, why:why, round:s.round, hands:all.map(function(c){ return {c:c}; })};
    K.log(s, 'Round '+s.round+'. '+why+' '+got.map(function(g, p){ return K.name(s, p)+' +'+g; }).join(', ')+'.', true); K.ev(s, 'round');
    if(Math.max.apply(null, s.score)>=s.goal || s.round>=25){ K.finishBest(s, s.score, [got]); return; }
    s.round++; var nx = (s.t+1)%s.n; deal(s); s.t = nx;
  }
  function next(s){ if(s.final>0){ s.final--; if(!s.final){ endRound(s, 'dare'); return; } } if(s.deck.length<2 && s.dare<0){ endRound(s, 'empty'); return; } s.t = (s.t+1)%s.n; s.step = 'draw'; }
  function applyMove(s, m){
    var p = s.t, h = s.hands[p].c, who = K.name(s, p), x;
    if(m.t==='deck'){ s.draw = [s.deck.pop(), s.deck.pop()]; s.step = 'keep'; return; }
    if(m.t==='pile'){ x = s.piles[m.i].c.pop(); h.push(x); s.step = 'main'; K.ev(s, 'pile', {p:p, c:x}); K.log(s, who+' takes from the discard pile.'); mermaids(s); return; }
    if(m.t==='keep'){ h.push(s.draw[m.i]); s.hold = s.draw[1-m.i]; s.draw = null; s.step = 'put'; return; }
    if(m.t==='put'){ s.piles[m.i].c.push(s.hold); s.hold = null; s.step = 'main'; K.ev(s, 'put', {p:p, i:m.i}); mermaids(s); return; }
    if(m.t==='pair'){
      var a = h[m.a], b = h[m.b], k = a.k==='swim'||a.k==='shark' ? 'steal' : a.k; s.hands[p].c = h.filter(function(_, i){ return i!==m.a && i!==m.b; }); s.down[p].c.push(a, b); K.ev(s, 'pair', {p:p, k:k, a:a, b:b});
      if(k==='fish'){ if(s.deck.length){ s.hands[p].c.push(s.deck.pop()); K.log(s, who+' plays two fish and draws a card.'); mermaids(s); } }
      if(k==='boat'){ K.log(s, who+' plays two boats and goes again.'); s.step = s.deck.length>1 || s.piles[0].c.length || s.piles[1].c.length ? 'draw' : 'main'; }
      if(k==='crab'){ K.log(s, who+' plays two crabs and digs through a pile.'); if(s.piles[0].c.length || s.piles[1].c.length) s.step = 'crab'; }
      if(k==='steal'){ var v = K.range(s.n).filter(function(q){ return q!==p && q!==s.dare && s.hands[q].c.length; }); if(v.length){ v.sort(function(x,y){ return s.hands[y].c.length-s.hands[x].c.length; }); var q = v[0], c = s.hands[q].c.splice(K.int(s, s.hands[q].c.length), 1)[0]; s.hands[p].c.push(c); K.log(s, who+' plays swimmer and shark and steals a card from '+K.name(s, q)+'.'); mermaids(s); } }
      return;
    }
    if(m.t==='crab'){ s.hands[p].c.push(s.piles[m.i].c.splice(m.j, 1)[0]); s.step = 'main'; mermaids(s); return; }
    if(m.t==='stop'){ K.log(s, who+' says STOP.'); K.ev(s, 'stop', {p:p}); endRound(s, 'stop'); return; }
    if(m.t==='dare'){ s.dare = p; s.final = s.n; K.log(s, who+' dares: everyone gets one last turn!'); K.ev(s, 'dare', {p:p}); next(s); return; }
    next(s);
  }
  function view(s, seat){
    var v = K.clone(s); delete v.rng; v.left = s.deck.length; v.deck = []; if(s.over) return v;
    v.hands = s.hands.map(function(h, p){ return p===seat || p===s.dare ? h : {n:h.c.length}; }).map(K.clone);
    if(seat!==s.t){ v.draw = s.draw ? [] : null; v.hold = null; if(s.step!=='crab') v.piles = v.piles; } return v;
  }
  function pot(hand, down){ var a = hand.concat(down), t = points(hand, down);          // points now + a little for cards that may still pair up
    ['crab','boat','fish'].forEach(function(k){ if(num(hand,k)%2) t += .45; }); if(num(hand,'swim')!==num(hand,'shark')) t += .4; t += .9*(num(a,'shell')===1)+1.2*(num(a,'octo')===1)+.5*num(a,'peng')+.9*(num(a,'sail')===1)+num(a,'light')*1.4+num(a,'shoal')*1.2+num(a,'ice')*1.2+num(a,'capt')*1.2+num(a,'mer')*1.6+colours(a)[0]*.12; return t; }
  function bot(v, me, level){
    var h = v.hands[me].c, dn = v.down[me].c, noise = level==='easy' ? 2.5 : level==='hard' ? .05 : .6, r = Math.random, base = pot(h, dn), gain = function(c){ return pot(h.concat([c]), dn)-base+r()*noise; };
    if(v.step==='draw'){ var o = [{m:{t:'deck'}, s:1.35+r()*noise*.4}]; if(v.left<2) o = []; [0,1].forEach(function(i){ if(v.piles[i].c.length) o.push({m:{t:'pile', i:i}, s:gain(top(v, i))}); }); if(!o.length) return {t:'end'}; o.sort(function(a,b){ return b.s-a.s; }); return o[0].m; }
    if(v.step==='keep') return {t:'keep', i: gain(v.draw[0])>=gain(v.draw[1]) ? 0 : 1};
    if(v.step==='put'){ var L = legalMoves(v, me); if(L.length<2 || !v.piles[0].c.length || !v.piles[1].c.length) return L[0]; return {t:'put', i: gain(top(v,0))<gain(top(v,1)) ? 0 : 1}; }      // bury the card we like less
    if(v.step==='crab'){ var b = null, bs = -9; legalMoves(v, me).forEach(function(m){ var g = gain(v.piles[m.i].c[m.j]); if(g>bs){ bs = g; b = m; } }); return b; }
    var pairs = legalMoves(v, me).filter(function(m){ return m.t==='pair'; }); if(pairs.length && v.left>2) return pairs[0];
    var p = points(h, dn); if(v.dare<0 && p>=7){
      var foe = Math.max.apply(null, K.range(v.n).filter(function(q){ return q!==me; }).map(function(q){ return (v.hands[q].n||0)*.85+v.down[q].c.length/2; }));
      if(v.score[me]+p>=v.goal) return {t:'stop'};
      if(level!=='easy' && p>=foe+4 && bonus(h.concat(dn))>=3) return {t:'dare'};
      if(p>=foe-1 || v.left<14 || r()<.3) return {t:'stop'};
    }
    return {t:'end'};
  }
  var G = {id:'papersea', title:'Paper Sea', minPlayers:2, maxPlayers:4, setup:setup, turn:function(s){ return s.over ? -1 : s.t; }, legalMoves:legalMoves, applyMove:applyMove, winner:K.winner, view:view, bot:bot, points:points, bonus:bonus, isPair:isPair, num:num, randomPlies:20000};
  if(typeof module!=='undefined' && module.exports) module.exports = G; else root.PaperSea = G;
})(this);
