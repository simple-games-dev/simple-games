/* Don't Say It — two teams, one clue giver, four forbidden words. Standard game shape, people only.
   Seats 0,2,4 against 1,3,5. State: giver, ph ready|talk|sum, at (when the clock started, ms), secs, deck[], i (card), team[2], got, list[{w, el (Greek), r: ok|skip|buzz}], turnNo, turns.
   Moves: {t:'start',p,at} {t:'ok',p} {t:'skip',p} {t:'buzz',p} (also by the other team) {t:'time',p} {t:'next',p} — turn() is -1 so the other team can buzz. */
(function(root){
  var N = typeof module!=='undefined' && module.exports, K = N ? require('../../shared/sg-logic.js') : root.SGLogic, C = N ? require('./cards.js') : root.DontSayCards;
  function setup(n, o){ var s = K.base(n, o); s.secs = (o && o.secs) || 60; s.turns = n*((o && o.laps) || 1); if(n%2) s.turns = (n+1)*((o && o.laps) || 1); s.turnNo = 0; s.deck = K.shuffle(s, K.range(C.length)); s.i = 0; s.team = [0, 0]; s.next = [0, 0]; s.ph = 'ready'; s.at = 0; s.list = []; s.giver = 0; K.log(s, K.name(s, 0)+' gives the first clues.'); return s; }
  function legalMoves(s, seat){ var p = s.giver; if(s.over || (seat>=0 && seat!==p)) return []; if(s.ph==='ready') return [{t:'start', p:p, at:1}]; if(s.ph==='sum') return [{t:'next', p:p}]; return ['ok','skip','buzz','time'].map(function(t){ return {t:t, p:p}; }); }
  function isLegal(s, m, seat){ if(!m || s.over || (seat>=0 && m.p!==seat) || !(m.p>=0 && m.p<s.n)) return false; if(s.ph==='ready') return m.t==='start' && m.p===s.giver && m.at>0; if(s.ph==='sum') return m.t==='next' && m.p===s.giver; if(m.t==='buzz') return m.p===s.giver || m.p%2!==s.giver%2; if(m.t==='time') return true; return (m.t==='ok' || m.t==='skip') && m.p===s.giver; }
  function applyMove(s, m){
    if(m.t==='start'){ s.at = m.at; s.ph = 'talk'; s.list = []; K.ev(s, 'start', {}); return; }
    if(m.t==='next'){ if(s.turnNo+1>=s.turns){ if(s.team[0]===s.team[1]) K.finish(s, K.range(s.n), 'A tie at '+s.team[0]+' each!'); else { var w = s.team[0]>s.team[1] ? 0 : 1; K.finish(s, K.range(s.n).filter(function(p){ return p%2===w; }), 'Team '+(w ? 'Blue' : 'Red')+' wins '+s.team[w]+' to '+s.team[1-w]+'.'); } return; }
      s.turnNo++; var t = s.turnNo%2, seats = K.range(s.n).filter(function(p){ return p%2===t; }); s.next[1-t]++; s.giver = seats[s.next[t]%seats.length]; s.ph = 'ready'; K.ev(s, 'ready', {}); return; }
    var tm = s.giver%2;
    if(m.t==='time'){ s.ph = 'sum'; var g = s.list.filter(function(x){ return x.r==='ok'; }).length, b = s.list.filter(function(x){ return x.r==='buzz'; }).length; K.log(s, K.name(s, s.giver)+': '+g+' right'+(b?', '+b+' buzzed':'')+'.'); K.ev(s, 'time', {}); return; }
    s.list.push({w:C[s.deck[s.i]].w, el:C[s.deck[s.i]].el.w, r:m.t}); s.i = (s.i+1)%s.deck.length; if(m.t==='ok') s.team[tm]++; if(m.t==='buzz') s.team[tm]--; if(s.list.filter(function(x){ return x.r==='skip'; }).length>3 && m.t==='skip') s.team[tm]--; K.ev(s, m.t, {});
  }
  function view(s, seat){ var v = K.clone(s); delete v.rng; delete v.deck; if(s.ph==='talk' && seat>=0 && (seat===s.giver || seat%2!==s.giver%2)) v.card = K.clone(C[s.deck[s.i]]); return v; }
  var G = {id:'dontsay', title:"Don't Say It", minPlayers:4, maxPlayers:6, setup:setup, turn:function(){ return -1; }, legalMoves:legalMoves, isLegal:isLegal, applyMove:applyMove, winner:K.winner, view:view};
  if(N) module.exports = G; else root.DontSay = G;
})(this);
