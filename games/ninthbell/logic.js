/* The Ninth Bell — an original co-operative mystery in the standard shape (README.md). The writing is in story.js.
   Somebody in the hotel promised the water a thing if it would come. Find out WHO, WHAT they promised and in WHICH ROOM the bell hangs, before it rings nine times.
   Every room hides one sure clue. Every guest tells you one thing: all of them speak the truth except the one who did it, who always lies.
   s.rm: 12 rooms, index floor*4+column: {n:name, c: clue fact|null, done, rum, foe:{k,hp,mx}|null}; s.st: stairs {a,b}; s.water: flooded floors
   s.gs: guests {at, f: what they will say, asked, lost}; s.facts: sure clues found; s.tries: names called out so far {w,m,p,k: how many were right}
   Facts: {k:'w',i,v} trait i of the person; {k:'m',v} not this material; {k:'s',v} size; {k:'f',v} not this floor; {k:'h',v} west 0/east 1 half; {k:'e',v} end room 0/inner room 1;
          {k:'t',a,b,c} one of three people; {k:'c',g,v} guest g is (1) or is not (0) the one; {k:'pg'} a page of the story
   Moves: {t:'hero',p,r} (all at once); {t:'opt',i} event choice; {t:'go',to} {t:'look'} {t:'rum'} {t:'ask',g} {t:'fight'} {t:'rest'} {t:'use',k} {t:'sense',g} {t:'name',w,m} {t:'stand',k} {t:'end'}; on a roll {t:'push'} {t:'ok'} */
