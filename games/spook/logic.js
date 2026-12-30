/* Spook Snatch — rules in the standard game shape. Five objects, five colours. A card shows two objects:
   if one of them has its own true colour, grab that object. If not, grab the object that isn't there and whose colour isn't there either.
   State: card {a,ac,b,bc} (object numbers; colour c is the true colour of object c), phase 'show'|'done', lock[], score[], goal, round, by.
   Moves: {t:'grab', p, i}   {t:'next'} */
(function(root){
  var K = typeof module!=='undefined' && module.exports ? require('../../shared/sg-logic.js') : root.SGLogic, ROUNDS = 40;
  function answer(c){
    if(c.a===c.ac) return c.a; if(c.b===c.bc) return c.b;
    return K.range(5).filter(function(i){ return [c.a, c.ac, c.b, c.bc].indexOf(i)===-1; })[0];
  }
  function deal(s){
    var o = K.shuffle(s, K.range(5));
    if(K.rand(s)<.45) s.card = {a:o[0], ac:o[0], b:o[1], bc:o[2]};
    else s.card = {a:o[0], ac:o[2], b:o[1], bc:o[3]};
    if(K.rand(s)<.5) s.card = {a:s.card.b, ac:s.card.bc, b:s.card.a, bc:s.card.ac};
    s.phase = 'show'; s.round++; s.by = -1; s.lock = K.range(s.n).map(function(){ return false; });
  }
  function setup(n, o){ var s = K.base(n, o); s.goal = (o && o.goal) || 7; s.score = K.range(n).map(function(){ return 0; }); s.round = 0; deal(s); K.log(s, 'First to '+s.goal+'. Eyes open!'); return s; }
  function legalMoves(s, seat){
    if(s.over) return []; if(s.phase==='done') return [{t:'next'}];
    var out = []; K.range(s.n).forEach(function(p){ if((seat>=0 && p!==seat) || s.lock[p]) return; for(var i=0;i<5;i++) out.push({t:'grab', p:p, i:i}); }); return out;
  }
  function applyMove(s, m){
    if(m.t==='next'){ if(s.round>=ROUNDS) K.finishBest(s, s.score); else deal(s); return; }
    var a = answer(s.card);
    if(m.i===a){
      s.score[m.p]++; s.by = m.p; s.phase = 'done'; K.ev(s, 'yes', {p:m.p, i:m.i}); K.log(s, K.name(s, m.p)+' snatches it! ('+s.score[m.p]+')');
      if(s.score[m.p]>=s.goal) K.finish(s, [m.p], K.name(s, m.p)+' is the quickest hand in the haunted house!');
      return;
    }
    s.lock[m.p] = true; if(s.score[m.p]) s.score[m.p]--; K.ev(s, 'no', {p:m.p, i:m.i}); K.log(s, K.name(s, m.p)+' grabs the wrong thing.');
    if(s.lock.every(Boolean)){ s.phase = 'done'; K.log(s, 'Nobody got it.'); }
  }
  function bot(v, p, level){
    if(v.phase==='done') return {t:'next'}; var a = answer(v.card), miss = level==='easy' ? .2 : level==='hard' ? .03 : .09;
    return {t:'grab', p:p, i: Math.random()<miss ? (a+1+Math.floor(Math.random()*4))%5 : a};
  }
  var G = {id:'spook', title:'Spook Snatch', minPlayers:2, maxPlayers:6, setup:setup, turn:function(){ return -1; }, legalMoves:legalMoves, applyMove:applyMove, winner:K.winner, bot:bot, answer:answer};
  if(typeof module!=='undefined' && module.exports) module.exports = G; else root.Spook = G;
})(this);
