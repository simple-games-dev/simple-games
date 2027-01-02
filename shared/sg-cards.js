/* ==========================================================================
   sg-cards.js — cards and pieces that move like real objects (window.SG.cards)

   Loaded on every game page by boot.js, after sg-fx.js. Everything here is a picture flying above the
   page: the real card or number is already in place underneath and is only hidden while its picture is
   on the way, so nothing can get lost if an animation is skipped (reduced motion, background tab).

     SG.cards.fly({from, to, html, …})     one card (or token) flies in an arc, turning over on the way
     SG.cards.deal([{key, html, to}], …)   cards leave a deck one after another and land face up
     SG.cards.play({from, to, html, …})    a card is lifted, held up in the middle of the board, then slammed down
     SG.cards.show({icon, title, text, img}) an announcement card for a big moment (a capture, a knock-out…)
     SG.cards.tokens({from, to, html, n})  a little stream of gems, coins or resources
     SG.cards.rect(elOrPoint)              where something is on the screen, or null
     SG.cards.paint(el, html)              like el.innerHTML = html, but keeps the elements that are already there
     SG.cards.pic(name)                    address of a card picture, e.g. pic('colonist/knight') (images/cards/, credits in CREDITS.md)
     SG.cards.preload([names])             fetches pictures quietly in the background, so a dealt card never lands blank

   `from` / `to` are an element, a rect, a point {x,y}, or a function returning one (looked up again on
   every frame, because games repaint their boards while a card is in the air).
   Cards marked with class "sgc-tilt" lean toward the mouse; "sgc-ready" makes a playable card glow.
   ========================================================================== */
