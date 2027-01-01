/* Iron Rails — build railways across Iberia, in the standard game shape. Collect wagon cards, claim routes, link the cities on your secret tickets.
   Colours 0–7, 8 = locomotive (any colour). Routes: {a,b,n:length,c:colour or 8 = any}.
   State: own[route] (-1 free), hands[{c:[9 counts]}], deck[], disc[], face[5], trains[], score[], tix[{v:[ticket ids]}], offer[{v}], tdeck[], phase 'start'|'turn', drew, final, t.
   Moves: {t:'keep', p, k:[ids]} {t:'tix'} {t:'deck'} {t:'face', i} {t:'claim', r, c} {t:'pass'} (only when nothing else is possible) */
(function(root){
  var K = typeof module!=='undefined' && module.exports ? require('../../shared/sg-logic.js') : root.SGLogic;
  var C = [['Lisboa',-9.14,38.72],['Porto',-8.55,41.2],['Faro',-7.93,37.08],['Coimbra',-8.3,40.15],['Évora',-7.8,38.4],['Vigo',-8.62,42.3],['A Coruña',-8.3,43.25],['León',-5.57,42.5],['Gijón',-5.66,43.45],['Salamanca',-5.7,40.95],['Badajoz',-6.75,38.95],['Cáceres',-6.0,39.7],['Sevilla',-5.98,37.45],['Cádiz',-6.15,36.55],['Málaga',-4.42,36.78],['Granada',-3.5,37.3],['Córdoba',-4.78,38.0],['Almería',-2.4,36.9],['Murcia',-1.2,37.95],['Alicante',-0.5,38.5],['Valencia',-0.42,39.5],['Albacete',-1.95,38.95],['Madrid',-3.7,40.4],['Ciudad Real',-3.9,38.95],['Valladolid',-4.6,41.65],['Burgos',-3.6,42.35],['Bilbao',-2.9,43.2],['Pamplona',-1.6,42.75],['Zaragoza',-0.9,41.65],['Lleida',0.65,41.75],['Barcelona',2.1,41.45],['Tarragona',1.05,40.95],['Perpignan',2.8,42.65],['Teruel',-1.2,40.45],['Bragança',-6.8,41.75],['Castelo Branco',-7.35,39.8]];
  var R = 'LIS-COI-3,LIS-EVO-2,LIS-FAR-3,LIS-CAS-3,COI-POR-2,COI-CAS-1,COI-SAL-4,POR-VIG-2,POR-BRA-3,VIG-COR-2,VIG-BRA-3,VIG-LEO-4,COR-LEO-4,COR-GIJ-4,GIJ-LEO-1,GIJ-BIL-4,LEO-BRA-2,LEO-BUR-3,LEO-VLL-2,BRA-SAL-2,SAL-VLL-2,SAL-CAC-2,SAL-MAD-3,CAC-CAS-2,CAC-BAD-1,CAC-MAD-3,CAC-CIU-3,CAS-EVO-2,EVO-BAD-2,EVO-FAR-2,FAR-SEV-3,FAR-CAD-3,BAD-SEV-2,BAD-CIU-4,BAD-CRD-3,SEV-CAD-1,SEV-CRD-2,CAD-MAL-3,MAL-CRD-2,MAL-GRA-1,GRA-CRD-2,GRA-ALM-2,GRA-ALB-4,GRA-CIU-3,ALM-MUR-3,ALM-MAL-3,MUR-ALC-1,MUR-ALB-2,ALC-ALB-2,ALC-VAL-2,VAL-ALB-2,VAL-TER-2,VAL-TAR-4,VAL-MAD-5,ALB-CIU-3,ALB-MAD-4,CIU-MAD-2,CIU-CRD-2,MAD-VLL-2,MAD-BUR-3,MAD-TER-4,MAD-ZAR-5,VLL-BUR-2,BUR-BIL-2,BUR-PAM-3,BUR-ZAR-4,BIL-PAM-2,PAM-ZAR-2,PAM-LLE-4,ZAR-LLE-2,ZAR-TER-2,LLE-TAR-1,LLE-BCN-2,LLE-PER-4,TAR-BCN-2,TAR-TER-3,BCN-PER-2'.split(',');
  var CODE = 'LIS POR FAR COI EVO VIG COR LEO GIJ SAL BAD CAC SEV CAD MAL GRA CRD ALM MUR ALC VAL ALB MAD CIU VLL BUR BIL PAM ZAR LLE BCN TAR PER TER BRA CAS'.split(' '), k = 0;
  R = R.map(function(x){ var p = x.split('-'), n = +p[2]; return {a:CODE.indexOf(p[0]), b:CODE.indexOf(p[1]), n:n, c: n===1 || (n===2 && k%2) ? (k++, 8) : k++*3%8}; });
  var PTS = [0,1,2,4,7,10,15], TK = 'LIS-BCN,LIS-BIL,LIS-MAD,LIS-SEV,LIS-VAL,LIS-COR,POR-MAD,POR-SEV,POR-BUR,POR-GRA,FAR-MAD,FAR-ALC,FAR-VLL,COI-ZAR,COI-CRD,EVO-LEO,EVO-MUR,VIG-BIL,VIG-MAD,VIG-ALB,COR-PAM,COR-CAC,COR-PER,GIJ-VAL,GIJ-SEV,GIJ-SAL,SAL-GRA,SAL-TAR,BAD-VAL,BAD-ZAR,CAD-ALC,CAD-MAD,CAD-CAC,MAL-VLL,MAL-VAL,GRA-ZAR,CRD-TER,ALM-BUR,ALM-BCN,MUR-PAM,BIL-ALC,BIL-BCN,PAM-CIU,MAD-PER,MAD-ALM,VLL-LLE,BRA-CIU,CAS-BUR,BCN-ALB,PER-VAL'.split(',');
  var ADJ = C.map(function(){ return []; }); R.forEach(function(r, i){ ADJ[r.a].push([r.b, i]); ADJ[r.b].push([r.a, i]); });
  // cheapest way from a to b; cost(route index) -> number or Infinity. Returns {d, path:[routes]}
  function path(a, b, cost){ var d = {}, pv = {}, open = [a], done = {}; d[a] = 0; while(open.length){ open.sort(function(x,y){ return d[x]-d[y]; }); var c = open.shift(); if(c===b) break; if(done[c]) continue; done[c] = 1; ADJ[c].forEach(function(e){ var w = d[c]+cost(e[1]); if(w<Infinity && (d[e[0]]===undefined || w<d[e[0]])){ d[e[0]] = w; pv[e[0]] = [c, e[1]]; open.push(e[0]); } }); } if(d[b]===undefined) return {d:Infinity, path:[]}; var p = [], x = b; while(x!==a){ p.push(pv[x][1]); x = pv[x][0]; } return {d:d[b], path:p}; }
  TK = TK.map(function(x){ var p = x.split('-').map(function(c){ return CODE.indexOf(c); }); return {a:p[0], b:p[1], v:path(p[0], p[1], function(r){ return R[r].n; }).d}; });

  function pull(s){ if(!s.deck.length){ s.disc.forEach(function(n, c){ for(var i=0;i<n;i++) s.deck.push(c); }); s.disc = [0,0,0,0,0,0,0,0,0]; K.shuffle(s, s.deck); } return s.deck.length ? s.deck.pop() : -1; }
  function faces(s){ for(var g=0;g<6;g++){ s.face = s.face.filter(function(c){ return c>=0; }); while(s.face.length<5){ var c = pull(s); if(c<0) break; s.face.push(c); } var other = s.deck.filter(function(c){ return c<8; }).length; if(s.face.filter(function(c){ return c===8; }).length<3 || other<3) return; s.face.forEach(function(c){ s.disc[c]++; }); s.face = []; } }
  function setup(n, o){
    var s = K.base(n, o), d = []; for(var c=0;c<9;c++) for(var i=0;i<(c===8?14:12);i++) d.push(c); s.deck = K.shuffle(s, d); s.disc = [0,0,0,0,0,0,0,0,0]; s.face = [];
    s.hands = K.range(n).map(function(){ var h = [0,0,0,0,0,0,0,0,0]; for(var i=0;i<4;i++) h[s.deck.pop()]++; return {c:h}; }); faces(s);
    s.own = R.map(function(){ return -1; }); s.trains = K.range(n).map(function(){ return (o && o.trains) || 30; }); s.score = K.range(n).map(function(){ return 0; }); s.tdeck = K.shuffle(s, K.range(TK.length)); s.tix = K.range(n).map(function(){ return {v:[]}; });
    s.offer = K.range(n).map(function(){ return {v:s.tdeck.splice(0, 3)}; }); s.phase = 'start'; s.drew = 0; s.final = -1; s.t = 0; K.log(s, 'Choose your tickets: keep two or three.'); return s;
  }
  function minKeep(s){ return s.phase==='start' ? 2 : 1; }
  function payable(s, r, p){       // colours this player could pay with
    var x = R[r], h = s.hands[p].c, out = []; if(s.own[r]>=0 || s.trains[p]<x.n) return out; for(var c=0;c<8;c++) if((x.c===8 || x.c===c) && h[c]>0 && h[c]+h[8]>=x.n) out.push(c); if(h[8]>=x.n) out.push(8); return out;
  }
  function isLegal(s, m, seat){
    if(s.over || !m) return false;
    if(m.t==='keep'){ var p = s.phase==='start' ? m.p : s.t; if(m.p!==p || (seat>=0 && seat!==p) || !s.offer[p] || !s.offer[p].v.length || !Array.isArray(m.k)) return false; return m.k.length>=Math.min(minKeep(s), s.offer[p].v.length) && m.k.every(function(x, i){ return s.offer[p].v.indexOf(x)!==-1 && m.k.indexOf(x)===i; }); }
    if(s.phase==='start' || (seat>=0 && seat!==s.t) || s.offer[s.t].v.length) return false;
    if(m.t==='tix') return !s.drew && (s.tdeck ? s.tdeck.length : s.tleft)>0; if(m.t==='deck') return cards(s)>0; if(m.t==='face') return s.face[m.i]!==undefined && !(s.drew && s.face[m.i]===8);
    if(m.t==='claim') return !s.drew && payable(s, m.r, s.t).indexOf(m.c)!==-1; if(m.t==='pass') return acts(s).length===0; return false;
  }
  function cards(s){ return s.deck.length+(s.dn||0)+s.disc.reduce(function(a,b){ return a+b; }, 0); }
  function acts(s){ var out = []; if(!s.drew && (s.tdeck ? s.tdeck.length : s.tleft)>0) out.push({t:'tix'}); if(cards(s)>0) out.push({t:'deck'}); s.face.forEach(function(c, i){ if(!(s.drew && c===8)) out.push({t:'face', i:i}); }); if(!s.drew) R.forEach(function(_, r){ payable(s, r, s.t).forEach(function(c){ out.push({t:'claim', r:r, c:c}); }); }); return out; }
  function legalMoves(s, seat){
    if(s.over) return []; var out = [];
    K.range(s.n).forEach(function(p){ var v = s.offer[p].v; if(!v || !v.length || (seat>=0 && seat!==p)) return; for(var b=1;b<(1<<v.length);b++){ var k = v.filter(function(_, i){ return b>>i&1; }); if(k.length>=Math.min(minKeep(s), v.length)) out.push({t:'keep', p:p, k:k}); } });
    if(out.length || s.phase==='start' || (seat>=0 && seat!==s.t) || (s.offer[s.t].n)) return out; out = acts(s); return out.length ? out : [{t:'pass'}];
  }
  function linked(s, p, a, b){ return path(a, b, function(r){ return s.own[r]===p ? 0 : Infinity; }).d===0; }
  function longest(s, p){ var used = {}, best = 0; function go(c, n){ if(n>best) best = n; ADJ[c].forEach(function(e){ if(s.own[e[1]]!==p || used[e[1]]) return; used[e[1]] = 1; go(e[0], n+R[e[1]].n); used[e[1]] = 0; }); } C.forEach(function(_, c){ if(ADJ[c].some(function(e){ return s.own[e[1]]===p; })) go(c, 0); }); return best; }
  function finish(s){
    s.sum = K.range(s.n).map(function(p){ var t = 0, ok = 0; s.tix[p].v.forEach(function(i){ var y = linked(s, p, TK[i].a, TK[i].b); t += y ? TK[i].v : -TK[i].v; if(y) ok++; }); return {route:s.score[p], tix:t, ok:ok, n:s.tix[p].v.length, len:longest(s, p), bonus:0}; });
    var mx = Math.max.apply(null, s.sum.map(function(x){ return x.len; })); s.sum.forEach(function(x, p){ if(x.len===mx && mx) x.bonus = 10; s.score[p] = x.route+x.tix+x.bonus; }); K.finishBest(s, s.score, [s.sum.map(function(x){ return x.ok; })]);
  }
  function next(s){ s.drew = 0; var p = s.t; if(s.final>0){ s.final--; if(!s.final){ finish(s); return; } } else if(s.final<0 && s.trains[p]<=2){ s.final = s.n; K.log(s, K.name(s, p)+' is almost out of trains. One last turn each!', true); K.ev(s, 'final', {p:p}); } s.t = (p+1)%s.n; }
  function applyMove(s, m){
    var p = s.t, h = s.hands[p].c, who = K.name(s, p), c;
    if(m.t==='keep'){ s.offer[m.p].v.forEach(function(x){ if(m.k.indexOf(x)<0) s.tdeck.unshift(x); }); s.tix[m.p].v = s.tix[m.p].v.concat(m.k); s.offer[m.p].v = []; K.log(s, K.name(s, m.p)+' keeps '+m.k.length+' ticket'+(m.k.length>1?'s':'')+'.'); if(s.phase==='start'){ if(s.offer.every(function(o){ return !o.v.length; })){ s.phase = 'turn'; K.log(s, 'All aboard! '+K.name(s, 0)+' starts.'); } } else next(s); return; }
    if(m.t==='pass'){ s.quiet = (s.quiet||0)+1; if(s.quiet>=s.n){ finish(s); return; } next(s); return; } s.quiet = 0;
    if(m.t==='tix'){ s.offer[p].v = s.tdeck.splice(-3); return; }
    if(m.t==='deck' || m.t==='face'){
      var loco = false; if(m.t==='deck'){ c = pull(s); h[c]++; K.ev(s, 'draw', {p:p, c:-1}); } else { c = s.face[m.i]; h[c]++; loco = c===8; s.face.splice(m.i, 1); var x = pull(s); if(x>=0) s.face.splice(m.i, 0, x); faces(s); K.ev(s, 'draw', {p:p, c:c}); }
      if(s.drew || loco){ K.log(s, who+(loco && !s.drew ? ' takes a locomotive.' : ' draws two cards.')); next(s); return; } s.drew = 1; if(!acts(s).length) next(s); return;
    }
    var r = R[m.r], pay = m.c===8 ? 0 : Math.min(h[m.c], r.n), lo = r.n-pay; if(m.c!==8){ h[m.c] -= pay; s.disc[m.c] += pay; } h[8] -= lo; s.disc[8] += lo; s.own[m.r] = p; s.trains[p] -= r.n; s.score[p] += PTS[r.n]; if(s.face.length<5) faces(s);
    K.log(s, who+' builds '+C[r.a][0]+' – '+C[r.b][0]+' (+'+PTS[r.n]+').'); K.ev(s, 'claim', {p:p, r:m.r}); next(s);
  }
  function view(s, seat){ var v = K.clone(s); delete v.rng; v.dn = s.deck.length; v.deck = []; v.tleft = s.tdeck.length; delete v.tdeck; if(s.over) return v; ['hands','tix','offer'].forEach(function(k){ v[k] = s[k].map(function(x, p){ return p===seat ? K.clone(x) : k==='hands' ? {n:x.c.reduce(function(a,b){ return a+b; }, 0)} : {n:x.v.length}; }); }); return v; }

  function bot(v, me, level){
    var own = v.own, free = function(r){ return own[r]===me ? 0 : own[r]<0 ? R[r].n+.3 : Infinity; };
    function need(ids){ var got = {}, tot = 0; ids.slice().sort(function(a,b){ return TK[b].v-TK[a].v; }).forEach(function(i){ var q = path(TK[i].a, TK[i].b, function(r){ return got[r] ? 0 : free(r); }); if(q.d===Infinity) return; q.path.forEach(function(r){ if(own[r]!==me && !got[r]){ got[r] = 1; tot += R[r].n; } }); }); return {r:Object.keys(got).map(Number), n:tot}; }
    var off = v.offer[me].v || [];
    if(off.length){
      var best = null, bs = -1e9; legalMoves(v, me).forEach(function(m){ var all = v.tix[me].v.concat(m.k), n = need(all).n, val = m.k.reduce(function(a, i){ return a+(path(TK[i].a, TK[i].b, free).d===Infinity ? -TK[i].v : TK[i].v); }, 0), sc = val*1.1-n*.75-(n>v.trains[me]-3 ? 25 : 0)+Math.random()*(level==='easy'?12:2); if(sc>bs){ bs = sc; best = m; } }); return best;
    }
    var h = v.hands[me].c, A = acts(v), claims = A.filter(function(m){ return m.t==='claim'; }), nd = need(v.tix[me].v), tot = h.reduce(function(a,b){ return a+b; }, 0), end = v.final>0 || Math.min.apply(null, v.trains)<=6; if(!A.length) return {t:'pass'};
    function waste(m){ var n = R[m.r].n, pay = m.c===8 ? 0 : Math.min(h[m.c], n); return (n-pay)*1.2; }
    if(!v.drew){
      var good = claims.filter(function(m){ return nd.r.indexOf(m.r)!==-1; }).map(function(m){ return {m:m, s:R[m.r].n*1.5+PTS[R[m.r].n]*.4-waste(m)+(ADJ[R[m.r].a].length+ADJ[R[m.r].b].length<9?1:0)+Math.random()}; }).sort(function(a,b){ return b.s-a.s; });
      if(good.length && (level!=='easy' || Math.random()<.6)) return good[0].m;
      var any = claims.map(function(m){ return {m:m, s:PTS[R[m.r].n]-waste(m)*.8+Math.random()}; }).sort(function(a,b){ return b.s-a.s; });
      if(any.length && (end || (!nd.r.length && any[0].s>3) || (level==='easy' && Math.random()<.25) || tot>18)) return any[0].m;
      if(!nd.r.length && !end && level!=='easy' && v.trains[me]>=(level==='hard'?11:15) && A.some(function(m){ return m.t==='tix'; }) && v.tix[me].v.length<7) return {t:'tix'};
    }
    var want = [0,0,0,0,0,0,0,0,0]; (nd.r.length ? nd.r : K.range(R.length).filter(function(r){ return own[r]<0 && R[r].n>=4; })).forEach(function(r){ var x = R[r]; if(x.c<8){ var miss = x.n-h[x.c]; if(miss>0) want[x.c] += 2+1/miss; } else { var b = 0; for(var c=1;c<8;c++) if(h[c]>h[b]) b = c; want[b] += 1.2; } });
    var f = A.filter(function(m){ return m.t==='face'; }).map(function(m){ var c = v.face[m.i]; return {m:m, s:c===8 ? 2.4 : want[c]+Math.random()*(level==='easy'?3:.3)}; }).sort(function(a,b){ return b.s-a.s; });
    if(f.length && f[0].s>=1.8) return f[0].m; var d = A.filter(function(m){ return m.t==='deck'; })[0]; return d || (f.length ? f[0].m : A[0]);
  }
  var G = {id:'rails', title:'Iron Rails', minPlayers:2, maxPlayers:4, setup:setup, turn:function(s){ return s.over || s.phase==='start' ? -1 : s.t; }, legalMoves:legalMoves, isLegal:isLegal, applyMove:applyMove, winner:K.winner, view:view, bot:bot, CITIES:C, ROUTES:R, TICKETS:TK, PTS:PTS, payable:payable, linked:linked, cards:cards, randomGames:40};
  if(typeof module!=='undefined' && module.exports) module.exports = G; else root.Rails = G;
})(this);
