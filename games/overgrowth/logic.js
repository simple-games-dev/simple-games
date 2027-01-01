/* Overgrowth — an original co-operative game in the standard shape (README.md). Everybody wins or everybody loses.
   Map: a hex island (axial q,r, radius 3) as a list s.hx of {q, r, k: land|sea|town|ruin, v: vine 0-3, w: wall, heart: alive root}.
   The vine: after every turn the shown buds grow, every living heart grows, and a hex that would pass 3 bursts downwind.
   Cutting a hex that stands at 3 gives sap. Sap digs hearts out. So the crew has to let it grow tall, somewhere, a little.
   Moves: {t:'role',p,r} (everyone at once) then, on your turn: {t:'go',h} {t:'cut',h} {t:'wall',h} {t:'dig'} {t:'skill',h?} {t:'push'} {t:'end'}
          {t:'tool',i} (the crew's pick after the vine changes; the player in turn decides) */
(function(root){
  var node = typeof module!=='undefined' && module.exports, K = node ? require('../../shared/sg-logic.js') : root.SGLogic;
  var DIR = [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]], ACTS = 4;
  var ROLE = {
    mower:{n:'Tove', job:'Mower', c:'#FF8A5C', tx:'Every cut takes off 2 vine instead of 1.'},
    mason:{n:'Basil', job:'Mason', c:'#F5C65B', tx:'Builds two walls for one action.'},
    runner:{n:'Pim', job:'Courier', c:'#5CC8FF', tx:'The first two steps of a turn are free.'},
    brewer:{n:'Oona', job:'Brewer', c:'#C08BFF', tx:'Gets 1 extra sap from every tall vine.'},
    kite:{n:'Rafi', job:'Kite Flyer', c:'#6BE3A4', tx:'Once a turn, for 1 action, turns the coming wind one notch.'}
  };
  var TRAIT = {
    thorn:['Thorns','Stepping onto vine costs 1 more action.'], quick:['Quick Roots','Two more buds each turn.'], wide:['Wide Bursts','A burst also reaches the two sides.'], crack:['Stone Cracker','Walls only hold when they stand in open ground.'],
    deep:['Deep Hearts','Hearts cost 1 more sap.'], hunger:['Hungry','Buds look for towns first.'], spring:['Springback','A hex cut from 3 keeps at least 1 vine.'], drift:['Drifting Seeds','One bud each turn lands anywhere.']
  };
  var TOOL = {
    scythe:['Long Scythe','You may cut next to you, too.'], boots:['Oiled Boots','Tall vine no longer slows you.'], flask:['Big Flask','Tall vine gives 1 more sap.'], lunch:['Packed Lunch','5 actions a turn.'], stone:['Dressed Stone','Walls hold twice.'],
    spade:['Sharp Spade','Hearts cost 1 less sap.'], bell:['Town Bell','Towns fall only when a burst or bud hits them at 3.'], smoke:['Smoke Pots','One bud less each turn.'], rope:['Rope Line','Step from any town to any other for 1 action.'], gloves:['Thick Gloves','The first extra action each turn is always safe.'], salt:['Salt Sacks','A dug-out heart clears everything around it.']
  };
  var MODE = {calm:{hearts:3, turns:26, buds:2, cost:3}, normal:{hearts:4, turns:28, buds:3, cost:4}, wild:{hearts:4, turns:28, buds:3, cost:5}, feral:{hearts:5, turns:30, buds:4, cost:5}};

  function at(s, q, r){ for(var i=0;i<s.hx.length;i++) if(s.hx[i].q===q && s.hx[i].r===r) return i; return -1; }
  function nb(s, i, d){ var h = s.hx[i], j = at(s, h.q+DIR[d][0], h.r+DIR[d][1]); return j<0 || s.hx[j].k==='sea' ? -1 : j; }
  function ring(s, i){ var o = []; for(var d=0;d<6;d++){ var j = nb(s, i, d); if(j>=0) o.push(j); } return o; }
  function dist(a, b){ return (Math.abs(a.q-b.q)+Math.abs(a.r-b.r)+Math.abs(a.q+a.r-b.q-b.r))/2; }
  function joined(s){ var land = []; s.hx.forEach(function(h, i){ if(h.k!=='sea') land.push(i); }); var seen = [land[0]]; for(var x=0;x<seen.length;x++) ring(s, seen[x]).forEach(function(j){ if(seen.indexOf(j)<0) seen.push(j); }); return seen.length===land.length; }
  function note(s, o){ if(!s.sim) s.fxq.push(o); }
  function say(s, t){ if(!s.sim) K.log(s, t); }
  function trait(s, k){ return s.traits.indexOf(k)>=0; }
  function tool(s, k){ return s.tools.indexOf(k)>=0; }

  function setup(n, o){
    o = o || {}; var s = K.base(n, o), M = MODE[o.mode] || MODE.normal, i, guard = 0; s.mode = MODE[o.mode] ? o.mode : 'normal'; s.daily = o.daily||null;
    s.hx = []; for(var q=-3;q<=3;q++) for(var r=-3;r<=3;r++) if(Math.abs(q+r)<=3) s.hx.push({q:q, r:r, k:'land', v:0, w:0, heart:false});
    var mid = at(s, 0, 0), order = K.shuffle(s, K.range(s.hx.length)), sea = 0; order.forEach(function(j){ if(sea<7 && j!==mid){ s.hx[j].k = 'sea'; if(joined(s)) sea++; else s.hx[j].k = 'land'; } });
    function spread(kind, count, gap, avoid){ var got = [], g = gap; while(got.length<count && guard++<60){ K.shuffle(s, K.range(s.hx.length)).forEach(function(j){ var h = s.hx[j]; if(got.length>=count || h.k!=='land' || h.heart || j===mid) return; if(got.concat(avoid||[]).some(function(x){ return dist(s.hx[x], h)<g; })) return; got.push(j); if(kind==='town') h.k = 'town'; else { h.heart = true; h.v = 2; } }); g = Math.max(1, g-1); } return got; }
    var hearts = spread('heart', M.hearts, 3, [mid]); spread('town', 6, 2, hearts);
    s.need = M.hearts; s.left = M.turns; s.buds0 = M.buds; s.lost = 0; s.sap = 1; s.traits = []; s.tools = []; s.pool = K.shuffle(s, Object.keys(TRAIT)); s.kit = K.shuffle(s, Object.keys(TOOL)); s.offer = [];
    s.wind = [0,0,0].map(function(){ return K.int(s, 6); }); s.turnNo = 0; s.ph = 'role'; s.t = 0; s.acts = 0; s.fxq = []; s.stats = {cut:0, sap:0, walls:0, push:0, burst:0};
    s.pl = K.range(n).map(function(){ return {r:null, at:mid}; }); s.buds = []; buds(s); say(s, 'The ferry leaves you on the pier. It does not wait.'); return s;
  }
  function begin(s){ s.acts = tool(s, 'lunch') ? ACTS+1 : ACTS; s.free = s.pl[s.t].r==='runner' ? 2 : 0; s.extra = 0; s.flown = false; }
  function heartCost(s){ return Math.max(1, MODE[s.mode].cost + (trait(s, 'deep')?1:0) - (tool(s, 'spade')?1:0)); }

  // ---- the vine ----
  function buds(s){     // where it will grow next: downwind of what is already there
    var n = s.buds0 + Math.floor(s.turnNo/7) + (trait(s, 'quick')?2:0) + (s.n>2?1:0) - (tool(s, 'smoke')?1:0), c = [], d = s.wind[0];
    s.hx.forEach(function(h, i){ if(h.v>0) [d, d, (d+1)%6, (d+5)%6].forEach(function(x){ var j = nb(s, i, x); if(j>=0) c.push(j); }); });
    s.buds = []; if(trait(s, 'drift')){ var l = K.range(s.hx.length).filter(function(i){ return s.hx[i].k!=='sea'; }); s.buds.push(l[K.int(s, l.length)]); }
    if(trait(s, 'hunger')){ var t = c.filter(function(i){ return s.hx[i].k==='town'; }); if(t.length) s.buds.push(t[K.int(s, t.length)]); }
    var guard = 0; while(c.length && s.buds.length<n && guard++<60){ var j = c[K.int(s, c.length)]; if(s.buds.indexOf(j)<0) s.buds.push(j); }
  }
  function grow(s, i, done){
    var h = s.hx[i]; if(h.k==='sea') return;
    if(h.w>0){ if(trait(s, 'crack') && h.v>0) h.w = 0; else { h.w--; note(s, {t:'hold', h:i}); return; } }
    if(h.v<3){ h.v++; note(s, {t:'grow', h:i, v:h.v}); if(h.v===3 && h.k==='town' && !tool(s, 'bell')) fall(s, i); return; }
    if(h.k==='town'){ fall(s, i); return; }
    if(done.indexOf(i)>=0) return; done.push(i); s.stats.burst++; note(s, {t:'burst', h:i, d:s.wind[0]});
    var d = s.wind[0]; (trait(s, 'wide') ? [d,(d+1)%6,(d+5)%6] : [d]).forEach(function(x){ var j = nb(s, i, x); if(j>=0) grow(s, j, done); });
  }
  function fall(s, i){ s.hx[i].k = 'ruin'; s.lost++; note(s, {t:'fall', h:i}); say(s, 'A town disappears under the leaves.'); }
  function vineTurn(s){
    var done = []; note(s, {t:'wind', d:s.wind[0]}); s.hx.forEach(function(h, i){ if(h.heart && (s.mode!=='calm' || s.turnNo%2===1)) grow(s, i, done); }); s.buds.slice().forEach(function(i){ grow(s, i, done); });
    s.wind.shift(); s.wind.push((s.wind[1]+[5,0,1,1,5,3][K.int(s, 6)])%6); s.turnNo++; s.left--; buds(s);
  }
  function check(s){
    if(s.hx.every(function(h){ return !h.heart; })){ s.won = true; K.finish(s, K.range(s.n), 'The last heart is out. By evening there is sun on the streets, with '+(6-s.lost)+' of 6 towns standing.'); }
    else if(s.lost>=4) K.finish(s, [], 'Four towns are gone. The island belongs to the vine now.');
    else if(s.left<=0) K.finish(s, [], 'The season turns and the seeds fly out to sea. You were too slow.');
    if(s.over) s.score = score(s);
  }
  function score(s){ var dug = s.need - s.hx.filter(function(h){ return h.heart; }).length; return dug*40 + (6-s.lost)*15 + (s.won ? 100+s.left*8 : 0) + ({calm:0, normal:30, wild:70, feral:120}[s.mode])*(s.won?1:0); }

  // ---- moves ----
  function stepCost(s, j){ var c = 1, h = s.hx[j]; if(h.v===3 && !tool(s, 'boots')) c++; if(h.v>0 && trait(s, 'thorn')) c++; return Math.max(0, c-Math.min(s.free, 1)); }
  function legalMoves(s, seat){
    var o = []; if(s.over) return o;
    if(s.ph==='role'){ s.pl.forEach(function(x, p){ if(x.r || (seat>=0 && seat!==p)) return; Object.keys(ROLE).forEach(function(r){ if(!s.pl.some(function(y){ return y.r===r; })) o.push({t:'role', p:p, r:r}); }); }); return o; }
    if(seat>=0 && seat!==s.t) return o; if(s.ph==='tool') return s.offer.map(function(_, i){ return {t:'tool', i:i}; });
    var P = s.pl[s.t], i = P.at, h = s.hx[i], near = ring(s, i);
    near.forEach(function(j){ if(stepCost(s, j)<=s.acts) o.push({t:'go', h:j}); });
    if(tool(s, 'rope') && h.k==='town' && s.acts>0) s.hx.forEach(function(x, j){ if(x.k==='town' && j!==i && near.indexOf(j)<0) o.push({t:'go', h:j}); });
    if(s.acts>0){
      [i].concat(tool(s, 'scythe') ? near : []).forEach(function(j){ if(s.hx[j].v>0) o.push({t:'cut', h:j}); });
      [i].concat(near).forEach(function(j){ if(!s.hx[j].w) o.push({t:'wall', h:j}); });
      if(h.heart && h.v===0 && s.sap>=heartCost(s)) o.push({t:'dig'});
      if(P.r==='kite' && !s.flown) o.push({t:'skill', h:1}, {t:'skill', h:5});
    } else if(s.extra<3) o.push({t:'push'});
    o.push({t:'end'}); return o;
  }
  function risk(s){ return s.extra===0 && tool(s, 'gloves') ? 0 : [.25,.45,.65][s.extra]; }
  function applyMove(s, m){
    if(!s.sim) s.fxq = []; var P, h, nm;
    if(m.t==='role'){ s.pl[m.p].r = m.r; say(s, K.name(s, m.p)+' is the '+ROLE[m.r].job+'.'); if(s.pl.every(function(x){ return x.r; })){ s.ph = 'play'; begin(s); } if(!s.sim) K.ev(s, 'role', {p:m.p}); return; }
    P = s.pl[s.t]; nm = K.name(s, s.t);
    if(m.t==='tool'){ var k = s.offer[m.i]; s.tools.push(k); s.offer = []; s.ph = 'play'; say(s, nm+' picks '+TOOL[k][0]+'.'); note(s, {t:'tool', k:k}); begin(s); }
    else if(m.t==='go'){ var far = dist(s.hx[P.at], s.hx[m.h])>1, c = far ? 1 : stepCost(s, m.h); if(!far && s.free>0) s.free--; s.acts -= c; P.at = m.h; note(s, {t:'go', p:s.t, h:m.h}); }
    else if(m.t==='cut'){ h = s.hx[m.h]; var tall = h.v===3; h.v = Math.max(0, h.v-(P.r==='mower'?2:1)); s.acts--; s.stats.cut++; if(tall){ if(trait(s, 'spring')) h.v = Math.max(1, h.v); var g = 1+(P.r==='brewer'?1:0)+(tool(s, 'flask')?1:0); s.sap += g; s.stats.sap += g; note(s, {t:'sap', h:m.h, n:g}); } note(s, {t:'cut', h:m.h}); }
    else if(m.t==='wall'){ var put = function(j){ s.hx[j].w = tool(s, 'stone')?2:1; s.stats.walls++; note(s, {t:'wall', h:j}); }; put(m.h); s.acts--; if(P.r==='mason'){ var l = [P.at].concat(ring(s, P.at)).filter(function(j){ return !s.hx[j].w; }).sort(function(a, b){ return need(s, b)-need(s, a); }); if(l.length) put(l[0]); } }
    else if(m.t==='dig'){ h = s.hx[P.at]; s.sap -= heartCost(s); s.acts--; h.heart = false; note(s, {t:'dig', h:P.at}); say(s, nm+' digs out a heart!'); if(tool(s, 'salt')) ring(s, P.at).forEach(function(j){ s.hx[j].v = 0; }); }
    else if(m.t==='skill'){ s.wind[0] = (s.wind[0]+m.h)%6; s.flown = true; s.acts--; note(s, {t:'kite', d:s.wind[0]}); buds(s); say(s, nm+' turns the wind.'); }
    else if(m.t==='push'){ s.stats.push++; var bad = !s.sim && K.rand(s)<risk(s); s.extra++; s.acts = 1; if(bad){ note(s, {t:'snag', h:P.at}); say(s, nm+' works on and wakes something.'); grow(s, P.at, []); ring(s, P.at).slice(0, 2).forEach(function(j){ grow(s, j, []); }); } else note(s, {t:'luck', h:P.at}); }
    else if(m.t==='end'){
      vineTurn(s); check(s); s.t = (s.t+1)%s.n; begin(s);
      if(!s.over && s.turnNo%7===0 && s.pool.length && s.traits.length<4){ var x = s.pool.pop(); s.traits.push(x); note(s, {t:'trait', k:x}); say(s, 'The vine changes: '+TRAIT[x][0]+'. '+TRAIT[x][1]); s.offer = s.kit.splice(0, 3); if(s.offer.length) s.ph = 'tool'; }
    }
    if(!s.over) check(s); if(!s.sim) K.ev(s, m.t, {});
  }
  function need(s, j){ var h = s.hx[j]; return (s.buds.indexOf(j)>=0 ? 4 : 0) + (h.k==='town' ? 3+h.v*2 : 0) + h.v*.3; }

  // ---- computer crew: tries whole turns and keeps the one that leaves the island best ----
  function slim(s){ var t = Object.assign({}, s); t.sim = true; t.hx = s.hx.map(function(h){ return Object.assign({}, h); }); t.pl = s.pl.map(function(p){ return Object.assign({}, p); }); t.stats = Object.assign({}, s.stats); t.wind = s.wind.slice(); t.buds = s.buds.slice(); t.over = null; return t; }
  function rate(s, p){
    var v = 0, c = heartCost(s), P = s.pl[p], me = s.hx[P.at], hearts = [], tall = 99;
    s.hx.forEach(function(h, i){ if(h.k==='sea') return; var b = s.buds.indexOf(i)>=0 && !h.w; if(h.heart) hearts.push(h); var d = dist(me, h);
      if(h.k==='town'){ v += 42; v -= [0,4,15,40][h.v]; if(b) v -= [3,13,34,40][h.v]; if(h.w) v += [1,3,7,4][h.v]; } else { v -= h.v*1.5; if(h.v===3){ tall = Math.min(tall, d); if(b) v -= 5; var j = nb(s, i, s.wind[0]); if(b && j>=0 && s.hx[j].k==='town' && !s.hx[j].w) v -= 10; } if(h.w) v += b ? 1.6 : .1; } });
    v -= hearts.length*75; v += Math.min(s.sap, c*hearts.length)*11;
    if(hearts.length){ if(s.sap>=c){ v -= Math.min.apply(null, hearts.map(function(h){ return dist(me, h)*4+h.v*4.5; })); } else v -= Math.min(tall, 6)*2.2; }
    var mates = 99; s.pl.forEach(function(x, q){ if(q!==p) mates = Math.min(mates, dist(me, s.hx[x.at])); }); if(mates<2) v -= 2; return v + s.acts*.4;
  }
  function bot(v, p, level){
    var all = legalMoves(v, p); if(all.length<2) return all[0];
    if(v.ph==='role'){ var w = ['brewer','mower','runner','mason','kite']; for(var i=0;i<w.length;i++){ var f = all.filter(function(m){ return m.r===w[i]; }); if(f.length) return f[0]; } }
    if(v.ph==='tool'){ var R = ['lunch','scythe','flask','spade','smoke','boots','bell','salt','stone','gloves','rope']; return all.slice().sort(function(a, b){ return R.indexOf(v.offer[a.i])-R.indexOf(v.offer[b.i]); })[0]; }
    var W = {easy:2, normal:7, hard:18}[level]||7, noise = {easy:9, normal:2, hard:0}[level], st = slim(v), front = [{s:st, a:null, v:rate(st, p)}], top = front[0];
    for(var k=0;k<8;k++){ var nx = [], seen = {}; front.forEach(function(x){ legalMoves(x.s, p).forEach(function(m){ if(m.t==='end' || m.t==='push' || (m.t==='wall' && !need(x.s, m.h)) || m.t==='skill') return; var t = slim(x.s); applyMove(t, m); var y = {s:t, a:x.a||m}; if(t.over){ y.v = t.won ? 9999 : -9999; t.over = null; } else y.v = rate(t, p); y.v += Math.random()*noise; var id = Math.round(y.v*20)+':'+t.pl[p].at+':'+t.acts; if(!seen[id]){ seen[id] = 1; nx.push(y); } }); }); if(!nx.length) break; nx.sort(function(a, b){ return b.v-a.v; }); front = nx.slice(0, W); if(front[0].v>top.v+.01) top = front[0]; }
    if(top.a) return top.a; if(v.acts<=0 && v.extra<1 && level!=='easy' && (risk(v)===0 || (v.hx[v.pl[p].at].v<2 && v.hx[v.pl[p].at].k!=='town' && v.hx[v.pl[p].at].heart && v.hx[v.pl[p].at].v===0 && v.sap>=heartCost(v)))) return {t:'push'}; return {t:'end'};
  }
  function view(s){ var v = K.clone(s); v.rng = 1; v.pool = v.pool.length ? ['?'] : []; v.kit = []; return v; }
  var G = {id:'overgrowth', title:'Overgrowth', minPlayers:1, maxPlayers:4, randomGames:80, randomPlies:3000, setup:setup, turn:function(s){ return s.over || s.ph==='role' ? -1 : s.t; }, legalMoves:legalMoves, applyMove:applyMove, winner:K.winner, view:view, bot:bot,
    ROLE:ROLE, TRAIT:TRAIT, TOOL:TOOL, MODE:MODE, DIR:DIR, risk:risk, heartCost:heartCost, stepCost:stepCost};
  if(node) module.exports = G; else root.Overgrowth = G;
})(this);