(function(){
  const SG = window.SG; if(!SG || !SG.fx || SG.cards) return;
  const fx = SG.fx, C = SG.cards = {};
  const PICS = ((document.currentScript && document.currentScript.src) || '../../shared/sg-cards.js').replace(/shared\/sg-cards\.js.*$/, 'images/cards/');
  const off = ()=> fx.reduce || document.hidden || !document.body;

  const css = document.createElement('style');
  css.textContent = `
  .sgc{position:fixed; left:0; top:0; z-index:242; pointer-events:none; perspective:900px; will-change:transform;}
  .sgc-in{position:relative; width:100%; height:100%; transform-style:preserve-3d;}
  .sgc-f,.sgc-b{position:absolute; inset:0; -webkit-backface-visibility:hidden; backface-visibility:hidden; border-radius:10px;}
  .sgc-f > *{margin:0 !important; width:100% !important; height:100% !important; min-height:0 !important; max-width:none !important; box-sizing:border-box; visibility:visible !important;}
  .sgc-b{transform:rotateY(180deg); border:2px solid #C89B4B; box-shadow:inset 0 0 0 3px #131A33, inset 0 0 0 4px rgba(245,179,66,.5), 0 6px 16px rgba(0,0,0,.5);
    background:radial-gradient(circle at 50% 50%, #F5B342 0 9%, #6D5BD0 10% 24%, transparent 25%), repeating-conic-gradient(from 0deg at 50% 50%, #27336A 0 15deg, #1C2550 15deg 30deg);}
  .sgc-glow .sgc-in{filter:drop-shadow(0 0 12px var(--glow,#F5B342)) drop-shadow(0 14px 18px rgba(0,0,0,.55));}
  .sgc-token .sgc-f{display:grid; place-items:center; border-radius:50%;}
  .sgc-landed{animation:sgc-land .42s cubic-bezier(.3,1.5,.5,1);}
  @keyframes sgc-land{0%{transform:scale(1.14); filter:brightness(1.7);} 45%{transform:scale(.97);} 100%{transform:none; filter:none;}}
  .sgc-ready{animation:sgc-ready 1.9s ease-in-out infinite;}
  @keyframes sgc-ready{0%,100%{box-shadow:0 0 0 2px rgba(63,217,160,.75), 0 0 10px rgba(63,217,160,.35);} 50%{box-shadow:0 0 0 2px #7DFFC2, 0 0 20px rgba(63,217,160,.75);}}

  .sgc-ann{width:100%; height:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:7px; padding:14px 12px; text-align:center; color:#fff;
    border-radius:16px; border:2px solid var(--c); background:radial-gradient(120% 70% at 50% 0%, color-mix(in srgb, var(--c) 42%, #131A33), #0D1328 75%);
    box-shadow:inset 0 0 0 4px #0D1328, inset 0 0 0 5px color-mix(in srgb, var(--c) 55%, transparent), 0 20px 44px rgba(0,0,0,.6);}
  .sgc-ann i{font-style:normal; font-size:50px; line-height:1.1;}
  .sgc-ann.pic{justify-content:flex-start; padding:0 10px 10px; gap:5px; overflow:hidden;}
  .sgc-ann img{flex:none; width:calc(100% + 20px); height:112px; object-fit:cover; margin:0 -10px; border-bottom:2px solid var(--c);}
  .sgc-ann.pic i{font-size:24px; width:40px; height:40px; display:grid; place-items:center; margin:-27px 0 0; border-radius:50%; background:#0D1328; border:2px solid var(--c); position:relative;}
  .sgc-ann b{font:800 18px/1.12 'Space Grotesk',Inter,sans-serif; letter-spacing:-.01em;}
  .sgc-ann span{font:500 12.5px/1.35 Inter,sans-serif; color:rgba(255,255,255,.88);}
  `;
  document.head.appendChild(css);

  // ------------------------------------------------------------------ helpers
  const val = t=> typeof t==='function' ? t() : t;
  C.rect = function(t){
    t = val(t); if(!t) return null;
    if(t.getBoundingClientRect){ const r = t.getBoundingClientRect(); return r.width ? {left:r.left, top:r.top, width:r.width, height:r.height} : null; }
    if(t.x!==undefined && t.width===undefined) return {left:t.x, top:t.y, width:0, height:0};
    return {left:t.left, top:t.top, width:t.width, height:t.height};
  };
  C.pic = name=> PICS + name + '.webp';
  const kept = {};                                      // keeps the pictures decoded, so a repainted board shows them at once
  C.preload = function(names){
    if(navigator.connection && navigator.connection.saveData) return;
    const go = ()=> names.forEach(n=>{ if(!kept[n]){ kept[n] = new Image(); kept[n].src = C.pic(n); } });
    if(window.requestIdleCallback) requestIdleCallback(go, {timeout:3000}); else setTimeout(go, 600);
  };
  // Repaints in place. Replacing a card's element makes its picture load and decode again, which shows as a blink
  // (above all on phones), so only what really changed is touched. Put click handlers on `el`, not inside it.
  function patch(from, to){
    for(let i=0; i<to.childNodes.length; i++){
      const b = to.childNodes[i], a = from.childNodes[i];
      if(!a){ from.appendChild(b.cloneNode(true)); continue; }
      if(a.nodeName!==b.nodeName){ from.replaceChild(b.cloneNode(true), a); continue; }
      if(a.nodeType!==1){ if(a.nodeValue!==b.nodeValue) a.nodeValue = b.nodeValue; continue; }
      const hidden = a.style && a.style.visibility;      // a card still on its way stays hidden
      Array.from(a.attributes).forEach(x=>{ if(!b.hasAttribute(x.name)) a.removeAttribute(x.name); });
      Array.from(b.attributes).forEach(x=>{ if(a.getAttribute(x.name)!==x.value) a.setAttribute(x.name, x.value); });
      if(hidden) a.style.visibility = hidden;
      patch(a, b);
    }
    while(from.childNodes.length > to.childNodes.length) from.removeChild(from.lastChild);
  }
  C.paint = function(el, html){ const t = document.createElement('template'); t.innerHTML = html; if(window.SGi18n) SGi18n.tree(t.content); patch(el, t.content); };
  const mid = r=> ({x:r.left + r.width/2, y:r.top + r.height/2});
  // things that fly off to a player's row that is scrolled away go to the nearest edge of the screen
  const onScreen = r=> ({left:Math.max(8, Math.min(innerWidth-8-r.width, r.left)), top:Math.max(8, Math.min(innerHeight-8-Math.min(r.height, 60), r.top)), width:r.width, height:r.height});
  const inOut = t=> t<.5 ? 4*t*t*t : 1 - Math.pow(-2*t+2, 3)/2;
  const outBack = t=> 1 + 2.2*Math.pow(t-1, 3) + 1.2*Math.pow(t-1, 2);
  const lerp = (a,b,t)=> a + (b-a)*t;
  // big cards take turns in the middle: never two on top of each other
  let stageFree = 0;
  function onStage(ms, fn){ const now = performance.now(), wait = Math.min(3000, Math.max(0, stageFree - now)); stageFree = now + wait + ms; hold(wait + ms); if(wait<20) fn(); else setTimeout(fn, wait); }
  // the turn banner waits until the cards have landed
  function hold(ms){ fx.busyUntil = Math.max(fx.busyUntil||0, performance.now() + ms); }

  function make(o, w, h){
    const d = document.createElement('div');
    d.className = 'sgc' + (o.glow ? ' sgc-glow' : '') + (o.token ? ' sgc-token' : '');
    d.setAttribute('aria-hidden', 'true');
    d.style.width = w+'px'; d.style.height = h+'px'; if(o.glow) d.style.setProperty('--glow', o.glow);
    d.innerHTML = '<div class="sgc-in"><div class="sgc-f"></div>' + (o.token ? '' : '<div class="sgc-b"></div>') + '</div>';
    const f = d.querySelector('.sgc-f');
    if(o.html && o.html.nodeType){ const c = o.html.cloneNode(true); c.removeAttribute('id'); c.style.visibility = 'visible'; c.style.transform = 'none'; c.classList.remove('sgc-ready','sgc-landed'); f.appendChild(c); }
    else f.innerHTML = o.html || '';
    document.body.appendChild(d);
    return d;
  }
  // steps: [{ms, draw(t)}] played one after another on one element; hide() is the real thing underneath
  function run(d, steps, hide, done){
    let i = 0, t0 = performance.now(), hid = null;
    const inner = d.firstChild, total = steps.reduce((a,s)=> a+s.ms, 0);
    const unhide = ()=>{ if(hid){ hid.style.visibility = ''; hid = null; } };
    let ended = false;
    const end = ()=>{ if(ended) return; ended = true; clearTimeout(safety); d.remove(); unhide(); if(done){ try{ done(); }catch(e){ console.warn('cards', e); } } };
    const safety = setTimeout(end, total + 900);          // a throttled tab must never leave a card hidden
    const step = now=>{
      if(ended) return;
      const h = hide && val(hide);
      if(h!==hid){ unhide(); if(h && h.style){ h.style.visibility = 'hidden'; hid = h; } }
      while(i<steps.length && now-t0 >= steps[i].ms){ steps[i].draw(1); t0 += steps[i].ms; i++; }
      if(i>=steps.length){ end(); return; }
      steps[i].draw(Math.max(0, (now-t0)/steps[i].ms));
      requestAnimationFrame(step);
    };
    const put = (x, y, s, ry, rz, a)=>{ d.style.transform = 'translate('+(x - d.offsetWidth/2)+'px,'+(y - d.offsetHeight/2)+'px) scale('+s+') rotate('+(rz||0)+'deg)'; inner.style.transform = 'rotateY('+(ry||0)+'deg)'; d.style.opacity = a===undefined ? 1 : a; };
    return {put, start(){ steps.length && steps[0].draw(0); requestAnimationFrame(step); }};
  }
  function trail(x, y, color){ if(Math.random()<.55) fx.burst(x, y, {colors:[color||'#F5B342','#FFFFFF'], count:2, speed:.8, size:1.6, gravity:.02, streaks:0, fast:true}); }

  // ------------------------------------------------------------------ one flight
  // {from, to, html, back: starts face down, endBack: stays face down, w, h, dur, delay, arc, tumble: degrees, glow, token, fade, hide, land, onLand}
  C.fly = function(o){
    const a0 = C.rect(o.from), b0 = C.rect(o.to);
    if(off() || !a0 || !b0){ if(o.onLand) o.onLand(); return; }
    const dur = o.dur || 520, delay = o.delay || 0;
    const size = o.token && b0.width ? b0 : a0;
    const w = o.w || size.width || b0.width || 60, h = o.h || size.height || b0.height || 84;
    hold(delay + dur);
    {
      const d = make(o, w, h), a = mid(a0), dist = Math.hypot(mid(b0).x-a.x, mid(b0).y-a.y);
      const arc = o.arc!==undefined ? o.arc : Math.min(120, 24 + dist*.18), side = Math.random()<.5 ? -1 : 1;
      const s0 = a0.width ? Math.min(1.2, a0.width/w) : (o.token ? 1 : .55), s1 = o.endScale || (o.fade ? .32 : (C.rect(o.to)||b0).width/w || 1);
      let last = b0;
      const r = run(d, [{ms:delay, draw(){ r.put(a.x, a.y, s0, 0, 0, 0); }}, {ms:dur, draw(t){      // while it waits in the deck, the real card stays hidden
        last = C.rect(o.to) || last; if(o.fade) last = onScreen(last);
        const e = inOut(t), b = mid(last), x = lerp(a.x, b.x, e), y = lerp(a.y, b.y, e) - Math.sin(Math.PI*e)*arc;
        const ry = o.endBack ? 180 : o.back ? 180*(1 - Math.min(1, Math.max(0, (e-.25)/.5))) : 0;
        r.put(x, y, lerp(s0, s1, e)*(1 + .16*Math.sin(Math.PI*e)), ry, side*10*Math.sin(Math.PI*e) + (o.tumble||0)*(1-e), o.fade && e>.86 ? (1-e)/.14 : 1);
        if(o.glow) trail(x, y, o.glow);
      }}], o.hide, ()=>{
        const el = o.hide && val(o.hide);
        if(el && el.classList && o.land!==false){ el.classList.add('sgc-landed'); setTimeout(()=> el.classList.remove('sgc-landed'), 450); }
        if(o.glow){ const m = mid(last); fx.ring(m.x, m.y, o.glow, 46); }
        if(o.onLand) o.onLand();
      });
      r.start();
    }
  };

  // cards leave the deck one by one. list: [{to: ()=>el, html?}]   o: {from, gap, dur, back}
  C.deal = function(list, o){
    o = o || {};
    if(off()) return;
    const gap = o.gap!==undefined ? o.gap : 70;
    list.forEach((c, i)=>{
      const el = val(c.to); if(!el) return;
      C.fly({from: c.from || o.from, to: c.to, hide: c.to, html: c.html || el, back: o.back!==false, w: el.offsetWidth, h: el.offsetHeight, tumble: c.tumble, token: c.token,
        dur: o.dur || 480, delay: (o.delay||0) + i*gap, glow: c.glow, onLand: ()=>{ if(i<8) fx.sound('card'); if(c.onLand) c.onLand(); }});
    });
  };

  // ------------------------------------------------------------------ playing a card: lift, show, slam
  // {from, to, html, back, color, hold, scale, fade, onLand}
  C.play = function(o){
    const a0 = C.rect(o.from), b0 = C.rect(o.to);
    if(off() || !a0 || !b0){ if(o.onLand) o.onLand(); return; }
    const w = o.w || a0.width || 90, h = o.h || a0.height || 126, col = o.color || '#F5B342';
    const big = Math.min(o.scale || 1.75, (innerWidth-40)/w, (innerHeight*.5)/h), keep = o.hold===undefined ? 360 : o.hold;
    const c = fx.center(); c.x = Math.max(w*big/2+10, Math.min(innerWidth - w*big/2 - 10, c.x)); c.y = Math.max(h*big/2+20, Math.min(innerHeight - h*big/2 - 20, c.y));
    onStage(330 + keep + 260, ()=>{
    const a = mid(a0), d = make(Object.assign({glow:col}, o), w, h); let last = b0;
    fx.sound('whoosh');
    const r = run(d, [
      {ms:330, draw(t){ const e = outBack(t), m = inOut(t); r.put(lerp(a.x, c.x, m), lerp(a.y, c.y, m) - Math.sin(Math.PI*t)*30, lerp(1, big, e), o.back ? 180*(1-m) : 0, -8*(1-t)); trail(lerp(a.x,c.x,m), lerp(a.y,c.y,m), col); }},
      {ms:keep, draw(t){ if(!r.lit){ r.lit = true; fx.ring(c.x, c.y, col, w*big*.85); fx.burst(c.x, c.y, {colors:[col,'#FFFFFF','#FFC864'], count:26, speed:5, size:2.2}); } r.put(c.x, c.y - 4*Math.sin(t*Math.PI), big, 12*Math.sin(t*Math.PI*2), 0); }},
      {ms:300, draw(t){ last = C.rect(o.to) || last; if(o.fade) last = onScreen(last); const b = mid(last), e = t*t*t; r.put(lerp(c.x, b.x, e), lerp(c.y, b.y, e), lerp(big, o.fade ? .3 : (last.width/w || .4), e), 0, 0, o.fade && t>.9 ? .5 : 1); if(t>.2) trail(lerp(c.x,b.x,e), lerp(c.y,b.y,e), col); }}
    ], o.hide, ()=>{
      const m = mid(last); fx.ring(m.x, m.y, col, 90); fx.burst(m.x, m.y, {colors:[col,'#FFFFFF'], count:34, speed:5.5, size:2.6}); fx.sound('slam');
      if(o.onLand) o.onLand();
    });
    r.start();
    });
  };

  // ------------------------------------------------------------------ announcement card
  C.show = function(o){
    if(off()) return;
    onStage(420 + (o.hold||820) + 200, ()=>{
    const w = 158, h = 214, col = o.color || '#F5B342', c = fx.center();
    c.y = Math.max(h/2+16, Math.min(innerHeight-h/2-16, c.y));
    const d = make({html:'<div class="sgc-ann"><i></i><b></b><span></span></div>', glow:col}, w, h), q = s=> d.querySelector(('.sgc-ann '+s).trim());
    d.querySelector('.sgc-ann').style.setProperty('--c', col);
    if(o.img){ const im = new Image(); im.alt = ''; im.onerror = ()=>{ im.remove(); q('').classList.remove('pic'); }; im.src = C.pic(o.img); q('').classList.add('pic'); q('').prepend(im); }
    q('i').textContent = o.icon || '✨'; q('b').textContent = o.title || ''; q('span').textContent = o.text || '';
    const from = o.from ? mid(C.rect(o.from) || {left:c.x, top:innerHeight+h, width:0, height:0}) : {x:c.x + (o.side||0)*innerWidth*.6, y: innerHeight + h*.6};
    const keep = o.hold || 820;
    const r = run(d, [
      {ms:420, draw(t){ const m = inOut(t); r.put(lerp(from.x, c.x, m), lerp(from.y, c.y, m), lerp(.35, 1, outBack(t)), 180*(1-m) + (o.reveal ? 180*(1-m) : 0), 14*(1-t)); }},
      {ms:keep, draw(t){ if(!r.lit){ r.lit = true; fx.ring(c.x, c.y, col, 150); fx.burst(c.x, c.y, {colors:[col,'#FFFFFF'], count:36, speed:6, size:2.4}); if(o.sound) fx.sound(o.sound); } r.put(c.x, c.y, 1, 7*Math.sin(t*Math.PI*2), 0); }},
      {ms:260, draw(t){ r.put(c.x, c.y - 70*t*t, 1 - .25*t, 0, 0, 1-t); }}
    ], null, ()=>{ if(o.onLand) o.onLand(); });
    r.start();
    });
  };

  // ------------------------------------------------------------------ gems, coins, resources
  // {from, to, html, n, size, gap, delay, dur, color, onLand(i)}
  C.tokens = function(o){
    const n = Math.min(8, o.n || 1), s = o.size || 34;
    for(let i=0;i<n;i++) C.fly({from:o.from, to:o.to, html:o.html, token:true, w:s, h:s, dur:(o.dur||460), delay:(o.delay||0) + i*(o.gap||75), fade:o.fade!==false, endScale:.7,
      tumble:o.tumble, onLand: ()=>{ const r = C.rect(o.to); if(r){ const m = mid(r); fx.burst(m.x, m.y, {colors:[o.color||'#FFC864','#FFFFFF'], count:7, speed:2.4, size:1.7, fast:true}); } fx.sound('tok'); if(o.onLand) o.onLand(i); }});
  };

  // ------------------------------------------------------------------ cards lean toward the mouse
  let leaning = null;
  const upright = ()=>{ if(leaning){ leaning.style.transform = ''; leaning = null; } };
  document.addEventListener('pointermove', e=>{
    if(fx.reduce || e.pointerType!=='mouse' || !e.target.closest) return;
    const el = e.target.closest('.sgc-tilt');
    if(el!==leaning) upright();
    if(!el || el.matches('.empty,.disabled,:disabled')) return;
    leaning = el;
    const r = el.getBoundingClientRect(), x = (e.clientX-r.left)/r.width - .5, y = (e.clientY-r.top)/r.height - .5;
    el.style.transform = 'perspective(500px) rotateX('+(-y*16).toFixed(1)+'deg) rotateY('+(x*18).toFixed(1)+'deg) translateY(-4px) scale(1.05)';
  }, {passive:true});
  document.addEventListener('pointerleave', upright);
})();
