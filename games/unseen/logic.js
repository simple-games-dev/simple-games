/* Unseen Walls — a memory maze in the standard game shape. 6×6 squares with invisible walls. Reach the picture; bump a wall and you're back in your corner.
   State: walls (60 chars, '1' = wall; first 30 = right of a square (r*5+c), next 30 = below a square (30+r*6+c)), know (60 chars: 0 unknown, 1 open, 2 wall found),
          pos[], home[], sym[36] (picture on each square), target, left[] (squares still to come), got[], steps, t, goal, bump {a,b,p}|null.
   Moves: {t:'go', c}  {t:'end'} */
(function(root){
  var K = typeof module!=='undefined' && module.exports ? require('../../shared/sg-logic.js') : root.SGLogic, HOME = [0,35,5,30];
  function edge(a, b){ if(a>b){ var t = a; a = b; b = t; } var r = Math.floor(a/6), c = a%6; if(b===a+1 && c<5) return r*5+c; if(b===a+6 && b<36) return 30+a; return -1; }
  function near(c){ return [c-1, c+1, c-6, c+6].filter(function(x){ return x>=0 && x<36 && edge(c, x)>=0; }); }
  function set(str, i, v){ return str.slice(0, i)+v+str.slice(i+1); }
  function maze(s, n){
    var open = {}, seen = {0:1}, st = [0];                              // a random tree keeps every square reachable
    while(st.length){ var c = st[st.length-1], o = near(c).filter(function(x){ return !seen[x]; }); if(!o.length){ st.pop(); continue; } var x = o[K.int(s, o.length)]; open[edge(c, x)] = 1; seen[x] = 1; st.push(x); if(K.rand(s)<.35) st.splice(K.int(s, st.length), 0, x); }
    var w = new Array(61).join('0'); K.shuffle(s, K.range(60).filter(function(i){ return !open[i]; })).slice(0, n).forEach(function(i){ w = set(w, i, '1'); }); return w;
  }
  function aim(s){ var i = 0; while(i<s.left.length-1 && s.pos.indexOf(s.left[i])!==-1) i++; if(!s.left.length) s.left = K.shuffle(s, K.range(36).filter(function(c){ return HOME.indexOf(c)===-1; })); s.target = s.left.splice(i, 1)[0]; }
  function roll(s){ s.steps = 1+K.int(s, 4); s.rolled = s.steps; }
  function setup(n, o){
    o = o || {}; var s = K.base(n, o); s.walls = maze(s, o.walls || 20); s.know = new Array(61).join('0'); s.pos = HOME.slice(0, n); s.home = HOME.slice(0, n); s.sym = K.shuffle(s, K.range(36)); s.left = K.shuffle(s, K.range(36).filter(function(c){ return HOME.indexOf(c)===-1; }));
    s.got = K.range(n).map(function(){ return 0; }); s.goal = o.goal || 4; s.aid = o.aid===2 ? 1 : 0; s.t = 0; s.bump = null; s.turns = 0; aim(s); roll(s); K.log(s, 'Find the picture. '+K.name(s, 0)+' may take '+s.steps+' steps.'); return s;
  }
  function legalMoves(s, seat){ if(s.over || (seat>=0 && seat!==s.t)) return []; return near(s.pos[s.t]).map(function(c){ return {t:'go', c:c}; }).concat([{t:'end'}]); }
  function next(s){ s.t = (s.t+1)%s.n; s.turns++; if(s.turns>=400){ K.finishBest(s, s.got, null, ' pictures'); return; } roll(s); }
  function applyMove(s, m){
    var p = s.t, a = s.pos[p]; if(m.t==='end'){ s.bump = null; next(s); return; } var e = edge(a, m.c);
    if(s.walls[e]==='1'){ s.know = set(s.know, e, '2'); s.bump = {a:a, b:m.c, p:p}; s.pos[p] = s.home[p]; K.ev(s, 'bump', {p:p}); K.log(s, 'Bonk! '+K.name(s, p)+' walks into a wall and goes home.'); next(s); return; }
    s.know = set(s.know, e, '1'); s.bump = null; s.pos[p] = m.c; s.steps--;
    if(m.c===s.target){ s.got[p]++; K.ev(s, 'got', {p:p, c:m.c}); K.log(s, K.name(s, p)+' reaches the picture! ('+s.got[p]+' of '+s.goal+')'); if(s.got[p]>=s.goal){ K.finish(s, [p], K.name(s, p)+' knows the maze by heart and wins.'); return; } aim(s); next(s); return; }
    K.ev(s, 'step', {p:p}); if(!s.steps) next(s);
  }
  function view(s){ var v = K.clone(s); delete v.rng; delete v.left; if(!s.over) delete v.walls; return v; }
  function bot(v, p, level){
    var keep = level==='easy' ? 3 : level==='hard' ? 10 : 7, unk = level==='easy' ? 1.1 : 1.9, dist = {}, prev = {}, a = v.pos[p], open = [a]; dist[a] = 0;      // each wall is remembered or forgotten for good (depends on its number)
    while(open.length){ open.sort(function(x,y){ return dist[x]-dist[y]; }); var c = open.shift(); if(c===v.target) break; near(c).forEach(function(x){ var e = edge(c, x), k = v.know[e], w = k==='2' && (e*7+p*3)%10<keep ? 99 : k==='1' && (e*3+p)%10<keep+1 ? 1 : unk, d = dist[c]+w; if(dist[x]===undefined || d<dist[x]){ dist[x] = d; prev[x] = c; if(open.indexOf(x)<0) open.push(x); } }); }
    var x = v.target; while(prev[x]!==a && prev[x]!==undefined) x = prev[x]; return {t:'go', c:x};
  }
  var G = {id:'unseen', title:'Unseen Walls', minPlayers:2, maxPlayers:4, setup:setup, turn:function(s){ return s.over ? -1 : s.t; }, legalMoves:legalMoves, applyMove:applyMove, winner:K.winner, view:view, bot:bot, edge:edge, near:near};
  if(typeof module!=='undefined' && module.exports) module.exports = G; else root.Unseen = G;
})(this);
