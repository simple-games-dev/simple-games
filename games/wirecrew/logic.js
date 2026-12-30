/* Wire Crew — a co-operative bomb game in the standard shape. Everyone wins or everyone loses.
   Wires: numbers 1..top, four of each, and a few red ones (value x.5). Racks are sorted, each player sees only their own.
   State: rack[{w:[{v, c:cut, k:known to all}]}], reds[] (values that exist), lives, det[] (double detector left), has[{v:[numbers a player has said they hold]}], ph info|play, ready[], t.
   Moves: {t:'info',p,i} {t:'cut',q,i,v[,j]} (j: second wire, uses the detector) {t:'solo',v} {t:'reds'} */
(function(root){
  var K = typeof module!=='undefined' && module.exports ? require('../../shared/sg-logic.js') : root.SGLogic;
  function red(v){ return v%1!==0; }
  function setup(n, o){
    var s = K.base(n, o), d = [], i; s.top = 12; for(i=1;i<=s.top;i++) d.push(i,i,i,i); s.reds = K.shuffle(s, K.range(s.top-1).map(function(x){ return x+1.5; })).slice(0, (o && o.red)||0).sort(function(a, b){ return a-b; }); d = K.shuffle(s, d.concat(s.reds));
    s.rack = K.range(n).map(function(){ return {w:[]}; }); d.forEach(function(v, i){ s.rack[i%n].w.push({v:v, c:false, k:false}); }); s.rack.forEach(function(r){ r.w.sort(function(a, b){ return a.v-b.v; }); });
    s.lives = s.max = Math.max(3, n); s.det = K.range(n).map(function(){ return true; }); s.has = K.range(n).map(function(){ return {v:[]}; }); s.ready = K.range(n).map(function(){ return false; }); s.ph = 'info'; s.t = 0; K.log(s, 'Everyone gives one hint about their own wires.'); return s;
  }
  function own(s, p){ var m = {}; s.rack[p].w.forEach(function(w){ if(!w.c && !red(w.v)) m[w.v] = (m[w.v]||0)+1; }); return m; }
  function left(s, v){ var c = 4; s.rack.forEach(function(r){ r.w.forEach(function(w){ if(w.c && w.v===v) c--; }); }); return c; }
  function legalMoves(s, seat){
    var out = []; if(s.over) return out;
    if(s.ph==='info'){ s.rack.forEach(function(r, p){ if(s.ready[p] || (seat>=0 && seat!==p)) return; r.w.forEach(function(w, i){ if(w.v!==undefined && !red(w.v)) out.push({t:'info', p:p, i:i}); }); }); return out; }
    if(seat>=0 && seat!==s.t) return out; var m = own(s, s.t), vs = Object.keys(m).map(Number); if(!vs.length) return [{t:'reds'}];
    vs.forEach(function(v){ if(m[v]===left(s, v)) out.push({t:'solo', v:v}); }); s.rack.forEach(function(r, q){ if(q!==s.t) r.w.forEach(function(w, i){ if(!w.c) vs.forEach(function(v){ out.push({t:'cut', q:q, i:i, v:v}); }); }); }); return out;
  }
  function isLegal(s, m, seat){
    if(m && m.t==='cut' && m.j!==undefined){ var r = s.rack[m.q]; return !s.over && s.ph==='play' && (seat<0 || seat===s.t) && s.det[s.t] && m.q!==s.t && !!r && m.i!==m.j && !!r.w[m.i] && !!r.w[m.j] && !r.w[m.i].c && !r.w[m.j].c && !!own(s, s.t)[m.v]; }
    return legalMoves(s, seat===undefined ? -1 : seat).some(function(x){ return x.t===m.t && x.p===m.p && x.q===m.q && x.i===m.i && x.v===m.v; });
  }
  function cutOne(s, p, v){ var w = s.rack[p].w.filter(function(x){ return !x.c && x.v===v; }), a = w.filter(function(x){ return x.k; })[0] || w[0]; a.c = true; if(w.length===1) drop(s, p, v); }
  function drop(s, p, v){ s.has[p].v = s.has[p].v.filter(function(x){ return x!==v; }); }
  function applyMove(s, m){
    if(m.t==='info'){ s.rack[m.p].w[m.i].k = true; s.ready[m.p] = true; if(s.ready.every(Boolean)){ s.ph = 'play'; K.log(s, 'Hints are out. '+K.name(s, 0)+' cuts first.'); } K.ev(s, 'info', {p:m.p}); return; }
    var p = s.t, nm = K.name(s, p);
    if(m.t==='solo'){ s.rack[p].w.forEach(function(w){ if(w.v===m.v) w.c = true; }); drop(s, p, m.v); K.log(s, nm+' cuts the last '+m.v+'s alone.'); K.ev(s, 'cut', {p:p, q:p, v:m.v}); }
    else if(m.t==='reds'){ s.rack[p].w.forEach(function(w){ if(!w.c) w.c = true; }); K.log(s, nm+' has only red wires left and disarms them.'); K.ev(s, 'cut', {p:p, q:p, v:0}); }
    else {
      var W = s.rack[m.q].w, two = m.j!==undefined, a = W[m.i], b = two ? W[m.j] : null, hit = a.v===m.v ? a : b && b.v===m.v ? b : null, qn = K.name(s, m.q); if(two) s.det[p] = false;
      if(hit){ hit.c = true; if(!W.some(function(w){ return !w.c && w.v===m.v; })) drop(s, m.q, m.v); cutOne(s, p, m.v); K.log(s, nm+' and '+qn+' cut a pair of '+m.v+'s.'+(two?' (detector)':'')); K.ev(s, 'cut', {p:p, q:m.q, v:m.v}); }
      else { var safe = [a, b].filter(function(w){ return w && !red(w.v); });
        if(!safe.length){ s.boom = {q:m.q, i:m.i}; K.ev(s, 'boom', {p:p, q:m.q}); K.finish(s, [], 'BOOM! '+nm+' touched a red wire. The crew loses.'); return; }
        s.lives--; safe[0].k = true; if(s.has[p].v.indexOf(m.v)<0) s.has[p].v.push(m.v); K.log(s, nm+' tried '+m.v+' on '+qn+': wrong wire, it is a '+safe[0].v+'.'); K.ev(s, 'miss', {p:p, q:m.q, v:safe[0].v});
        if(s.lives<=0){ K.finish(s, [], 'BOOM! Too many wrong cuts. The crew loses.'); return; } }
    }
    if(s.rack.every(function(r){ return r.w.every(function(w){ return w.c; }); })){ K.finish(s, K.range(s.n), 'Bomb disarmed with '+s.lives+' '+(s.lives===1?'life':'lives')+' left. The whole crew wins!'); return; }
    do s.t = (s.t+1)%s.n; while(s.rack[s.t].w.every(function(w){ return w.c; }));
  }
  function view(s, seat){ var v = K.clone(s); delete v.rng; if(!s.over) v.rack.forEach(function(r, p){ if(p!==seat) r.w.forEach(function(w){ if(!w.c && !w.k) delete w.v; }); }); return v; }
  var CH = [[1],[1,1],[1,2,1],[1,3,3,1],[1,4,6,4,1]];
  // chance of every number at every place in player q's sorted rack, as seen by p (forward / backward count of all ways to fill it)
  function odds(v, p, q){
    var vals = [], rem = {}, i, k, W = v.rack[q].w, L = W.length; for(i=1;i<=v.top;i++){ vals.push(i); rem[i] = 4; if(v.reds.indexOf(i+.5)>=0){ vals.push(i+.5); rem[i+.5] = 1; } } v.rack.forEach(function(r){ r.w.forEach(function(w){ if(w.v!==undefined) rem[w.v]--; }); });
    function ways(a, at, k){ var u = 0; for(var x=at;x<at+k;x++){ if(W[x].v===undefined) u++; else if(W[x].v!==a) return 0; } if(u>rem[a]) return 0; if(v.has[q].v.indexOf(a)>=0){ var ok = false; for(x=at;x<at+k;x++) if(!W[x].c) ok = true; if(!ok) return 0; } return CH[rem[a]][u]; }
    var F = [[1]], B = [], n = vals.length; for(i=1;i<=L;i++) F[0][i] = 0;
    for(k=0;k<n;k++){ F[k+1] = []; for(i=0;i<=L;i++){ var t = 0; for(var c=0;c<=4 && c<=i;c++) if(F[k][i-c]) t += F[k][i-c]*ways(vals[k], i-c, c); F[k+1][i] = t; } }
    B[n] = []; for(i=0;i<=L;i++) B[n][i] = i===L ? 1 : 0; for(k=n-1;k>=0;k--){ B[k] = []; for(i=0;i<=L;i++){ t = 0; for(c=0;c<=4 && i+c<=L;c++) if(B[k+1][i+c]) t += ways(vals[k], i, c)*B[k+1][i+c]; B[k][i] = t; } }
    var tot = F[n][L] || 1, P = W.map(function(){ return {}; }); for(k=0;k<n;k++) for(i=0;i<L;i++) for(c=1;c<=4 && i+c<=L;c++){ t = F[k][i]*ways(vals[k], i, c)*B[k+1][i+c]/tot; if(t) for(var x=i;x<i+c;x++) P[x][vals[k]] = (P[x][vals[k]]||0)+t; }
    return P;
  }
  function bot(v, p, level){
    var all = legalMoves(v, p); if(v.ph==='info'){ var W = v.rack[p].w, m = own(v, p), mid = W.length/2; return all.map(function(x){ return {m:x, s:Math.random()*(level==='easy'?9:2)-Math.abs(x.i-mid)*.35+(m[W[x.i].v]>1?1.2:0)}; }).sort(function(a, b){ return b.s-a.s; })[0].m; }
    if(all[0].t!=='cut') return all[0]; var best = null, bs = -9, noise = level==='easy' ? .3 : level==='hard' ? 0 : .07, vs = Object.keys(own(v, p)).map(Number);
    v.rack.forEach(function(r, q){ if(q===p) return; var P = odds(v, p, q), o = []; r.w.forEach(function(w, i){ if(!w.c) o.push(i); });
      function bad(i){ var t = 0; v.reds.forEach(function(x){ t += P[i][x]||0; }); return t; }
      o.forEach(function(i, x){ vs.forEach(function(a){ var h = P[i][a]||0, s = h-bad(i)*2.5+(h>.999?.5:0)+Math.random()*noise; if(s>bs){ bs = s; best = {t:'cut', q:q, i:i, v:a}; } if(v.det[p] && level!=='easy' && x+1<o.length && h<.999){ var j = o[x+1], h2 = Math.min(1, h+(P[j][a]||0)); s = h2-.28-bad(i)*bad(j)*3+Math.random()*noise; if(s>bs){ bs = s; best = {t:'cut', q:q, i:i, v:a, j:j}; } } }); }); });
    return best || all[0];
  }
  var G = {id:'wirecrew', title:'Wire Crew', minPlayers:3, maxPlayers:5, setup:setup, turn:function(s){ return s.over || s.ph==='info' ? -1 : s.t; }, legalMoves:legalMoves, isLegal:isLegal, applyMove:applyMove, winner:K.winner, view:view, bot:bot, own:own, left:left, red:red};
  if(typeof module!=='undefined' && module.exports) module.exports = G; else root.WireCrew = G;
})(this);
