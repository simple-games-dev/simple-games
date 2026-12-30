/* Twin Spotter — rules in the standard game shape. Any two of the 57 cards share exactly one picture; be the first to
   tap the one your card shares with the card in the middle. Everyone plays at once (turn() is -1).
   State: deck[card numbers], top (index in deck), mine[card number per player], got[]. Move: {t:'hit', p, s:symbol} */
(function(root){
  var K = typeof module!=='undefined' && module.exports ? require('../../shared/sg-logic.js') : root.SGLogic, CARDS = [];
  (function(){                                  // projective plane of order 7
    var i, j, k, c = [0,1,2,3,4,5,6,7]; CARDS.push(c);
    for(j=0;j<7;j++){ c = [0]; for(k=0;k<7;k++) c.push(8+7*j+k); CARDS.push(c); }
    for(i=0;i<7;i++) for(j=0;j<7;j++){ c = [i+1]; for(k=0;k<7;k++) c.push(8+7*k+(i*k+j)%7); CARDS.push(c); }
  })();
  function common(a, b){ return CARDS[a].filter(function(x){ return CARDS[b].indexOf(x)!==-1; })[0]; }
  function setup(n, o){
    var s = K.base(n, o), d = K.shuffle(s, K.range(57)), len = Math.min(57-n, (o && o.len) || 20);
    s.mine = d.slice(0, n); s.deck = d.slice(n, n+len); s.top = 0; s.got = K.range(n).map(function(){ return 0; });
    K.log(s, len+' cards in the middle. Go!'); return s;
  }
  function legalMoves(s, seat){ if(s.over) return []; return K.range(s.n).filter(function(p){ return !(seat>=0) || p===seat; }).map(function(p){ return {t:'hit', p:p, s:common(s.mine[p], s.deck[s.top])}; }); }
  function applyMove(s, m){
    s.got[m.p]++; K.ev(s, 'hit', {p:m.p, s:m.s, from:s.deck[s.top]}); K.log(s, K.name(s, m.p)+' spots it! ('+s.got[m.p]+')');
    s.mine[m.p] = s.deck[s.top]; s.top++;
    if(s.top>=s.deck.length) K.finishBest(s, s.got, null, ' cards');
  }
  var G = {id:'twins', title:'Twin Spotter', minPlayers:2, maxPlayers:6, setup:setup, turn:function(){ return -1; }, legalMoves:legalMoves, applyMove:applyMove, winner:K.winner,
    bot:function(v, p){ return legalMoves(v, p)[0]; }, CARDS:CARDS, common:common};
  if(typeof module!=='undefined' && module.exports) module.exports = G; else root.Twins = G;
})(this);
