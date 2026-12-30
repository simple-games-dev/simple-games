/* Wildlands — shape a landscape and invite animals, in the standard game shape. 23 hexes per player, stacks written bottom to top:
   W water, Y field, G rock (up to GGG), B trunk, L leaves (L, BL, BBL), R roof (R, then on one B, G or R: BR, GR, RR).
   State: land[{c:[23 stacks]}], cube[{c:23 chars}] ('1' = an animal lives here), market[5]{s:'WGB'}, bag, hold (tokens left to place), took (card taken this turn),
          row[5] (animal cards), cards[{v:[{id,n:placed}]}] , done[{v:[…]}], deck[], t, last (final round).
   Moves: {t:'spot',i} {t:'put',k,c} {t:'drop',k} (only if it fits nowhere) {t:'card',i} {t:'cube',j,c} {t:'end'} */
(function(root){
  var K = typeof module!=='undefined' && module.exports ? require('../../shared/sg-logic.js') : root.SGLogic;
  var CELLS = [], AT = {}, D = [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]], NB;
  [5,4,5,4,5].forEach(function(n, q){ for(var i=0;i<n;i++){ var r = i-Math.floor(q/2); AT[q+','+r] = CELLS.length; CELLS.push([q, r]); } });
  NB = CELLS.map(function(c){ return D.map(function(d){ var i = AT[(c[0]+d[0])+','+(c[1]+d[1])]; return i===undefined ? -1 : i; }); });
  // animal: [name, icon, home stack, [[direction, stack], …] around it, points for 1, 2, 3… animals]. 'R' = any roof of height 2
  var A = [['Otter','🦦','W',[[0,'BL'],[1,'W']],[4,9,16]],['Frog','🐸','W',[[0,'L'],[3,'L']],[4,10,17]],['Fish','🐟','W',[[0,'W'],[3,'G']],[3,6,10,15]],['Flamingo','🦩','W',[[0,'Y'],[1,'Y']],[4,10,16]],['Duck','🦆','W',[[0,'R']],[2,4,8,13]],
    ['Bear','🐻','GG',[[0,'L'],[1,'L']],[5,11]],['Eagle','🦅','GGG',[[0,'W']],[5,11]],['Goat','🐐','GG',[[0,'Y'],[3,'Y']],[5,12]],['Lizard','🦎','G',[[0,'Y']],[2,5,9,14]],['Bat','🦇','GG',[[0,'BL']],[3,7,12]],
    ['Rabbit','🐇','Y',[[0,'L'],[1,'R']],[5,10,17]],['Bee','🐝','Y',[[0,'L']],[2,5,9,14]],['Horse','🐎','Y',[[0,'Y'],[3,'Y']],[4,9,16]],['Ladybird','🐞','Y',[[0,'BL'],[1,'Y']],[4,9,15]],['Mouse','🐁','Y',[[0,'R']],[2,5,9,14]],
    ['Squirrel','🐿️','BBL',[[0,'G']],[4,10,16]],['Monkey','🐒','BBL',[[0,'W']],[4,10,16]],['Owl','🦉','BL',[[0,'G'],[3,'G']],[4,10,17]],['Parrot','🦜','BL',[[0,'BL'],[1,'W']],[5,12]],['Koala','🐨','BBL',[[0,'L']],[4,9,15]],['Fox','🦊','L',[[0,'G'],[1,'Y']],[4,9,16]],['Deer','🦌','BL',[[0,'Y'],[1,'Y']],[5,11,18]],
    ['Cat','🐈','R',[[0,'R']],[3,7,12]],['Hedgehog','🦔','L',[[0,'R']],[2,5,9,14]],['Swallow','🐦','R',[[0,'W'],[3,'BL']],[5,12]],['Penguin','🐧','G',[[0,'W'],[1,'W']],[4,9,16]]];
  function kind(st){ return st.length===2 && st[1]==='R' ? 'R' : st==='R' ? 'r' : st; }
  function fits(st, k){ if(!st) return true; var t = st[st.length-1]; if(k==='G') return t==='G' && st.length<3; if(k==='B') return st==='B'; if(k==='L') return t==='B'; if(k==='R') return st.length===1 && (t==='B' || t==='G' || t==='R'); return false; }
  function homes(land, cube, id){ var a = A[id], out = []; for(var i=0;i<23;i++){ if(cube[i]==='1' || kind(land[i])!==a[2]) continue; for(var r=0;r<6;r++) if(a[3].every(function(x){ var j = NB[i][(x[0]+r)%6]; return j>=0 && kind(land[j])===x[1]; })){ out.push(i); break; } } return out; }
  function fill(s){ while(s.market.length<5 && s.bag.length>=3){ s.market.push({s:s.bag.slice(0,3)}); s.bag = s.bag.slice(3); } while(s.row.length<5 && s.deck.length) s.row.push(s.deck.pop()); }
  function setup(n, o){
    var s = K.base(n, o), b = []; [['W',23],['G',23],['B',21],['L',19],['Y',19],['R',15]].forEach(function(x){ for(var i=0;i<x[1];i++) b.push(x[0]); }); s.bag = K.shuffle(s, b).join(''); s.market = []; s.row = []; s.deck = K.shuffle(s, K.range(A.length)); fill(s);
    s.land = K.range(n).map(function(){ return {c:CELLS.map(function(){ return ''; })}; }); s.cube = K.range(n).map(function(){ return {c:new Array(24).join('0')}; }); s.cards = K.range(n).map(function(){ return {v:[]}; }); s.done = K.range(n).map(function(){ return {v:[]}; }); s.hold = ''; s.moved = false; s.took = false; s.t = 0; s.last = false; K.log(s, K.name(s, 0)+' shapes the first hills.'); return s;
  }
  function uniq(str){ return str.split('').filter(function(x, i, a){ return a.indexOf(x)===i; }); }
  function legalMoves(s, seat){
    if(s.over || (seat>=0 && seat!==s.t)) return []; var p = s.t, L = s.land[p].c, cu = s.cube[p].c, out = [];
    if(!s.moved) s.market.forEach(function(_, i){ out.push({t:'spot', i:i}); });
    uniq(s.hold).forEach(function(k){ var any = false; for(var c=0;c<23;c++) if(cu[c]!=='1' && fits(L[c], k)){ out.push({t:'put', k:k, c:c}); any = true; } if(!any) out.push({t:'drop', k:k}); });
    if(!s.took && s.cards[p].v.length<4) s.row.forEach(function(_, i){ out.push({t:'card', i:i}); });
    s.cards[p].v.forEach(function(x, j){ homes(L, cu, x.id).forEach(function(c){ out.push({t:'cube', j:j, c:c}); }); });
    if(s.moved && !s.hold) out.push({t:'end'}); return out;
  }
  function score(land, cards, done){
    var t = {trees:0, rocks:0, fields:0, roofs:0, river:0, animals:0}, seen = {}, top = land.map(function(x){ return x[x.length-1]||''; }), P = [0,1,3,7];
    land.forEach(function(x, i){ if(top[i]==='L') t.trees += P[x.length]; if(top[i]==='G' && NB[i].some(function(j){ return j>=0 && top[j]==='G'; })) t.rocks += P[x.length]; if(kind(x)==='R' && NB[i].map(function(j){ return j>=0 ? top[j] : ''; }).filter(function(y, k, a){ return y && a.indexOf(y)===k; }).length>=3) t.roofs += 5;
      if(top[i]==='Y' && !seen[i]){ var q = [i], n = 0; seen[i] = 1; while(q.length){ var c = q.pop(); n++; NB[c].forEach(function(j){ if(j>=0 && top[j]==='Y' && !seen[j]){ seen[j] = 1; q.push(j); } }); } if(n>1) t.fields += 5; } });
    var best = 0; for(var a=0;a<23;a++) if(top[a]==='W'){ var d = {}, o = [a]; d[a] = 1; while(o.length){ var c = o.shift(); best = Math.max(best, d[c]); NB[c].forEach(function(j){ if(j>=0 && top[j]==='W' && !d[j]){ d[j] = d[c]+1; o.push(j); } }); } } t.river = best<7 ? [0,0,2,5,8,11,15][best] : 15+4*(best-6);
    cards.concat(done).forEach(function(x){ if(x.n) t.animals += A[x.id][4][x.n-1]; }); t.tot = t.trees+t.rocks+t.fields+t.roofs+t.river+t.animals; return t;
  }
  function sc(s, p){ return score(s.land[p].c, s.cards[p].v, s.done[p].v); }
  function applyMove(s, m){
    var p = s.t, L = s.land[p].c, who = K.name(s, p);
    if(m.t==='spot'){ s.hold = s.market.splice(m.i, 1)[0].s; s.moved = true; K.ev(s, 'take', {p:p}); return; }
    if(m.t==='put' || m.t==='drop'){ s.hold = s.hold.replace(m.k, ''); if(m.t==='put') L[m.c] += m.k; K.ev(s, 'put', {p:p, c:m.c===undefined?-1:m.c}); return; }
    if(m.t==='card'){ var id = s.row.splice(m.i, 1)[0]; s.cards[p].v.push({id:id, n:0}); s.took = true; K.ev(s, 'card', {p:p, id:id}); K.log(s, who+' invites the '+A[id][0].toLowerCase()+'.'); return; }
    if(m.t==='cube'){ var x = s.cards[p].v[m.j]; x.n++; s.cube[p].c = s.cube[p].c.slice(0, m.c)+'1'+s.cube[p].c.slice(m.c+1); K.ev(s, 'cube', {p:p, id:x.id, c:m.c}); K.log(s, 'A '+A[x.id][0].toLowerCase()+' moves in with '+who+'.'); s.where = (s.where||[]).concat([{p:p, c:m.c, id:x.id}]); if(x.n>=A[x.id][4].length){ s.cards[p].v.splice(m.j, 1); s.done[p].v.push(x); } return; }
    fill(s); if(!s.last && (L.filter(function(x){ return !x; }).length<=2 || s.market.length<5)){ s.last = true; K.log(s, 'The wild is nearly full: last round.', true); }
    s.moved = false; s.took = false; s.t = (p+1)%s.n; if(s.last && s.t===0){ s.sum = K.range(s.n).map(function(q){ return sc(s, q); }); K.finishBest(s, s.sum.map(function(x){ return x.tot; }), [s.cube.map(function(c){ return c.c.split('1').length; })]); }
  }
  function view(s){ var v = K.clone(s); delete v.rng; delete v.deck; v.bag = new Array(s.bag.length+1).join('*'); return v; }
  // how promising a landscape is: points now, plus half-built things and homes that are almost ready
  function dream(land, cube, cards, done, w){
    var t = score(land, cards, done).tot, empty = 0; land.forEach(function(x, i){ if(!x) empty++; if(x==='B') t += .9; if(x==='BB') t += 2; if(x==='G') t += .5; if(x==='GG') t += .9; if(x==='R') t += .3; if(kind(x)==='R'){ var c = {}; NB[i].forEach(function(j){ if(j>=0 && land[j]) c[land[j][land[j].length-1]] = 1; }); t += Math.min(3, Object.keys(c).length)*.7; } if(x==='Y') t += .4; });
    cards.forEach(function(x){ var a = A[x.id], gain = a[4][x.n]-(x.n?a[4][x.n-1]:0), best = 0; for(var i=0;i<23;i++){ if(cube[i]==='1') continue; var h = part(land[i], a[2]); if(h<0) continue; for(var r=0;r<6;r++){ var s = h, ok = true; for(var k=0;k<a[3].length;k++){ var j = NB[i][(a[3][k][0]+r)%6], q = j<0 ? -1 : part(land[j], a[3][k][1]); if(q<0){ ok = false; break; } s += q; } if(ok) best = Math.max(best, s/(1+a[3].length)); } } t += gain*(best===1 ? .95 : best*best*.75)*w; });
    return t+empty*.55;
  }
  function part(st, want){ var k = kind(st); if(k===want) return 1; if(want==='R') return st==='' ? .15 : st.length===1 && 'BGR'.indexOf(st)>=0 ? .5 : -1; if(st.length<want.length && want.indexOf(st)===0) return st ? .4+.5*st.length/want.length : .3; return -1; }
  function bot(v, p, level){
    var L = v.land[p].c, cu = v.cube[p].c, C = v.cards[p].v, Dn = v.done[p].v, w = level==='easy' ? .3 : 1, noise = level==='easy' ? 4 : level==='hard' ? .05 : 1.4, all = legalMoves(v, p), r = Math.random;
    function one(l, k){ var b = -1e9, c = -1; for(var i=0;i<23;i++) if(cu[i]!=='1' && fits(l[i], k)){ var o = l[i]; l[i] += k; var x = dream(l, cu, C, Dn, w)+r()*noise; l[i] = o; if(x>b){ b = x; c = i; } } return {s:b, c:c}; }
    var cube = all.filter(function(m){ return m.t==='cube'; }); if(cube.length) return cube[0];
    var cards = all.filter(function(m){ return m.t==='card'; });
    if(cards.length && C.length<(level==='easy'?2:3)){ var base = dream(L, cu, C, Dn, w), b = null, bs = level==='easy' ? -1 : .8; cards.forEach(function(m){ var g = dream(L, cu, C.concat([{id:v.row[m.i], n:0}]), Dn, w)-base+A[v.row[m.i]][4].length*.25+r()*noise; if(g>bs){ bs = g; b = m; } }); if(b) return b; }
    if(v.hold){ var bp = null, ps = -1e9; uniq(v.hold).forEach(function(k){ var o = one(L.slice(), k); if(o.c>=0 && o.s>ps){ ps = o.s; bp = {t:'put', k:k, c:o.c}; } }); return bp || all.filter(function(m){ return m.t==='drop'; })[0]; }
    if(!v.moved){ var bi = 0, bb = -1e9; v.market.forEach(function(x, i){ var l = L.slice(), h = x.s.split(''), s = 0; while(h.length){ var o = null, oi = 0; h.forEach(function(k, q){ var y = one(l, k); if(y.c>=0 && (!o || y.s>o.s)){ o = y; oi = q; } }); if(!o) break; l[o.c] += h[oi]; h.splice(oi, 1); s = o.s; } if(s>bb){ bb = s; bi = i; } }); return {t:'spot', i:bi}; }
    return {t:'end'};
  }
  var G = {id:'wildlands', title:'Wildlands', minPlayers:2, maxPlayers:4, setup:setup, turn:function(s){ return s.over ? -1 : s.t; }, legalMoves:legalMoves, applyMove:applyMove, winner:K.winner, view:view, bot:bot, CELLS:CELLS, A:A, D:D, fits:fits, homes:homes, sc:sc, kind:kind, randomGames:60};
  if(typeof module!=='undefined' && module.exports) module.exports = G; else root.Wildlands = G;
})(this);
