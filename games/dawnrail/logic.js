/* Dawnrail — a co-operative card-building journey in the standard game shape (README.md). Everybody wins or everybody loses.
   The crew shares one train (hull, coal, whistle). Each player has their own deck and their own heat.

   Phases (s.ph): crew (everyone picks a role) → then, per stop: fork (vote for a track) → fight | shop | halt | story (vote) → loot → fork …
   turn() is always -1: everybody acts at the same time, each move names its player in p.

   Moves: {t:'crew',p,r} {t:'fork',p,i} {t:'pick',p,i} (loot card, -1 = none) {t:'say',p,i} (story)
          {t:'play',p,u[,f][,car][,m]} (card uid, shade uid / car / crew member) {t:'step',p,car} {t:'whistle',p} {t:'end',p[,keep]} (keep = card uid to hold on to)
          {t:'mend',p} {t:'polish',p,u} {t:'burn',p,u} {t:'buy',p,i} {t:'done',p}

   Heat: every card adds heat. Ending a turn exactly on the red line charges the whistle and draws an extra card;
   every heat above it costs 2 hull and the turn leaves a Soot in your discard pile. */
(function(root){
  var node = typeof module!=='undefined' && module.exports;
  var K = node ? require('../../shared/sg-logic.js') : root.SGLogic, D = node ? require('./data.js') : root.DawnData;
  var RED = 6, OVER = 4, SEATS = 4, GEARS = 3, STOPS = 5;
  var CARS = ['Engine','Parlour','Tail'];

  function def(c){ return D.card(c.c, c.p); }
  function has(s, k){ return s.pass.some(function(x){ return x.k===k; }); }
  function mk(s, id, pol){ return {u:++s.uid, c:id, p:!!pol}; }
  function note(s, o){ if(s.sim) return; Object.keys(o).forEach(function(k){ if(o[k]===undefined) delete o[k]; }); s.fxq.push(o); }     // Firestore refuses undefined
  function say(s, t, w){ if(!s.sim) K.log(s, t, w); }
  function limit(s, p){ return RED + (s.cr[p].pow.limit||0); }

  // ------------------------------------------------------------ setup
  function setup(n, o){
    o = o || {}; var s = K.base(n, o);
    s.night = Math.max(1, Math.min(D.NIGHTS.length, o.night||1)); s.long = o.line==='long'; s.daily = o.daily || null;
    s.packs = o.packs===undefined ? D.LOCK.length : o.packs;
    s.land = 0; s.stop = 0; s.max = s.night>=6 ? 60 : 70; s.hull = s.max; s.coal = 4; s.pass = []; s.uid = 0; s.whistle = 0; s.fxq = []; s.seen = []; s.met = []; s.burns = 0;
    s.stats = {fights:0, nests:0, red:0, rode:0, light:0};
    s.cr = K.range(n).map(function(){ return {r:null, deck:[], draw:[], hand:[], disc:[], out:[], heat:0, car:1, done:false, pow:{}, next:0, more:0, cold:0, echo:0, moved:false, miss:0}; });
    s.ph = 'crew'; say(s, 'The last train leaves at midnight. Who does what?'); return s;
  }
  function roleTaken(s, r){ return s.cr.some(function(c){ return c.r===r; }); }
  function begin(s){
    s.cr.forEach(function(c){ c.deck = D.CREW[c.r].start.map(function(id){ return mk(s, id); }); if(s.night>=3) c.deck.push(mk(s, 'soot')); });
    say(s, 'All aboard. First stop: '+D.LANDS[0].n+'.'); forks(s);
  }
  function locked(s, kind, id){ return D.LOCK.some(function(L, i){ return i>=s.packs && L[kind].indexOf(id)!==-1; }); }

  // ------------------------------------------------------------ tracks
  function fare(s, x){ return Math.max(0, x.fare - (has(s, 'map') ? 1 : 0)); }
  function newPass(s){
    var list = Object.keys(D.PASS).filter(function(k){ return !has(s, k) && s.met.indexOf(k)<0 && !locked(s, 'p', k); });
    if(!list.length) return null; return list[K.int(s, list.length)];
  }
  function forks(s){
    s.ph = 'fork'; s.votes = K.range(s.n).map(function(){ return -1; }); s.forks = [];
    if(s.stop===STOPS){ s.forks = [{k:'boss', fare:0, pass:null}]; return; }
    var kinds;
    if(s.land===0 && s.stop===0) kinds = ['fight','fight'];
    else if(s.stop===STOPS-1) kinds = ['fight','halt','shop'];
    else { var bag = K.shuffle(s, ['halt','shop','story','story','nest','fight','shop']); if(s.stop<2 && s.land===0) bag = bag.filter(function(k){ return k!=='nest'; }); kinds = ['fight', bag[0]]; var third = bag.filter(function(k){ return k!==bag[0] && k!=='fight'; })[0]; kinds.push(third); }
    var used = [];
    s.forks = kinds.map(function(k, i){
      var x = {k:k, fare:{fight:0, nest:0, halt:2, shop:1, story:1}[k], pass:null};
      if(K.rand(s) < (s.land===0 && s.stop===0 ? 1 : .5)){ var q = newPass(s); if(q && used.indexOf(q)<0){ x.pass = q; used.push(q); } }
      return x;
    });
    if(s.pass.length>=SEATS) s.forks.forEach(function(x){ x.pass = null; });
  }
  function tally(s, n){     // all votes in: most votes, ties drawn by lot
    var c = K.range(n).map(function(){ return 0; }); s.votes.forEach(function(v){ c[v]++; });
    var m = Math.max.apply(null, c), w = []; c.forEach(function(x, i){ if(x===m) w.push(i); }); return w[w.length>1 ? K.int(s, w.length) : 0];
  }
  function board(s, k){
    if(!k || s.pass.length>=SEATS || has(s, k)) return;
    s.pass.push({k:k, left:D.PASS[k].stops}); s.met.push(k); say(s, D.PASS[k].n+' gets on: '+D.PASS[k].tx); note(s, {t:'board', k:k});
  }
  function travel(s, x){
    s.coal -= fare(s, x); board(s, x.pass); s.here = x.k;
    if(x.k==='fight' || x.k==='nest' || x.k==='boss') startFight(s, x.k);
    else if(x.k==='shop'){ s.ph = 'shop'; s.cr.forEach(function(c, p){ c.done = false; c.offer = offer(s, p, 4, 0).map(function(id){ return {c:id, p:false, cost:{1:3,2:5,3:7}[D.CARDS[id].rar], sold:false}; }); c.burnt = false; }); }
    else if(x.k==='halt'){ s.ph = 'halt'; s.cr.forEach(function(c){ c.done = false; }); if(has(s, 'tail')) mend(s, 5); }
    else { s.ph = 'story'; var l = D.STORY.filter(function(q){ return s.seen.indexOf(q.id)<0; }); if(!l.length){ s.seen = []; l = D.STORY; } s.story = l[K.int(s, l.length)].id; s.seen.push(s.story); s.votes = K.range(s.n).map(function(){ return -1; }); }
  }
  function nextStop(s){
    // passengers count this stop
    var off = []; s.pass.forEach(function(x){ x.left--; if(x.left<=0) off.push(x); });
    off.forEach(function(x){ s.pass.splice(s.pass.indexOf(x), 1); s.coal += D.PASS[x.k].tip; s.stats.rode++; say(s, D.PASS[x.k].n+' gets off and pays '+D.PASS[x.k].tip+' coal.'); note(s, {t:'tip', k:x.k, n:D.PASS[x.k].tip}); });
    if(s.stop===STOPS){ s.land++; s.stop = 0; mend(s, Math.round((s.max-s.hull)*.6)); say(s, 'The train rolls into '+D.LANDS[s.land].n+'.'); note(s, {t:'land', n:s.land}); } else s.stop++;
    s.here = null; forks(s);
  }
  function mend(s, n){ var b = s.hull; s.hull = Math.min(s.max, s.hull+n); if(s.hull>b) note(s, {t:'mend', n:s.hull-b}); }

  // ------------------------------------------------------------ cards on offer
  function offer(s, p, n, lift){
    var c = s.cr[p], out = [], guard = 0;
    while(out.length<n && guard++<200){
      var r = K.rand(s), rar = r < .05+lift+c.miss*.02 ? 3 : r < .36+lift*1.5 ? 2 : 1, own = K.rand(s)<.72;
      var l = Object.keys(D.CARDS).filter(function(id){ var d = D.CARDS[id]; return d.rar===rar && d.r===(own ? c.r : 'x') && out.indexOf(id)<0 && !locked(s, 'c', id) && !(s.n===1 && id==='help' && false); });
      if(l.length) out.push(l[K.int(s, l.length)]);
    }
    c.miss = out.some(function(id){ return D.CARDS[id].rar===3; }) ? 0 : c.miss+1; return out;
  }
  function loot(s, kind){
    var big = kind==='boss', nest = kind==='nest';
    s.ph = 'loot'; s.cr.forEach(function(c, p){ c.done = false; c.offer = offer(s, p, has(s, 'star') ? 4 : 3, big ? .5 : nest ? .18 : 0).map(function(id){ return {c:id, p:(big||nest) ? K.rand(s)<.5 : K.rand(s)<.06+s.land*.08}; }); });
  }

  // ------------------------------------------------------------ fights
  function parse(a){ var x = a.split(' '); return {a:x[0], n:isNaN(+x[1]) ? 0 : +x[1], k:x[1]}; }
  function plan(f){ var L = D.FOES[f.k].acts; return parse(L[f.st % L.length]); }
  function power(s, f, a){     // what a planned hit does right now
    if(['hit','all','creep','snuff'].indexOf(a.a)<0) return 0;
    var n = a.n + f.up + (s.night>=4?1:0) + (s.night>=8?1:0); if(s.round>8) n += (s.round-8)*2; if(a.a==='all') n = Math.ceil(a.n + (f.up + (s.night>=8?1:0))/2 + (s.round>8 ? s.round-8 : 0));
    n *= 1+.34*(s.n-1); if(f.weak) n *= .5; if(s.round===1 && has(s, 'clock')) n -= 3; return Math.max(0, Math.round(n));
  }
  function addFoe(s, k, car, quiet){
    var d = D.FOES[k], hp = d.hp * (d.nest||d.big ? 1+1.15*(s.n-1) : 1+.2*(s.n-1)) * (s.night>=2 ? 1.1 : 1) * ((d.nest||d.big) && s.night>=7 ? 1.2 : 1) * (1 + (!d.nest && !d.big ? .035*s.stop : 0));
    var f = {u:++s.uid, k:k, hp:Math.round(hp), mx:Math.round(hp), car:car, lit:0, mist:0, up:0, st:d.nest||d.big ? 0 : K.int(s, d.acts.length), daze:false, weak:false};
    s.foes.push(f); if(!quiet) note(s, {t:'foe', u:f.u, k:k, car:car}); return f;
  }
  function startFight(s, kind){
    s.ph = 'fight'; s.kind = kind; s.round = 0; s.foes = []; s.gear = []; s.shut = [0,0,0]; s.calm = false; s.charge = s.charge||0;
    var L = D.LANDS[s.land];
    if(kind==='boss') addFoe(s, L.boss, 1, true);
    else if(kind==='nest') addFoe(s, L.nest[K.int(s, L.nest.length)], 1, true);
    else {
      var pool = Object.keys(D.FOES).filter(function(k){ var d = D.FOES[k]; return d.land===s.land && d.cost; });
      var b = (s.land===0 && s.stop===0 ? 3.2 : 4.3 + s.stop*.5) * (1+.85*(s.n-1)), cars = K.shuffle(s, [0,1,2]), i = 0;
      while(i<9){ var c = pool.filter(function(k){ return D.FOES[k].cost<=b+.01; }); if(!c.length) break; var k = c[K.int(s, c.length)]; b -= D.FOES[k].cost; addFoe(s, k, cars[i++%3], true); }
    }
    s.cr.forEach(function(c, p){ c.draw = K.shuffle(s, c.deck.map(function(x){ return {u:x.u, c:x.c, p:x.p}; })); c.hand = []; c.disc = []; c.out = []; c.pow = {}; c.next = c.more = c.cold = c.echo = 0; c.car = s.n===1 ? 1 : p%3; });
    say(s, kind==='boss' ? D.FOES[L.boss].n+' is on the train!' : kind==='nest' ? D.FOES[s.foes[0].k].n+' has been waiting here.' : 'Shades climb onto the train.');
    note(s, {t:'start', kind:kind});
    if(has(s, 'bee')) s.foes.slice().forEach(function(f){ hit(s, f, 4, -1); });
    newRound(s, true);
  }
  function draw(s, p, n){
    var c = s.cr[p], k = 0;
    while(n-->0){ if(c.hand.length>=10) break; if(!c.draw.length){ if(!c.disc.length || s.sim) break; c.draw = K.shuffle(s, c.disc); c.disc = []; } c.hand.push(c.draw.pop()); k++; }
    return k;
  }
  function newRound(s, first){
    s.round++; s.shut = s.shut.map(function(){ return first && has(s, 'guard') ? 5 : 0; });
    var kit = s.cr.filter(function(c){ return c.pow.kitchen; }).length;
    s.cr.forEach(function(c, p){
      c.heat = c.cold; c.cold = 0; c.done = false; c.moved = false; c.next = 0;
      var fans = 0; s.gear.forEach(function(g){ if(g.k==='fan' && g.car===c.car) fans += g.n; });
      if(c.pow.steady) s.shut[c.car] += c.pow.steady;
      draw(s, p, Math.max(0, 5 + c.more + (c.pow.early||0) + kit + fans + (first && has(s, 'chess') ? 2 : 0))); c.more = 0;
    });
    s.gear.forEach(function(g){ if(g.k==='plate') s.shut[g.car] += gearN(s, g); });
  }
  function gearN(s, g){ return g.n + (has(s, 'gard') ? 1 : 0) + s.cr.reduce(function(a, c){ return a+(c.pow.belt||0); }, 0); }
  function foe(s, u){ for(var i=0;i<s.foes.length;i++) if(s.foes[i].u===u) return s.foes[i]; return null; }
  function hit(s, f, n, p){
    if(f.hp<=0) return 0;
    if(f.lit>0 && p>=0){ f.lit--; n += 4 + (s.cr[p].pow.keen||0); }
    if(f.mist>0){ var m = Math.min(f.mist, n); f.mist -= m; n -= m; }
    var d = Math.min(f.hp, n); f.hp -= d; s.stats.light += d; note(s, {t:'light', u:f.u, n:n, dead:f.hp<=0, car:f.car});
    if(f.hp<=0){ s.foes.splice(s.foes.indexOf(f), 1); say(s, D.FOES[f.k].n+' fades away.'); }
    return d;
  }
  function weakest(s, car){ var l = s.foes.filter(function(f){ return f.car===car; }); return l.sort(function(a, b){ return a.hp-b.hp || a.u-b.u; })[0]; }
  function here(s, car){ return s.foes.filter(function(f){ return f.car===car; }); }
  function runGear(s, lamps){ s.gear.slice().forEach(function(g){ if(g.k==='lamp'){ var f = weakest(s, g.car); if(f) hit(s, f, gearN(s, g), -1); } else if(g.k==='plate' && !lamps) s.shut[g.car] += gearN(s, g); }); }
  function shove(s, f, p){
    if(D.FOES[f.k].big){ } else if(f.car<2) f.car++; else { f.daze = true; note(s, {t:'daze', u:f.u}); }
    note(s, {t:'shove', u:f.u, car:f.car}); if(has(s, 'box')) hit(s, f, 5, -1);
  }
  function daze(s, f){ if(D.FOES[f.k].big) f.weak = true; else f.daze = true; note(s, {t:'daze', u:f.u}); }
  function heatOf(s, p, c){ var h = def(c).h; if(c.c==='soot' && has(s, 'sweep')) return 0; return Math.max(0, h - s.cr[p].next); }
  function canPlay(s, p, c){ var d = def(c), C = s.cr[p]; if(C.heat + heatOf(s, p, c) > limit(s, p)+OVER) return false; if(d.fx.paycoal && s.coal<d.fx.paycoal) return false; if(d.fx.scrap && !s.gear.some(function(g){ return g.car===C.car; })) return false; return true; }
  function addGear(s, k, car, n){ var l = s.gear.filter(function(g){ return g.car===car; }); if(l.length>=GEARS) s.gear.splice(s.gear.indexOf(l[0]), 1); s.gear.push({k:k, car:car, n:n}); }

  function effects(s, p, d, m){
    var c = s.cr[p], f = d.fx, t = m.f ? foe(s, m.f) : null, mate = m.m!==undefined ? s.cr[m.m] : c, i;
    if(f.paycoal) s.coal -= f.paycoal;
    if(f.step && m.car!==undefined) c.car = m.car;
    if(f.pull && t && !D.FOES[t.k].big) t.car = c.car;
    if(f.ventlight){ var v = c.heat; c.heat = 0; if(t) hit(s, t, v*f.ventlight + (c.pow.roll||0) + (has(s, 'widow')?1:0), p); }
    if(f.light && t) for(i=0;i<(f.times||1);i++) if(t.hp>0) hit(s, t, f.light + (f.perheat||0)*c.heat + (f.pergear||0)*s.gear.filter(function(g){ return g.car===c.car; }).length + (c.pow.roll||0) + (has(s, 'widow')?1:0), p);
    if(f.flare) for(i=0;i<(f.times||1);i++) here(s, c.car).forEach(function(x){ hit(s, x, f.flare, p); });
    if(f.flareall) s.foes.slice().forEach(function(x){ hit(s, x, f.flareall, p); });
    if(f.lit && t && t.hp>0) t.lit += f.lit; if(f.lithere) here(s, c.car).forEach(function(x){ x.lit += f.lithere; }); if(f.litall) s.foes.forEach(function(x){ x.lit += f.litall; });
    if(f.shove && t && t.hp>0) shove(s, t, p); if(f.daze && t && t.hp>0) daze(s, t);
    if(f.shut) s.shut[c.car] += f.shut; if(f.shutall) s.shut = s.shut.map(function(x){ return x+f.shutall; });
    if(f.cool) c.heat = Math.max(0, c.heat-f.cool); if(f.mcool) mate.heat = Math.max(0, mate.heat-f.mcool);
    if(f.next) c.next += f.next;
    if(f.scrap){ for(i=0;i<s.gear.length;i++) if(s.gear[i].car===c.car){ s.gear.splice(i, 1); s.coal++; break; } }
    if(f.glamp) addGear(s, 'lamp', c.car, f.glamp); if(f.gplate){ addGear(s, 'plate', c.car, f.gplate); s.shut[c.car] += f.gplate; } if(f.gfan) addGear(s, 'fan', c.car, f.gfan);
    if(f.trig) runGear(s);
    if(f.coal) s.coal += f.coal; if(f.mend) mend(s, f.mend); if(f.whistle) charge(s, f.whistle);
    if(f.sootme) c.disc.push(mk(s, 'soot'));
    if(f.echo) mate.echo++;
    ['steady','roll','keen','ash','limit','redflare','early','belt','kitchen'].forEach(function(k){ if(f[k]) c.pow[k] = (c.pow[k]||0)+f[k]; });
    if(f.draw) draw(s, p, f.draw); if(f.mdraw) draw(s, m.m!==undefined ? m.m : p, f.mdraw); if(f.alldraw) s.cr.forEach(function(x, q){ if(!x.done || q===p) draw(s, q, f.alldraw); else x.more += f.alldraw; });
    if((f.mcool || f.mdraw) && mate.done && mate!==c){ mate.done = false; }     // somebody who was finished may use what they were given
    if(d.id==='soot'){ if(c.pow.ash){ draw(s, p, 1); var w = weakest(s, c.car); if(w) hit(s, w, c.pow.ash, -1); } if(has(s, 'sweep')) draw(s, p, 1); }
  }
  function need(s){ return Math.max(2, 2 + s.n - (has(s, 'drum')?1:0)); }
  function charge(s, n){ s.whistle = Math.min(need(s), s.whistle+n); note(s, {t:'charge', n:n}); }

  function endTurn(s, p, keep){
    var c = s.cr[p], L = limit(s, p);
    if(c.heat===L){ charge(s, 1); c.more++; s.stats.red++; note(s, {t:'red', p:p}); say(s, K.name(s, p)+' hits the red line!'); if(c.pow.redflare) s.foes.slice().forEach(function(f){ hit(s, f, c.pow.redflare, -1); }); if(has(s, 'fiddle')) s.shut[c.car] += 4; }
    else if(c.heat>L){ if(has(s, 'glass') && !s.calm) s.calm = true; else { var d = (c.heat-L)*2; note(s, {t:'burst', p:p, n:d}); say(s, K.name(s, p)+' overheats: '+d+' hull.'); c.disc.push(mk(s, 'soot')); wound(s, d); } }
    var held = []; c.hand.forEach(function(x){ if(x.u===keep) held.push(x); else c.disc.push(x); }); c.hand = held; c.done = true;
  }
  function wound(s, n){
    s.hull = Math.max(0, s.hull-n); if(s.hull>0 || s.sim) return;
    if(has(s, 'ghost')){ s.pass = s.pass.filter(function(x){ return x.k!=='ghost'; }); s.hull = 12; note(s, {t:'ghost'}); say(s, 'The quiet passenger holds the hull together, and is gone.'); return; }
    s.lost = true;
  }
  function strike(s, f, car, n){
    var b = Math.min(s.shut[car], n); s.shut[car] -= b; var d = n-b; note(s, {t:'hit', u:f.u, k:f.k, car:car, n:n, d:d}); if(d) wound(s, d); return d;
  }
  function foesAct(s){
    s.foes.slice().forEach(function(f){
      if(s.lost || f.hp<=0) return;
      if(f.daze){ f.daze = false; note(s, {t:'idle', u:f.u}); return; }
      var a = plan(f), n = power(s, f, a), i; f.mist = 0;
      if(a.a==='hit') strike(s, f, f.car, n);
      else if(a.a==='all') for(i=0;i<3;i++) strike(s, f, i, n);
      else if(a.a==='creep'){ f.car = (f.car+2)%3; note(s, {t:'creep', u:f.u, car:f.car}); strike(s, f, f.car, n); }
      else if(a.a==='grow'){ f.up += a.n; note(s, {t:'grow', u:f.u, n:a.n}); }
      else if(a.a==='mist'){ f.mist = Math.round(a.n*(1+.4*(s.n-1))); note(s, {t:'mist', u:f.u}); }
      else if(a.a==='soot'){ s.cr.forEach(function(c){ if(c.car===f.car || s.n===1) for(var j=0;j<a.n;j++) c.disc.push(mk(s, 'soot')); }); note(s, {t:'sootall', u:f.u, car:f.car}); }
      else if(a.a==='cold'){ s.cr.forEach(function(c){ if(c.car===f.car) c.cold += a.n; }); note(s, {t:'cold', u:f.u, car:f.car}); }
      else if(a.a==='call'){ if(s.foes.length<4+s.n) addFoe(s, a.k, (f.car+1+K.int(s, 2))%3); }
      else if(a.a==='snuff'){ for(i=0;i<s.gear.length;i++) if(s.gear[i].car===f.car){ s.gear.splice(i, 1); note(s, {t:'snuff', u:f.u, car:f.car}); break; } strike(s, f, f.car, n); }
      f.st++; f.weak = false;
    });
  }
  function settle(s){      // after any fight move: is it won, is the round over?
    if(s.ph!=='fight') return;
    if(s.foes.length && !s.lost && s.cr.every(function(c){ return c.done; })){
      runGear(s, true);
      if(s.foes.length){ foesAct(s); if(!s.lost){ newRound(s); note(s, {t:'round', n:s.round}); } }
    }
    if(s.lost){ K.finish(s, [], 'The lamps go out '+(s.land*(STOPS+1)+s.stop)+' stops down the line. The night keeps the train.'); s.score = score(s); return; }
    if(!s.foes.length) wonFight(s);
  }
  function total(s){ return s.long ? 3 : 1; }
  function wonFight(s){
    var k = s.kind; s.stats.fights++; if(k==='nest') s.stats.nests++;
    var coal = (k==='boss' ? 6 : k==='nest' ? 5 : 2) + (s.night>=5 && k==='fight' ? -1 : 0) + (has(s, 'baron')?2:0); s.coal += coal; if(has(s, 'nurse')) mend(s, 2);
    note(s, {t:'won', coal:coal}); say(s, 'The train is clear. +'+coal+' coal.');
    s.cr.forEach(function(c){ c.hand = []; c.draw = []; c.disc = []; c.out = []; c.heat = 0; c.pow = {}; });
    if(k==='boss' && s.land+1>=total(s)){ s.won = true; s.score = score(s); K.finish(s, K.range(s.n), s.long ? 'A thin line of gold on the horizon. You brought the last train into the morning.' : D.FOES[D.LANDS[0].boss].n+' sinks back into the water. The line is open again.'); return; }
    loot(s, k);
  }
  function score(s){ return Math.round(((s.land*(STOPS+1)+s.stop)*10 + s.stats.nests*25 + s.stats.red*2 + s.stats.rode*8 + (s.won ? 100*(s.land+1) + s.hull*2 + s.coal*2 : 0)) * (1+(s.night-1)*.15)); }

  // ------------------------------------------------------------ moves
  function seatsOf(s, seat){ return seat>=0 ? [seat] : K.range(s.n); }
  function playMoves(s, p, c){
    var d = def(c), C = s.cr[p], b = {t:'play', p:p, u:c.u}; if(!canPlay(s, p, c)) return [];
    if(d.tg==='near' || d.tg==='foe') return s.foes.filter(function(f){ return d.tg==='foe' || f.car===C.car; }).map(function(f){ return Object.assign({f:f.u}, b); });
    if(d.tg==='car') return [0,1,2].filter(function(x){ return x!==C.car; }).map(function(x){ return Object.assign({car:x}, b); });
    if(d.tg==='mate') return K.range(s.n).map(function(x){ return Object.assign({m:x}, b); });
    return [b];
  }
  function stepHeat(s, p){ return has(s, 'kid') && !s.cr[p].moved ? 0 : 1; }
  function voted(s, p){ return s.votes[p]>=0; }
  function legalMoves(s, seat){
    var out = []; if(s.over) return out;
    seatsOf(s, seat===undefined ? -1 : seat).forEach(function(p){
      var c = s.cr[p];
      if(s.ph==='crew'){ if(!c.r) Object.keys(D.CREW).forEach(function(r){ if(!roleTaken(s, r)) out.push({t:'crew', p:p, r:r}); }); }
      else if(s.ph==='fork'){ if(!voted(s, p)) s.forks.forEach(function(x, i){ if(fare(s, x)<=s.coal) out.push({t:'fork', p:p, i:i}); }); }
      else if(s.ph==='story'){ if(!voted(s, p)) D.STORY[s.story].o.forEach(function(x, i){ if(canSay(s, x)) out.push({t:'say', p:p, i:i}); }); }
      else if(c.done) return;
      else if(s.ph==='loot'){ c.offer.forEach(function(x, i){ out.push({t:'pick', p:p, i:i}); }); out.push({t:'pick', p:p, i:-1}); }
      else if(s.ph==='halt'){ out.push({t:'mend', p:p}); c.deck.forEach(function(x){ if(x.c==='soot') out.push({t:'burn', p:p, u:x.u}); else if(!x.p) out.push({t:'polish', p:p, u:x.u}); }); }
      else if(s.ph==='shop'){ c.offer.forEach(function(x, i){ if(!x.sold && price(s, x.cost)<=s.coal) out.push({t:'buy', p:p, i:i}); }); if(!c.burnt && price(s, 3)<=s.coal && c.deck.length>5) c.deck.forEach(function(x){ out.push({t:'burn', p:p, u:x.u}); }); if(s.hull<s.max && price(s, 3)<=s.coal) out.push({t:'mend', p:p}); out.push({t:'done', p:p}); }
      else if(s.ph==='fight'){
        c.hand.forEach(function(x){ out = out.concat(playMoves(s, p, x)); });
        if(c.heat+stepHeat(s, p)<=limit(s, p)+OVER) [c.car-1, c.car+1].forEach(function(x){ if(x>=0 && x<3) out.push({t:'step', p:p, car:x}); });
        if(s.whistle>=need(s)) out.push({t:'whistle', p:p});
        out.push({t:'end', p:p}); c.hand.forEach(function(x){ if(x.c!=='soot') out.push({t:'end', p:p, keep:x.u}); });
      }
    });
    return out;
  }
  function price(s, n){ return Math.max(1, n-(has(s, 'smug')?1:0)); }
  function canSay(s, x){ return !(x.e.coal<0 && s.coal+x.e.coal<0) && !(x.e.hull<0 && s.hull+x.e.hull<=0); }
  function find(l, u){ for(var i=0;i<l.length;i++) if(l[i].u===u) return i; return -1; }
  function ready(s, next){ if(s.cr.every(function(c){ return c.done; })) next(); }

  function applyMove(s, m){
    var p = m.p, c = s.cr[p], nm = K.name(s, p), i; if(!s.sim) s.fxq = [];
    if(m.t==='crew'){ c.r = m.r; say(s, nm+' is the '+D.CREW[m.r].job+'.'); if(s.cr.every(function(x){ return x.r; })) begin(s); }
    else if(m.t==='fork'){ s.votes[p] = m.i; if(s.votes.every(function(v){ return v>=0; })) travel(s, s.forks[tally(s, s.forks.length)]); }
    else if(m.t==='say'){ s.votes[p] = m.i; if(s.votes.every(function(v){ return v>=0; })) tell(s, tally(s, D.STORY[s.story].o.length)); }
    else if(m.t==='pick'){ if(m.i>=0){ var o = c.offer[m.i]; c.deck.push(mk(s, o.c, o.p)); say(s, nm+' takes '+D.CARDS[o.c].n+'.'); } c.done = true; c.offer = []; ready(s, function(){ nextStop(s); }); }
    else if(m.t==='mend'){ if(s.ph==='shop'){ s.coal -= price(s, 3); mend(s, 7); } else { mend(s, Math.round((s.night>=8 ? 15 : 19)/Math.sqrt(s.n))); c.done = true; ready(s, function(){ nextStop(s); }); } }
    else if(m.t==='polish'){ i = find(c.deck, m.u); c.deck[i].p = true; say(s, nm+' polishes '+D.CARDS[c.deck[i].c].n+'.'); note(s, {t:'polish', p:p, c:c.deck[i].c}); c.done = true; ready(s, function(){ nextStop(s); }); }
    else if(m.t==='burn'){ i = find(c.deck, m.u); say(s, nm+' throws '+D.CARDS[c.deck[i].c].n+' into the fire.'); c.deck.splice(i, 1); if(s.ph==='shop'){ s.coal -= price(s, 3); c.burnt = true; } else { c.done = true; ready(s, function(){ nextStop(s); }); } }
    else if(m.t==='buy'){ var b = c.offer[m.i]; s.coal -= price(s, b.cost); b.sold = true; c.deck.push(mk(s, b.c, b.p)); say(s, nm+' buys '+D.CARDS[b.c].n+'.'); }
    else if(m.t==='done'){ c.done = true; ready(s, function(){ nextStop(s); }); }
    else if(m.t==='step'){ c.heat += stepHeat(s, p); c.moved = true; c.car = m.car; note(s, {t:'step', p:p, car:m.car}); }
    else if(m.t==='whistle'){ s.whistle = 0; note(s, {t:'whistle', p:p}); say(s, nm+' blows the whistle!'); s.foes.slice().forEach(function(f){ hit(s, f, 8, -1); }); s.foes.forEach(function(f){ daze(s, f); }); settle(s); }
    else if(m.t==='end'){ endTurn(s, p, m.keep); settle(s); }
    else if(m.t==='play'){
      i = find(c.hand, m.u); var x = c.hand.splice(i, 1)[0], d = def(x), h = heatOf(s, p, x); c.heat += h; c.next = 0;
      note(s, {t:'play', p:p, c:x.c, pol:x.p, f:m.f, car:m.car, m:m.m});
      var e = c.echo>0 && x.c!=='help' && x.c!=='soot'; if(e) c.echo--;
      effects(s, p, d, m); if(e && !(d.fx.paycoal && s.coal<d.fx.paycoal)) effects(s, p, d, m);
      if(d.o.once || d.tp==='habit') c.out.push(x); else c.disc.push(x);
      settle(s);
    }
    if(!s.sim) K.ev(s, m.t, {p:p, q:s.fxq.length});
  }
  function weakCard(c){ var l = c.deck.filter(function(x){ return x.c==='soot'; }); if(!l.length) l = c.deck.filter(function(x){ return x.c==='lamp' && !x.p; }); if(!l.length) l = c.deck.filter(function(x){ return D.CARDS[x.c].rar===0 && !x.p; }); return l[0]; }
  function tell(s, i){
    var o = D.STORY[s.story].o[i], e = o.e; say(s, D.STORY[s.story].t+': '+o.t+'.'); s.told = {t:D.STORY[s.story].t, r:o.r, e:e};
    if(e.coal) s.coal += e.coal; if(e.hull>0) mend(s, e.hull); if(e.hull<0){ s.hull = Math.max(1, s.hull+e.hull); note(s, {t:'hurt', n:-e.hull}); }
    s.cr.forEach(function(c, p){
      if(e.soot) c.deck.push(mk(s, 'soot'));
      if(e.polish){ var l = c.deck.filter(function(x){ return !x.p && x.c!=='soot'; }); if(l.length){ var x = l[K.int(s, l.length)]; x.p = true; say(s, K.name(s, p)+'’s '+D.CARDS[x.c].n+' is polished.'); } }
      if(e.burn){ var w = weakCard(c); if(w && c.deck.length>5){ c.deck.splice(c.deck.indexOf(w), 1); say(s, K.name(s, p)+' leaves '+D.CARDS[w.c].n+' behind.'); } }
    });
    if(e.pass) board(s, newPass(s));
    note(s, {t:'told'});
    if(e.fight) startFight(s, 'fight'); else if(e.card) loot(s, 'nest'); else nextStop(s);
  }
  // everybody sees everything except what is coming: the order of the draw piles and the dice
  function view(s){ var v = K.clone(s); v.rng = 1; v.cr.forEach(function(c){ c.draw.sort(function(a, b){ return a.c<b.c ? -1 : a.c>b.c ? 1 : a.u-b.u; }); }); return v; }

  // ------------------------------------------------------------ computer crew: looks a few cards ahead and picks the best line
  function slim(s){ return {n:s.n, sim:true, night:s.night, round:s.round, hull:s.hull, max:s.max, coal:s.coal, pass:s.pass, whistle:s.whistle, shut:s.shut.slice(), gear:s.gear.map(function(g){ return Object.assign({}, g); }), foes:s.foes.map(function(f){ return Object.assign({}, f); }), uid:s.uid, rng:s.rng, ph:s.ph, kind:s.kind, calm:s.calm, stop:s.stop, land:s.land, stats:{red:0, light:0}, fxq:[], log:[], players:s.players, over:null, drew:s.drew||0,
      cr:s.cr.map(function(c){ return Object.assign({}, c, {hand:c.hand.slice(), disc:[], draw:[], out:[], pow:Object.assign({}, c.pow)}); })}; }
  function drawValue(d, n){ var f = d.fx, k = 0; k += f.draw||0; k += f.mdraw||0; k += (f.alldraw||0)*n; return k; }
  // how good a position is for the crew if p stopped now
  function rate(s, p, last){
    var v = 0, c = s.cr[p], L = limit(s, p), load = [0,0,0], i;
    s.foes.forEach(function(f){ v -= f.hp*.55 + f.mist*.3 + 7 + f.up*1.2; v += Math.min(f.lit, 4)*2.2; if(f.daze){ v += 2; return; } var a = plan(f), n = power(s, f, a); if(a.a==='hit' || a.a==='snuff') load[f.car] += n; else if(a.a==='creep') load[(f.car+2)%3] += n; else if(a.a==='all') for(i=0;i<3;i++) load[i] += n; else if(a.a==='soot' || a.a==='cold') v -= c.car===f.car ? 3 : 0; });
    var wall = s.shut.slice(), lamps = 0; s.gear.forEach(function(g){ var n = gearN(s, g); if(g.k==='lamp'){ lamps += here(s, g.car).length ? n : n*.4; v += n*1.5; } else if(g.k==='plate') v += n*1.7; else v += 6; });
    v += lamps*.3; var dmg = 0; for(i=0;i<3;i++) dmg += Math.max(0, load[i]-wall[i]);
    var left = s.cr.filter(function(x, q){ return q!==p && !x.done; }).length; v -= dmg*(left ? 1.15 : 1.7)*(s.hull<s.max*.35 ? 1.5 : 1) + (dmg>=s.hull ? 60 : 0);
    v += s.hull*1.6 + s.coal*2.2 + s.whistle*3.5;
    ['steady','roll','keen','ash','redflare','early','belt','kitchen','limit'].forEach(function(k){ if(c.pow[k]) v += {steady:2.2, roll:3, keen:1.6, ash:1, redflare:2, early:9, belt:3, kitchen:7*s.n, limit:5}[k]*c.pow[k]; });
    s.cr.forEach(function(x){ v += x.echo*7 - x.heat*(x===c ? 0 : .8); });
    if(c.heat===L) v += 9; else if(c.heat>L) v -= (c.heat-L)*3.6+4;
    if(!s.foes.length) v += 60; return v;
  }
  function bot(v, p, level){
    var s = v, all = legalMoves(s, p); if(all.length<2) return all[0]; var c = s.cr[p], rnd = Math.random;
    if(s.ph==='crew'){ var order = ['i','s','m','o']; return all.filter(function(m){ return m.r===order.filter(function(r){ return !roleTaken(s, r); })[0]; })[0] || all[0]; }
    if(s.ph==='fork' || s.ph==='story'){
      var w = s.votes.filter(function(x){ return x>=0; }); if(w.length){ var same = all.filter(function(m){ return m.i===w[0]; }); if(same.length) return same[0]; }
      if(s.ph==='story') return K.pick(all); var hurt = 1-s.hull/s.max;
      return all.map(function(m){ var x = s.forks[m.i]; return {m:m, v:{fight:5, nest:hurt<.3 && s.land+s.stop>1 ? 6 : 0, halt:3+hurt*12, shop:s.coal>=6 ? 6 : 1, story:4, boss:1}[x.k] + (x.pass?3:0) - fare(s, x)*.5 + rnd()*2}; }).sort(function(a, b){ return b.v-a.v; })[0].m;
    }
    if(s.ph==='loot'){ var worth = function(o){ var d = D.CARDS[o.c]; return d.rar*2 + (o.p?2:0) + (d.r!=='x'?.7:0) + (d.tp==='beam'||d.tp==='flare' ? 1 : 0) - c.deck.filter(function(x){ return x.c===o.c; }).length*1.2 + rnd()*(level==='easy'?5:1.5); }; var best = all.filter(function(m){ return m.i>=0; }).sort(function(a, b){ return worth(c.offer[b.i])-worth(c.offer[a.i]); })[0]; return c.deck.length>19 && D.CARDS[c.offer[best.i].c].rar<3 ? all[all.length-1] : best; }
    if(s.ph==='halt'){ if(s.hull<s.max*.62) return all[0]; var b = all.filter(function(m){ return m.t==='burn'; }); if(b.length) return b[0]; var pol = all.filter(function(m){ return m.t==='polish'; }).sort(function(x, y){ return D.CARDS[c.deck[find(c.deck, y.u)].c].rar-D.CARDS[c.deck[find(c.deck, x.u)].c].rar; }); return pol[0] || all[0]; }
    if(s.ph==='shop'){ var m2 = all.filter(function(m){ return m.t==='mend'; }); if(m2.length && s.hull<s.max*.5) return m2[0]; var buy = all.filter(function(m){ return m.t==='buy' && D.CARDS[c.offer[m.i].c].rar>=2; }); if(buy.length && s.coal>=5) return buy[0]; var so = all.filter(function(m){ return m.t==='burn' && (c.deck[find(c.deck, m.u)].c==='soot' || (c.deck[find(c.deck, m.u)].c==='lamp' && s.coal>6)); }); if(so.length) return so[0]; return all[all.length-1]; }
    // fight: beam search over the cards in hand
    var width = {easy:1, normal:4, hard:9}[level]||4, deep = {easy:5, normal:6, hard:8}[level]||6, noise = level==='easy' ? 9 : level==='hard' ? 0 : 1.5;
    var start = slim(s), front = [{s:start, v:rate(start, p), a:null, b:0}], top = front[0];
    for(var k=0;k<deep;k++){
      var nxt = [], seen = {};
      front.forEach(function(x){
        if(!x.s.foes.length) return;
        legalMoves(x.s, p).forEach(function(m){
          if(m.t==='end') return; var id = m.t==='play' ? x.s.cr[p].hand[find(x.s.cr[p].hand, m.u)] : null, d = id ? def(id) : null, t = slim(x.s);
          t.ph = 'sim'; applyMove(t, m); t.ph = 'fight'; var bonus = x.b + (d ? drawValue(d, s.n)*3.2 - (d.fx.sootme?3:0) + (d.id==='soot'?2.5:0) - (d.o.once?2:0) : m.t==='whistle' ? -14 : -.3);
          var r = rate(t, p)+bonus, key = Math.round(r*10)+':'+t.cr[p].heat+':'+t.cr[p].hand.length+':'+t.cr[p].car; if(seen[key]) return; seen[key] = 1;
          var room = limit(t, p)-t.cr[p].heat, y = {s:t, v:r+rnd()*noise, a:x.a||m, b:bonus, g:r + (room>0 ? Math.min(room, t.cr[p].hand.length*1.4)*2.2 : 0)}; nxt.push(y);
        });
      });
      if(!nxt.length) break; nxt.forEach(function(y){ if(y.v>top.v+.01) top = y; }); nxt.sort(function(a, b){ return b.g-a.g; }); front = nxt.slice(0, width);
    }
    if(top.a) return top.a;
    var hold = c.hand.filter(function(x){ return x.c!=='soot'; }).sort(function(a, b){ return keepV(b)-keepV(a); })[0]; return hold && level!=='easy' ? {t:'end', p:p, keep:hold.u} : {t:'end', p:p};
  }
  function keepV(x){ var d = def(x); return d.rar*2 + (x.p?1:0) + d.h*.6 + (d.tp==='habit'||d.tp==='gear' ? 2 : 0); }

  var G = {id:'dawnrail', title:'Dawnrail', minPlayers:1, maxPlayers:4, randomGames:60, randomPlies:6000, setup:setup, turn:function(){ return -1; }, legalMoves:legalMoves, applyMove:applyMove, winner:K.winner, view:view, bot:bot,
    D:D, def:def, plan:plan, power:power, need:need, limit:limit, fare:fare, price:price, heatOf:heatOf, canPlay:canPlay, playMoves:playMoves, gearN:gearN, has:has, stepHeat:stepHeat, canSay:canSay, OVER:OVER, STOPS:STOPS, SEATS:SEATS, CARS:CARS};
  if(node) module.exports = G; else root.Dawnrail = G;
})(this);
