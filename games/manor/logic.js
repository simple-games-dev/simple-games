/* Manor Mystery — find out who took the painting, with what and where, in the standard game shape.
   Cards: 0–5 suspects, 6–11 tools, 12–20 rooms (a 3×3 house, room = 12 + row*3 + column).
   State: sol{s,w,r} (hidden), hands[{c}], open[] (spare cards, seen by all), at[] room per player (0–8), out[], t, ph go|ask|show|end,
          asks[{p,s,w,r,by,c}] (by = who showed a card, -1 nobody; c is seen only by p and by).
   Moves: {t:'go',r} {t:'ask',s,w} {t:'show',c} {t:'accuse',s,w,r} {t:'end'} */
(function(root){
  var K = typeof module!=='undefined' && module.exports ? require('../../shared/sg-logic.js') : root.SGLogic;
  var NAMES = ['Lady Marigold','Doctor Fern','Captain Rust','Miss Indigo','Baron Slate','Chef Paprika','Crowbar','Silk Rope','Lockpick','Magnet','Ladder','Sleeping Tea','Library','Ballroom','Greenhouse','Kitchen','Great Hall','Study','Cellar','Gallery','Tower'];
  var ICONS = ['🌼','🌿','⚓','💜','🎩','🌶️','🔩','🪢','🗝️','🧲','🪜','🫖','📚','💃','🪴','🍳','🏰','✒️','🍷','🖼️','🔭'];
  function reach(a){ var o = []; for(var b=0;b<9;b++){ var d = Math.abs((a%3)-(b%3))+Math.abs(Math.floor(a/3)-Math.floor(b/3)); if(b!==a && (d<=2 || (a===8-b && a%2===0))) o.push(b); } return o; }
  function setup(n, o){
    var s = K.base(n, o), d = K.range(21); s.sol = {s:K.int(s, 6), w:6+K.int(s, 6), r:12+K.int(s, 9)}; d = K.shuffle(s, d.filter(function(c){ return c!==s.sol.s && c!==s.sol.w && c!==s.sol.r; })); var k = Math.floor(18/n);
    s.hands = K.range(n).map(function(){ return {c:d.splice(0, k).sort(function(a, b){ return a-b; })}; }); s.open = d.sort(function(a, b){ return a-b; }); s.size = k; s.at = K.range(n).map(function(){ return 4; }); s.out = K.range(n).map(function(){ return false; }); s.asks = []; s.t = 0; s.ph = 'go'; s.by = -1;
    K.log(s, 'A painting is missing! Everyone starts in the Great Hall.'); if(s.open.length) K.log(s, 'Spare clues for all: '+s.open.map(function(c){ return NAMES[c]; }).join(', ')+'.'); return s;
  }
  function has(s, q, a){ return s.hands[q].c.filter(function(c){ return c===a.s || c===a.w || c===a.r; }); }
  function turn(s){ return s.over ? -1 : s.ph==='show' ? s.by : s.t; }
  function legalMoves(s, seat){
    if(s.over || (seat>=0 && seat!==turn(s))) return []; var out = [], i, j, k;
    if(s.ph==='go') return reach(s.at[s.t]).map(function(r){ return {t:'go', r:r}; });
    if(s.ph==='show') return has(s, s.by, s.asks[s.asks.length-1]).map(function(c){ return {t:'show', c:c}; });
    if(s.ph==='ask') for(i=0;i<6;i++) for(j=6;j<12;j++) out.push({t:'ask', s:i, w:j});
    if(s.ph==='end') out.push({t:'end'});
    for(i=0;i<6;i++) for(j=6;j<12;j++) for(k=12;k<21;k++) out.push({t:'accuse', s:i, w:j, r:k}); return out;
  }
  function next(s){ do s.t = (s.t+1)%s.n; while(s.out[s.t]); s.ph = 'go'; s.by = -1; }
  function applyMove(s, m){
    var p = s.t, nm = K.name(s, p), a;
    if(m.t==='go'){ s.at[p] = m.r; s.ph = 'ask'; K.ev(s, 'go', {p:p, r:m.r}); return; }
    if(m.t==='ask'){
      a = {p:p, s:m.s, w:m.w, r:12+s.at[p], by:-1, c:-1}; s.asks.push(a); K.log(s, nm+': “'+NAMES[a.s]+', with the '+NAMES[a.w]+', in the '+NAMES[a.r]+'?”');
      for(var i=1;i<s.n;i++){ var q = (p+i)%s.n, h = has(s, q, a); if(h.length){ a.by = q; s.by = q; if(h.length===1) show(s, h[0]); else { s.ph = 'show'; K.ev(s, 'ask', {p:p}); } return; } }
      K.log(s, 'Nobody can show a card…'); K.ev(s, 'none', {p:p}); s.ph = 'end'; return;
    }
    if(m.t==='show'){ show(s, m.c); return; }
    if(m.t==='accuse'){
      K.log(s, nm+' accuses '+NAMES[m.s]+' with the '+NAMES[m.w]+' in the '+NAMES[m.r]+'!'); if(m.s===s.sol.s && m.w===s.sol.w && m.r===s.sol.r){ K.finish(s, [p], nm+' solves the case: '+NAMES[m.s]+' with the '+NAMES[m.w]+' in the '+NAMES[m.r]+'.'); return; }
      s.out[p] = true; K.ev(s, 'wrong', {p:p}); K.log(s, 'Wrong! '+nm+' is off the case, but still shows cards.'); var left = K.range(s.n).filter(function(q){ return !s.out[q]; }); if(left.length===1){ K.finish(s, left, K.name(s, left[0])+' is the last detective on the case and wins. It was '+NAMES[s.sol.s]+' with the '+NAMES[s.sol.w]+' in the '+NAMES[s.sol.r]+'.'); return; } next(s); return;
    }
    next(s);
  }
  function show(s, c){ var a = s.asks[s.asks.length-1]; a.c = c; s.ph = 'end'; K.log(s, K.name(s, a.by)+' secretly shows '+K.name(s, a.p)+' a card.'); K.ev(s, 'show', {p:a.p, by:a.by}); }
  function view(s, seat){ var v = K.clone(s); delete v.rng; if(!s.over){ delete v.sol; v.hands = v.hands.map(function(h, i){ return i===seat ? h : {n:h.c.length}; }); v.asks.forEach(function(a){ if(a.c>=0 && (seat<0 || (a.p!==seat && a.by!==seat))) a.c = -2; }); } return v; }
  // what seat p can know. grid[card][holder] = 1 yes, 0 no, undefined open. holder n = the thief's envelope. deep: also reason about shown cards
  function notes(v, p, deep){
    var n = v.n, g = K.range(21).map(function(){ return {}; }), ch = true, c, q;
    function yes(c, q){ if(g[c][q]===1) return; g[c][q] = 1; ch = true; for(var x=0;x<=n;x++) if(x!==q) g[c][x] = 0; } function no(c, q){ if(g[c][q]===undefined){ g[c][q] = 0; ch = true; } }
    v.open.forEach(function(c){ yes(c, -1); }); if(v.hands[p] && v.hands[p].c){ v.hands[p].c.forEach(function(c){ yes(c, p); }); for(c=0;c<21;c++) no(c, p); }
    v.asks.forEach(function(a){ for(var i=1;i<n;i++){ q = (a.p+i)%n; if(q===a.by) break; if(q!==a.p) [a.s, a.w, a.r].forEach(function(c){ no(c, q); }); } if(a.c>=0) yes(a.c, a.by); });
    while(deep && ch){ ch = false;
      v.asks.forEach(function(a){ if(a.by<0) return; var o = [a.s, a.w, a.r].filter(function(c){ return g[c][a.by]!==0; }); if(o.length===1) yes(o[0], a.by); });
      for(c=0;c<21;c++){ var op = []; for(q=0;q<=n;q++) if(g[c][q]!==0) op.push(q); if(op.length===1) yes(c, op[0]); }
      [[0,6],[6,12],[12,21]].forEach(function(r){ var y = false, o = []; for(c=r[0];c<r[1];c++){ if(g[c][n]===1) y = true; if(g[c][n]!==0) o.push(c); } if(y) o.forEach(function(c){ no(c, n); }); else if(o.length===1) yes(o[0], n); });
      for(q=0;q<n;q++){ var y = 0, o = []; for(c=0;c<21;c++){ if(g[c][q]===1) y++; else if(g[c][q]===undefined) o.push(c); } if(y===v.size) o.forEach(function(c){ no(c, q); }); else if(y+o.length===v.size) o.forEach(function(c){ yes(c, q); }); }
    }
    return g;
  }
  function bot(v, p, level){
    if(v.ph==='show'){ var a = v.asks[v.asks.length-1], h = v.hands[p].c.filter(function(c){ return c===a.s||c===a.w||c===a.r; }), old = h.filter(function(c){ return v.asks.some(function(x){ return x.by===p && x.p===a.p && x.c===c; }); }); return {t:'show', c:old.length && level!=='easy' ? old[0] : K.pick(h)}; }
    var g = notes(v, p, level!=='easy'), n = v.n; if(level==='easy') g.forEach(function(x, c){ if(x[n]===undefined && [0,6,12].some(function(b, i){ return c>=b && c<[6,12,21][i] && K.range([6,6,9][i]).every(function(k){ return b+k===c || g[b+k][n]===0; }); })) x[n] = 1; });
    var open = function(a, b){ return K.range(b-a).map(function(i){ return a+i; }).filter(function(c){ return g[c][n]!==0; }); }, S = open(0, 6), W = open(6, 12), R = open(12, 21);
    if(v.ph!=='go' && S.length*W.length*R.length===1) return {t:'accuse', s:S[0], w:W[0], r:R[0]};
    if(v.ph==='end') return {t:'end'};
    var mine = v.hands[p].c;
    if(v.ph==='go'){ var rs = reach(v.at[p]), good = rs.filter(function(r){ return g[12+r][n]===undefined; }); if(R.length===1 && level==='hard'){ var safe = rs.filter(function(r){ return mine.indexOf(12+r)>=0 || g[12+r][n]===1; }); if(safe.length) return {t:'go', r:K.pick(safe)}; } if(!good.length){ good = rs.filter(function(r){ return reach(r).some(function(x){ return g[12+x][n]===undefined; }); }); } return {t:'go', r:K.pick(good.length?good:rs)}; }
    // ask about the cards fewest people have denied; when one group is solved, use an own card there so the answer says something new
    function ch(a, b, o){ if(o.length===1){ var m = mine.filter(function(c){ return c>=a && c<b; }); return level==='hard' && m.length ? K.pick(m) : o[0]; } if(level!=='hard') return K.pick(o); return o.slice().sort(function(x, y){ return den(y)-den(x) || Math.random()-.5; })[0]; }
    function den(c){ return K.range(n).filter(function(q){ return g[c][q]===0; }).length; }
    return {t:'ask', s:ch(0, 6, S), w:ch(6, 12, W)};
  }
  var G = {id:'manor', title:'Manor Mystery', minPlayers:3, maxPlayers:6, setup:setup, turn:turn, legalMoves:legalMoves, applyMove:applyMove, winner:K.winner, view:view, bot:bot, notes:notes, reach:reach, NAMES:NAMES, ICONS:ICONS};
  if(typeof module!=='undefined' && module.exports) module.exports = G; else root.Manor = G;
})(this);
