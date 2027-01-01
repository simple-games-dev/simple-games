/* Barrowlight — an original co-operative expedition in the standard shape (README.md).
   One candle, a dark barrow, one door after another. Find the Lampstone on the lowest floor and carry it back to that floor's stairs.
   The crew may climb out at the stairs at any time and keep what it found.
   s.rm: rooms {x, y, d: doors (1 north 2 east 4 south 8 west), k: stairs|plain|chest|shrine|trap|down|stone, seen, used, foe:{k,hp,mx,stun}|null}
   Moves: {t:'hero',p,r} {t:'perk',p,i} (everyone at once); in turn order: {t:'go',to} {t:'fight'} {t:'re',m: bit mask of dice} {t:'hit'} {t:'search'} {t:'pray'}
          {t:'rest'} {t:'take',i} (i -1 = sell it) {t:'skill',q?} {t:'down'} {t:'out'} {t:'end'}
   Dice: r blade, b ward, g spark. Faces are numbers 0-5; FACE says what they mean. */
(function(root){
  var node = typeof module!=='undefined' && module.exports, K = node ? require('../../shared/sg-logic.js') : root.SGLogic;
  var W = 5, H = 4, DX = [0,1,0,-1], DY = [-1,0,1,0];
  var FACE = {r:[{},{s:1},{s:1},{s:1},{s:2},{s:2}], b:[{},{w:1},{w:1},{w:1},{w:2},{s:1}], g:[{},{s:1},{w:1},{f:1},{f:1},{f:1,s:1}]};
  var HERO = {
    digger:{n:'Hild', job:'Gravedigger', c:'#E8A15C', hp:10, dice:'rrb', tx:'Finds 3 more gold in every chest and grave.', sk:'2 sparks: 2 extra hits.'},
    lamp:{n:'Osk', job:'Lampkeeper', c:'#FFE07A', hp:9, dice:'rbg', tx:'The candle skips every third round.', sk:'2 sparks: the candle burns 2 longer.'},
    lock:{n:'Wren', job:'Locksmith', c:'#7FD6E8', hp:8, dice:'rrg', tx:'3 actions a turn, and never springs a trap.', sk:'2 sparks: slip into the next turn with 1 more action.'},
    bone:{n:'Maud', job:'Bonesetter', c:'#9BE08A', hp:9, dice:'rbg', tx:'Resting heals everyone in the room.', sk:'2 sparks: heal the weakest hero by 3, wherever they are.'},
    bell:{n:'Corin', job:'Bell Ringer', c:'#C9A0FF', hp:10, dice:'rbb', tx:'Dwellers never strike this hero first.', sk:'2 sparks: stun the dweller here.'}
  };
  var FOE = {
    dog:{n:'Clay Dog', lv:1, hp:3, a:2, xp:1}, moth:{n:'Moth Priest', lv:1, hp:4, a:2, xp:1, eat:1, tx:'Eats 1 candle each round.'}, crab:{n:'Coffin Crab', lv:1, hp:5, a:2, arm:1, xp:2, tx:'Its lid stops 1 hit per fight.'},
    weaver:{n:'Root Weaver', lv:2, hp:6, a:3, xp:2, hold:1, tx:'You cannot slip away from it.'}, ox:{n:'Grave Ox', lv:2, hp:9, a:3, xp:3}, eater:{n:'Wick Eater', lv:2, hp:5, a:3, xp:2, eat:2, tx:'Eats 2 candle each round.'},
    sleeper:{n:'Stone Sleeper', lv:3, hp:9, a:4, arm:1, xp:3, tx:'Its skin stops 1 hit per fight.'}, rust:{n:'Rust Captain', lv:3, hp:10, a:4, xp:3}, hum:{n:'The Humming', lv:3, hp:7, a:5, xp:3, tx:'Nobody has described it twice the same way.'},
    queen:{n:'The Unlit Queen', lv:9, hp:16, a:4, arm:1, xp:5, hold:1, tx:'Guards the Lampstone.'}, warden:{n:'The Pale Warden', lv:9, hp:99, a:5, xp:0, tx:'Cannot be killed. Hit it for 4 to stop it for a round. Run.'}
  };
  // slot: h hand, a armour, c charm (two). What they add: dice r/b/g, hp, re (rerolls), s/w (a hit or ward in every fight), act
  var ITEM = {
    spade:['Sharp Spade','h',1,{r:1}], hook:['Meat Hook','h',1,{s:1}], maul:['Oak Maul','h',2,{r:2,re:-1}], sickle:['Moon Sickle','h',2,{r:1,g:1}], lance:['Gate Lance','h',3,{r:2}], tongue:['Bell Tongue','h',3,{r:1,s:1,g:1}],
    coat:['Felt Coat','a',1,{hp:3}], lid:['Coffin Lid','a',1,{b:1}], mail:['Ring Coat','a',2,{b:1,hp:2}], bark:['Bark Plate','a',2,{w:1,hp:2}], shroud:['Silver Shroud','a',3,{b:2,hp:2}],
    tooth:['Dog Tooth','c',1,{re:1}], wax:['Saint Wax','c',1,{g:1}], coin:['Bent Coin','c',1,{re:1}], ring:['Mourning Ring','c',2,{s:1}], eye:['Glass Eye','c',2,{g:1,re:1}], boots:['Dead Man’s Boots','c',3,{act:1}], heart:['Amber Heart','c',3,{hp:4,w:1}]
  };
  var PERK = {strong:['Strong Arm',{r:1}], stout:['Stout',{hp:4}], guard:['Steady Guard',{b:1}], spark:['Bright Spark',{g:1}], lucky:['Lucky',{re:1}], grim:['Grim',{s:1}], hide:['Thick Hide',{w:1}]};
  var MODE = {short:{floors:2, wax:26}, long:{floors:3, wax:26}}, HARD = [null,{n:'Shallow barrow',hp:1,a:0,wax:6},{n:'Old barrow',hp:1.15,a:0,wax:0},{n:'Cursed barrow',hp:1.3,a:1,wax:-1},{n:'Bottomless barrow',hp:1.45,a:1,wax:-3}];

  function id(x, y){ return y*W+x; }
  function link(s, i, d){ if(!(s.rm[i].d & (1<<d))) return -1; return id(s.rm[i].x+DX[d], s.rm[i].y+DY[d]); }
  function exits(s, i){ return [0,1,2,3].map(function(d){ return link(s, i, d); }).filter(function(j){ return j>=0; }); }
  function paths(s, from, ok){ var D = s.rm.map(function(){ return 99; }), q = [from]; D[from] = 0; for(var x=0;x<q.length;x++) exits(s, q[x]).forEach(function(j){ if(D[j]===99){ D[j] = D[q[x]]+1; if(!ok || ok(j)) q.push(j); } }); return D; }
  function note(s, o){ s.fxq.push(o); }
  function gear(h){ var g = {r:0,b:0,g:0,hp:0,re:1,s:0,w:0,act:0}; HERO[h.r].dice.split('').forEach(function(c){ g[c]++; }); h.it.map(function(k){ return ITEM[k][3]; }).concat(h.pk.map(function(k){ return PERK[k][1]; })).forEach(function(e){ Object.keys(e).forEach(function(k){ g[k] += e[k]; }); }); g.re = Math.max(0, g.re); g.hp += HERO[h.r].hp; return g; }
  function up(h){ return h.hp>0; }

  function setup(n, o){
    o = o || {}; var s = K.base(n, o); s.line = o.line==='long'?'long':'short'; s.hard = Math.max(1, Math.min(4, o.hard||1)); s.daily = o.daily||null; s.start = o.start && ITEM[o.start] ? o.start : null; s.floor = 0; s.gold = 0; s.xp = 0; s.lv = 1; s.stone = false; s.warden = -1; s.ph = 'hero'; s.t = 0; s.round = 1; s.acts = 0; s.roll = null; s.found = null; s.fxq = [];
    s.stats = {rooms:0, foes:0, rolls:0}; s.he = K.range(n).map(function(){ return {r:null, hp:0, at:0, it:[], pk:[], opt:[], more:0}; }); s.wax = MODE[s.line].wax + HARD[s.hard].wax - (n-1)*3; s.wmax = s.wax; dig(s); K.log(s, 'The stone is rolled aside. Cold air comes out, and a smell of old honey.'); return s;
  }
  function dig(s){     // a new floor: a random maze with a few loops
    s.floor++; s.warden = -1; s.rm = []; for(var y=0;y<H;y++) for(var x=0;x<W;x++) s.rm.push({x:x, y:y, d:0, k:'plain', seen:false, used:false, foe:null});
    var start = id(K.int(s, W), H-1), seen = [start], st = [start];
    function open(a, d){ var b = id(s.rm[a].x+DX[d], s.rm[a].y+DY[d]); s.rm[a].d |= 1<<d; s.rm[b].d |= 1<<((d+2)%4); return b; }
    function can(a, d){ var X = s.rm[a].x+DX[d], Y = s.rm[a].y+DY[d]; return X>=0 && Y>=0 && X<W && Y<H; }
    while(st.length){ var a = st[st.length-1], l = [0,1,2,3].filter(function(d){ return can(a, d) && seen.indexOf(id(s.rm[a].x+DX[d], s.rm[a].y+DY[d]))<0; }); if(!l.length){ st.pop(); continue; } var b = open(a, l[K.int(s, l.length)]); seen.push(b); st.push(b); }
    for(var e=0;e<5;e++){ var q = K.int(s, W*H), d = K.int(s, 4); if(can(q, d)) open(q, d); }
    var D = paths(s, start), far = K.range(W*H).sort(function(a, b){ return D[b]-D[a]; })[0], last = s.floor===MODE[s.line].floors;
    s.rm[start].k = 'stairs'; s.rm[start].seen = s.rm[start].used = true; s.rm[far].k = last ? 'stone' : 'down'; if(last) s.rm[far].foe = spawn(s, 'queen');
    var rest = K.shuffle(s, K.range(W*H).filter(function(i){ return i!==start && i!==far; })), kinds = ['chest','chest','chest','chest','shrine','shrine','trap','trap','trap']; rest.forEach(function(i, x){ if(x<kinds.length) s.rm[i].k = kinds[x]; });
    var lv = Math.min(3, s.floor+(s.line==='short' && s.floor===2 ? 0 : 0)), pool = Object.keys(FOE).filter(function(k){ return FOE[k].lv===lv || FOE[k].lv===lv-1; }); K.shuffle(s, rest.slice()).slice(0, 8+Math.min(2, s.n-1)).forEach(function(i){ if(D[i]>0) s.rm[i].foe = spawn(s, pool[K.int(s, pool.length)]); });
    s.he.forEach(function(h){ h.at = start; }); s.home = start;
  }
  function spawn(s, k){ var f = FOE[k], hp = Math.round(f.hp*HARD[s.hard].hp*(1+(k==='queen' ? .7 : .32)*(s.n-1))); return {k:k, hp:hp, mx:hp, stun:0}; }
  function atk(s, f){ return f.stun ? 0 : FOE[f.k].a + HARD[s.hard].a + (s.wax<=0 ? 2 : 0); }
  function begin(s){ var h = s.he[s.t]; s.acts = 2 + (h.r==='lock'?1:0) + gear(h).act + h.more; h.more = 0; }

  function legalMoves(s, seat){
    var o = []; if(s.over) return o;
    if(s.ph==='hero'){ s.he.forEach(function(h, p){ if(h.r || (seat>=0 && seat!==p)) return; Object.keys(HERO).forEach(function(r){ if(!s.he.some(function(x){ return x.r===r; })) o.push({t:'hero', p:p, r:r}); }); }); return o; }
    if(s.ph==='perk'){ s.he.forEach(function(h, p){ if(seat>=0 && seat!==p) return; h.opt.forEach(function(_, i){ o.push({t:'perk', p:p, i:i}); }); }); return o; }
    if(seat>=0 && seat!==s.t) return o; var h = s.he[s.t], r = s.rm[h.at], f = r.foe;
    if(s.found) return [{t:'take', i:0}, {t:'take', i:-1}];
    if(s.roll){ o.push({t:'hit'}); if(s.roll.left>0) for(var m=1;m<(1<<s.roll.d.length);m++) o.push({t:'re', m:m}); var sp = tally(s).f; if(sp>=2 && !s.roll.sk) o.push({t:'skill'}); return o; }
    if(s.acts>0){ exits(s, h.at).forEach(function(j){ if(!(f && !f.stun && FOE[f.k].hold)) o.push({t:'go', to:j}); });
      if(f) o.push({t:'fight'}); else { if(!r.used && (r.k==='chest' || r.k==='plain')) o.push({t:'search'}); if(!r.used && r.k==='shrine') o.push({t:'pray'}); if(r.k==='stone' && !s.stone) o.push({t:'search'}); if(h.hp<gear(h).hp || h.r==='bone') o.push({t:'rest'}); } }
    if(!f && r.k==='down' && s.he.every(function(x){ return !up(x) || x.at===h.at; })) o.push({t:'down'});
    if(r.k==='stairs' && s.he.every(function(x){ return !up(x) || x.at===h.at; })) o.push({t:'out'});
    o.push({t:'end'}); return o;
  }
  function tally(s){ var t = {s:0, w:0, f:0}, g = gear(s.he[s.t]); s.roll.d.forEach(function(d){ var f = FACE[d.c][d.v]; t.s += f.s||0; t.w += f.w||0; t.f += f.f||0; }); t.s += g.s + (s.roll.xs||0); t.w += g.w; if(s.roll.sk) t.f -= 2; return t; }
  function hurt(s, p, n){ if(n<=0) return; var h = s.he[p]; h.hp = Math.max(0, h.hp-n); note(s, {t:'hurt', p:p, n:n}); if(!up(h)) K.log(s, K.name(s, p)+' goes down.'); }
  function heal(s, p, n){ var h = s.he[p], m = gear(h).hp; if(!up(h)) return; var b = h.hp; h.hp = Math.min(m, h.hp+n); if(h.hp>b) note(s, {t:'heal', p:p, n:h.hp-b}); }
  function treasure(s, n){ var x = n + (s.he[s.t].r==='digger'?3:0); s.gold += x; note(s, {t:'gold', n:x}); return x; }
  function find(s, lift){ var r = K.rand(s), rar = r<.06+lift+s.floor*.04 ? 3 : r<.3+lift+s.floor*.1 ? 2 : 1, l = Object.keys(ITEM).filter(function(k){ return ITEM[k][2]===rar && !s.he.some(function(h){ return h.it.indexOf(k)>=0; }); }); if(!l.length) return treasure(s, 8); s.found = {k:l[K.int(s, l.length)]}; note(s, {t:'found', k:s.found.k}); }
  function enter(s, p, i){
    var r = s.rm[i], h = s.he[p]; h.at = i; note(s, {t:'go', p:p, to:i}); if(r.seen) return; r.seen = true; s.stats.rooms++; note(s, {t:'open', i:i, k:r.k, f:r.foe ? r.foe.k : null});
    if(r.k==='trap' && !r.used){ r.used = true; if(h.r!=='lock'){ var n = 1+s.floor; K.log(s, 'A trap! '+K.name(s, p)+' loses '+n+' health.'); note(s, {t:'trap', i:i}); hurt(s, p, n); } else { K.log(s, K.name(s, p)+' disarms a trap.'); treasure(s, 4); } }
    if(r.foe && h.r!=='bell' && up(h) && K.rand(s)<.3){ K.log(s, FOE[r.foe.k].n+' strikes first!'); note(s, {t:'bite', i:i}); hurt(s, p, Math.max(1, atk(s, r.foe)-1)); }
  }
  function level(s){ var need = [0,4,11,20,31,44][s.lv]; if(need===undefined || s.xp<need) return; s.lv++; s.ph = 'perk'; s.he.forEach(function(h){ h.opt = up(h) ? K.shuffle(s, Object.keys(PERK)).slice(0, 3) : []; }); if(s.he.every(function(h){ return !h.opt.length; })) s.ph = 'play'; note(s, {t:'level', n:s.lv}); K.log(s, 'The crew grows bolder. Level '+s.lv+'.'); }
  function score(s, kept){ return Math.round((s.gold*kept + (s.won ? (s.line==='long'?150:80) : 0))*(1+(s.hard-1)*.3)); }
  function close(s, text, won){ s.won = won; s.score = score(s, text==='lost' ? .5 : 1); K.finish(s, won ? K.range(s.n) : [], won ? 'Out of the barrow with the Lampstone and '+s.gold+' gold. It is still glowing.' : text==='lost' ? 'The candle is out and nobody answers. Half the gold is found years later.' : 'You climb out with '+s.gold+' gold, and without the Lampstone. It will wait.'); }
  function endRound(s){
    s.round++; var eat = 1; if(s.he.some(function(h){ return h.r==='lamp' && up(h); }) && s.round%3===0) eat = 0;
    s.rm.forEach(function(r, i){ var f = r.foe; if(!f) return; var l = K.range(s.n).filter(function(p){ return up(s.he[p]) && s.he[p].at===i; }); if(l.length){ eat += FOE[f.k].eat||0; if(!f.stun){ var p = l[K.int(s, l.length)]; note(s, {t:'bite', i:i}); hurt(s, p, Math.max(1, atk(s, f)-1)); } } if(f.stun) f.stun--; });
    s.wax = Math.max(0, s.wax-eat); if(s.wax===0 && eat) note(s, {t:'dark'});
    if(s.warden>=0){ var w = s.rm[s.warden].foe; if(w && w.k==='warden'){ if(w.held) w.held = false; else { var D = paths(s, s.warden), t = s.he.filter(up).map(function(h){ return h.at; }).sort(function(a, b){ return D[a]-D[b]; })[0]; if(t!==undefined && D[t]>0){ var B = paths(s, t), nx = exits(s, s.warden).sort(function(a, b){ return B[a]-B[b]; })[0]; s.rm[s.warden].foe = s.under||null; s.under = s.rm[nx].foe; s.rm[nx].foe = w; s.warden = nx; note(s, {t:'walk', i:nx}); } } } }
  }
  function next(s){ for(var k=0;k<s.n;k++){ s.t = (s.t+1)%s.n; if(s.t===0) endRound(s); if(up(s.he[s.t])) break; } if(s.he.some(up)) begin(s); }
  function applyMove(s, m){
    s.fxq = []; var h = s.he[s.t], nm = K.name(s, s.t), r, f;
    if(m.t==='hero'){ h = s.he[m.p]; h.r = m.r; if(s.start && m.p===0) h.it.push(s.start); h.hp = gear(h).hp; K.log(s, K.name(s, m.p)+' is the '+HERO[m.r].job+'.'); if(s.he.every(function(x){ return x.r; })){ s.ph = 'play'; begin(s); } }
    else if(m.t==='perk'){ h = s.he[m.p]; var pk = h.opt[m.i], b4 = gear(h).hp; h.pk.push(pk); h.opt = []; h.hp += gear(h).hp-b4+2; h.hp = Math.min(h.hp, gear(h).hp); K.log(s, K.name(s, m.p)+' learns '+PERK[pk][0]+'.'); if(s.he.every(function(x){ return !x.opt.length; })) s.ph = 'play'; }
    else { r = s.rm[h.at]; f = r.foe;
      if(m.t==='go'){ s.acts--; if(f && !f.stun && h.r!=='lock'){ note(s, {t:'bite', i:h.at}); hurt(s, s.t, Math.max(1, atk(s, f)-2)); } if(up(h)){ enter(s, s.t, m.to); if(s.rm[m.to].foe) s.acts = Math.min(s.acts, Math.max(1, s.acts)); } }
      else if(m.t==='fight'){ s.acts--; var g = gear(h), d = []; 'rbg'.split('').forEach(function(c){ for(var i=0;i<Math.min(6, g[c]);i++) d.push({c:c, v:K.int(s, 6)}); }); s.roll = {d:d, left:g.re, sk:false, xs:0}; s.stats.rolls++; note(s, {t:'roll'}); }
      else if(m.t==='re'){ s.roll.left--; s.roll.d.forEach(function(x, i){ if(m.m & (1<<i)) x.v = K.int(s, 6); }); note(s, {t:'roll', m:m.m}); }
      else if(m.t==='skill'){ s.roll.sk = true; note(s, {t:'skill', p:s.t}); if(h.r==='digger') s.roll.xs = 2; else if(h.r==='lamp') s.wax = Math.min(s.wmax, s.wax+2); else if(h.r==='lock') h.more++; else if(h.r==='bell') f.stun = 1; else { var q = K.range(s.n).filter(function(p){ return up(s.he[p]); }).sort(function(a, b){ return s.he[a].hp/gear(s.he[a]).hp-s.he[b].hp/gear(s.he[b]).hp; })[0]; heal(s, q, 3); } }
      else if(m.t==='hit'){ var t = tally(s), dmg = Math.max(0, t.s-(FOE[f.k].arm||0)); s.roll = null; note(s, {t:'strike', i:h.at, n:dmg});
        if(f.k==='warden'){ if(dmg>=4){ f.held = true; f.stun = 1; K.log(s, nm+' staggers the Warden!'); } } else f.hp -= dmg;
        if(f.hp<=0){ r.foe = null; s.stats.foes++; s.xp += FOE[f.k].xp; note(s, {t:'slain', i:h.at, k:f.k}); K.log(s, nm+' defeats '+FOE[f.k].n+'.'); treasure(s, FOE[f.k].xp*2); if(f.k==='queen') s.wax = Math.min(s.wmax, s.wax+4); level(s); }
        else { note(s, {t:'bite', i:h.at}); hurt(s, s.t, Math.max(0, atk(s, f)-t.w)); } }
      else if(m.t==='search'){ s.acts--;
        if(r.k==='stone'){ s.stone = true; r.used = true; note(s, {t:'stone'}); K.log(s, nm+' lifts the Lampstone. Somewhere behind the wall, something stands up.'); var D = paths(s, h.at), far = K.range(s.rm.length).filter(function(i){ return i!==s.home && D[i]>=2; }).sort(function(a, b){ return Math.abs(D[a]-3)-Math.abs(D[b]-3) || a-b; })[0]; s.under = s.rm[far].foe; s.warden = far; s.rm[far].foe = {k:'warden', hp:99, mx:99, stun:0, held:true}; s.rm[far].seen = true; s.rm.forEach(function(x){ x.seen = true; }); }
        else if(r.k==='chest'){ r.used = true; treasure(s, 5+s.floor*3); find(s, .05); } else { r.used = true; if(K.rand(s)<.45) find(s, 0); else treasure(s, 2+s.floor*2); } }
      else if(m.t==='pray'){ s.acts--; r.used = true; s.wax = Math.min(s.wmax, s.wax+5); note(s, {t:'pray', i:h.at}); s.he.forEach(function(x, p){ if(x.at===h.at) heal(s, p, 4); if(!up(x)){ x.hp = 4; x.at = h.at; note(s, {t:'heal', p:p, n:4}); K.log(s, K.name(s, p)+' wakes up at the shrine.'); } }); }
      else if(m.t==='rest'){ s.acts--; if(h.r==='bone') s.he.forEach(function(x, p){ if(x.at===h.at) heal(s, p, 2); }); else heal(s, s.t, 2); }
      else if(m.t==='take'){ var k = s.found.k, sl = ITEM[k][1]; s.found = null; if(m.i<0) treasure(s, ITEM[k][2]*4); else { var old = h.it.filter(function(x){ return ITEM[x][1]===sl; }); if(old.length>=(sl==='c'?2:1)){ old.sort(function(a, b){ return ITEM[a][2]-ITEM[b][2]; }); h.it.splice(h.it.indexOf(old[0]), 1); s.gold += ITEM[old[0]][2]*3; } var bh = gear(h).hp; h.it.push(k); h.hp = Math.min(gear(h).hp, h.hp+Math.max(0, gear(h).hp-bh)); K.log(s, nm+' takes the '+ITEM[k][0]+'.'); } }
      else if(m.t==='down'){ s.he.forEach(function(x){ if(!up(x)) x.hp = 3; }); dig(s); s.wax = Math.min(s.wmax, s.wax+10); s.he.forEach(function(x, p){ heal(s, p, 3); }); note(s, {t:'floor', n:s.floor}); K.log(s, 'Down the steps. It is colder here.'); s.t = s.n-1; next(s); }
      else if(m.t==='out'){ close(s, 'out', s.stone); }
      else if(m.t==='end') next(s);
      if(!s.over && !s.he.some(up)) close(s, 'lost', false); else if(!s.over && !up(s.he[s.t]) && s.ph==='play'){ s.roll = s.found = null; next(s); if(!s.he.some(up)) close(s, 'lost', false); }
      if(!s.over && s.round>150) close(s, 'lost', false);
    }
    K.ev(s, m.t, {});
  }
  // nobody knows what is behind a closed door
  function view(s){ var v = K.clone(s); v.rng = 1; if(!s.over) v.rm.forEach(function(r){ if(!r.seen){ r.k = '?'; r.foe = null; } }); delete v.under; return v; }

  function bot(v, p, level){
    var all = legalMoves(v, p); if(all.length<2) return all[0]; var h = v.he[p], easy = level==='easy', hard = level==='hard';
    function has(t){ return all.filter(function(m){ return m.t===t; })[0]; }
    if(v.ph==='hero'){ var w = ['bone','digger','lamp','bell','lock']; for(var i=0;i<5;i++){ var q = all.filter(function(m){ return m.r===w[i]; })[0]; if(q) return q; } }
    if(v.ph==='perk'){ var P = h.hp<gear(h).hp*.5 ? ['stout','hide','guard','strong','grim','lucky','spark'] : ['grim','strong','hide','guard','stout','lucky','spark']; return all.slice().sort(function(a, b){ return P.indexOf(h.opt[a.i])-P.indexOf(h.opt[b.i]); })[0]; }
    if(v.found){ var k = v.found.k, same = h.it.filter(function(x){ return ITEM[x][1]===ITEM[k][1]; }), cap = ITEM[k][1]==='c'?2:1; return same.length<cap || same.some(function(x){ return ITEM[x][2]<ITEM[k][2]; }) ? all[0] : all[1]; }
    var r = v.rm[h.at], f = r.foe, g = gear(h);
    if(v.roll){ var t = tally(v), kill = f.k==='warden' ? 4 : f.hp; if(has('skill') && (h.r!=='bone' || v.he.some(function(x){ return up(x) && x.hp<gear(x).hp-2; }))) return has('skill'); if(t.s-(FOE[f.k].arm||0)>=kill || !v.roll.left) return {t:'hit'}; var mask = 0; v.roll.d.forEach(function(d, i){ var F = FACE[d.c][d.v], val = (F.s||0)+(F.w||0)*(t.w>atk(v, f) ? 0 : .8)+(F.f||0)*.6; if(val<(d.c==='g'?.6:easy?.3:.9)) mask |= 1<<i; }); return mask ? {t:'re', m:mask} : {t:'hit'}; }
    var low = h.hp<=Math.max(3, g.hp*.35), worst = Math.min.apply(null, v.he.filter(up).map(function(x){ return x.hp/gear(x).hp; })), D = paths(v, h.at), B = paths(v, v.home);
    var leave = v.stone || v.wax<=B[h.at]*.6+2 || (worst<.3 && v.floor>1 && v.wax<8);
    if(has('out')){ if(v.stone || (leave && !easy)) return has('out'); }
    if(f && !f.stun){ if(f.k==='warden' || (low && !FOE[f.k].hold && !hard && f.hp>3)){ var run = all.filter(function(m){ return m.t==='go' && v.rm[m.to].seen && !v.rm[m.to].foe; }).sort(function(a, b){ return B[a.to]-B[b.to]; })[0]; if(run) return run; } if(has('fight')) return has('fight'); return {t:'end'}; }
    if(f && has('fight') && f.k!=='warden') return has('fight');
    if(has('search')) return has('search'); if(has('pray') && (h.hp<g.hp-2 || v.wax<v.wmax-6)) return has('pray');
    var atDown = has('down'), ready = worst>.55; if(atDown && (ready || v.wax<12)) return atDown;
    if(!leave && has('rest') && h.hp<g.hp*(hard?.65:.5)) return has('rest');
    var goal = null, best = 99, down = -1; v.rm.forEach(function(x, i){ if(x.k==='down') down = i; });
    if(leave) goal = v.home; else { var late = v.wax<15 && down>=0, others = v.he.some(function(x, q){ return q!==p && up(x) && down>=0 && x.at===down; }); if(down>=0 && (late || others)) goal = down; else v.rm.forEach(function(x, i){ if(i===h.at || D[i]===99) return; var c = D[i] + (!x.seen ? .2 : x.k==='stone' ? 1 : (x.k==='chest' || x.k==='plain') && !x.used ? .4 : x.foe ? 1.5 : 50) - v.he.filter(function(y, q){ return q!==p && up(y) && y.at===i && x.foe; }).length*2; if(c<best){ best = c; goal = i; } }); if(best>=50) goal = down>=0 ? down : v.home; }
    if(goal===h.at) return has('rest') && h.hp<g.hp ? has('rest') : {t:'end'};
    var G = paths(v, goal), mv = all.filter(function(m){ return m.t==='go'; }).sort(function(a, b){ return (G[a.to]+(v.rm[a.to].foe && v.stone ? 1.5 : 0))-(G[b.to]+(v.rm[b.to].foe && v.stone ? 1.5 : 0)); })[0]; return mv || {t:'end'};
  }
  var G = {id:'barrowlight', title:'Barrowlight', minPlayers:1, maxPlayers:4, randomGames:80, randomPlies:6000, setup:setup, turn:function(s){ return s.over || s.ph!=='play' ? -1 : s.t; }, legalMoves:legalMoves, applyMove:applyMove, winner:K.winner, view:view, bot:bot,
    HERO:HERO, FOE:FOE, ITEM:ITEM, PERK:PERK, FACE:FACE, HARD:HARD, MODE:MODE, W:W, H:H, gear:gear, tally:tally, atk:atk, exits:exits};
  if(node) module.exports = G; else root.Barrowlight = G;
})(this);
