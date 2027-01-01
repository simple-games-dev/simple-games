/* The Seedbearers — an original co-operative journey in the standard shape (README.md). The writing is in story.js.
   A company of four (three when three play) carries the last living seed through the lands to the garden. All cards lie open.
   At a trial every traveller plays one card. Cards of the right suit count their number, all others count 1. Reach the number together.
   Whoever played the LOWEST number takes the harm (ties: the one who played first). If that is the one carrying the seed, the seed shrinks too.
   The seed (s.grow) makes its carrier stronger, is needed at the end, and is what the Scythers cut: no leaf left and a failed Scyther attack loses the game.
   Cards: suit*10+number (1-8); 43 and 45 are Kindness, any suit. s.tr: travellers {r,hp,h:[cards]}; seat of traveller i = i % n.
   Moves: {t:'hero',p,i,r}; road: {t:'go',to} {t:'give',w} {t:'use',k,w?}; trial: {t:'play',w,c} {t:'hold',w} {t:'use',k:'rope'}; {t:'camp',i}; {t:'opt',i,w?,c?}; {t:'gift',i} */
(function(root){
  var node = typeof module!=='undefined' && module.exports, K = node ? require('../../shared/sg-logic.js') : root.SGLogic, D = node ? require('./story.js') : root.SeedStory;
  var HARD = [null,{n:'A mild autumn',add:0,gap:6},{n:'An early frost',add:1.2,gap:5},{n:'A hard winter',add:2.4,gap:5},{n:'The last winter',add:3.8,gap:4}], ROWS = 4, MAXG = 6, LEAD = 8, X = {t:17, g:24, h:20, e:22};
  function note(s, o){ s.fxq.push(o); }
  function su(c){ return Math.floor(c/10); }
  function num(c){ return c%10; }
  function up(t){ return t.hp>0; }
  function own(s, i){ return i%s.n; }
  function has(s, k){ return s.gifts.indexOf(k)>=0; }
  function full(s, i){ return D.HERO[s.tr[i].r].hp+(s.tr.length===3?1:0); }     // a company of three is a little tougher
  function limit(s){ return 6+(has(s, 'boots')?1:0); }
  function alive(s){ return K.range(s.tr.length).filter(function(i){ return s.tr[i].hp>0; }); }
  function fits(tr, c){ return c>40 || tr.su.indexOf(su(c))>=0; }
  // what a card adds when traveller w plays it here
  function worth(s, w, c, tr){ var t = s.tr[w], H = D.HERO[t.r], v; tr = tr||s.trial; if(!fits(tr, c)) v = has(s, 'songs') ? 2 : 1; else v = num(c)+(c<40 && H.su===su(c) ? 2 : 0)+(c>40 && has(s, 'whistle') ? 3 : 0); if(w===s.bear) v += s.grow+(t.r==='tam'?2:0); return v; }
  function total(s, tr){ tr = tr||s.trial; return tr.add+tr.pl.reduce(function(a, q){ return a+(q.c ? worth(s, q.w, q.c, tr) : 0); }, 0); }
  function lowest(pl){ var b = null; pl.forEach(function(q){ if(!b || num(q.c)<num(b.c)) b = q; }); return b; }

  function setup(n, o){
    o = o || {}; var s = K.base(n, o), m = n===3?3:4; s.hard = Math.max(1, Math.min(4, o.hard||1)); s.line = o.line==='long'?'long':'short'; s.lands = s.line==='long'?3:2; s.daily = o.daily||null; s.fxq = []; s.ph = 'hero'; s.land = 0; s.step = 0; s.grow = 2; s.bear = 0; s.gap = HARD[s.hard].gap; s.gifts = []; s.opt = []; s.pack = {water:1, bread:1, rope:1, smoke:0}; s.trial = null; s.evt = null; s.out = null; s.won = false; s.score = 0; s.at = -1; s.map = []; s.lost = [];
    s.stats = {trials:0, passed:0, hunts:0}; s.deck = []; for(var u=0;u<4;u++) for(var v=1;v<=8;v++) s.deck.push(u*10+v); s.deck.push(43, 43, 45, 45); K.shuffle(s, s.deck); s.bin = []; s.meets = K.shuffle(s, K.range(D.MEET.length)); s.tr = K.range(m).map(function(){ return {r:null, hp:0, h:[]}; }); K.log(s, 'The last seed in the world fits in a matchbox. It is still warm.'); return s;
  }
  function draw(s, w, k){ var t = s.tr[w], n = 0; if(!up(t)) return; while(k-->0 && t.h.length<limit(s)){ if(!s.deck.length){ if(!s.bin.length) break; s.deck = K.shuffle(s, s.bin); s.bin = []; } t.h.push(s.deck.pop()); n++; } t.h.sort(function(a, b){ return a-b; }); if(n) note(s, {t:'draw', w:w, n:n}); }
  // a new land: three lanes, four rows, then the gate. Node {k, x: row, y: lane, su:[suits], rw: reward, v: which text, to:[nodes]}
  function chart(s){
    var M = s.map = [], x, y, i; for(x=0;x<ROWS;x++){ var kinds = x===0 ? ['trial','trial','trial'] : K.shuffle(s, x===1 ? ['trial','meet','trial'] : x===2 ? ['trial','spring','meet'] : ['camp','trial','camp']), suits = K.shuffle(s, [0,1,2,3]); for(y=0;y<3;y++){ var k = kinds[y], nd = {k:k, x:x, y:y, su:[], rw:'', v:K.int(s, 2), to:[]}; if(k==='trial'){ nd.su = [suits[y]]; if(K.rand(s)<.3) nd.su.push(suits[3]); nd.rw = ['water','bread','rope','smoke','lead','draw','heal'][K.int(s, 7)]; } M.push(nd); } }
    M.push({k:'gate', x:ROWS, y:1, su:D.GATE[gate(s)].su.slice(), rw:'gift', v:0, to:[]});
    for(x=0;x<ROWS;x++) for(y=0;y<3;y++){ i = x*3+y; if(x===ROWS-1) M[i].to = [ROWS*3]; else { M[i].to = [i+3]; if(y===1){ M[i].to.push(i+(K.rand(s)<.5?2:4)); if(K.rand(s)<.4) M[i].to = [i+2, i+3, i+4]; } else if(K.rand(s)<.75) M[i].to.push((x+1)*3+1); } M[i].to.sort(function(a, b){ return a-b; }); }
    s.at = -1; if(has(s, 'mule')){ s.pack.rope++; s.pack.bread++; } note(s, {t:'land', n:s.land}); K.log(s, D.LAND[gate(s)].n+'. '+D.LAND[gate(s)].tx);
  }
  function gate(s){ return s.line==='short' && s.land===1 ? 2 : s.land; }     // the short journey skips the mountains
  function need(s, base){ var m = s.tr.length, a = alive(s).length, v = (base+HARD[s.hard].add)*(m===3?.76:1)*(1-(m-a)*.17); if(s.tr.some(function(t){ return t.r==='petra' && up(t); })) v--; return Math.max(3, Math.round(v)); }
  function open(s, k, suits, base, harm, o){ s.trial = Object.assign({k:k, su:suits, need:need(s, base), harm:harm, add:0, pl:[], rw:'', v:0}, o||{}); s.ph = 'trial'; s.stats.trials++; note(s, {t:'trial', k:k}); }
  function hunt(s){ s.stats.hunts++; open(s, 'hunt', [3,0], X.h+s.land*3-(has(s, 'knife')?5:0), 2); }
  function back(s, n){ s.gap = Math.min(LEAD, s.gap+n+(has(s, 'cloaks')?1:0)); note(s, {t:'gap', n:n}); }
  function near(s, n){ s.gap = Math.max(0, s.gap-n); note(s, {t:'gap', n:-n}); }
  function grow(s, n){ s.grow = Math.max(0, Math.min(MAXG, s.grow+n)); note(s, {t:'grow', n:n}); }
  function heal(s, w, n){ var t = s.tr[w]; if(!up(t)) return; t.hp = Math.min(full(s, w), t.hp+n); note(s, {t:'heal', w:w}); }
  function harm(s, w, n){
    var t = s.tr[w]; if(!up(t) || n<=0) return; t.hp = Math.max(0, t.hp-n); note(s, {t:'hurt', w:w, n:n}); if(up(t)) return;
    s.bin = s.bin.concat(t.h); t.h = []; s.lost.push(w); K.log(s, D.HERO[t.r].n+' stays behind, and leads the Scythers away from you.'); note(s, {t:'stay', w:w}); back(s, 4); var l = alive(s); if(!l.length) return lose(s, 'Nobody is left to carry it. Somewhere on the road, the matchbox lies open.'); if(s.bear===w){ s.bear = l.sort(function(a, b){ return s.tr[b].hp-s.tr[a].hp; })[0]; note(s, {t:'bear', w:s.bear}); }
  }
  function lose(s, text){ if(s.over) return; s.won = false; tot(s); K.finish(s, [], text); }
  function tot(s){ s.score = Math.round((s.land*25+s.stats.passed*5+(s.won ? 60+s.grow*10+s.tr.reduce(function(a, t){ return a+t.hp; }, 0)*3 : 0))*(1+(s.hard-1)*.35)); }
  function effect(s, w, text){ text.split(' ').forEach(function(x){ if(!x || s.over) return; var n; if(D.ITEM[x]){ s.pack[x]++; note(s, {t:'item', k:x}); } else if(x==='draw' || x==='draw2'){ alive(s).forEach(function(i){ draw(s, i, x==='draw'?1:2); }); } else if(x==='lead') back(s, 2); else if(x==='heal') alive(s).forEach(function(i){ heal(s, i, 1); }); else if(x.slice(0, 2)==='hp') harm(s, w, +x.slice(3)); else if(x.slice(0, 3)==='all'){ n = +x.slice(3); alive(s).forEach(function(i){ if(n<0) harm(s, i, -n); else heal(s, i, n); }); } else if(x.slice(0, 3)==='gap'){ n = +x.slice(3); if(n<0) near(s, -n); else back(s, n); } else if(x.slice(0, 4)==='grow') grow(s, +x.slice(4)); }); }
  function arrive(s){     // open what is at this node
    var q = s.map[s.at], d = s.land*5+q.x; if(q.k==='trial') open(s, 'trial', q.su, X.t+d*.9+(q.su.length>1?2:0), q.x>1?2:1, {rw:q.rw, v:q.v}); else if(q.k==='gate') open(s, 'gate', q.su, X.g+s.land*3.5, 2, {rw:'gift'}); else if(q.k==='meet'){ s.evt = s.meets.length ? s.meets.shift() : 0; s.ph = 'meet'; } else if(q.k==='camp') s.ph = 'camp'; else { s.pack.water++; note(s, {t:'item', k:'water'}); alive(s).forEach(function(i){ heal(s, i, 1); }); K.log(s, 'A spring. Everyone drinks, and the bottles are full.'); s.ph = 'road'; }
  }
  function resolve(s){
    var T = s.trial, sum = total(s), ok = sum>=T.need, lo = lowest(T.pl), i; T.pl.forEach(function(q){ if(q.c) s.bin.push(q.c); }); s.trial = null; s.out = {k:'trial', ok:ok?1:0, sum:sum, need:T.need, w:lo.w, harm:0, tk:T.k, su:T.su.slice(), v:T.v}; note(s, {t:ok?'pass':'fail', k:T.k});
    var h = T.harm+(ok?0:1); if(has(s, 'scarf') && num(lo.c)>=4) h = 0; s.out.harm = h; if(ok) s.stats.passed++;
    K.log(s, (ok ? 'You make it, ' : 'It goes wrong, ')+sum+' of '+T.need+'. '+(h ? D.HERO[s.tr[lo.w].r].n+' takes '+h+' harm.' : 'Nobody is hurt.'));
    if(h){ if(lo.w===s.bear && s.grow>0) grow(s, -1); if(s.tr[lo.w].r==='hale') draw(s, lo.w, 2); harm(s, lo.w, h); } if(s.over) return;
    alive(s).forEach(function(w){ draw(s, w, 1+(T.pl.some(function(q){ return q.w===w && !q.c; }) ? 1 : 0)); });
    if(T.k==='hunt'){ if(!ok){ if(s.grow<=0) return lose(s, 'The blades close over the matchbox. After that the world is very tidy, and very quiet.'); grow(s, -2); } s.gap = ok ? 5 : 4; note(s, {t:'gap', n:5}); arrive(s); return; }
    if(T.k==='end0'){ if(!ok) grow(s, -2); open(s, 'end1', D.END[1].su, X.e+2+s.lands*2, 1); return; }
    if(T.k==='end1'){ if(ok){ s.won = true; tot(s); K.finish(s, K.range(s.n), 'It takes root. '+alive(s).length+' of '+s.tr.length+' travellers stand around it, and the first leaf opens.'); } else if(s.grow>=3){ grow(s, -3); open(s, 'end1', D.END[1].su, X.e-1+s.lands*2, 1); } else lose(s, 'You sing until the morning. The ground stays ground.'); return; }
    if(ok) { if(T.rw && T.rw!=='gift') effect(s, lo.w, T.rw); if(sum>=T.need+6) alive(s).forEach(function(w){ draw(s, w, 1); }); } else near(s, 1);
    if(T.k==='gate'){ s.opt = K.shuffle(s, Object.keys(D.GIFT).filter(function(k){ return !has(s, k); })).slice(0, 3); s.ph = 'gift'; } else s.ph = 'road';
  }

  function seat(s){ if(s.ph==='trial'){ var T = s.trial, l = alive(s).filter(function(w){ return !T.pl.some(function(q){ return q.w===w; }); }), f = s.step%s.tr.length; l.sort(function(a, b){ return (a-f+8)%s.tr.length-(b-f+8)%s.tr.length; }); return own(s, l[0]); } return own(s, s.bear); }
  function legalMoves(s, p){
    var o = [], i; if(s.over) return o;
    if(s.ph==='hero'){ for(var q=0;q<s.n;q++){ if(p>=0 && p!==q) continue; for(i=q;i<s.tr.length;i+=s.n) if(!s.tr[i].r){ Object.keys(D.HERO).forEach(function(r){ if(!s.tr.some(function(t){ return t.r===r; })) o.push({t:'hero', p:q, i:i, r:r}); }); break; } } return o; }
    var at = seat(s); if(p>=0 && p!==at) return o;
    if(s.ph==='trial'){ alive(s).forEach(function(w){ if(own(s, w)!==at || s.trial.pl.some(function(q){ return q.w===w; })) return; s.tr[w].h.forEach(function(c, x, a){ if(a.indexOf(c)===x) o.push({t:'play', w:w, c:c}); }); o.push({t:'hold', w:w}); }); if(s.pack.rope) o.push({t:'use', k:'rope'}); }
    else if(s.ph==='road'){ (s.at<0 ? [0,1,2] : s.map[s.at].to).forEach(function(j){ o.push({t:'go', to:j}); }); alive(s).forEach(function(w){ if(w!==s.bear) o.push({t:'give', w:w}); if(s.pack.bread && s.tr[w].hp<full(s, w)) o.push({t:'use', k:'bread', w:w}); }); if(s.pack.water && s.grow<MAXG) o.push({t:'use', k:'water'}); if(s.pack.smoke && s.gap<LEAD) o.push({t:'use', k:'smoke'}); }
    else if(s.ph==='camp') o = [{t:'camp', i:0}, {t:'camp', i:1}, {t:'camp', i:2}];
    else if(s.ph==='gift') s.opt.forEach(function(_, i){ o.push({t:'gift', i:i}); });
    else if(s.ph==='meet'){ var E = D.MEET[s.evt]; [E.a, E.b].forEach(function(x, i){ if(!x[1]) o.push({t:'opt', i:i}); else alive(s).forEach(function(w){ s.tr[w].h.forEach(function(c, y, a){ if(a.indexOf(c)===y) o.push({t:'opt', i:i, w:w, c:c}); }); }); }); }
    return o;
  }
  function applyMove(s, m){
    s.fxq = []; var t, x, v; if(s.ph!=='trial' || m.t==='play' && !s.trial.pl.length) s.out = null;
    if(m.t==='hero'){ t = s.tr[m.i]; t.r = m.r; t.hp = full(s, m.i); K.log(s, D.HERO[m.r].n+', '+D.HERO[m.r].job+', joins.'); if(s.tr.every(function(q){ return q.r; })){ s.tr.forEach(function(_, i){ draw(s, i, 5); }); s.ph = 'road'; chart(s); } }
    else if(m.t==='play' || m.t==='hold'){ var c = m.t==='play' ? m.c : 0; if(c) s.tr[m.w].h.splice(s.tr[m.w].h.indexOf(c), 1); s.trial.pl.push({w:m.w, c:c}); note(s, {t:'card', w:m.w, c:c}); if(s.trial.pl.length>=alive(s).length) resolve(s); }
    else if(m.t==='use'){ s.pack[m.k]--; K.log(s, D.ITEM[m.k].n+' used.'); note(s, {t:'used', k:m.k}); if(m.k==='rope') s.trial.add += 5; else if(m.k==='water') grow(s, 1); else if(m.k==='bread') heal(s, m.w, 2+(has(s, 'bread')?1:0)); else back(s, 2); }
    else if(m.t==='give'){ s.bear = m.w; note(s, {t:'bear', w:m.w}); K.log(s, D.HERO[s.tr[m.w].r].n+' carries the seed.'); }
    else if(m.t==='go'){ s.at = m.to; s.step++; note(s, {t:'walk', to:m.to}); near(s, 1+(s.grow>=5 || (s.grow>=3 && s.step%2===0) ? 1 : 0)); if(s.gap<=0) hunt(s); else arrive(s); }
    else if(m.t==='camp'){ v = has(s, 'hive')?1:0; if(m.i===0) alive(s).forEach(function(i){ heal(s, i, 2+v); }); else { if(v) alive(s).forEach(function(i){ heal(s, i, 1); }); if(m.i===1) alive(s).forEach(function(i){ draw(s, i, 2); }); else back(s, 3); } K.log(s, ['You sleep until the sun is up.','You sort the packs by firelight.','No fire tonight. You walk until the moon is down.'][m.i]); s.ph = 'road'; }
    else if(m.t==='gift'){ x = s.opt[m.i]; s.gifts.push(x); s.opt = []; note(s, {t:'gift', k:x}); K.log(s, 'A gift for the road: '+D.GIFT[x].n+'.'); if(x==='boots') alive(s).forEach(function(i){ draw(s, i, 1); }); if(x==='soil') grow(s, 2); if(x==='bread') alive(s).forEach(function(i){ heal(s, i, 2); });
      s.land++; if(s.land>=s.lands){ note(s, {t:'garden'}); open(s, 'end0', D.END[0].su, X.e+s.lands*2, 2); } else { s.ph = 'road'; alive(s).forEach(function(i){ draw(s, i, 1); }); chart(s); } }
    else if(m.t==='opt'){ var E = D.MEET[s.evt], op = m.i ? E.b : E.a, ok = 1, die = 0; if(op[1]){ t = s.tr[m.w]; t.h.splice(t.h.indexOf(m.c), 1); s.bin.push(m.c); die = 1+K.int(s, 6); ok = num(m.c)+die+(m.c>40 || su(m.c)===op[2] ? 2 : 0)>=op[1] ? 1 : 0; } s.out = {k:'meet', e:s.evt, i:m.i, ok:ok, die:die, w:m.w===undefined?-1:m.w, c:m.c||0}; s.evt = null; s.ph = 'road'; note(s, {t:ok?'yes':'no'}); effect(s, m.w===undefined?s.bear:m.w, ok ? op[4] : op[6]); if(!s.over && s.gap<=0) s.gap = 1; }
    K.ev(s, m.t, {});
  }
  function view(s){ var v = K.clone(s); v.rng = 1; v.deck = s.deck.map(function(){ return 0; }); v.meets = []; return v; }

  // ---------------------------------------------------------------- the computer: everything is open, so it tries every way to play the cards that are left
  function plan(v, easy){
    var T = v.trial, left = alive(v).filter(function(w){ return !T.pl.some(function(q){ return q.w===w; }); }), best = null, top = -1e9, base = total(v), hs = left.map(function(w){ return v.tr[w].h.filter(function(c, x, a){ return a.indexOf(c)===x; }).concat([0]); });
    var big = T.k==='end0' || T.k==='end1' ? 60 : T.k==='hunt' ? 26+(v.grow<2?40:0) : T.k==='gate' ? 16 : 13, wv = left.map(function(w, i){ return hs[i].map(function(c){ return c ? worth(v, w, c, T) : 0; }); });
    (function go(i, sum, pick, cost){
      if(i===left.length){ var pl = T.pl.concat(left.map(function(w, j){ return {w:w, c:pick[j]}; })), lo = lowest(pl), ok = sum>=T.need, h = T.harm+(ok?0:1); if(has(v, 'scarf') && num(lo.c)>=4) h = 0; var hp = v.tr[lo.w].hp, sc = (ok ? big : 0)-cost-h*(hp<=h ? 14 : hp-h===1 ? 5 : 3)-(lo.w===v.bear && h ? 5 : 0)-(ok ? 0 : Math.min(6, (T.need-sum)*.1)); if(sc>top){ top = sc; best = pick.slice(); } return; }
      hs[i].forEach(function(c, j){ pick[i] = c; go(i+1, sum+wv[i][j], pick, cost+(c ? num(c)*.42+(c>40?1:0) : -.6)); });
    })(0, base, [], 0); return {w:left, c:best, v:top, sum:base+left.reduce(function(a, w, i){ return a+(best[i] ? worth(v, w, best[i], T) : 0); }, 0)};
  }
  function guess(v, suits, want){ var l = alive(v), t = l.map(function(w){ return Math.max.apply(null, v.tr[w].h.concat([0]).map(function(c){ return c ? worth(v, w, c, {su:suits}) : 0; })); }).reduce(function(a, b){ return a+b; }, 0); return t-want; }
  function bot(v, p, level){
    var all = legalMoves(v, p); if(all.length<2) return all[0]; var easy = level==='easy', get = function(t, k){ return all.filter(function(m){ return m.t===t && (k===undefined || m.k===k); })[0]; };
    if(v.ph==='hero'){ var W = ['juno','bo','mirelle','ansel','petra','dov','hale','tam']; for(var i=0;i<8;i++){ var q = all.filter(function(m){ return m.r===W[i]; })[0]; if(q) return q; } }
    if(v.ph==='trial'){ var P = plan(v); if(get('use', 'rope') && P.sum<v.trial.need && P.sum+5>=v.trial.need) return get('use', 'rope'); var mine = all.filter(function(m){ return m.t==='play' || m.t==='hold'; }).map(function(m){ return m.w; }), j = P.w.filter(function(w){ return mine.indexOf(w)>=0; })[0]; if(easy && v.trial.pl.length<2) { var hi = all.filter(function(m){ return m.t==='play' && m.w===j; }).sort(function(a, b){ return worth(v, j, b.c)-worth(v, j, a.c); })[0]; if(hi) return hi; } var c = P.c[P.w.indexOf(j)]; return c ? {t:'play', w:j, c:c} : {t:'hold', w:j}; }
    if(v.ph==='camp'){ var low = Math.min.apply(null, alive(v).map(function(w){ return v.tr[w].hp; })), miss = alive(v).reduce(function(a, w){ return a+full(v, w)-v.tr[w].hp; }, 0), cards = alive(v).reduce(function(a, w){ return a+v.tr[w].h.length; }, 0); return {t:'camp', i:v.gap<=2 ? 2 : low<=2 || miss>=5 ? 0 : cards<alive(v).length*5 ? 1 : 2}; }
    if(v.ph==='gift'){ var G = ['songs','scarf','cloaks','boots','soil','petals','hive','bread','whistle','mule','knife']; return all.slice().sort(function(a, b){ return G.indexOf(v.opt[a.i])-G.indexOf(v.opt[b.i]); })[0]; }
    var val = function(text, w){ return (text||'').split(' ').reduce(function(a, x){ var n; if(!x) return a; if(D.ITEM[x]) return a+2; if(x==='draw') return a+2; if(x==='draw2') return a+4; if(x==='lead') return a+2; if(x==='heal') return a+2; if(x.slice(0, 2)==='hp') return a-(v.tr[w].hp<2 ? 12 : 3); n = +x.slice(3); if(x.slice(0, 3)==='all') return a+(n<0 ? (alive(v).some(function(i){ return v.tr[i].hp<2; }) ? -15 : -7) : 3); if(x.slice(0, 3)==='gap') return a+n*(v.gap<4?1.6:.8); return a+(+x.slice(4))*(v.grow>4?1:3); }, 0); };
    if(v.ph==='meet'){ var E = D.MEET[v.evt]; return all.map(function(m){ var o = m.i ? E.b : E.a; if(!o[1]) return {m:m, s:val(o[4], v.bear)}; var P = Math.max(0, Math.min(1, (7-(o[1]-num(m.c)-(m.c>40||su(m.c)===o[2]?2:0)))/6)); return {m:m, s:P*val(o[4], m.w)+(1-P)*val(o[6], m.w)-num(m.c)*.4}; }).sort(function(a, b){ return b.s-a.s; })[0].m; }
    // on the road
    var hurt = all.filter(function(m){ return m.k==='bread'; }).sort(function(a, b){ return v.tr[a.w].hp-v.tr[b.w].hp; })[0]; if(hurt && v.tr[hurt.w].hp<=2) return hurt; if(get('use', 'smoke') && v.gap<=2) return get('use', 'smoke'); if(get('use', 'water') && (v.grow<4 || v.at>=9 && v.land===v.lands-1)) return get('use', 'water');
    var tam = alive(v).filter(function(w){ return v.tr[w].r==='tam'; })[0]; if(tam!==undefined && v.bear!==tam && v.tr[tam].h.length>1) return {t:'give', w:tam};
    return all.filter(function(m){ return m.t==='go'; }).map(function(m){ var q = v.map[m.to], s = 0, d = v.land*5+q.x; if(q.k==='trial') s = Math.min(6, guess(v, q.su, need(v, X.t+d*.9)))*.7+val(q.rw, v.bear)*.8-1; else if(q.k==='camp') s = 5; else if(q.k==='spring') s = 5; else if(q.k==='meet') s = 3; return {m:m, s:s+(easy ? (m.to*7%5) : 0)}; }).sort(function(a, b){ return b.s-a.s; })[0].m;
  }
  var G = {id:'seedbearers', title:'The Seedbearers', minPlayers:1, maxPlayers:4, randomGames:80, randomPlies:4000, setup:setup, turn:function(s){ return s.over || s.ph==='hero' ? -1 : seat(s); }, legalMoves:legalMoves, applyMove:applyMove, winner:K.winner, view:view, bot:bot,
    D:D, HARD:HARD, ROWS:ROWS, MAXG:MAXG, LEAD:LEAD, su:su, num:num, worth:worth, total:total, lowest:lowest, fits:fits, alive:alive, own:own, X:X, gate:gate, limit:limit, full:full, needOf:need};
  if(node) module.exports = G; else root.Seedbearers = G;
})(this);
