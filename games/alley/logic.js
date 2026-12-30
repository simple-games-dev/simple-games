/* Back Alley — a two-player card duel in the standard game shape. Cards go into one row; once per round you must grab the last five.
   Card {k:'gang', v:5–8} (as many copies as its number), {k:'pact', v:+2…+4}, {k:'rat', v:-1…-4}, {k:'key', v:1–3}.
   Four rounds of five cards each. Holding all three keys to the city wins at once. Majority in gang N scores N.
   State: row[], hands[{c}], took[{c}], used[bool] (grabbed this round), deck[], round, t. Moves: {t:'play', i}  {t:'grab'} */
(function(root){
  var K = typeof module!=='undefined' && module.exports ? require('../../shared/sg-logic.js') : root.SGLogic;
  function deck(){ var d = []; [5,6,7,8].forEach(function(v){ for(var i=0;i<v;i++) d.push({k:'gang', v:v}); }); [2,2,2,3,3,3,4,4].forEach(function(v){ d.push({k:'pact', v:v}); }); [1,2,2,2,3,3,3,4].forEach(function(v){ d.push({k:'rat', v:-v}); }); [1,2,3].forEach(function(v){ d.push({k:'key', v:v}); }); return d; }
  function deal(s){ s.hands = [{c:s.deck.splice(0,5)},{c:s.deck.splice(0,5)}]; s.used = [false,false]; s.row.push.apply(s.row, s.deck.splice(0, 1)); }
  function setup(n, o){ var s = K.base(n, o); s.deck = K.shuffle(s, deck()); s.row = []; s.took = [{c:[]},{c:[]}]; s.round = 1; s.t = 0; deal(s); K.log(s, 'Round 1. '+K.name(s,0)+' steps into the alley.'); return s; }
  function legalMoves(s, seat){ if(s.over || (seat>=0 && seat!==s.t)) return []; var h = s.hands[s.t], out = K.range(h.c ? h.c.length : 0).map(function(i){ return {t:'play', i:i}; }); if(!s.used[s.t] && s.row.length) out.push({t:'grab'}); return out; }
  function num(c, v){ return c.filter(function(x){ return x.k==='gang' && x.v===v; }).length; }
  function parts(s){ return [0,1].map(function(p){ var a = s.took[p].c, b = s.took[1-p].c, g = 0, x = 0; [5,6,7,8].forEach(function(v){ if(num(a,v)>num(b,v)) g += v; }); a.forEach(function(c){ if(c.k==='pact' || c.k==='rat') x += c.v; }); return {gang:g, extra:x, tot:g+x}; }); }
  function applyMove(s, m){
    var p = s.t, who = K.name(s, p);
    if(m.t==='play'){ var c = s.hands[p].c.splice(m.i, 1)[0]; s.row.push(c); K.ev(s, 'play', {p:p, c:c}); }
    else { var g = s.row.splice(Math.max(0, s.row.length-5)); s.took[p].c = s.took[p].c.concat(g); s.used[p] = true; K.ev(s, 'grab', {p:p, c:g}); K.log(s, who+' grabs '+g.length+' card'+(g.length===1?'':'s')+'.');
      if(s.took[p].c.filter(function(x){ return x.k==='key'; }).length===3){ K.finish(s, [p], who+' holds all three keys: the city is theirs!'); return; } }
    s.t = 1-p; if(!legalMoves(s, s.t).length) s.t = p;
    if(legalMoves(s, s.t).length) return;
    if(s.round<4){ s.round++; s.first = s.round%2 ? 0 : 1; deal(s); s.t = s.first; K.log(s, 'Round '+s.round+'.'); K.ev(s, 'round', {round:s.round}); return; }
    var a = parts(s); K.finishBest(s, a.map(function(x){ return x.tot; }), [a.map(function(x){ return x.gang; })]);
  }
  function view(s, seat){ var v = K.clone(s); delete v.rng; delete v.deck; if(!s.over) v.hands = s.hands.map(function(h, p){ return p===seat ? {c:h.c.slice()} : {n:h.c.length}; }); return v; }
  // how good a position is for player p: likely gang majorities, pacts, rats and keys
  function judge(a, b, end){
    var t = 0; [5,6,7,8].forEach(function(g){ var x = num(a,g), y = num(b,g), need = Math.floor(g/2)+1; t += g*(end ? (x>y)-(y>x) : x>=need ? 1 : y>=need ? -1 : Math.tanh((x-y)*.75)*.9); });
    function rest(c){ var k = 0, s = 0; c.forEach(function(x){ if(x.k==='key') k++; else if(x.k!=='gang') s += x.v; }); return s + (k===3 ? 200 : k===2 && !end ? 4 : k===1 && !end ? .8 : 0); }
    return t + rest(a)-rest(b);
  }
  // Tries every move in many imagined games: the rival's hand is dealt from the cards nobody has seen yet.
  function bot(v, me, level){
    var L = legalMoves(v, me), foe = 1-me, sims = level==='easy' ? 6 : level==='hard' ? 260 : 40; if(L.length<2) return L[0]; if(level==='easy' && Math.random()<.25) return K.pick(L);
    var seen = {}, key = function(c){ return c.k+c.v; }; v.row.concat(v.took[0].c, v.took[1].c, v.hands[me].c).forEach(function(c){ seen[key(c)] = (seen[key(c)]||0)+1; });
    var pool = deck().filter(function(c){ if(seen[key(c)]){ seen[key(c)]--; return false; } return true; }), sc = L.map(function(){ return 0; });
    for(var i=0;i<sims;i++){
      for(var q=pool.length-1;q>0;q--){ var r = Math.floor(Math.random()*(q+1)), t = pool[q]; pool[q] = pool[r]; pool[r] = t; }
      L.forEach(function(m, mi){
        var h = [], row = v.row.slice(), took = [v.took[0].c, v.took[1].c], used = v.used.slice(), t = me, mv = m, guard = 0; h[me] = v.hands[me].c.slice(); h[foe] = pool.slice(0, v.hands[foe].n);
        while(mv && guard++<20){
          if(mv.t==='play') row.push(h[t].splice(mv.i, 1)[0]); else { took[t] = took[t].concat(row.splice(Math.max(0, row.length-5))); used[t] = true; }
          t = 1-t; if(!h[t].length && (used[t] || !row.length)) t = 1-t; mv = null; var canG = !used[t] && row.length>0, n = h[t].length; if(!n && !canG) break;
          if(canG){ var g = row.slice(Math.max(0, row.length-5)), now = judge(took[t], took[1-t]), gain = judge(took[t].concat(g), took[1-t])-now, deny = used[1-t] ? 0 : judge(took[1-t].concat(g), took[t])+now; if(!n || gain+.6*deny > 5+Math.random()*5) mv = {t:'grab'}; }
          if(!mv) mv = {t:'play', i:Math.floor(Math.random()*n)};
        }
        sc[mi] += judge(took[me], took[foe], v.round===4);
      });
    }
    return L[sc.indexOf(Math.max.apply(null, sc))];
  }
  var G = {id:'alley', title:'Back Alley', minPlayers:2, maxPlayers:2, setup:setup, turn:function(s){ return s.over ? -1 : s.t; }, legalMoves:legalMoves, applyMove:applyMove, winner:K.winner, view:view, bot:bot, parts:parts, num:num};
  if(typeof module!=='undefined' && module.exports) module.exports = G; else root.Alley = G;
})(this);
