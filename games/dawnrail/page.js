/* Dawnrail — the screen. Rules are in logic.js, pictures in art.js and scene.js. */
(function(){
  const R = Object.assign({}, Dawnrail), D = R.D, A = DawnArt, S = DawnScene, G = SG.saga, esc = SG.escapeHtml, ic = A.icon, mv = SG.kit.mv, range = SGLogic.range;
  document.body.classList.add('dr');
  const sv = G.save('dawnrail', {xp:0, night:{short:1, long:1}, best:0, runs:0, wins:0, intro:false, daily:{}, last:''});
  const packs = ()=> D.LOCK.filter((_, i)=> sv.d.xp >= PACK[i]).length, PACK = [60, 200, 450];
  // what this device has unlocked and the daily seed are added here: the rules know nothing about saved progress or dates
  R.setup = (n, o)=>{ o = Object.assign({}, o); o.night = +o.night||1; if(o.daily){ o.daily = G.day(); o.seed = o.daily; o.packs = 3; o.night = 2; o.line = 'short'; } else o.packs = packs(); return Dawnrail.setup(n, o); };

  // ------------------------------------------------------------ sound
  function synth(ac, out, t, f, len, type, vol, to){ const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if(to) o.frequency.exponentialRampToValueAtTime(to, t+len); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t+.02); g.gain.exponentialRampToValueAtTime(.0001, t+len); o.connect(g); g.connect(out); o.start(t); o.stop(t+len+.05); }
  const music = G.music({bpm:92, chords:[[110,164.8,220,261.6],[87.3,130.8,174.6,220],[98,146.8,196,246.9],[82.4,123.5,164.8,196]], moods:{boss:[[73.4,110,146.8,174.6],[69.3,103.8,138.6,164.8]], dawn:[[130.8,196,261.6,329.6],[174.6,220,261.6,349.2],[98,196,246.9,293.7]]},
    beat(ac, out, t, n, mood){ if(mood==='dawn') return; [0, .13].forEach((d, i)=> synth(ac, out, t+d, i?92:118, .07, 'triangle', n%2 ? .05 : .085, 48)); if(mood==='boss' && n%4===0) synth(ac, out, t, 55, .5, 'sawtooth', .03, 41); if(n%16===11) synth(ac, out, t, [440,523.3,392][(n>>4)%3], 1.4, 'sine', .018); }});
  let fac = null;
  function whistle(){ if(SG.sfx.muted) return; try{ fac = fac || new (window.AudioContext||window.webkitAudioContext)(); [466,587,698].forEach(f=>{ synth(fac, fac.destination, fac.currentTime, f, .35, 'sawtooth', .03); synth(fac, fac.destination, fac.currentTime+.42, f, 1.1, 'sawtooth', .035, f*.97); }); }catch(e){} }

  // ------------------------------------------------------------ state that only lives on this screen
  let sel = null, pin = null, key = '', busyUntil = 0, snap = {}, mood = {land:0, speed:1, t:0, x:0}, told = null, seenLand = '', endKey = '', ends = null, phSeen = '', storyOpen = false;
  const me = c=> c.viewer>=0 ? c.viewer : 0;
  function play(name, land, then){ if(storyOpen){ if(then) then(); return; } storyOpen = true; music.start(); music.mood = name==='dawn' ? 'dawn' : /heron|stag|night/.test(name) ? 'boss' : null; G.story({scenes:S.story(name, land), paint:S.paint, onEnd(){ storyOpen = false; if(then) then(); }}); if(/heron|stag|night/.test(name)) setTimeout(()=> SG.fx.shake(null, 9), 900); }

  // ------------------------------------------------------------ pieces of the screen
  function cardHtml(x, o){
    o = o || {}; const d = D.card(x.c, x.p), h = o.h===undefined ? d.h : o.h;
    return `<button class="bare cd ${x.p?'pol':''} ${o.cls||''}" data-key="${o.key||''}" style="--k:${d.r==='x'?'#b9ab90':D.CREW[d.r].c}" ${o.at||'disabled'} aria-label="${esc(d.n)}${x.p?' polished':''}, heat ${h}. ${esc(D.text(d))}"><span class="h">${h}</span>${A.card(x.c, d.tp)}<span class="rr">${d.rar>1?'★'.repeat(d.rar-1):''}</span><b>${esc(d.n)}${x.p?' +':''}</b><p>${esc(D.text(d))}</p></button>`;
  }
  function top(s){
    const pct = s.hull/s.max*100, L = D.LANDS[s.land], need = R.need(s);
    return `<div class="top"><div class="hull" title="Hull of the train"><i style="width:${pct}%"></i><span>Hull ${s.hull} / ${s.max}</span></div><span title="Coal: pays for tracks, cards and repairs">${ic('coal')} ${s.coal}</span><span title="Red lines charge the whistle">${ic('whistle')} ${s.whistle}/${need}</span><button class="secondary" data-ui="music" aria-label="Music on or off" style="padding:5px 9px;font-size:13px">${music.on?'♫':'♫̸'}</button></div>
      <div class="line"><small>${esc(L.n)}${s.night>1?' · Night '+s.night:''}${s.daily?' · Daily':''}</small>${range(R.STOPS).map(i=>`<b class="${i<s.stop?'ok':i===s.stop?'at':''}"></b>`).join('')}${ic('boss')}</div>
      ${s.pass.length?`<div class="pas">${s.pass.map((x,i)=>`<button class="bare" data-ui="pass" data-k="${x.k}" data-l="${x.left}" title="${esc(D.PASS[x.k].n+': '+D.PASS[x.k].tx)}" aria-label="${esc(D.PASS[x.k].n)}, ${x.left} stops left">${A.face(x.k)}<em>${x.left}</em></button>`).join('')}</div>`:''}`;
  }
  const PLAN = {hit:'hit', all:'all', creep:'creep', grow:'grow', mist:'mist', soot:'soot', cold:'ice', call:'call', snuff:'snuff'}, TELL = {hit:'hits this car', all:'hits every car', creep:'goes to the next car and hits it', grow:'gets stronger', mist:'hides in mist, which soaks up light', soot:'covers the crew here in Soot', cold:'makes the crew here start 2 heat hotter', call:'calls another shade', snuff:'breaks one gear here and hits'};
  function foeHtml(c, s, f, can){
    const d = D.FOES[f.k], a = R.plan(f), n = R.power(s, f, a), at = can ? `data-ui="foe" data-u="${f.u}"` : `data-ui="foe" data-u="${f.u}"`;
    return `<button class="bare foe ${d.big||d.nest?'big':''} ${can?'can':''} ${f.daze?'dz':''}" data-key="f${f.u}" data-foe="${f.u}" ${at} aria-label="${esc(d.n)}, ${f.hp} gloom, next: ${f.daze?'nothing, it is dazed':TELL[a.a]+(n?' for '+n:'')}"><span class="plan ${n?'':'soft'}">${f.daze?ic('daze')+' –':ic(PLAN[a.a])+(n?' '+n:a.a==='grow'?' +'+a.n:'')}</span>${A.foe(f.k)}<span class="hp"><i style="width:${f.hp/f.mx*100}%"></i><span>${f.hp}</span></span><span class="tagz">${f.lit?`<span style="color:#FFE2A0">${ic('mark')}${f.lit}</span>`:''}${f.mist?`<span style="color:#cfe6ff">${ic('mist')}${f.mist}</span>`:''}${f.up?`<span style="color:#FFB09a">+${f.up}</span>`:''}</span></button>`;
  }
  function incoming(s){ const t = [0,0,0]; s.foes.forEach(f=>{ if(f.daze) return; const a = R.plan(f), n = R.power(s, f, a); if(a.a==='all') for(let i=0;i<3;i++) t[i] += n; else if(a.a==='creep') t[(f.car+2)%3] += n; else t[f.car] += n; }); return t; }
  function targets(c, s, p){ if(!sel) return []; const x = s.cr[p].hand.find(q=> q.u===sel); return x ? R.playMoves(s, p, x) : []; }

  function fight(c, s){
    const p = me(c), C = s.cr[p], can = c.act>=0 && !c.over, inc = incoming(s), L = R.limit(s, p), x = C.hand.find(q=> q.u===sel), ms = can ? targets(c, s, p) : [], d = x && R.def(x), pre = x ? C.heat+R.heatOf(s, p, x) : C.heat;
    const stepOk = can && !x && C.heat+R.stepHeat(s, p)<=L+R.OVER;
    const cars = [2,1,0].map(i=>{
      const fs = s.foes.filter(f=> f.car===i), go = x ? ms.some(m=> m.car===i) : stepOk && Math.abs(i-C.car)===1, left = inc[i]-s.shut[i];
      return `<div class="carc ${fs.length>2?'many':''} ${x&&go?'go':''}" data-car="${i}" ${x&&go?`data-ui="car" data-i="${i}"`:''}><div class="foes">${fs.map(f=> foeHtml(c, s, f, ms.some(m=> m.f===f.u))).join('')}</div>
        <div class="gr">${s.gear.filter(g=> g.car===i).map(g=>`<span title="${g.k==='lamp'?'Lamp':g.k==='plate'?'Plate':'Fan'}">${ic(g.k==='fan'?'fan':g.k==='lamp'?'lamp':'plate')}${g.k==='fan'?g.n:R.gearN(s, g)}</span>`).join('')}</div>
        <div class="who">${s.cr.map((q, j)=> q.car===i ? `<div class="${j===p?'me':''}" data-key="w${j}" style="--c:${c.colors[j]}" title="${esc(c.names[j])}">${A.face(q.r)}</div>` : '').join('')}</div>
        <div class="carb">${A.car(i)}<div class="sh ${s.shut[i]?'':'z'}">${ic('brace')} ${s.shut[i]}</div></div>
        <div class="inc ${inc[i] ? left>0?'bad':'ok' : ''}">${inc[i] ? left>0 ? `−${left} hull` : 'covered' : ''}</div>
        ${!x&&go?`<button class="secondary" ${mv({t:'step', p, car:i})} style="padding:6px 4px;font-size:12px;min-height:30px;margin:0 4px;white-space:nowrap">Step +${R.stepHeat(s, p)} heat</button>`:!x&&stepOk?'<div style="height:30px"></div>':''}</div>`; }).join('');
    const over = C.heat-L, cw = innerWidth<641 ? 100 : 112, room = ((T && T.stage && T.stage.clientWidth) || 680)-44, lap = Math.min(6, Math.floor((room-cw)/Math.max(1, C.hand.length-1)-cw));
    const msg = c.over ? '' : !can ? (C.done ? 'Waiting for the rest of the crew…' : '') : !x ? (s.round===1 && s.land+s.stop===0 ? 'Tap a card. Stop exactly on the red line for a bonus.' : over<0 ? `${-over} heat to the red line.` : over===0 ? 'Right on the red line.' : 'Above the red line.') : !ms.length ? (d.tg==='near' ? 'No shade on your car. Step to another car first.' : 'This card can’t be played right now.') : d.tg==='car' ? 'Tap a car to go to.' : d.tg==='mate' && s.n>1 ? 'Who is it for?' : ms.length>1 ? 'Tap a glowing shade.' : 'Tap the card again to play it.';
    return `<div class="cars ${c.over?'calm':''}">${cars}</div>
      <div class="heat" role="img" aria-label="Your heat is ${C.heat}, the red line is at ${L}">${range(L+R.OVER).map(i=>`<i class="${i<C.heat?'on':i<pre?'pre':''} ${i===L-1?'red':i>=L?'ov':''}">${i+1}</i>`).join('')}</div>
      <div class="kit-msg">${msg}</div>
      <div class="hand" style="--lap:${lap}px">${C.hand.map(q=> cardHtml(q, {key:'c'+q.u, h:R.heatOf(s, p, q), at:can?`data-ui="card" data-u="${q.u}"`:'disabled', cls:(q.u===sel?'sel ':'')+(q.u===pin?'pin ':'')+(can && !R.canPlay(s, p, q)?'no':'')})).join('')}</div>
      <div class="acts">${!can ? '' : x ? (ms.length && (d.tg==='' || ms.length===1) ? '<button data-ui="go">Play it</button>' : '')+(d.tg==='mate' && s.n>1 ? ms.map(m=>`<button ${mv(m)} style="background:${c.colors[m.m]};color:#0b0e1a">${m.m===p?'Me':esc(c.names[m.m])}</button>`).join('') : '')+(x.c!=='soot' ? `<button class="secondary" data-ui="pin">${pin===x.u?'Don’t keep it':'Keep for next round'}</button>` : '')
        : `${s.whistle>=R.need(s)?`<button class="tw" ${mv({t:'whistle', p})}>${ic('whistle')} Blow the whistle</button>`:''}<button class="endb ${over===0?'red':over>0?'ov':''}" data-ui="end">${over===0?'Red line! End turn':over>0?`Overheated: −${over*2} hull. End turn`:'End turn'}</button>`}</div>
      <div class="piles"><button class="bare" data-ui="deck">Draw pile ${C.draw.length}</button><span>Round ${s.round}${s.round>7?' · the shades grow stronger':''}</span><button class="bare" data-ui="deck">Discard ${C.disc.length}</button></div>`;
  }
  const KIND = {fight:['Shades on the line','A fight. Pays coal and a new card.'], nest:['A nest','A hard fight. Better cards, 5 coal.'], shop:['Trading post','Buy cards, burn cards, repair.'], halt:['Warm halt','Mend the hull, or polish a card.'], story:['Something strange','Nobody knows what waits there.'], boss:['','It is standing on the line. There is no way around.']};
  const votes = (c, s, i)=> `<span class="vt">${s.votes.map((v, p)=> v===i ? `<i style="background:${c.colors[p]}" title="${esc(c.names[p])}"></i>` : '').join('')}</span>`;
  function body(c, s){
    const p = me(c), C = s.cr[p], can = c.act>=0 && !c.over;
    if(s.ph==='fight') return top(s)+fight(c, s);
    if(s.ph==='crew'){ const free = can ? R.legalMoves(s, p).map(m=> m.r) : [];
      return `<div class="pane"><h3>Who are you on this train?</h3><p>${s.long?'The full line: three lands, and the morning at the end of it.':'The short line: one land and its guardian.'} ${esc(D.NIGHTS[s.night-1])}</p><div class="crew">${Object.keys(D.CREW).map(k=>{ const w = D.CREW[k], by = s.cr.findIndex(q=> q.r===k); return `<button class="opt" style="--k:${w.c}" ${free.includes(k)?mv({t:'crew', p, r:k}):'disabled'}>${A.face(k)}<b>${w.n}, ${w.job.toLowerCase()}</b><small>${by>=0?'Taken by '+esc(c.names[by]):w.tx}</small></button>`; }).join('')}</div></div>`; }
    if(s.ph==='fork') return top(s)+(told?`<div class="pane"><p style="margin:0"><b>${esc(told.t)}.</b> ${esc(told.r)}</p></div>`:'')+`<div class="pane"><h3>${s.stop===R.STOPS?esc(D.FOES[D.LANDS[s.land].boss].n):'Which track?'}</h3><p>${s.stop===0?esc(D.LANDS[s.land].tx):s.n>1?'Everyone votes. A tie is drawn by lot.':'The points are yours to set.'}</p><div class="opts">${s.forks.map((x, i)=>{ const f = R.fare(s, x), ok = can && s.votes[p]<0 && f<=s.coal, q = x.pass && D.PASS[x.pass]; return `<button class="opt ${s.votes[p]===i?'mine':''}" ${ok?mv({t:'fork', p, i}):'disabled'}><b>${ic(x.k)} ${x.k==='boss'?'Face it':KIND[x.k][0]}</b><small>${KIND[x.k][1]}</small>${f?`<small>${ic('coal')} Costs ${f} coal</small>`:x.k==='boss'?'':'<small>Free track</small>'}${q?`<span class="pp">${A.face(x.pass)}<small><b>${esc(q.n)} is waiting</b>${esc(q.tx)} Rides ${q.stops} stops, pays ${q.tip} coal.</small></span>`:''}${votes(c, s, i)}</button>`; }).join('')}</div></div>${deckBtn(C)}`;
    if(s.ph==='story'){ const q = D.STORY[s.story], E = e=> [e.coal?(e.coal>0?'+':'−')+Math.abs(e.coal)+' coal':'', e.hull?(e.hull>0?'+':'−')+Math.abs(e.hull)+' hull':'', e.soot?'everyone gets a Soot':'', e.polish?'a random card is polished':'', e.card?'a good card each':'', e.pass?'someone gets on':'', e.burn?'lose a weak card each':'', e.fight?'a fight':''].filter(Boolean).join(', ') || 'nothing happens';
      return top(s)+`<div class="pane"><h3>${esc(q.t)}</h3><p>${esc(q.x)}</p><div class="opts">${q.o.map((o, i)=>`<button class="opt ${s.votes[p]===i?'mine':''}" ${can && s.votes[p]<0 && R.canSay(s, o)?mv({t:'say', p, i}):'disabled'}><b>${esc(o.t)}</b><small>${E(o.e)}</small>${votes(c, s, i)}</button>`).join('')}</div></div>`; }
    if(C.done) return top(s)+`<div class="pane"><h3>All set</h3><p>Waiting for ${esc(s.cr.map((q, i)=> q.done?'':c.names[i]).filter(Boolean).join(' and '))}.</p></div>`+deckBtn(C);
    if(s.ph==='loot') return top(s)+`<div class="pane"><h3>${s.n>1?esc(c.names[p])+', take':'Take'} one card</h3><p>A small deck shows you its best cards more often. You may also leave them.</p><div class="deal">${C.offer.map((x, i)=> cardHtml(x, {at:can?mv({t:'pick', p, i}):'disabled'})).join('')}</div><div class="acts"><button class="secondary" ${can?mv({t:'pick', p, i:-1}):'disabled'}>Take nothing</button></div></div>`+deckBtn(C);
    if(s.ph==='halt') return top(s)+`<div class="pane"><h3>A warm halt</h3><p>One thing each: mend the hull, or tap a card to polish it${C.deck.some(x=> x.c==='soot')?' (or a Soot to throw it away)':''}.</p><div class="acts"><button ${can?mv({t:'mend', p}):'disabled'}>${ic('heart')} Mend ${Math.round((s.night>=8?15:19)/Math.sqrt(s.n))} hull</button></div><div class="deal">${C.deck.map(x=> x.p?'':cardHtml(x, {at:can?mv({t:x.c==='soot'?'burn':'polish', p, u:x.u}):'disabled'})).join('')}</div></div>`;
    const pay = R.price(s, 3);
    return top(s)+`<div class="pane"><h3>Trading post</h3><p>The coal belongs to the whole crew.</p><div class="deal">${C.offer.map((x, i)=> x.sold?'':`<div class="in">${cardHtml(x, {at:can && R.price(s, x.cost)<=s.coal?mv({t:'buy', p, i}):'disabled', cls:R.price(s, x.cost)<=s.coal?'':'no'})}<span>${ic('coal')} ${R.price(s, x.cost)}</span></div>`).join('')}</div><div class="acts"><button class="secondary" ${can && s.coal>=pay && s.hull<s.max?mv({t:'mend', p}):'disabled'}>${ic('heart')} Mend 7 (${pay} coal)</button><button class="secondary" ${can && s.coal>=pay && !C.burnt && C.deck.length>5?'data-ui="burn"':'disabled'}>${ic('fire')} Burn a card (${pay} coal)</button><button ${can?mv({t:'done', p}):'disabled'}>Leave</button></div></div>`+deckBtn(C);
  }
  const deckBtn = C=> `<div class="piles" style="justify-content:center;margin-top:6px"><button class="bare" data-ui="deck">Look at your ${C.deck.length} cards</button></div>`;
  function pop(title, html, onTap){
    close(); const el = document.createElement('div'); el.className = 'dr-pop kit'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', title);
    el.innerHTML = `<div class="inn"><div class="top2"><h3>${title}</h3><button class="secondary" data-x>Close</button></div><div class="deal">${html}</div></div>`; document.body.appendChild(el); el.querySelector('[data-x]').focus();
    el.addEventListener('click', e=>{ const b = e.target.closest('[data-u]'); if(b && onTap){ close(); onTap(+b.dataset.u); } else if(e.target===el || e.target.closest('[data-x]')) close(); });
  }
  const close = ()=>{ const e = document.querySelector('.dr-pop'); if(e) e.remove(); };
  document.addEventListener('keydown', e=>{ if(e.key==='Escape') close(); });

  // ------------------------------------------------------------ things that move after a change
  const rectOf = u=>{ const e = T.stage.querySelector(`[data-foe="${u}"] .foe-art`); return e ? e.getBoundingClientRect() : snap[u] && snap[u].r; };
  function float(x, y, text, color, size){ if(G.reduce) return; const e = document.createElement('div'); e.className = 'fl'; e.textContent = text; e.style.cssText = `left:${x}px;top:${y}px;color:${color};font-size:${size||24}px`; document.body.appendChild(e); setTimeout(()=> e.remove(), 1000); }
  function kick(el, cls){ if(!el || G.reduce) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(()=> el.classList.remove(cls), 360); }
  function animate(q, c){
    let t = 0; const at = (ms, f)=>{ setTimeout(f, t); t += ms; }, mine = c.view.cr[me(c)], car = i=> T.stage.querySelector(`.carc[data-car="${i}"] .carb`);
    q.forEach(x=>{
      if(x.t==='light') at(90, ()=>{ const r = rectOf(x.u); if(!r) return; const X = r.left+r.width/2, Y = r.top+r.height/2; float(X, Y, x.n, '#FFE9A8', Math.min(40, 20+x.n*.7)); SG.fx.burst(X, Y, {colors:['#FFE2A0','#FFFFFF','#FF9D4A'], count:x.dead?60:14+x.n, speed:x.dead?7:4.5, size:2.4}); kick(T.stage.querySelector(`[data-foe="${x.u}"]`), 'flinch'); SG.sfx.tick();
        if(x.dead && snap[x.u] && !G.reduce){ const g = document.createElement('div'); g.className = 'gh'; g.innerHTML = snap[x.u].h; g.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`; document.body.appendChild(g); setTimeout(()=> g.remove(), 820); T.sound('coin'); } });
      else if(x.t==='hit') at(330, ()=>{ kick(T.stage.querySelector(`[data-foe="${x.u}"]`), 'lunge'); const e = car(x.car), r = e && e.getBoundingClientRect(); kick(e, 'jolt'); if(r){ if(x.d) float(r.left+r.width/2, r.top+r.height/2, '−'+x.d, '#FF7D68', 30); else float(r.left+r.width/2, r.top+r.height/2, 'blocked', '#BFEBFF', 17); } if(x.d){ T.sound('slam'); SG.fx.shake(null, Math.min(12, 3+x.d/2)); SG.vibrate(40); } else T.sound('flip'); });
      else if(x.t==='red') at(260, ()=>{ T.sound('good'); SG.fx.flash('#FF5A4A'); SG.fx.banner('Red line!', 'Whistle charged, one extra card', '#FF7A45'); SG.vibrate(60); });
      else if(x.t==='burst') at(260, ()=>{ T.sound('bad'); const h = T.stage.querySelector('.heat'), r = h && h.getBoundingClientRect(); if(r) float(r.right-60, r.top, '−'+x.n+' hull', '#FF7D68', 26); });
      else if(x.t==='whistle') at(500, ()=>{ whistle(); SG.fx.flash('#FFE2A0'); SG.fx.shake(null, 10); SG.fx.banner('The whistle screams', 'Every shade is dazed', '#F5C65B'); });
      else if(x.t==='foe') at(200, ()=>{ kick(T.stage.querySelector(`[data-foe="${x.u}"]`), 'flinch'); T.sound('gasp'); });
      else if(x.t==='creep' || x.t==='shove') at(120, ()=> T.sound('flip')); else if(x.t==='snuff') at(200, ()=> T.sound('bad'));
      else if(x.t==='won') at(700, ()=>{ T.sound('coins'); SG.fx.banner('The train is clear', '+'+x.coal+' coal', '#F5C65B'); });
      else if(x.t==='board') at(300, ()=> SG.cards.show({icon:'🎫', title:D.PASS[x.k].n+' gets on', text:D.PASS[x.k].tx}));
      else if(x.t==='tip') at(300, ()=> SG.cards.show({icon:'👋', title:D.PASS[x.k].n+' gets off', text:'Pays '+x.n+' coal and wishes you luck.'}));
      else if(x.t==='ghost') at(400, ()=> SG.cards.show({icon:'🤍', title:'The quiet passenger', text:'Holds the hull together, and is gone.'}));
      else if(x.t==='polish') at(200, ()=> SG.cards.show({icon:'✨', title:D.CARDS[x.c].n+' +', text:D.text(D.card(x.c, true))}));
    });
    busyUntil = Date.now()+Math.min(4200, t);
  }

  // ------------------------------------------------------------ end of a run: score, unlocks, sharing
  function finish(c){
    const s = c.g, won = !!s.won, k = (c.room.gamesPlayed||0)+':'+s.score+':'+s.rng, old = Object.assign({}, sv.d), line = s.long?'long':'short'; if(sv.d.last===k){ ends = ends || {won, gain:0, news:[]}; return; }
    const night = Object.assign({}, sv.d.night), news = [], p0 = packs(), gain = Math.max(5, Math.round(s.score/4));
    if(won && !s.daily && night[line]===s.night && s.night<D.NIGHTS.length){ night[line]++; news.push('Night '+night[line]+' is open on the '+(s.long?'full':'short')+' line: '+D.NIGHTS[night[line]-1]); }
    const daily = {}; if(s.daily) daily[s.daily] = Math.max(s.score, (sv.d.daily||{})[s.daily]||0);
    sv.put({xp:old.xp+gain, best:Math.max(old.best, s.score), runs:old.runs+1, wins:old.wins+(won?1:0), night, daily:s.daily?daily:sv.d.daily, last:k});
    for(let i=p0;i<packs();i++) news.push('New on the line: '+D.LOCK[i].c.map(x=> D.CARDS[x].n).concat(D.LOCK[i].p.map(x=> D.PASS[x].n)).join(', ')+'.');
    ends = {won, gain, news, best:s.score>old.best};
  }
  function shareText(s){ const at = s.won ? 'made it' : 'got to stop '+(s.land*(R.STOPS+1)+s.stop+1); return `Dawnrail ${s.daily?'daily '+String(s.daily).replace(/(\d{4})(\d\d)(\d\d)/, '$3/$2'):'night '+s.night}: we ${at}, ${s.score} points. ${s.won?'🌅':'🌑'}${'🚋'.repeat(Math.min(6, s.cr.length+1))}`; }

  const names = ['Ada 🤖','Turing 🤖','Hopper 🤖','Nova 🤖'];
  const nightOpts = D.NIGHTS.map((_, i)=> i+1);
  const T = SG.kit({
    R, open:true, title:'Dawn<span>rail</span>', icon:'🚂', rooms:'dawnRooms', defaultCount:1, countWord:'in the crew', together:'The whole crew', botNames:names, colors:['#FF7A45','#46D2F0','#F5C65B','#8EE07A'],
    tagline:'The sun never came back. Drive the last train through the night until it does.',
    options:[{key:'line', label:'How far?', values:['short','long'], labels:['Short line (15–25 min)','Full line (60–90 min)'], def:'short'},
      {key:'night', label:'How dark? Win a night to be ready for the next', values:nightOpts, labels:nightOpts.map(n=> 'Night '+n), def:1},
      {key:'daily', label:'Daily run: the same night for everyone, one land', values:[0,1], labels:['Off','Play today’s run'], def:0}],
    how:`<p>You are one crew on one train. Everybody wins or everybody loses, and it works just as well alone.</p>
      <p><b>Fights.</b> Shades sit on the three cars. The bubble above each one shows what it will do next. Give them <b>light</b> until their gloom is gone, and raise <b>shutters</b> on the cars they are about to hit. Whatever gets past the shutters damages the hull.</p>
      <p><b>Heat.</b> You may play as many cards as you like, but each one heats the boiler. End your turn <b>exactly on the red line</b> (6) to charge the whistle and draw an extra card. Above it, each point costs 2 hull and leaves a Soot in your deck.</p>
      <p><b>The whistle</b> dazes every shade when it is full. Stepping to the next car costs 1 heat. You may keep one card for the next round.</p>
      <p><b>Marks</b> add 4 light to the next hit. <b>Gear</b> stays on a car and works every round. <b>Habits</b> last the whole fight.</p>
      <p><b>Coal</b> pays for tracks, cards and repairs. <b>Passengers</b> help while they ride and pay when they get off.</p>
      <p><b>Between stops</b> the crew votes for the next track. After five stops something big is standing on the line.</p>`,
    status:(c,i)=>{ const q = c.g.cr[i]; return !q.r ? 'choosing…' : c.g.ph==='fight' && !c.over ? (q.done?'done':'heat '+q.heat+' · '+q.hand.length+' cards') : D.CREW[q.r].job+' · '+q.deck.length+' cards'; },
    draw(c){
      const s = c.view, k = (c.room.gamesPlayed||0)+':'+s.evn; if(k!==key){ key = k; sel = null; if(s.ph!=='fight') pin = null; if(s.ev && s.ev.t==='end') pin = null; told = s.ph==='fork' && s.ev && s.ev.t==='say' ? s.told : null; }
      snap = {}; T && T.stage && T.stage.querySelectorAll('[data-foe]').forEach(e=>{ const a = e.querySelector('.foe-art'); snap[e.dataset.foe] = {r:a.getBoundingClientRect(), h:a.outerHTML}; });
      mood.land = s.land; mood.speed = s.ph==='fight' || s.ph==='crew' || s.ph==='fork' ? 1 : 0; return body(c, s);
    },
    newGame(){ key = ''; sel = pin = null; ends = null; seenLand = ''; close(); },
    after(c, stage){
      const s = c.view, k = (c.room.gamesPlayed||0)+':'; stage.classList.toggle('solo', s.n===1);
      if(phSeen!==k+s.ph+s.land+s.stop){ phSeen = k+s.ph+s.land+s.stop; if(s.ph==='fight' || (innerWidth<=640 && s.ph!=='crew')) setTimeout(()=> window.scrollTo({top:stage.getBoundingClientRect().top+scrollY-6, behavior:G.reduce?'auto':'smooth'}), 60); }
      music.start(); if(!storyOpen) music.mood = s.ph==='fight' && s.kind==='boss' ? 'boss' : null;
      if(c.over){ if(endKey!==k+s.evn){ endKey = k+s.evn; finish(c); const o = document.getElementById('tbOver'); o.style.visibility = 'hidden'; setTimeout(()=> play(s.won ? (s.long?'dawn':'short') : 'lost', s.land, ()=>{ o.style.visibility = ''; }), Math.max(400, Math.min(2600, busyUntil-Date.now()))); } return; }
      const now = s.ph==='fight' && s.kind==='boss' && s.round===1 ? 'boss'+s.land : 'land'+s.land, tag = k+now; if(seenLand===tag || (now==='land'+s.land && seenLand.startsWith(k+'boss'+s.land))) return; const first = !seenLand; seenLand = tag;
      if(now[0]==='b') play(D.LANDS[s.land].boss); else if(s.land>0 && !first) play('land'+s.land); else if(s.ph==='crew' && !sv.d.intro){ sv.put({intro:true}); play('intro'); }
    },
    instr:c=>{ const s = c.g; return s.ph==='fight' ? (c.act>=0 ? 'Play cards, then end your turn.' : 'The others are still working.') : s.ph==='fork' ? 'Choose the next track.' : s.ph==='crew' ? 'Choose your job on the train.' : 'A moment to breathe.'; },
    ui:{
      card(el, c){ const u = +el.dataset.u; if(sel===u){ const m = targets(c, c.view, me(c)), d = R.def(c.view.cr[me(c)].hand.find(x=> x.u===u)); if(m.length===1 || (m.length && d.tg==='')){ c.send(m[0]); return; } sel = null; return true; } sel = u; SG.sfx.tick(); return true; },
      go(el, c){ const m = targets(c, c.view, me(c)); if(m.length) c.send(m[0]); },
      foe(el, c){ const u = +el.dataset.u, m = targets(c, c.view, me(c)).find(x=> x.f===u); if(m){ c.send(m); return; } const f = c.view.foes.find(x=> x.u===u), a = R.plan(f), n = R.power(c.view, f, a); c.flash(D.FOES[f.k].n+(f.daze ? ' is dazed and does nothing this round.' : ' '+TELL[a.a]+(n?' for '+n:'')+'.')); },
      car(el, c){ const m = targets(c, c.view, me(c)).find(x=> x.car===+el.dataset.i); if(m) c.send(m); },
      pin(){ pin = pin===sel ? null : sel; sel = null; return true; },
      end(el, c){ const m = {t:'end', p:me(c)}; if(pin && c.view.cr[m.p].hand.some(x=> x.u===pin)) m.keep = pin; c.send(m); },
      pass(el, c){ const q = D.PASS[el.dataset.k]; c.flash(q.n+': '+q.tx+' Gets off in '+el.dataset.l+' stop'+(el.dataset.l==='1'?'':'s')+', pays '+q.tip+' coal.'); },
      music(){ music.toggle(); music.start(); return true; },
      deck(el, c){ const C = c.view.cr[me(c)], f = c.view.ph==='fight', show = l=> l.slice().sort((a, b)=> a.c<b.c?-1:1).map(x=> cardHtml(x)).join('') || '<p>Nothing here.</p>'; if(!f) pop('Your cards', show(C.deck)); else pop(el.textContent.startsWith('Draw') ? 'Draw pile, in no order' : 'Discard pile', show(el.textContent.startsWith('Draw') ? C.draw : C.disc)); },
      burn(el, c){ const C = c.view.cr[me(c)]; pop('Burn which card?', C.deck.map(x=> cardHtml(x, {at:`data-u="${x.u}"`})).join(''), u=> c.send({t:'burn', p:me(c), u})); }
    },
    botSeat(seats, c){ const s = c && c.g; if(s && (s.ph==='fork' || s.ph==='story' || s.ph==='crew') && c.humans.some(h=> c.pending.includes(h))) return undefined; return seats[0]; },     // the computer crew waits for people to choose
    botDelay:900, botSpread:500, paused:()=> storyOpen || Date.now()<busyUntil,
    event(ev, c){ if(ev.t==='play') T.sound('flip'); animate(c.view.fxq||[], c); },
    result(c){ const s = c.g, e = ends || {news:[], gain:0}, n = PACK.find(x=> x>sv.d.xp);
      return `<p style="margin:0 0 8px">${esc(c.over.text)}</p><div class="kit-res">Score<span class="r">${s.score}${e.best?' · your best':''}</span></div><div class="kit-res">Shades’ gloom burned away<span class="r">${s.stats.light}</span></div><div class="kit-res">Red lines hit<span class="r">${s.stats.red}</span></div><div class="kit-res">Passengers brought home<span class="r">${s.stats.rode}</span></div>${e.news.map(x=>`<p style="margin:10px 0 0;color:#F5C65B;font-weight:600">${esc(x)}</p>`).join('')}${n?`<p style="margin:10px 0 0;font-size:13px">Next cards and passengers in ${n-sv.d.xp} points</p><div class="prog"><i style="width:${sv.d.xp/n*100}%"></i></div>`:''}<button class="secondary" id="drShare" style="margin-top:10px">Copy result</button>`; },
    tick(){ if(Date.now()>=busyUntil && busyUntil){ busyUntil = 0; T.render(); } }
  });
  window.T = T;
  document.addEventListener('click', e=>{ if(e.target.id==='drShare' && T.room && T.room.g){ const b = e.target; navigator.clipboard.writeText(shareText(T.room.g)).then(()=>{ b.textContent = 'Copied'; }, ()=>{ b.textContent = 'Could not copy'; }); } });

  // ------------------------------------------------------------ the world behind the table
  const cv = document.createElement('canvas'); cv.id = 'drBg'; cv.setAttribute('aria-hidden', 'true'); const col = document.querySelector('.board-col'); col.insertBefore(cv, col.firstChild);
  const cx = cv.getContext('2d'); let last = 0;
  function frame(now){
    requestAnimationFrame(frame); if(storyOpen || document.hidden || now-last<(SG.fx.lite?66:33) || (G.reduce && last)) return; const dt = Math.min(.1, (now-last)/1000); last = now;
    const w = col.clientWidth, h = col.clientHeight; if(!w) return; if(cv.width!==w || cv.height!==h){ cv.width = w; cv.height = h; }
    const r = T.stage.querySelector('.cars'), y = r ? (r.getBoundingClientRect().bottom-col.getBoundingClientRect().top-(r.querySelector('button')?66:32)) : Math.min(h*.8, 420); mood.v = (mood.v===undefined?1:mood.v)+(mood.speed-(mood.v||0))*dt*1.5; mood.x += dt*130*mood.v; mood.t += dt;
    const H = Math.min(h, y/.84); cx.fillStyle = '#05070e'; cx.fillRect(0, 0, w, h); cx.save(); cx.beginPath(); cx.rect(0, 0, w, h); cx.clip(); S.world(cx, w, H, {land:mood.land, t:mood.t, x:mood.x, ground:.84}); cx.restore();
    const g = cx.createLinearGradient(0, H*.84, 0, Math.min(h, H+60)); g.addColorStop(0, 'rgba(7,10,20,0)'); g.addColorStop(1, '#090d1a'); cx.fillStyle = g; cx.fillRect(0, H*.84, w, h);
  }
  requestAnimationFrame(frame);
})();
