/* Saltcrown — an original game of rival houses for 2 to 4 in the standard shape (README.md). The writing is in story.js.
   Every round the houses take turns sending cards FACE DOWN to five places. Everybody sees how many, nobody sees which.
   When all have passed, the cards are turned over: the strongest house takes the place, the second gets a little. Ties: fewer crowns, then who came first.
   Once a round a house may pay 1 water to call a storm at a place where it and somebody else have cards: that place is turned over at once and closes.
   Salt hires better cards. Water adds 2 strength anywhere, in the open. Who wears the Saltcrown gets 1 crown (point) every round.
   s.pl: {r house, hand, deck, bin (lists of card names), salt, water, pts, out, horn (storms left), more (extra cards next round)}
   s.pc: five places {cards:[{p,k}], add:[surge per seat], open, res:{win,sec,storm}|null, sum:[strength per seat]}
   Moves: {t:'house',p,r} (all at once); {t:'put',k,at} {t:'surge',at} {t:'storm',at} {t:'pass'}; market: {t:'buy',i} {t:'done'} */
(function(root){
  var node = typeof module!=='undefined' && module.exports, K = node ? require('../../shared/sg-logic.js') : root.SGLogic, D = node ? require('./story.js') : root.SaltStory;
  var START = ['hand','hand','hand','hand','harp','harp','cart','mirage'], ROUNDS = {short:5, long:8}, HAND = 5, ROW = 5;
  function note(s, o){ s.fxq.push(o); }
  function price(s, p, k){ return Math.max(0, D.CARD[k].c-(s.pl[p].r==='brine'?1:0)-(s.tide==='fair'?1:0)); }
  function gain(s, p, g, mul){ if(!g) return; var P = s.pl[p]; mul = mul||1; Object.keys(g).forEach(function(k){ var v = g[k]*mul; if(k==='salt') P.salt += v; else if(k==='water') P.water += v; else if(k==='pts') P.pts += v; else if(k==='card') P.more += v; else if(k==='cull') cull(s, p); }); }
  // send the weakest starting card home
  function cull(s, p){ var P = s.pl[p], pick = null; ['hand','mirage','harp','cart'].some(function(k){ return ['bin','deck'].some(function(z){ var i = P[z].indexOf(k); if(i>=0 && P.bin.length+P.deck.length+P.hand.length>5){ P[z].splice(i, 1); pick = k; return true; } return false; }); }); if(pick) note(s, {t:'cull', p:p, k:pick}); }
  function setup(n, o){
    o = o || {}; var s = K.base(n, o); s.line = o.line==='long'?'long':'short'; s.rounds = ROUNDS[s.line]; s.round = 0; s.ph = 'house'; s.t = 0; s.first = K.int(s, n); s.fxq = []; s.crown = -1; s.tide = ''; s.tn = 0; s.wreck = null; s.done = [];
    s.pl = K.range(n).map(function(){ return {r:null, hand:[], deck:K.shuffle(s, START.slice()), bin:[], salt:2, water:1, pts:0, out:false, horn:0, more:0, won:0}; }); s.pc = []; s.row = [];
    var all = []; Object.keys(D.CARD).forEach(function(k){ if(D.CARD[k].c){ all.push(k); if(D.CARD[k].c<5) all.push(k); } }); s.pile = K.shuffle(s, all); s.tides = [0].concat(K.shuffle(s, K.range(D.TIDE.length-1).map(function(i){ return i+1; }))); fill(s); K.log(s, 'The sea left two hundred years ago. It did not say when it would be back.'); return s;
  }
  function fill(s){ while(s.row.length<ROW && s.pile.length){ var i = 0; if(s.round<2) for(var j=0;j<s.pile.length;j++) if(D.CARD[s.pile[j]].c<5){ i = j; break; } s.row.push(s.pile.splice(i, 1)[0]); } }
  function draw(s, p, k){ var P = s.pl[p]; while(k-->0){ if(!P.deck.length){ if(!P.bin.length) return; P.deck = K.shuffle(s, P.bin); P.bin = []; } P.hand.push(P.deck.pop()); } P.hand.sort(function(a, b){ return D.CARD[a].s-D.CARD[b].s || (a<b?-1:1); }); }
  function round(s){
    s.round++; s.tn = s.tides[(s.round-1)%s.tides.length]; s.tide = D.TIDE[s.tn].k; var tier = s.round===s.rounds ? 2 : s.round*3>s.rounds*1.2 ? 1 : 0, l = D.WRECK[tier], w = K.int(s, l.length); if(s.wreck && s.wreck.a===tier && s.wreck.b===w) w = (w+1)%l.length; s.wreck = {a:tier, b:w};
    s.pc = K.range(5).map(function(){ return {cards:[], add:K.range(s.n).map(function(){ return 0; }), open:true, res:null, sum:[]}; });
    s.pl.forEach(function(P, p){ P.out = false; P.horn = 1; if(P.r==='lantern') P.water++; if(s.tide==='moon') P.water++; draw(s, p, HAND+Math.min(3, P.more)+(s.tide==='dusk'?1:0)); P.more = 0; });
    s.ph = 'play'; s.t = s.first; note(s, {t:'round', n:s.round}); K.log(s, 'Round '+s.round+': '+D.TIDE[s.tn].n+'. The wreck is '+D.WRECK[tier][w].n+'.');
  }
  // the strength of every house at a place, cards turned over
  function power(s, at, storm){
    var q = s.pc[at], sum = K.range(s.n).map(function(p){ return q.add[p]; }), low = Math.min.apply(null, s.pl.map(function(P){ return P.pts; })), top = K.range(s.n).map(function(){ return 0; }), bane = K.range(s.n).map(function(){ return 0; });
    q.cards.forEach(function(c){ if(!c.k) return; var C = D.CARD[c.k], v = C.s, mine = q.cards.filter(function(x){ return x.p===c.p; }).length, P = s.pl[c.p]; if(s.tide==='glass' && v>=6) v = 4; if(C.x==='alone' && mine===1) v += 3; if(C.x==='crowd') v += mine-1; if(C.x==='storm' && storm>=0) v += 3; if(C.x==='calm' && !(storm>=0)) v += 2; if(C.x==='poor' && P.pts===low) v += 3; if(C.x==='guard' && at===4) v += 3; if(C.x==='diver' && at===3) v += 3; if(C.x==='rich') v += Math.min(4, Math.floor(P.salt/3)); if(C.x==='bane') bane[c.p] += 2; sum[c.p] += v; top[c.p] = Math.max(top[c.p], v); });
    bane.forEach(function(b, p){ if(!b) return; var best = -1; top.forEach(function(v, r){ if(r!==p && v>0 && (best<0 || v>top[best])) best = r; }); if(best>=0) sum[best] -= Math.min(b, top[best]); });
    K.range(s.n).forEach(function(p){ var has = q.cards.some(function(c){ return c.p===p; }); if(!has) return; if(at===4 && s.crown===p) sum[p]++; if(storm===p && s.pl[p].r==='eel') sum[p]++; }); return sum;
  }
  function turnover(s, at, storm){
    var q = s.pc[at], sum = power(s, at, storm), come = []; q.cards.forEach(function(c){ if(come.indexOf(c.p)<0) come.push(c.p); });
    var rank = come.slice().sort(function(a, b){ return sum[b]-sum[a] || (at<3 ? (s.pl[b].r==='anchor'?1:0)-(s.pl[a].r==='anchor'?1:0) : 0) || s.pl[a].pts-s.pl[b].pts || come.indexOf(a)-come.indexOf(b); }), W = rank.length ? rank[0] : -1, S = rank.length>1 ? rank[1] : -1;
    q.open = false; q.sum = sum; q.res = {win:W, sec:S, storm:storm}; note(s, {t:'open', at:at, win:W, storm:storm}); if(W<0) return; var M = D.WRECK[s.wreck.a][s.wreck.b];
    q.cards.forEach(function(c){ var C = D.CARD[c.k]; gain(s, c.p, C.any); if(c.p===W) gain(s, c.p, C.win); else gain(s, c.p, C.lose); s.pl[c.p].bin.push(c.k); });
    gain(s, W, D.PLACE[at].w, at===0 && s.tide==='gold' ? 2 : 1); s.pl[W].won++; if(at===3){ var pt = M.p+(s.tide==='bell'?1:0); gain(s, W, {pts:pt}); gain(s, W, M.e); note(s, {t:'pts', p:W, n:pt}); } if(at===4 && s.crown!==W){ s.crown = W; note(s, {t:'crown', p:W}); }
    if(S>=0){ gain(s, S, D.PLACE[at].l); if(at===3 && s.pl[S].r==='whale'){ gain(s, S, {salt:2, water:1}); } } come.forEach(function(p){ if(p===W) return; if(s.pl[p].r==='pearl') s.pl[p].salt++; if(s.tide==='truce') s.pl[p].salt++; });
    K.log(s, (storm>=0 ? 'Storm! ' : '')+K.name(s, W)+' takes '+(at===3 ? M.n : D.PLACE[at].n)+' with '+sum[W]+(S>=0 ? ' against '+sum[S] : '')+'.');
  }
  function canPlay(s, p){ var P = s.pl[p]; return !P.out && (P.hand.length>0 || (P.water>0 && s.pc.some(function(q){ return q.open && q.cards.some(function(c){ return c.p===p; }); }))) && s.pc.some(function(q){ return q.open; }); }
  function next(s){ for(var i=1;i<=s.n;i++){ var p = (s.t+i)%s.n; if(canPlay(s, p)){ s.t = p; return; } s.pl[p].out = true; } close(s); }
  function close(s){
    for(var a=0;a<5;a++) if(s.pc[a].open) turnover(s, a, -1); if(s.crown>=0){ s.pl[s.crown].pts++; note(s, {t:'wear', p:s.crown}); K.log(s, K.name(s, s.crown)+' wears the Saltcrown: 1 crown.'); }
    s.pl.forEach(function(P){ P.bin = P.bin.concat(P.hand); P.hand = []; }); if(s.round>=s.rounds){ end(s); return; }
    s.ph = 'market'; s.done = []; s.t = order(s)[0];
  }
  function order(s){ return K.range(s.n).sort(function(a, b){ return s.pl[a].pts-s.pl[b].pts || (a-s.first+s.n)%s.n-(b-s.first+s.n)%s.n; }); }     // the poorest in crowns chooses first
  function end(s){ var left = s.pl.map(function(P){ return Math.floor(P.salt/5)+Math.floor(P.water/3); }); s.pl.forEach(function(P, p){ P.bonus = left[p]; P.pts += left[p]; }); var sc = s.pl.map(function(P){ return P.pts; }), w = K.best(sc, [s.pl.map(function(P){ return P.salt+P.water; }), s.pl.map(function(_, p){ return s.crown===p?1:0; })]); note(s, {t:'rain'}); K.finish(s, w, 'It rains. '+w.map(function(p){ return D.HOUSE[s.pl[p].r].n; }).join(' and ')+' '+(w.length>1?'share':'takes')+' the throne with '+sc[w[0]]+' crowns.'); }

  function legalMoves(s, seat){
    var o = []; if(s.over) return o;
    if(s.ph==='house'){ s.pl.forEach(function(P, p){ if(P.r || (seat>=0 && seat!==p)) return; Object.keys(D.HOUSE).forEach(function(r){ if(!s.pl.some(function(x){ return x.r===r; })) o.push({t:'house', p:p, r:r}); }); }); return o; }
    var p = s.t, P = s.pl[p]; if(seat>=0 && seat!==p) return o;
    if(s.ph==='market'){ s.row.forEach(function(k, i){ if(price(s, p, k)<=P.salt) o.push({t:'buy', i:i}); }); o.push({t:'done'}); return o; }
    s.pc.forEach(function(q, a){ if(!q.open) return; P.hand.forEach(function(k, i, h){ if(h.indexOf(k)===i) o.push({t:'put', k:k, at:a}); }); if(q.cards.some(function(c){ return c.p===p; })){ if(P.water) o.push({t:'surge', at:a}); if(P.horn && s.tide!=='fog' && (P.water || P.r==='eel') && q.cards.some(function(c){ return c.p!==p; })) o.push({t:'storm', at:a}); } });
    o.push({t:'pass'}); return o;
  }
  function applyMove(s, m){
    s.fxq = []; var p = m.t==='house' ? m.p : s.t, P = s.pl[p];
    if(m.t==='house'){ P.r = m.r; if(m.r==='anchor') P.salt += 3; K.log(s, K.name(s, p)+' leads '+D.HOUSE[m.r].n+'.'); if(s.pl.every(function(x){ return x.r; })) round(s); }
    else if(m.t==='put'){ P.hand.splice(P.hand.indexOf(m.k), 1); s.pc[m.at].cards.push({p:p, k:m.k}); note(s, {t:'put', p:p, at:m.at}); next(s); }
    else if(m.t==='surge'){ P.water--; s.pc[m.at].add[p] += 2; note(s, {t:'surge', p:p, at:m.at}); K.log(s, K.name(s, p)+' pours water at '+D.PLACE[m.at].n+': 2 more strength.'); next(s); }
    else if(m.t==='storm'){ P.horn--; if(P.r!=='eel') P.water--; turnover(s, m.at, p); next(s); }
    else if(m.t==='pass'){ P.out = true; note(s, {t:'pass', p:p}); next(s); }
    else if(m.t==='buy'){ var k = s.row.splice(m.i, 1)[0]; P.salt -= price(s, p, k); (P.r==='brine' ? P.deck : P.bin).push(k); fill(s); note(s, {t:'buy', p:p, k:k}); K.log(s, K.name(s, p)+' hires '+D.CARD[k].n+'.'); }
    else if(m.t==='done'){ s.done.push(p); var l = order(s).filter(function(x){ return s.done.indexOf(x)<0; }); if(l.length) s.t = l[0]; else { if(s.row.length) s.row.shift(); fill(s); s.first = (s.first+1)%s.n; round(s); } }
    K.ev(s, m.t, {});
  }
  function view(s, seat){ var v = K.clone(s); v.rng = 1; if(s.over) return v; v.pile = s.pile.map(function(){ return ''; }); v.tides = []; v.pl.forEach(function(P, p){ P.deck = p===seat ? P.deck.slice().sort() : P.deck.map(function(){ return ''; }); if(p!==seat){ P.hand = P.hand.map(function(){ return ''; }); } }); v.pc.forEach(function(q){ if(q.open) q.cards.forEach(function(c){ if(c.p!==seat) c.k = ''; }); }); return v; }

  // ---------------------------------------------------------------- the computer
  function worth(g, left){ var a = 0; if(g) Object.keys(g).forEach(function(k){ a += g[k]*(k==='salt' ? (left>0?1:.55) : k==='water' ? 1.1 : k==='pts' ? 3.2 : k==='card' ? (left>0?1.3:0) : k==='cull' ? (left>1?1.2:0) : 0); }); return a; }
  function prize(v, p, a){ var left = v.rounds-v.round, M = D.WRECK[v.wreck.a][v.wreck.b]; if(a===3) return (M.p+(v.tide==='bell'?1:0))*4.8+worth(M.e, left); if(a===4) return 3.2*(1+Math.min(left, 2.5)*.55)+(v.crown>=0 && v.crown!==p ? 1.2 : 0); return worth(D.PLACE[a].w, left)*(a===0 && v.tide==='gold'?2:1); }
  function odds(d, unsure){ return 1/(1+Math.exp(-d/unsure)); }
  // how likely is p to win place a with the given cards and surge there
  function chance(v, p, a, cards, add, storm){
    var q = v.pc[a], t = {n:v.n, tide:v.tide, crown:v.crown, pl:v.pl, pc:[]}; t.pc[a] = {add:q.add, cards:q.cards.filter(function(c){ return c.p===p; }).concat(cards.map(function(k){ return {p:p, k:k}; }))}; if(!t.pc[a].cards.length) return {P:0, me:0, d:-9}; var me = power(t, a, storm?p:-1)[p]+add, avg = 1.35+v.round*.34, best = 1, sum = 0;
    for(var r=0;r<v.n;r++){ if(r===p) continue; var m = q.cards.filter(function(c){ return c.p===r; }).length, more = storm || v.pl[r].out ? 0 : v.pl[r].hand.length*.16+(v.pl[r].water?.3:0), e = m*avg+q.add[r]+more*avg+(a===4 && v.crown===r && m ? 1 : 0); if(!m && storm) continue; best *= odds(me-e+(v.pl[p].r==='anchor' && a<3?.3:0), .75+Math.sqrt(m+more)*.95); sum = Math.max(sum, e); } return {P:best, me:me, d:me-sum};
  }
  function bot(v, p, level){
    var all = legalMoves(v, p); if(all.length<2) return all[0]; var easy = level==='easy', hard = level==='hard', P = v.pl[p], left = v.rounds-v.round, rnd = (v.evn*7919+p*104729+v.round*31)%1000/1000;
    if(v.ph==='house') return all[(v.evn*5+p*3+v.first*2)%all.length];
    if(v.ph==='market'){ var best = null, top = easy ? 1.5 : 1; all.forEach(function(m){ if(m.t!=='buy') return; var k = v.row[m.i], C = D.CARD[k], val = C.s*1.05+worth(C.any, left)*1.05+worth(C.win, left)*.5+worth(C.lose, left)*.5+(C.x ? ({alone:1.9, crowd:1, storm:1.2, calm:1.4, bane:1.6, poor:1.1, guard:1.1, diver:1.1, rich:1.2})[C.x] : 0)-price(v, p, k)*.42-.4; if(left<2) val -= price(v, p, k)*.25; if(easy) val += ((v.evn*13+m.i*7)%5)*.8; if(val>top){ top = val; best = m; } }); return best || {t:'done'}; }
    var opt = [], nowP = v.pc.map(function(q, a){ return q.open && q.cards.some(function(c){ return c.p===p; }) ? chance(v, p, a, [], 0, false) : {P:0, me:0, d:-9}; });
    all.forEach(function(m){
      var a = m.at, x; if(m.t==='put'){ var C = D.CARD[m.k], c = chance(v, p, a, [m.k], 0, false), dP = c.P-nowP[a].P, lo = (worth(D.PLACE[a].l, left)+(a===3 && P.r==='whale'?3.1:0))*.55, first = !v.pc[a].cards.some(function(z){ return z.p===p; }); x = dP*(prize(v, p, a)-lo)+(first ? lo*.8 : 0)+c.P*worth(C.win, left)+(1-c.P)*worth(C.lose, left)+worth(C.any, left)-C.s*(.22+P.hand.length*.06); if(C.s===0 && !C.lose) x += .1; }
      else if(m.t==='surge'){ var s2 = chance(v, p, a, [], 2, false); x = (s2.P-nowP[a].P)*prize(v, p, a)-(left>0?1.15:.3); }
      else if(m.t==='storm'){ var st = chance(v, p, a, [], 0, true); var rivals = v.pl.some(function(Q, r){ return r!==p && !Q.out && Q.hand.length; }); x = rivals ? (st.P-nowP[a].P)*prize(v, p, a)-(P.r==='eel'?.1:left>0?1:.3)-(1-st.P)*1.5 : -1; }
      else x = P.hand.length ? -2 : .02; x += (easy ? 2.6 : hard ? .15 : .7)*(((v.evn*37+opt.length*61+p*17)%101)/101-.5); opt.push({m:m, x:x}); });
    return opt.sort(function(a, b){ return b.x-a.x; })[0].m;
  }
  var G = {id:'saltcrown', title:'Saltcrown', minPlayers:2, maxPlayers:4, randomGames:60, randomPlies:4000, setup:setup, turn:function(s){ return s.over || s.ph==='house' ? -1 : s.t; }, legalMoves:legalMoves, applyMove:applyMove, winner:K.winner, view:view, bot:bot, D:D, ROUNDS:ROUNDS, price:price, power:power, order:order};
  if(node) module.exports = G; else root.Saltcrown = G;
})(this);
