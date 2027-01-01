/* Gem Merchants — the rules, in the standard game shape (see "The standard game shape" in README.md).
   Pure: no DOM, no Firebase, no clock. Works in the browser (window.MerchantsRules) and in Node.

   The page (index.html) still runs its own copy of these rules for play; this file mirrors them exactly and
   uses the same state layout, so code written against it (the learned computer player in net.js, the
   training tools in tools/merchants-nn/) works on the page's live state too.

   State (plain JSON, same fields the page keeps):
     numPlayers, phase 'playing'|'gameover', bank {w,u,g,r,k,y}, decks {d1,d2,d3} (card ids, top = last),
     market {m1,m2,m3} (4 card ids each, -1 = empty), nobles [noble index], hands [{tok, cards, res, nobles}],
     turnIndex, finalRound, pending null | {kind:'discard', seat} | {kind:'noble', seat, options:[n]}, winners []
   Moves:
     {t:'take', gems:['w','u','g']}     3 different (or as many colours as the bank has), or 2 of one colour
     {t:'buy', lvl, idx}                buy from the market        {t:'buy', res:id}  buy one of your reserved cards
     {t:'reserve', lvl, idx}            reserve from the market    {t:'reserve', lvl, idx:-1}  the top of a deck, blind
     {t:'pass'}                         {t:'discard', c}  return one gem while over 10      {t:'noble', n}  pick a visitor

   Known quirk (the page has it too): if the bank runs dry while every player holds 3 reserved cards they can't
   afford, the only move left is to pass, forever. Sensible players never get there, but random play
   (tools/check-rules.js) occasionally does and reports "game did not end".
*/
(function(root){
  var GEMS = ['w','u','g','r','k'];                 // diamond, sapphire, emerald, ruby, onyx (+ y = gold)
  var WIN_POINTS = 15, MAX_TOKENS = 10, MAX_RESERVED = 3;
  // level, bonus colour, prestige, cost k,u,g,r,w — the same 90 cards as index.html
  var CARD_CSV = '1,k,0,0,1,1,1,1|1,k,0,0,2,1,1,1|1,k,0,0,2,0,1,2|1,k,0,1,0,1,3,0|1,k,0,0,0,2,1,0|1,k,0,0,0,2,0,2|1,k,0,0,0,3,0,0|1,k,1,0,4,0,0,0|' +
    '1,u,0,1,0,1,1,1|1,u,0,1,0,1,2,1|1,u,0,0,0,2,2,1|1,u,0,0,1,3,1,0|1,u,0,2,0,0,0,1|1,u,0,2,0,2,0,0|1,u,0,3,0,0,0,0|1,u,1,0,0,0,4,0|' +
    '1,w,0,1,1,1,1,0|1,w,0,1,1,2,1,0|1,w,0,1,2,2,0,0|1,w,0,1,1,0,0,3|1,w,0,1,0,0,2,0|1,w,0,2,2,0,0,0|1,w,0,0,3,0,0,0|1,w,1,0,0,4,0,0|' +
    '1,g,0,1,1,0,1,1|1,g,0,2,1,0,1,1|1,g,0,2,1,0,2,0|1,g,0,0,3,1,0,1|1,g,0,0,1,0,0,2|1,g,0,0,2,0,2,0|1,g,0,0,0,0,3,0|1,g,1,4,0,0,0,0|' +
    '1,r,0,1,1,1,0,1|1,r,0,1,1,1,0,2|1,r,0,2,0,1,0,2|1,r,0,3,0,0,1,1|1,r,0,0,2,1,0,0|1,r,0,0,0,0,2,2|1,r,0,0,0,0,0,3|1,r,1,0,0,0,0,4|' +
    '2,k,1,0,2,2,0,3|2,k,1,2,0,3,0,3|2,k,2,0,1,4,2,0|2,k,2,0,0,5,3,0|2,k,2,0,0,0,0,5|2,k,3,6,0,0,0,0|' +
    '2,u,1,0,2,2,3,0|2,u,1,3,2,3,0,0|2,u,2,0,3,0,0,5|2,u,2,4,0,0,1,2|2,u,2,0,5,0,0,0|2,u,3,0,6,0,0,0|' +
    '2,w,1,2,0,3,2,0|2,w,1,0,3,0,3,2|2,w,2,2,0,1,4,0|2,w,2,3,0,0,5,0|2,w,2,0,0,0,5,0|2,w,3,0,0,0,0,6|' +
    '2,g,1,0,0,2,3,3|2,g,1,2,3,0,0,2|2,g,2,1,2,0,0,4|2,g,2,0,5,3,0,0|2,g,2,0,0,5,0,0|2,g,3,0,0,6,0,0|' +
    '2,r,1,3,0,0,2,2|2,r,1,3,3,0,2,0|2,r,2,0,4,2,0,1|2,r,2,5,0,0,0,3|2,r,2,5,0,0,0,0|2,r,3,0,0,0,6,0|' +
    '3,k,3,0,3,5,3,3|3,k,4,0,0,0,7,0|3,k,4,3,0,3,6,0|3,k,5,3,0,0,7,0|3,u,3,5,0,3,3,3|3,u,4,0,0,0,0,7|3,u,4,3,3,0,0,6|3,u,5,0,3,0,0,7|' +
    '3,w,3,3,3,3,5,0|3,w,4,7,0,0,0,0|3,w,4,6,0,0,3,3|3,w,5,7,0,0,0,3|3,g,3,3,3,0,3,5|3,g,4,0,7,0,0,0|3,g,4,0,6,3,0,3|3,g,5,0,7,3,0,0|' +
    '3,r,3,3,5,3,0,3|3,r,4,0,0,7,0,0|3,r,4,0,3,6,3,0|3,r,5,0,0,7,3,0';
  var CARDS = CARD_CSV.split('|').map(function(ln, i){
    var p = ln.split(','), v = p.slice(3).map(Number);
    return {id:i, lvl:+p[0], bonus:p[1], pv:+p[2], cost:{k:v[0], u:v[1], g:v[2], r:v[3], w:v[4]}};
  });
  var NOBLES = [
    {g:4,r:4},{u:4,g:4},{w:4,u:4},{w:4,k:4},{r:4,k:4},
    {u:3,g:3,r:3},{w:3,g:3,r:3},{w:3,u:3,k:3},{g:3,r:3,k:3},{w:3,u:3,g:3}
  ];

  function shuffle(a, rnd){
    for(var i=a.length-1; i>0; i--){ var j = Math.floor(rnd()*(i+1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function bonusesOf(h){
    var b = {w:0,u:0,g:0,r:0,k:0};
    for(var i=0; i<h.cards.length; i++) b[CARDS[h.cards[i]].bonus]++;
    return b;
  }
  function pointsOf(h){
    var p = 3*h.nobles.length;
    for(var i=0; i<h.cards.length; i++) p += CARDS[h.cards[i]].pv;
    return p;
  }
  function tokTotal(t){ return t.w+t.u+t.g+t.r+t.k+t.y; }
  // how to pay for a card: {pay:{w..k}, gold} or null when it can't be afforded
  function payment(h, card, b){
    b = b || bonusesOf(h);
    var pay = {w:0,u:0,g:0,r:0,k:0}, gold = 0;
    for(var i=0; i<5; i++){
      var c = GEMS[i], need = Math.max(0, card.cost[c]-b[c]), use = Math.min(need, h.tok[c]);
      pay[c] = use; gold += need-use;
    }
    return gold > h.tok.y ? null : {pay:pay, gold:gold};
  }
  function nobleQualifies(h, n, b){
    b = b || bonusesOf(h);
    for(var i=0; i<5; i++) if(b[GEMS[i]] < (NOBLES[n][GEMS[i]]||0)) return false;
    return true;
  }
  function tokensPerColour(n){ return n===2 ? 4 : n===3 ? 5 : 7; }

  function setup(n, opts){
    var rnd = (opts && opts.rnd) || Math.random, per = tokensPerColour(n);
    var s = {numPlayers:n, phase:'playing', bank:{w:per,u:per,g:per,r:per,k:per,y:5}, decks:{}, market:{},
             nobles:[], hands:[], turnIndex:0, finalRound:false, pending:null, winners:[]};
    for(var i=0; i<n; i++) s.hands.push({tok:{w:0,u:0,g:0,r:0,k:0,y:0}, cards:[], res:[], nobles:[]});
    var dk = {1:[], 2:[], 3:[]};
    CARDS.forEach(function(c){ dk[c.lvl].push(c.id); });
    for(var l=1; l<=3; l++){
      s.decks['d'+l] = shuffle(dk[l], rnd);
      s.market['m'+l] = [];
      for(var j=0; j<4; j++) s.market['m'+l].push(s.decks['d'+l].pop());
    }
    s.nobles = shuffle(NOBLES.map(function(_, i){ return i; }), rnd).slice(0, n+1);
    return s;
  }

  function turn(s){ return s.phase==='playing' ? s.turnIndex : -1; }

  function legalMoves(s, seat){
    if(s.phase!=='playing' || seat!==s.turnIndex) return [];
    var h = s.hands[seat], out = [], c, i;
    if(s.pending){
      if(s.pending.kind==='discard') GEMS.concat(['y']).forEach(function(c){ if(h.tok[c]>0) out.push({t:'discard', c:c}); });
      else s.pending.options.forEach(function(n){ out.push({t:'noble', n:n}); });
      return out;
    }
    var avail = GEMS.filter(function(c){ return s.bank[c]>0; }), k = Math.min(3, avail.length);
    var rec = function(start, cur){
      if(cur.length===k){ out.push({t:'take', gems:cur.slice()}); return; }
      for(var i=start; i<avail.length; i++){ cur.push(avail[i]); rec(i+1, cur); cur.pop(); }
    };
    if(k>0) rec(0, []);
    for(i=0; i<5; i++){ c = GEMS[i]; if(s.bank[c]>=4) out.push({t:'take', gems:[c, c]}); }
    var b = bonusesOf(h);
    for(var l=1; l<=3; l++) for(i=0; i<4; i++){
      var id = s.market['m'+l][i];
      if(id>=0 && payment(h, CARDS[id], b)) out.push({t:'buy', lvl:l, idx:i});
    }
    h.res.forEach(function(id){ if(payment(h, CARDS[id], b)) out.push({t:'buy', res:id}); });
    if(h.res.length<MAX_RESERVED) for(l=1; l<=3; l++){
      for(i=0; i<4; i++) if(s.market['m'+l][i]>=0) out.push({t:'reserve', lvl:l, idx:i});
      if(s.decks['d'+l].length) out.push({t:'reserve', lvl:l, idx:-1});
    }
    out.push({t:'pass'});
    return out;
  }

  function endTurn(s){
    s.pending = null;
    if(!s.finalRound && pointsOf(s.hands[s.turnIndex]) >= WIN_POINTS) s.finalRound = true;
    s.turnIndex = (s.turnIndex+1) % s.numPlayers;
    if(s.finalRound && s.turnIndex===0) finish(s);
  }
  function finish(s){
    var pts = s.hands.map(pointsOf), best = Math.max.apply(null, pts);
    var c = s.hands.map(function(h, i){ return {i:i, p:pts[i], n:h.cards.length}; }).filter(function(x){ return x.p===best; });
    var fewest = Math.min.apply(null, c.map(function(x){ return x.n; }));
    s.winners = c.filter(function(x){ return x.n===fewest; }).map(function(x){ return x.i; });
    s.phase = 'gameover'; s.pending = null;
  }
  function resolveNobles(s, seat){
    var h = s.hands[seat], b = bonusesOf(h);
    var opts = s.nobles.filter(function(n){ return nobleQualifies(h, n, b); });
    if(opts.length===0) return endTurn(s);
    if(opts.length===1){ takeNoble(s, seat, opts[0]); return endTurn(s); }
    s.pending = {kind:'noble', seat:seat, options:opts};
  }
  function takeNoble(s, seat, n){
    s.nobles = s.nobles.filter(function(x){ return x!==n; });
    s.hands[seat].nobles.push(n);
  }
  function afterAction(s, seat){
    if(tokTotal(s.hands[seat].tok) > MAX_TOKENS){ s.pending = {kind:'discard', seat:seat}; return; }
    resolveNobles(s, seat);
  }

  function applyMove(s, m, seat){
    if(seat===undefined) seat = s.turnIndex;
    var h = s.hands[seat], id;
    if(m.t==='discard'){
      h.tok[m.c]--; s.bank[m.c]++;
      if(tokTotal(h.tok) <= MAX_TOKENS){ s.pending = null; resolveNobles(s, seat); }
    } else if(m.t==='noble'){
      takeNoble(s, seat, m.n); endTurn(s);
    } else if(m.t==='take'){
      m.gems.forEach(function(c){ s.bank[c]--; h.tok[c]++; });
      afterAction(s, seat);
    } else if(m.t==='reserve'){
      if(m.idx<0) id = s.decks['d'+m.lvl].pop();
      else { id = s.market['m'+m.lvl][m.idx]; refill(s, m.lvl, m.idx); }
      h.res.push(id);
      if(s.bank.y>0){ s.bank.y--; h.tok.y++; }
      afterAction(s, seat);
    } else if(m.t==='buy'){
      id = m.res!==undefined ? m.res : s.market['m'+m.lvl][m.idx];
      var p = payment(h, CARDS[id]);
      if(!p) return "You can't afford that card.";
      GEMS.forEach(function(c){ h.tok[c] -= p.pay[c]; s.bank[c] += p.pay[c]; });
      h.tok.y -= p.gold; s.bank.y += p.gold;
      if(m.res!==undefined) h.res = h.res.filter(function(x){ return x!==id; });
      else refill(s, m.lvl, m.idx);
      h.cards.push(id);
      afterAction(s, seat);
    } else if(m.t==='pass'){
      endTurn(s);
    } else return 'Unknown move.';
  }
  function refill(s, lvl, idx){
    var deck = s.decks['d'+lvl];
    s.market['m'+lvl][idx] = deck.length ? deck.pop() : -1;
  }

  function winner(s){
    if(s.phase!=='gameover') return null;
    var w = s.winners;
    return {seats:w.slice(), text: w.length>1 ? 'Shared victory: players ' + w.map(function(i){ return i+1; }).join(' & ')
      : 'Player ' + (w[0]+1) + ' wins with ' + pointsOf(s.hands[w[0]]) + ' prestige!'};
  }

  var MerchantsRules = {
    id:'merchants', title:'Gem Merchants', minPlayers:2, maxPlayers:4,
    setup:setup, turn:turn, legalMoves:legalMoves, applyMove:applyMove, winner:winner,
    GEMS:GEMS, CARDS:CARDS, NOBLES:NOBLES, WIN_POINTS:WIN_POINTS, MAX_TOKENS:MAX_TOKENS, MAX_RESERVED:MAX_RESERVED,
    bonusesOf:bonusesOf, pointsOf:pointsOf, tokTotal:tokTotal, payment:payment, nobleQualifies:nobleQualifies
  };
  if(typeof module!=='undefined' && module.exports) module.exports = MerchantsRules; else root.MerchantsRules = MerchantsRules;
})(typeof window!=='undefined' ? window : this);