(function(root){
  var node = typeof module!=='undefined' && module.exports, K = node ? require('../../shared/sg-logic.js') : root.SGLogic, D = node ? require('./story.js') : root.BellStory;
  var BELLS = 9, HARD = [null,{n:'A quiet night',need:4,foe:0,start:1},{n:'A rough night',need:6,foe:0,start:0},{n:'A black night',need:7,foe:1,start:0},{n:'The worst night',need:9,foe:1,start:-1}], ACTS = [0,5,3,2,2], VAL = [0,0,0,1,1,2];
  function note(s, o){ s.fxq.push(o); }
  function floor(i){ return i>>2; }
  function actor(s){ return s.ph==='event' ? s.lead : s.t; }
  function alive(h){ return !h.gone; }
  function holds(f, w){ switch(f.k){ case 'w': return ((w.w>>f.i)&1)===f.v; case 'm': return D.TOKEN[w.m].m!==f.v; case 's': return D.TOKEN[w.m].s===f.v; case 'f': return floor(w.p)!==f.v; case 'h': return (w.p%4>1?1:0)===f.v; case 'e': return (w.p%4===1||w.p%4===2?1:0)===f.v; case 't': return f.a===w.w||f.b===w.w||f.c===w.w; case 'c': return (f.g===w.w?1:0)===f.v; } return true; }
  // every answer that still fits what is known. talk: also use what the guests said (each is true exactly when its speaker did not do it)
  function worlds(s, talk){ var o = []; for(var w=0;w<8;w++) for(var m=0;m<6;m++) for(var p=0;p<12;p++){ var x = {w:w,m:m,p:p}; if(s.facts.every(function(f){ return holds(f, x); }) && s.tries.every(function(t){ return (t.w===w?1:0)+(t.m===m?1:0)+(t.p===p?1:0)===t.k; }) && (!talk || s.gs.every(function(g, i){ return !g.asked || holds(g.f, x)===(i!==w); }))) o.push(x); } return o; }
  function nb(s, i){ var o = []; if(i%4) o.push(i-1); if(i%4<3) o.push(i+1); s.st.forEach(function(e){ if(e.a===i) o.push(e.b); if(e.b===i) o.push(e.a); }); return o; }
  function dist(s, from){ var d = K.range(12).map(function(){ return 99; }), q = [from]; d[from] = 0; for(var x=0;x<q.length;x++) nb(s, q[x]).forEach(function(j){ if(d[j]===99){ d[j] = d[q[x]]+1; q.push(j); } }); return d; }
  function has(h, k){ return h.it.indexOf(k)>=0; }
  function dry(h){ return h.r==='diver' || has(h, 'skin'); }
  function dice(s, h, k, stand){ var n = D.HERO[h.r][k]; h.it.forEach(function(x){ n += D.ITEM[x][k]||0; }); if(stand) n += s.pages.length; if(h.wh==='heavy') n--; return Math.max(1, Math.min(8, n)); }
  function sum(r){ return r.d.reduce(function(a, v){ return a+VAL[v]; }, 0); }

  function setup(n, o){
    o = o || {}; var s = K.base(n, o); s.hard = Math.max(1, Math.min(4, o.hard||1)); s.daily = o.daily||null; s.fxq = []; s.ph = 'hero'; s.bell = 1; s.water = 0; s.t = 0; s.lead = 0; s.acts = 0; s.roll = null; s.evt = null; s.out = null; s.fin = null; s.facts = []; s.tries = []; s.pages = []; s.won = false; s.score = 0; s.deck = K.shuffle(s, K.range(D.EVENT.length));
    var ids = Object.keys(D.STORY).filter(function(k){ return !o.skip || o.skip.indexOf(k)<0; }); if(!ids.length) ids = Object.keys(D.STORY); s.story = ids[K.int(s, ids.length)]; s.truth = {w:K.int(s, 8), m:K.int(s, 6), p:K.int(s, 12)}; var T = s.truth, tk = D.TOKEN[T.m], fl = floor(T.p);
    var names = D.ROOMS.map(function(l){ return K.shuffle(s, l.slice()); }); s.rm = K.range(12).map(function(i){ return {n:names[floor(i)][i%4], c:null, done:false, rum:false, foe:null}; }); s.st = [0,1].map(function(f){ var a = K.shuffle(s, [0,1,2,3]).slice(0, 2); return a.map(function(c){ return {a:f*4+c, b:f*4+4+c}; }); }).reduce(function(a, b){ return a.concat(b); }, []);
    var tr = function(i){ return {k:'w', i:i, v:(T.w>>i)&1}; }, H = {k:'h', v:T.p%4>1?1:0}, E = {k:'e', v:T.p%4===1||T.p%4===2?1:0}, no = function(k, have, n){ return K.range(3).filter(function(v){ return v!==have; }).map(function(v){ return {k:k, v:v}; }); };
    var cl = [tr(0), tr(1), tr(2)].concat(no('m', tk.m), [{k:'s', v:tk.s}], no('f', fl), [H, E, {k:'pg'}, {k:'pg'}]); K.shuffle(s, cl).forEach(function(c, i){ s.rm[i].c = c; });
    var said = K.shuffle(s, [0,0,1,2,3,4,5,6]), rooms = K.shuffle(s, K.range(12)).slice(0, 8); s.gs = K.range(8).map(function(g){ return {at:rooms[g], f:say(s, said[g], g!==T.w), asked:false, lost:false}; });
    s.he = K.range(n).map(function(){ return {r:null, b:0, v:0, at:s.st[0].a, it:[], wh:null, wnd:false, gone:false, skip:false, free:false, sensed:false, more:0}; }); s.stats = {clues:0, asked:0, foes:0}; K.log(s, 'It has rained for nine days. Somewhere in the hotel a bell rings, once.'); return s;
  }
  function say(s, kind, ok){     // one sentence from a guest: true when ok, otherwise false
    var T = s.truth, tk = D.TOKEN[T.m], i, l, mix = function(have){ var x = K.range(3).filter(function(v){ return v!==have; }); return ok ? x[K.int(s, 2)] : have; };
    if(kind<2){ l = K.shuffle(s, K.range(8).filter(function(g){ return g!==T.w; })).slice(0, ok?2:3); if(ok) l.push(T.w); l.sort(); return {k:'t', a:l[0], b:l[1], c:l[2]}; }
    if(kind===2){ i = K.int(s, 3); return {k:'w', i:i, v:((T.w>>i)&1)^(ok?0:1)}; }
    if(kind===3) return {k:'m', v:mix(tk.m)}; if(kind===4) return {k:'s', v:tk.s^(ok?0:1)}; if(kind===5) return {k:'f', v:mix(floor(T.p))}; return {k:'h', v:(T.p%4>1?1:0)^(ok?0:1)};
  }
  function begin(s){ var h = s.he[s.t]; s.acts = Math.max(1, ACTS[s.n]+h.more); h.more = 0; h.free = true; }
  function hurt(s, p, b, v){
    var h = s.he[p]; if(h.gone) return; if(b>0){ h.b = Math.max(0, h.b-b); note(s, {t:'hurt', p:p, n:b}); } if(v>0){ h.v = Math.max(0, h.v-v); note(s, {t:'fear', p:p, n:v}); }
    if(!h.v){ if(h.wh){ h.gone = true; note(s, {t:'gone', p:p}); K.log(s, K.name(s, p)+' walks into the water, quite calmly, and is not seen again tonight.'); return; } var l = Object.keys(D.WHISPER); h.wh = l[K.int(s, l.length)]; h.v = 3; note(s, {t:'whisper', p:p, k:h.wh}); K.log(s, K.name(s, p)+' hears the bell from the inside: '+D.WHISPER[h.wh].n+'.'); }
    if(!h.b){ if(h.wnd){ h.gone = true; note(s, {t:'gone', p:p}); K.log(s, K.name(s, p)+' is carried up to the roof and cannot go on.'); return; } h.wnd = true; h.b = 3; h.at = K.range(4).map(function(c){ return 8+c; }).filter(function(i){ return s.st.some(function(e){ return e.b===i; }); })[0]; h.skip = true; note(s, {t:'faint', p:p}); K.log(s, K.name(s, p)+' collapses, and wakes up on the top floor.'); }
  }
  function mend(s, p, b, v){ var h = s.he[p], q = D.HERO[h.r]; if(h.gone) return; h.b = Math.min(q.b, h.b+b); h.v = Math.min(q.v, h.v+v); note(s, {t:'heal', p:p}); }
  function learn(s, f, i){ if(f.k==='pg'){ var nx = [0,1,2].filter(function(x){ return s.pages.indexOf(x)<0; })[0]; if(nx!==undefined){ s.pages.push(nx); note(s, {t:'page', n:nx}); } return; } s.facts.push(f); s.stats.clues++; note(s, {t:'clue', f:f, i:i===undefined?-1:i}); }
  function loot(s, p){ var h = s.he[p], l = Object.keys(D.ITEM).filter(function(k){ return !s.he.some(function(x){ return x.it.indexOf(k)>=0; }); }); if(!l.length) return; var k = l[K.int(s, l.length)]; h.it.push(k); note(s, {t:'item', p:p, k:k}); K.log(s, K.name(s, p)+' finds: '+D.ITEM[k].n+'.'); }
  function spawn(s, n){ for(var x=0;x<n;x++){ var lo = Math.min(2, s.water), l = K.range(12).filter(function(i){ return floor(i)<=lo && floor(i)>=lo-1 && !s.rm[i].foe && !s.he.some(function(h){ return !h.gone && h.at===i; }); }); if(!l.length) return; var ks = s.bell<4 ? ['bath','page'] : s.bell<6 ? ['page','choir','bath'] : ['page','choir','long'], k = ks[K.int(s, ks.length)], i = l[K.int(s, l.length)], hp = D.FOE[k].hp+(s.hard>2?1:0); s.rm[i].foe = {k:k, hp:hp, mx:hp}; note(s, {t:'foe', i:i, k:k}); } }
  function heard(s, g){ var q = s.gs[g]; q.asked = true; s.stats.asked++; note(s, {t:'said', g:g}); }
  function effect(s, p, text){ text.split(' ').forEach(function(x){ if(!x) return; var n = +x.slice(2);
    if(x==='item') loot(s, p); else if(x==='foe'){ var at = s.he[p].at; if(!s.rm[at].foe){ var hp = D.FOE.page.hp; s.rm[at].foe = {k:'page', hp:hp, mx:hp}; note(s, {t:'foe', i:at, k:'page'}); } else spawn(s, 1); }
    else if(x==='clue'){ var l = K.range(12).filter(function(i){ return !s.rm[i].done && s.rm[i].c && s.rm[i].c.k!=='pg'; }); if(!l.length) l = K.range(12).filter(function(i){ return s.rm[i].c && s.rm[i].c.k!=='pg' && s.rm[i].wet; }); if(l.length){ var i = l[K.int(s, l.length)]; s.rm[i].wet = false; learn(s, s.rm[i].c); s.rm[i].done = true; } else mend(s, p, 0, 2); }
    else if(x==='page') learn(s, {k:'pg'}); else if(x==='guest'){ var g = K.range(8).filter(function(i){ return !s.gs[i].asked && !s.gs[i].lost; }); if(g.length) heard(s, g[K.int(s, g.length)]); } else if(x==='slow') s.he[p].more--; else if(x==='quick') s.he[p].more++;
    else if(x==='all-n1') s.he.forEach(function(h, q){ hurt(s, q, 0, 1); }); else if(x[0]==='b'){ if(x[1]==='-') hurt(s, p, n, 0); else mend(s, p, n, 0); } else if(x[0]==='n'){ if(x[1]==='-') hurt(s, p, 0, n); else mend(s, p, 0, n); } }); }
  function rise(s){ if(s.water>=2) return; var f = s.water++; note(s, {t:'flood', f:f}); K.log(s, 'The water takes the '+D.FLOOR[f]+'.'); K.range(4).forEach(function(c){ var r = s.rm[f*4+c]; if(!r.done){ r.done = true; r.wet = true; } r.rum = true; }); s.gs.forEach(function(g, i){ if(!g.asked && floor(g.at)===f){ g.lost = true; note(s, {t:'lost', g:i}); K.log(s, D.GUEST[i].n+' is taken by the water.'); } }); }
  function lose(s, text){ s.won = false; tot(s); K.finish(s, [], text); }
  function tot(s){ s.score = Math.round(((s.won ? 100+(BELLS-s.bell)*12 : 0)+s.gs.filter(function(g){ return g.asked; }).length*8+s.stats.clues*2)*(1+(s.hard-1)*.35)); }
  function hour(s){     // one more stroke of the bell; false when that was the last
    s.bell++; note(s, {t:'bell', n:s.bell}); if(s.bell>=BELLS){ lose(s, 'The ninth bell rings. It was '+D.GUEST[s.truth.w].n+', with the '+D.TOKEN[s.truth.m].n+', in '+D.the(s.rm[s.truth.p].n)+'. In the morning there is only a lake.'); return false; }
    if(s.bell===3) rise(s); if(s.bell===6) rise(s);
    if(s.bell===5){ var tw = D.STORY[s.story].tw; note(s, {t:'twist', k:s.story}); K.log(s, D.STORY[s.story].twist); if(tw==='foe') spawn(s, 2); else if(tw==='nerve') s.he.forEach(function(h, p){ hurt(s, p, 0, 1); }); else if(tw==='flood') rise(s); else if(tw==='slow') s.he.forEach(function(h){ h.more--; }); else if(tw==='guest'){ var g = K.range(8).filter(function(i){ return !s.gs[i].asked && !s.gs[i].lost; }); if(g.length){ g = g[K.int(s, g.length)]; s.gs[g].lost = true; note(s, {t:'lost', g:g}); K.log(s, D.GUEST[g].n+' is not in the hotel any more.'); } } }
    return true;
  }
  function ring(s){
    if(!hour(s)) return; var i;
    K.range(12).filter(function(i){ return s.rm[i].foe; }).forEach(function(i){ var f = s.rm[i].foe, q = D.FOE[f.k], here = K.range(s.n).filter(function(p){ return alive(s.he[p]) && s.he[p].at===i; }); if(here.length){ bite(s, here[K.int(s, here.length)], f, i); return; } var l = s.he.filter(alive); if(!l.length) return; var d = dist(s, i), t = l.slice().sort(function(a, b){ return d[a.at]-d[b.at]; })[0]; if(d[t.at]===99) return; var b = dist(s, t.at), to = nb(s, i).sort(function(x, y){ return b[x]-b[y] || x-y; })[0]; if(!s.rm[to].foe){ s.rm[to].foe = f; s.rm[i].foe = null; note(s, {t:'walk', i:to}); } });
    s.he.forEach(function(h, p){ if(alive(h) && floor(h.at)<s.water && !dry(h)) hurt(s, p, 1, 0); if(alive(h) && s.fin && h.at===s.fin.at) hurt(s, p, 0, 1); });
    spawn(s, 1+(s.n>2?1:0)+(s.hard>2 && s.bell%2===0?1:0));
    var l = K.range(s.n).filter(function(p){ return alive(s.he[p]); }); if(!l.length){ lose(s, 'Nobody is left on the stairs. The bell rings on, for a house full of water.'); return; }
    i = s.deck.shift(); if(i===undefined || s.fin){ s.ph = 'play'; start(s); } else { s.ph = 'event'; s.evt = i; s.lead = l[s.bell%l.length]; note(s, {t:'event'}); }
  }
  function bite(s, p, f, i){ var q = D.FOE[f.k]; note(s, {t:'bite', i:i}); hurt(s, p, q.b ? q.b+(s.hard>3?1:0) : 0, q.v ? q.v+(s.hard>3?1:0) : 0); }
  function start(s){ s.t = -1; next(s); }
  function next(s){ for(;;){ s.t++; if(s.t>=s.n){ s.t = 0; ring(s); return; } var h = s.he[s.t]; if(h.gone) continue; if(h.skip){ h.skip = false; K.log(s, K.name(s, s.t)+' needs a moment.'); continue; } begin(s); return; } }

  function legalMoves(s, seat){
    var o = []; if(s.over) return o;
    if(s.ph==='hero'){ s.he.forEach(function(h, p){ if(h.r || (seat>=0 && seat!==p)) return; Object.keys(D.HERO).forEach(function(r){ if(!s.he.some(function(x){ return x.r===r; })) o.push({t:'hero', p:p, r:r}); }); }); return o; }
    var p = actor(s), h = s.he[p]; if(seat>=0 && seat!==p) return o;
    if(s.roll){ if(h.wh!=='hand' && h.v>1 && s.roll.d.some(function(v){ return !VAL[v]; })) o.push({t:'push'}); o.push({t:'ok'}); return o; }
    if(s.ph==='event') return [{t:'opt', i:0}, {t:'opt', i:1}];
    var r = s.rm[h.at], f = r.foe, a = s.acts, wet = floor(h.at)<s.water, fr = h.r==='porter' && h.free;
    nb(s, h.at).forEach(function(j){ var c = floor(j)!==floor(h.at) && h.wh==='stairs' ? 2 : 1; if(a>=c || fr) o.push({t:'go', to:j}); });
    h.it.forEach(function(k){ if(D.ITEM[k].use && (k!=='flare' || f)) o.push({t:'use', k:k}); });
    if(h.r==='medium' && !h.sensed) s.gs.forEach(function(g, i){ if(g.asked) o.push({t:'sense', g:i}); });
    if(f){ if(a) o.push({t:'fight'}); } else {
      if(a && !r.done) o.push({t:'look'}); if(a && !r.rum && r.done && !wet) o.push({t:'rum'}); if(a && (h.b<D.HERO[h.r].b || h.v<D.HERO[h.r].v || h.r==='doctor')) o.push({t:'rest'});
      s.gs.forEach(function(g, i){ if(g.at===h.at && !g.asked && !g.lost && (a || (h.r==='reporter' && h.free))) o.push({t:'ask', g:i}); });
      if(a && s.fin && s.fin.at===h.at) ['m','w','i'].forEach(function(k){ if(s.fin.no.indexOf(k)<0) o.push({t:'stand', k:k}); }); if(a && !s.fin) for(var w=0;w<8;w++) for(var m=0;m<6;m++) o.push({t:'name', w:w, m:m}); }
    o.push({t:'end'}); return o;
  }
  function roll(s, p, k, why, need, x){ var n = dice(s, s.he[p], k, why==='stand'), d = []; for(var i=0;i<n;i++) d.push(K.int(s, 6)); s.roll = {k:k, d:d, why:why, need:need, x:x===undefined?0:x, n:0}; note(s, {t:'roll'}); }
  function applyMove(s, m){
    s.fxq = []; var p = m.t==='hero' ? m.p : actor(s), h = s.he[p], nm = K.name(s, p), r = s.rm[h.at], f = r.foe, e, o, k;
    if(m.t!=='ok' && m.t!=='push') s.out = null;
    if(m.t==='hero'){ h.r = m.r; h.b = D.HERO[m.r].b; h.v = D.HERO[m.r].v; K.log(s, nm+' is '+D.HERO[m.r].n+', the '+D.HERO[m.r].job.toLowerCase()+'.'); if(s.he.every(function(x){ return x.r; })){ s.ph = 'play'; if(HARD[s.hard].start>0) loot(s, 0); if(HARD[s.hard].start<0) spawn(s, 1); start(s); } }
    else if(m.t==='opt'){ e = D.EVENT[s.evt]; o = m.i ? e.b : e.a; if(o[1]) roll(s, p, o[1], 'ev', o[2], m.i); else { s.out = {e:s.evt, i:m.i, ok:1}; s.evt = null; s.ph = 'play'; effect(s, p, o[4]); if(s.he.some(alive)) start(s); } }
    else if(m.t==='push'){ hurt(s, p, 0, 1); s.roll.n++; s.roll.d = s.roll.d.map(function(v){ return VAL[v] ? v : K.int(s, 6); }); note(s, {t:'roll'}); }
    else if(m.t==='ok'){ var R = s.roll, n = sum(R); s.roll = null;
      if(R.why==='ev'){ e = D.EVENT[s.evt]; o = R.x ? e.b : e.a; var win = n>=R.need; s.out = {e:s.evt, i:R.x, ok:win?1:0}; s.evt = null; s.ph = 'play'; note(s, {t:win?'yes':'no'}); effect(s, p, win ? o[4] : o[6]); if(s.he.some(alive)) start(s); }
      else if(R.why==='fight'){ f.hp -= n; note(s, {t:'strike', i:h.at, n:n}); if(f.hp<=0){ r.foe = null; s.stats.foes++; note(s, {t:'slain', i:h.at, k:f.k}); K.log(s, nm+' gets rid of '+D.FOE[f.k].n+'.'); } else bite(s, p, f, h.at); }
      else if(R.why==='rum'){ r.rum = true; if(n>=R.need || h.r==='thief') loot(s, p); else { note(s, {t:'no'}); K.log(s, nm+' finds only wet towels.'); } }
      else if(R.why==='stand'){ var ok = R.k===D.STORY[s.story].sk; if(!ok){ n = Math.min(1, n); if(s.fin.no.length<2) s.fin.no.push(R.k); } s.fin.need = Math.max(0, s.fin.need-n); note(s, {t:'stand', n:n, ok:ok?1:0}); K.log(s, ok ? nm+' makes the bell hesitate.' : nm+' tries '+({m:'strength', w:'reason', i:'kindness'})[R.k]+'. This is not what it answers to.'); if(!s.fin.need){ s.won = true; tot(s); K.finish(s, K.range(s.n), 'The bell stops before it rings nine. '+s.gs.filter(function(g){ return g.asked; }).length+' of 8 guests are safe on the roof.'); } } }
    else if(m.t==='go'){ var c = floor(m.to)!==floor(h.at) && h.wh==='stairs' ? 2 : 1; if(h.r==='porter' && h.free) h.free = false; else s.acts -= c; h.at = m.to; note(s, {t:'go', p:p, to:m.to}); if(floor(m.to)<s.water && !dry(h)) hurt(s, p, 1, 0); }
    else if(m.t==='look'){ s.acts--; r.done = true; learn(s, r.c, h.at); K.log(s, nm+' finds something in '+D.the(r.n)+'.'); }
    else if(m.t==='rum'){ s.acts--; roll(s, p, 'w', 'rum', 2); }
    else if(m.t==='ask'){ if(h.r==='reporter' && h.free) h.free = false; else s.acts--; heard(s, m.g); K.log(s, nm+' hears out '+D.GUEST[m.g].n+' and sends them up to the roof.'); }
    else if(m.t==='fight'){ s.acts--; roll(s, p, 'm', 'fight', f.hp); }
    else if(m.t==='rest'){ s.acts--; if(h.r==='doctor') s.he.forEach(function(x, q){ if(x.at===h.at) mend(s, q, 2, x.wh==='hungry'?0:1); }); else mend(s, p, 1, h.wh==='hungry'?0:1); }
    else if(m.t==='use'){ h.it.splice(h.it.indexOf(m.k), 1); if(m.k==='brandy') mend(s, p, 0, 3); else if(m.k==='salve') mend(s, p, 3, 0); else if(m.k==='watch') s.acts += 2; else { r.foe = null; note(s, {t:'slain', i:h.at, k:f.k}); } K.log(s, nm+' uses the '+D.ITEM[m.k].n.toLowerCase()+'.'); }
    else if(m.t==='sense'){ h.sensed = true; learn(s, {k:'c', g:m.g, v:m.g===s.truth.w?1:0}); K.log(s, nm+' closes her eyes and thinks of '+D.GUEST[m.g].n+'.'); }
    else if(m.t==='stand'){ s.acts--; roll(s, p, m.k, 'stand', s.fin.need); }
    else if(m.t==='name'){ var T = s.truth; k = (m.w===T.w?1:0)+(m.m===T.m?1:0)+(h.at===T.p?1:0); s.acts = Math.max(0, s.acts-1); K.log(s, nm+' says it aloud: '+D.GUEST[m.w].n+', the '+D.TOKEN[m.m].n+', here in '+D.the(r.n)+'.');
      if(k===3){ var need = HARD[s.hard].need+(s.n-1)*3; s.fin = {at:h.at, who:T.w, need:need, max:need, no:[]}; note(s, {t:'truth'}); K.log(s, 'It is true. The bell comes out of the wall.'); }
      else { s.tries.push({w:m.w, m:m.m, p:h.at, k:k}); note(s, {t:'wrong', k:k}); K.log(s, k ? k+' of the 3 things are right. The bell rings in answer.' : 'None of it is right. The bell rings in answer.'); s.he.forEach(function(x, q){ hurt(s, q, 0, 1); }); hour(s); } }
    else if(m.t==='end') next(s);
    if(!s.over && !s.he.some(alive) && s.ph!=='hero') lose(s, 'Nobody is left on the stairs. The bell rings on, for a house full of water.');
    if(!s.over && s.ph==='play' && m.t!=='hero' && !s.roll && (s.he[s.t].gone || s.he[s.t].skip) && m.t!=='end' && m.t!=='opt'){ s.he[s.t].skip = false; next(s); }
    if(s.over) s.roll = null; K.ev(s, m.t, {});
  }
  function view(s){ var v = K.clone(s); v.rng = 1; if(s.over) return v; v.truth = null; v.deck = []; v.rm.forEach(function(r){ r.c = null; delete r.wet; }); v.gs.forEach(function(g){ if(!g.asked) g.f = null; }); if(!s.pages.length && !s.fin && s.bell<5) v.story = null; return v; }

  function bot(v, p, level){
    var all = legalMoves(v, p); if(all.length<2) return all[0]; var h = v.he[p], easy = level==='easy', hard = level==='hard', H = D.HERO[h.r];
    function get(t){ return all.filter(function(m){ return m.t===t; })[0]; }
    if(v.ph==='hero'){ var w = ['reporter','doctor','porter','diver','thief','medium']; for(var i=0;i<6;i++){ var q = all.filter(function(m){ return m.r===w[i]; })[0]; if(q) return q; } }
    if(v.roll){ var R = v.roll, n = sum(R), miss = R.d.filter(function(x){ return !VAL[x]; }).length; return get('push') && n<R.need && h.v>(hard?2:3) && miss*.67>=Math.min(1, R.need-n)*.6 && (R.why!=='rum' || h.v>4) ? get('push') : {t:'ok'}; }
    if(v.ph==='event'){ var E = D.EVENT[v.evt], val = [E.a, E.b].map(function(o){ var W = function(t){ return (t||'').split(' ').reduce(function(a, x){ if(!x) return a; var n = +x.slice(2); return a+(x==='clue'?3:x==='page'?1.5:x==='item'||x==='guest'?2:x==='foe'?-2:x==='slow'?-1.2:x==='quick'?1.2:x==='all-n1'?-1:x[1]==='-'?-n*((x[0]==='b'?h.b:h.v)<=n+1?2:.7):x[1]==='+'?Math.min(n, x[0]==='b'?H.b-h.b:H.v-h.v)*.6:0); }, 0); }; if(!o[1]) return W(o[4]); var P = Math.min(.95, dice(v, h, o[1])*.67/o[2]*.62); return P*W(o[4])+(1-P)*W(o[6]); }); return {t:'opt', i:val[0]>=val[1]?0:1}; }
    var r = v.rm[h.at], f = r.foe, d = dist(v, h.at), use = function(k){ return all.filter(function(m){ return m.t==='use' && m.k===k; })[0]; };
    if(h.v<=2 && use('brandy')) return use('brandy'); if(h.b<=2 && use('salve')) return use('salve'); if(f && use('flare') && f.hp>1) return use('flare'); if(!v.acts && use('watch')) return use('watch');
    var W = worlds(v, !easy); if(!W.length) W = worlds(v, false); var sus = all.filter(function(m){ return m.t==='sense'; }).filter(function(m){ var c = W.filter(function(x){ return x.w===m.g; }).length; return c>0 && c<W.length && v.bell>3; })[0]; if(sus) return sus;
    if(f) return get('fight') || all.filter(function(m){ return m.t==='go'; })[0] || {t:'end'};
    if(get('rest') && (h.b<=2 || h.v<=2) && !(v.fin && v.bell>7)) return get('rest');
    var goal = -1;
    if(v.fin){ if(h.at===v.fin.at){ var st = all.filter(function(m){ return m.t==='stand'; }); if(!st.length) return {t:'end'}; var know = v.pages.length>1 && D.STORY[v.story].sk; return st.sort(function(a, b){ return dice(v, h, b.k)+(b.k===know?50:0)-dice(v, h, a.k)-(a.k===know?50:0); })[0]; } goal = v.fin.at; }
    else {
      var late = v.bell>=7 ? 12 : v.bell===6 ? 4 : v.bell===5 ? 2 : 1; if(W.length<=late || (W.length && v.bell>=8)){ var b = W.slice().sort(function(x, y){ return d[x.p]-d[y.p]; })[0]; if(b.p===h.at && v.acts) return {t:'name', w:b.w, m:b.m}; goal = b.p; if(!v.acts) return {t:'end'}; if(get('ask') && v.acts>d[goal]+1) return get('ask'); }
      else { if(get('ask')) return get('ask'); if(get('look')) return get('look'); var best = 99; for(var j=0;j<12;j++){ var g = v.gs.some(function(x){ return x.at===j && !x.asked && !x.lost; }), c = !v.rm[j].done; if(!g && !c) continue; var s = d[j]-(g&&c?.9:0)+(v.rm[j].foe?1.2:0)-(floor(j)===v.water && v.water<2 ? 1.2 : 0)+(floor(j)<v.water?4:0)+v.he.filter(function(x, q){ return q!==p && !x.gone && (x.at===j || (q<p && dist(v, x.at)[j]<d[j])); }).length*1.5; if(s<best){ best = s; goal = j; } }
        if(goal<0){ if(W.length){ goal = W[0].p; if(goal===h.at) return v.acts ? {t:'name', w:W[0].w, m:W[0].m} : {t:'end'}; } else return {t:'end'}; } } }
    if(get('rum') && v.acts===1 && v.bell<6) return get('rum'); var G = dist(v, goal), mv = all.filter(function(m){ return m.t==='go'; }).sort(function(a, b){ return G[a.to]-G[b.to] || (v.rm[a.to].foe?1:0)-(v.rm[b.to].foe?1:0); })[0]; return mv || (get('rest') || {t:'end'});
  }
  var G = {id:'ninthbell', title:'The Ninth Bell', minPlayers:1, maxPlayers:4, randomGames:80, randomPlies:4000, setup:setup, turn:function(s){ return s.over || s.ph==='hero' ? -1 : actor(s); }, legalMoves:legalMoves, applyMove:applyMove, winner:K.winner, view:view, bot:bot,
    D:D, HARD:HARD, BELLS:BELLS, VAL:VAL, holds:holds, worlds:worlds, dice:dice, sum:sum, nb:nb, floor:floor, dry:dry};
  if(node) module.exports = G; else root.NinthBell = G;
})(this);
