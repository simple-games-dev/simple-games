/* Shove — two-player marble pushing on a hexagon of 61 holes, in the standard game shape. Push six rival marbles off the edge.
   State: b (61 chars: '.', '0', '1'), out[] (marbles each side has pushed off), t, ply. Move: {t:'m', c:[cells, sorted], d:direction 0–5}
   One to three marbles in a line move one step: along the line (pushing fewer rivals than you are) or sideways (into empty holes). */
(function(root){
  var K = typeof module!=='undefined' && module.exports ? require('../../shared/sg-logic.js') : root.SGLogic;
  var D = [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]], CELLS = [], AT = {}, NB = [], GOAL = 6, MAXPLY = 240;
  for(var r=-4;r<=4;r++) for(var q=-4;q<=4;q++) if(Math.abs(q+r)<=4){ AT[q+','+r] = CELLS.length; CELLS.push([q, r]); }
  CELLS.forEach(function(c){ NB.push(D.map(function(d){ var i = AT[(c[0]+d[0])+','+(c[1]+d[1])]; return i===undefined ? -1 : i; })); });
  var DIST = CELLS.map(function(c){ return Math.max(Math.abs(c[0]), Math.abs(c[1]), Math.abs(c[0]+c[1])); });
  function start(kind){
    var b = CELLS.map(function(){ return '.'; });
    if(kind===2){ CELLS.forEach(function(c, i){ var z = c[1]; if(z<=-3 || (z===-2 && c[0]>=0 && c[0]<=2)) b[i] = '1'; if(z>=3 || (z===2 && c[0]<=0 && c[0]>=-2)) b[i] = '0'; }); return b.join(''); }
    [[[-1,-2],'1'],[[3,-2],'0'],[[1,2],'1'],[[-3,2],'0']].forEach(function(f){ var c = AT[(f[0][0])+','+(f[0][1])]; [c].concat(NB[c]).forEach(function(i){ if(i>=0) b[i] = f[1]; }); }); return b.join('');       // the "daisy": two flowers each
  }
  function setup(n, o){ var s = K.base(2, o); s.b = start((o && o.layout) || 1); s.out = [0,0]; s.t = 0; s.ply = 0; s.last = null; K.log(s, K.name(s, 0)+' pushes first.'); return s; }
  // tries a move on array b for side me ('0'|'1'); returns null or {set:[[cell, value]…], off:bool}
  function attempt(b, me, c, d){
    var n = c.length, set = [], i, foe = me==='0' ? '1' : '0', ax = -1;
    if(n>1) for(i=0;i<6;i++) if(NB[c[0]][i]===c[1]) ax = i;
    if(n>1 && (d===ax || d===(ax+3)%6)){
      var line = d===ax ? c : c.slice().reverse(), head = line[n-1], x = NB[head][d], k = 0; if(x<0) return null;
      while(x>=0 && b[x]===foe){ k++; x = NB[x][d]; } if(k>=n || (x>=0 && b[x]===me)) return null; var front = NB[head][d];
      set.push([line[0], '.'], [front, me]); if(k && x>=0) set.push([x, foe]); return {set:set, off:k>0 && x<0, push:k};
    }
    for(i=0;i<n;i++){ var y = NB[c[i]][d]; if(y<0 || b[y]!=='.') return null; } c.forEach(function(z){ set.push([z, '.']); }); c.forEach(function(z){ set.push([NB[z][d], me]); }); return {set:set, off:false, push:0};
  }
  function groups(b, me){ var out = []; for(var i=0;i<61;i++){ if(b[i]!==me) continue; out.push([i]); for(var a=0;a<3;a++){ var j = NB[i][a]; if(j<0 || b[j]!==me) continue; out.push([i, j]); var k = NB[j][a]; if(k>=0 && b[k]===me) out.push([i, j, k]); } } return out; }
  function gen(b, me){ var out = []; groups(b, me).forEach(function(c){ for(var d=0;d<6;d++){ var r = attempt(b, me, c, d); if(r) out.push({c:c, d:d, r:r}); } }); return out; }
  function legalMoves(s, seat){ if(s.over || (seat>=0 && seat!==s.t)) return []; return gen(s.b.split(''), String(s.t)).map(function(m){ return {t:'m', c:m.c, d:m.d}; }); }
  function applyMove(s, m){
    var p = s.t, b = s.b.split(''), r = attempt(b, String(p), m.c, m.d); r.set.forEach(function(x){ b[x[0]] = x[1]; }); s.b = b.join(''); s.ply++; s.last = {c:m.c.map(function(i){ return NB[i][m.d]; }), d:m.d};
    if(r.off){ s.out[p]++; K.log(s, K.name(s, p)+' shoves a marble off the edge! ('+s.out[p]+' of '+GOAL+')'); } K.ev(s, r.off ? 'off' : r.push ? 'push' : 'move', {p:p});
    if(s.out[p]>=GOAL){ K.finish(s, [p], K.name(s, p)+' clears the board and wins.'); return; }
    if(s.ply>=MAXPLY){ if(s.out[0]===s.out[1]) K.finish(s, [], 'Nobody budges: a draw after '+MAXPLY+' moves.'); else K.finishBest(s, s.out, null, ' marbles'); return; } s.t = 1-p;
    if(!legalMoves(s, s.t).length) K.finish(s, [p], K.name(s, 1-p)+' is completely stuck. '+K.name(s, p)+' wins.');
  }
  function score(b, me, out){      // central, together, and more marbles
    var foe = me==='0' ? '1' : '0', t = 0; for(var i=0;i<61;i++){ var x = b[i]; if(x==='.') continue; var v = 4-DIST[i], n = NB[i], k = 0; v = v*2-(DIST[i]===4 ? 3 : 0); for(var d=0;d<6;d++) if(n[d]>=0 && b[n[d]]===x) k++; v += k*.7; t += x===me ? v : -v; } return t + out*60;
  }
  function bot(v, seat, level){
    var b = v.b.split(''), me = String(seat), depth = level==='easy' ? 1 : level==='hard' ? 4 : 2, noise = level==='easy' ? 12 : level==='hard' ? .3 : 2.5, t0 = Date.now(), limit = 1400;
    function apply(r){ var u = r.set.map(function(x){ return [x[0], b[x[0]]]; }); r.set.forEach(function(x){ b[x[0]] = x[1]; }); return u; } function undo(u){ for(var i=u.length-1;i>=0;i--) b[u[i][0]] = u[i][1]; }
    function order(L){ return L.sort(function(x, y){ return (y.r.off*20+y.r.push*5+y.c.length)-(x.r.off*20+x.r.push*5+x.c.length); }); }
    function ab(side, dep, al, be, out){ if(!dep) return score(b, side, out); var L = order(gen(b, side)), best = -1e9; for(var i=0;i<L.length;i++){ if(Date.now()-t0>limit) break; var u = apply(L[i].r), x = -ab(side==='0'?'1':'0', dep-1, -be, -al, -(out+(L[i].r.off?1:0))); undo(u); if(x>best) best = x; if(x>al) al = x; if(al>=be) break; } return best===-1e9 ? score(b, side, out) : best; }
    var L = order(gen(b, me)), pick = null, bs = -1e9; L.forEach(function(m){ if(Date.now()-t0>limit) return; var u = apply(m.r), x = -ab(me==='0'?'1':'0', depth-1, -1e9, level==='hard' ? -bs+.5 : 1e9, -(m.r.off?1:0)) + Math.random()*noise; undo(u); if(v.last && m.c.length===v.last.c.length && v.ply>60) x += Math.random()*2; if(x>bs){ bs = x; pick = m; } });
    return {t:'m', c:pick.c, d:pick.d};
  }
  var G = {id:'shove', title:'Shove', minPlayers:2, maxPlayers:2, setup:setup, turn:function(s){ return s.over ? -1 : s.t; }, legalMoves:legalMoves, applyMove:applyMove, winner:K.winner, bot:bot, CELLS:CELLS, NB:NB, D:D, attempt:attempt, GOAL:GOAL, randomGames:60};
  if(typeof module!=='undefined' && module.exports) module.exports = G; else root.Shove = G;
})(this);
