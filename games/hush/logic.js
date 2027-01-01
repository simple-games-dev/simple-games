/* Hush — co-op rules in the standard game shape. Everyone holds cards from 1 to 100 and, without a word, plays them in rising order.
   State: level, levels, lives, stars, hands[{c}], top, phase 'ready'|'play', ready[], vote[]. Everyone may act: turn() is -1.
   Moves: {t:'ready', p}  {t:'play', p} (always your lowest card)  {t:'star', p} (when everybody asks, all throw away their lowest card) */
(function(root){
  var K = typeof module!=='undefined' && module.exports ? require('../../shared/sg-logic.js') : root.SGLogic;
  var LEVELS = {2:12, 3:10, 4:8, 5:7}, GIFT = {2:'star', 3:'life', 5:'star', 6:'life', 8:'star', 9:'life'};
  function no(n){ return K.range(n).map(function(){ return false; }); }
  function deal(s){
    var d = K.shuffle(s, K.range(100).map(function(i){ return i+1; }));
    s.hands = K.range(s.n).map(function(){ return {c:d.splice(0, s.level).sort(function(a,b){ return a-b; })}; });
    s.top = 0; s.phase = 'ready'; s.ready = no(s.n); s.vote = no(s.n); s.lost = [];
  }
  function setup(n, o){
    var s = K.base(n, o); s.levels = Math.min(LEVELS[n], (o && o.levels) || LEVELS[n]); s.level = 1; s.lives = Math.max(3, n); s.stars = 1; deal(s);
    K.log(s, 'Level 1 of '+s.levels+'. Breathe together.'); return s;
  }
  function has(s, p){ return (s.hands[p].c ? s.hands[p].c.length : s.hands[p].n)>0; }
  function legalMoves(s, seat){
    if(s.over) return []; var out = [];
    for(var p=0;p<s.n;p++){ if(seat>=0 && p!==seat) continue;
      if(s.phase==='ready'){ if(!s.ready[p]) out.push({t:'ready', p:p}); continue; }
      if(!has(s, p)) continue; out.push({t:'play', p:p}); if(s.stars>0 && !s.vote[p]) out.push({t:'star', p:p}); }
    return out;
  }
  function check(s){
    if(s.lives<=0){ K.finish(s, [], 'Out of lives on level '+s.level+'. So close… breathe, and try again.'); return; }
    if(K.range(s.n).some(function(p){ return has(s, p); })) return;
    if(s.level>=s.levels){ K.finish(s, K.range(s.n), 'All '+s.levels+' levels in perfect silence. One mind!'); return; }
    var g = GIFT[s.level]; if(g==='star') s.stars++; if(g==='life') s.lives++;
    K.log(s, 'Level '+s.level+' done!'+(g ? ' You earn a '+g+'.' : ''), true); s.level++; K.ev(s, 'level', {level:s.level, gift:g||''}); deal(s);
  }
  function applyMove(s, m){
    if(m.t==='ready'){ s.ready[m.p] = true; if(s.ready.every(Boolean)){ s.phase = 'play'; K.ev(s, 'go'); } return; }
    if(m.t==='star'){
      s.vote[m.p] = true;
      if(!K.range(s.n).every(function(p){ return s.vote[p] || !has(s, p); })) return;
      s.stars--; s.vote = no(s.n); var gone = [];
      s.hands.forEach(function(h){ if(h.c.length) gone.push(h.c.shift()); });
      K.log(s, 'Star! Thrown away: '+gone.sort(function(a,b){ return a-b; }).join(', ')+'.'); K.ev(s, 'star'); check(s); return;
    }
    var c = s.hands[m.p].c.shift(), lost = []; s.top = c; s.by = m.p; s.vote = no(s.n);
    s.hands.forEach(function(h, p){ while(h.c.length && h.c[0]<c) lost.push({p:p, v:h.c.shift()}); });
    s.lost = lost;
    if(lost.length){ s.lives--; K.ev(s, 'oops', {p:m.p, v:c}); K.log(s, K.name(s, m.p)+' played '+c+', but '+lost.map(function(x){ return K.name(s, x.p)+' had '+x.v; }).join(', ')+'. A life is lost.'); }
    else K.ev(s, 'play', {p:m.p, v:c});
    check(s);
  }
  function view(s, seat){ var v = K.clone(s); delete v.rng; if(!s.over) v.hands = s.hands.map(function(h, p){ return p===seat ? {c:h.c.slice()} : {n:h.c.length}; }); return v; }
  function bot(v, p){ return v.phase==='ready' ? {t:'ready', p:p} : v.vote.some(Boolean) && !v.vote[p] && v.stars>0 ? {t:'star', p:p} : {t:'play', p:p}; }
  var G = {id:'hush', title:'Hush', minPlayers:2, maxPlayers:5, setup:setup, turn:function(){ return -1; }, legalMoves:legalMoves, applyMove:applyMove, winner:K.winner, view:view, bot:bot, LEVELS:LEVELS};
  if(typeof module!=='undefined' && module.exports) module.exports = G; else root.Hush = G;
})(this);
