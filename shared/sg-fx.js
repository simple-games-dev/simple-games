/* ==========================================================================
   sg-fx.js — visual effects shared by every page (window.SG.fx)

   Loaded on every game page by boot.js and on the home page directly. Works on its own:
   it does not need sg.js, Firebase or any game code.

   What every page gets for free:
     • a living background: drifting glow orbs, twinkling stars and the odd shooting star
     • sparks where you tap the board, ripples on buttons, panels that glide in
     • a banner that sweeps across the screen when the turn passes to someone else
     • "who goes first" dice reveal at the start of every game
     • a richer win card (spinning halo, shimmering title, burst of sparks)

   What a game can call for its own big moments (all of them are cheap and optional):
     SG.fx.burst(x, y, {colors, count, speed, size, gravity})   sparks from a screen point
     SG.fx.ring(x, y, color)                                    expanding shock ring
     SG.fx.floatText(x, y, text, color)                         "+3", "Captured!" floating up
     SG.fx.shake(el, px)                                        short screen/board shake
     SG.fx.flash(color)                                         soft full-screen colour flash
     SG.fx.hit(colors, {strength, el})                          burst + ring where the player last tapped
                                                                (or the middle of the board)
     SG.fx.banner(title, sub, color)                            big sweeping banner
     SG.fx.starter(name, color)                                 dice reveal of the first player
   Everything turns itself down for people who ask their system for reduced motion.
   ========================================================================== */
(function(){
  const SG = window.SG = window.SG || {};
  if(SG.fx) return;
  const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const R = (a,b)=> a + Math.random()*(b-a);
  const pick = a=> a[Math.floor(Math.random()*a.length)];
  const DEFAULT_COLS = ['#FFC864','#FF7A45','#46D2F0','#B98CE0','#3FD9A0','#FFFFFF'];
  const fx = SG.fx = {reduce};

  // ------------------------------------------------------------------ styles
  const css = document.createElement('style');
  css.textContent = `
  #sgAmbient{position:fixed; inset:0; width:100%; height:100%; z-index:-1; pointer-events:none;}
  #sgFx{position:fixed; inset:0; width:100%; height:100%; z-index:240; pointer-events:none;}
  .sgfx-flash{position:fixed; inset:0; z-index:239; pointer-events:none; animation:sgfx-flash .55s ease-out forwards;}
  @keyframes sgfx-flash{from{opacity:.55;} to{opacity:0;}}
  .sgfx-shake{animation:sgfx-shake .42s cubic-bezier(.36,.07,.19,.97) both;}
  @keyframes sgfx-shake{10%,90%{transform:translate3d(calc(var(--sk,6px)*-.25),0,0);} 20%,80%{transform:translate3d(calc(var(--sk,6px)*.5),calc(var(--sk,6px)*-.2),0);}
    30%,50%,70%{transform:translate3d(calc(var(--sk,6px)*-1),calc(var(--sk,6px)*.25),0);} 40%,60%{transform:translate3d(var(--sk,6px),0,0);}}
  .sgfx-float{position:fixed; z-index:241; pointer-events:none; font:800 20px 'Space Grotesk',Inter,sans-serif; letter-spacing:-.02em;
    text-shadow:0 2px 12px rgba(0,0,0,.7), 0 0 18px currentColor; transform:translate(-50%,-50%); animation:sgfx-float 1.25s cubic-bezier(.2,.8,.2,1) forwards; white-space:nowrap;}
  @keyframes sgfx-float{0%{opacity:0; transform:translate(-50%,-30%) scale(.6);} 15%{opacity:1; transform:translate(-50%,-60%) scale(1.15);}
    30%{transform:translate(-50%,-70%) scale(1);} 100%{opacity:0; transform:translate(-50%,-190%) scale(.95);}}

  /* turn banner */
  .sgfx-banner{position:fixed; left:0; right:0; top:38%; z-index:238; pointer-events:none; display:flex; justify-content:center; transform:translateY(-50%);}
  .sgfx-banner .bar{position:relative; min-width:min(560px,92vw); padding:16px 40px; text-align:center; overflow:hidden;
    background:linear-gradient(90deg, transparent, rgba(8,12,24,.88) 18%, rgba(8,12,24,.88) 82%, transparent);
    animation:sgfx-bar 1.5s cubic-bezier(.2,.8,.2,1) forwards;}
  .sgfx-banner .bar::before,.sgfx-banner .bar::after{content:""; position:absolute; left:8%; right:8%; height:2px;
    background:linear-gradient(90deg, transparent, var(--c), transparent); box-shadow:0 0 18px var(--c);}
  .sgfx-banner .bar::before{top:0;} .sgfx-banner .bar::after{bottom:0;}
  .sgfx-banner .t{font:800 clamp(26px,5vw,44px)/1.05 'Space Grotesk',Inter,sans-serif; letter-spacing:-.03em; color:#fff;
    text-shadow:0 0 28px var(--c), 0 0 2px var(--c); animation:sgfx-title 1.5s cubic-bezier(.2,.8,.2,1) forwards;}
  .sgfx-banner .s{font:700 11px 'Space Grotesk',Inter,sans-serif; letter-spacing:.32em; text-transform:uppercase; color:var(--c); margin-bottom:6px;}
  .sgfx-banner .shine{position:absolute; top:0; bottom:0; width:30%; left:-40%; background:linear-gradient(100deg, transparent, rgba(255,255,255,.18), transparent);
    animation:sgfx-shine 1.1s .15s ease-out forwards;}
  @keyframes sgfx-bar{0%{opacity:0; transform:scaleX(.2);} 14%{opacity:1; transform:scaleX(1.02);} 22%{transform:scaleX(1);} 78%{opacity:1;} 100%{opacity:0; transform:scaleX(1.05);}}
  @keyframes sgfx-title{0%{opacity:0; transform:translateX(-60px); letter-spacing:.1em;} 20%{opacity:1; transform:none; letter-spacing:-.03em;} 80%{opacity:1;} 100%{opacity:0; transform:translateX(50px);}}
  @keyframes sgfx-shine{to{left:120%;}}

  /* dice reveal of who goes first */
  .sgfx-start{position:fixed; inset:0; z-index:245; display:flex; align-items:center; justify-content:center; pointer-events:none;
    background:radial-gradient(60% 50% at 50% 45%, rgba(8,12,24,.72), transparent 75%); animation:sgfx-fadeio 2.6s ease forwards;}
  .sgfx-start .box{text-align:center;}
  .sgfx-start .die{font-size:54px; display:inline-block; animation:sgfx-roll .9s cubic-bezier(.3,1.4,.5,1) both; filter:drop-shadow(0 10px 22px rgba(0,0,0,.6));}
  .sgfx-start .nm{font:800 clamp(30px,6vw,54px)/1.05 'Space Grotesk',Inter,sans-serif; letter-spacing:-.03em; color:#fff; margin-top:6px; min-height:1.1em;
    text-shadow:0 0 30px var(--c), 0 0 2px var(--c);}
  .sgfx-start .nm.lock{animation:sgfx-lock .5s cubic-bezier(.34,1.56,.64,1) both;}
  .sgfx-start .sub{font:700 12px 'Space Grotesk',Inter,sans-serif; letter-spacing:.3em; text-transform:uppercase; color:var(--c); margin-top:10px; opacity:0; transition:opacity .3s;}
  .sgfx-start .sub.on{opacity:1;}
  @keyframes sgfx-roll{0%{transform:translateY(-80px) rotate(-540deg) scale(.4); opacity:0;} 100%{transform:none; opacity:1;}}
  @keyframes sgfx-lock{0%{transform:scale(1.5); opacity:.4;} 100%{transform:none; opacity:1;}}
  @keyframes sgfx-fadeio{0%{opacity:0;} 8%{opacity:1;} 82%{opacity:1;} 100%{opacity:0;}}

  /* buttons: ripple + light sweep */
  button{position:relative; overflow:hidden;}
  .sgfx-ripple{position:absolute; border-radius:50%; pointer-events:none; transform:translate(-50%,-50%) scale(0); background:rgba(255,255,255,.45);
    animation:sgfx-ripple .6s ease-out forwards; mix-blend-mode:overlay;}
  @keyframes sgfx-ripple{to{transform:translate(-50%,-50%) scale(1); opacity:0;}}
  button:not(.secondary):not(:disabled)::after{content:""; position:absolute; top:0; bottom:0; width:40%; left:-60%; pointer-events:none;
    background:linear-gradient(100deg, transparent, rgba(255,255,255,.42), transparent); transform:skewX(-18deg);}
  button:not(.secondary):not(:disabled):hover::after{animation:sgfx-sweep .7s ease-out;}
  @keyframes sgfx-sweep{to{left:130%;}}

  /* active player rows breathe; the turn chip pulses */
  .player-row.active{animation:sgfx-breathe 2.4s ease-in-out infinite;}
  @keyframes sgfx-breathe{0%,100%{box-shadow:inset 3px 0 0 var(--accent), 0 0 0 0 rgba(245,179,66,0);} 50%{box-shadow:inset 3px 0 0 var(--accent), 0 0 22px -6px rgba(245,179,66,.55);}}
  #turnChip,#tbTurnChip,#turnSwatch{animation:sgfx-chip 1.8s ease-in-out infinite;}
  @keyframes sgfx-chip{0%,100%{transform:scale(1);} 50%{transform:scale(1.22);}}

  /* win card */
  .overlay-card{position:relative; isolation:isolate;}
  .overlay-card::before{content:""; position:absolute; inset:-2px; border-radius:inherit; z-index:-1; padding:2px;
    background:conic-gradient(from var(--sgfx-a,0deg), #FFC864, #FF7A45, #B98CE0, #46D2F0, #3FD9A0, #FFC864);
    -webkit-mask:linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite:xor; mask-composite:exclude;
    animation:sgfx-spin 4s linear infinite; opacity:.9;}
  .overlay-card::after{content:""; position:absolute; inset:-40px; z-index:-2; border-radius:50%; pointer-events:none;
    background:radial-gradient(closest-side, rgba(245,179,66,.28), transparent); filter:blur(10px); animation:sgfx-halo 2.6s ease-in-out infinite;}
  @property --sgfx-a{syntax:'<angle>'; inherits:false; initial-value:0deg;}
  @keyframes sgfx-spin{to{--sgfx-a:360deg;}}
  @keyframes sgfx-halo{0%,100%{opacity:.6; transform:scale(.95);} 50%{opacity:1; transform:scale(1.05);}}
  .overlay-card h2{background-size:200% 100% !important; background-image:linear-gradient(100deg,#fff 20%,var(--accent) 40%,#fff 60%,var(--accent-2) 80%) !important;
    animation:sgfx-shimmer 3s linear infinite;}
  @keyframes sgfx-shimmer{to{background-position:-200% 0;}}

  @media (prefers-reduced-motion: reduce){
    .sgfx-banner,.sgfx-float,.sgfx-ripple{display:none !important;}
    .player-row.active,#turnChip,#tbTurnChip,#turnSwatch,.overlay-card::before,.overlay-card::after,.overlay-card h2{animation:none !important;}
  }`;
  (document.head || document.documentElement).appendChild(css);

  function onReady(fn){ if(document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }

  // ------------------------------------------------------------------ ambient background
  onReady(function(){
    if(/[?&]nofx/.test(location.search)) return;
    const cv = document.createElement('canvas'); cv.id = 'sgAmbient'; cv.setAttribute('aria-hidden','true');
    document.body.insertBefore(cv, document.body.firstChild);
    const ctx = cv.getContext('2d');
    let W = 0, H = 0, dpr = 1;
    function size(){ dpr = Math.min(window.devicePixelRatio||1, 1.5); W = innerWidth; H = innerHeight; cv.width = W*dpr; cv.height = H*dpr; ctx.setTransform(dpr,0,0,dpr,0,0); }
    size(); addEventListener('resize', size);
    const ORB_COLS = ['139,124,255','245,179,66','70,210,240','255,122,69','63,217,160'];
    const orbs = [], stars = [], dust = [];
    for(let i=0;i<7;i++) orbs.push({x:R(0,1), y:R(0,1), r:R(140,320), c:ORB_COLS[i%ORB_COLS.length], a:R(.05,.11), vx:R(-.012,.012), vy:R(-.01,.01), ph:R(0,6.28)});
    for(let i=0;i<90;i++) stars.push({x:R(0,1), y:R(0,1), r:R(.4,1.4), tw:R(.6,2.2), ph:R(0,6.28)});
    for(let i=0;i<34;i++) dust.push({x:R(0,1), y:R(0,1), r:R(.8,2.2), vy:R(.004,.016), vx:R(-.004,.004), c:pick(['255,200,100','180,170,255','120,220,255']), ph:R(0,6.28)});
    let shoot = null, nextShoot = performance.now() + R(3000, 7000), last = performance.now();
    let mx = .5, my = .5;
    addEventListener('pointermove', e=>{ mx = e.clientX / W; my = e.clientY / H; }, {passive:true});
    function frame(now){
      const dt = Math.max(0, Math.min(50, now - last)) / 1000; last = now;
      ctx.clearRect(0,0,W,H);
      ctx.globalCompositeOperation = 'lighter';
      const t = now/1000;
      for(const o of orbs){
        o.x += o.vx*dt; o.y += o.vy*dt;
        if(o.x<-.2||o.x>1.2) o.vx*=-1; if(o.y<-.2||o.y>1.2) o.vy*=-1;
        const px = o.x*W + (mx-.5)*-30, py = o.y*H + (my-.5)*-30;
        const a = o.a * (.75 + .25*Math.sin(t*.4 + o.ph));
        const g = ctx.createRadialGradient(px,py,0,px,py,o.r);
        g.addColorStop(0, 'rgba('+o.c+','+a+')'); g.addColorStop(1, 'rgba('+o.c+',0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px,py,o.r,0,6.283); ctx.fill();
      }
      for(const s of stars){
        const a = .25 + .55*(.5+.5*Math.sin(t*s.tw + s.ph));
        ctx.fillStyle = 'rgba(255,255,255,'+a.toFixed(3)+')';
        ctx.beginPath(); ctx.arc(s.x*W + (mx-.5)*-8, s.y*H + (my-.5)*-8, s.r, 0, 6.283); ctx.fill();
      }
      for(const d of dust){
        d.y -= d.vy*dt; d.x += d.vx*dt + Math.sin(t*.7 + d.ph)*.0004;
        if(d.y < -.02){ d.y = 1.02; d.x = R(0,1); }
        const a = .35 + .35*Math.sin(t*1.3 + d.ph);
        ctx.fillStyle = 'rgba('+d.c+','+a.toFixed(3)+')';
        ctx.beginPath(); ctx.arc(d.x*W, d.y*H, d.r, 0, 6.283); ctx.fill();
      }
      if(!shoot && now > nextShoot){ shoot = {x:R(.1,.9)*W, y:R(0,.35)*H, vx:R(-900,-500)*(Math.random()<.5?-1:1), vy:R(220,380), life:1}; }
      if(shoot){
        shoot.x += shoot.vx*dt; shoot.y += shoot.vy*dt; shoot.life -= dt*1.4;
        const tx = shoot.x - shoot.vx*.12, ty = shoot.y - shoot.vy*.12;
        const g = ctx.createLinearGradient(shoot.x, shoot.y, tx, ty);
        g.addColorStop(0, 'rgba(255,255,255,'+Math.max(0,shoot.life)+')'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = g; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(shoot.x, shoot.y); ctx.lineTo(tx, ty); ctx.stroke();
        if(shoot.life<=0){ shoot = null; nextShoot = now + R(5000, 11000); }
      }
      ctx.globalCompositeOperation = 'source-over';
      if(!reduce) raf = requestAnimationFrame(frame);
    }
    let raf = requestAnimationFrame(frame);
    document.addEventListener('visibilitychange', ()=>{
      if(document.hidden){ cancelAnimationFrame(raf); raf = 0; }
      else if(!raf && !reduce){ last = performance.now(); raf = requestAnimationFrame(frame); }
    });
  });

  // ------------------------------------------------------------------ particle layer
  let cv = null, ctx = null, parts = [], rings = [], running = false;
  function layer(){
    if(cv) return true;
    if(!document.body) return false;
    cv = document.createElement('canvas'); cv.id = 'sgFx'; cv.setAttribute('aria-hidden','true');
    document.body.appendChild(cv); ctx = cv.getContext('2d');
    const size = ()=>{ const d = Math.min(window.devicePixelRatio||1, 2); cv.width = innerWidth*d; cv.height = innerHeight*d; ctx.setTransform(d,0,0,d,0,0); };
    size(); addEventListener('resize', size);
    return true;
  }
  function loop(){
    if(running) return; running = true;
    let last = performance.now();
    const step = now=>{
      const dt = Math.max(0, Math.min(2.5, (now-last)/16.67)); last = now;
      ctx.clearRect(0,0,innerWidth,innerHeight);
      ctx.globalCompositeOperation = 'lighter';
      for(let i=parts.length-1;i>=0;i--){
        const p = parts[i];
        p.vx *= p.drag; p.vy = p.vy*p.drag + p.g*dt; p.x += p.vx*dt; p.y += p.vy*dt; p.life -= p.decay*dt;
        if(p.life<=0){ parts.splice(i,1); continue; }
        ctx.globalAlpha = Math.min(1, p.life*1.4);
        ctx.fillStyle = p.c;
        if(p.streak){
          ctx.strokeStyle = p.c; ctx.lineWidth = p.r; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx*2.2, p.y - p.vy*2.2); ctx.stroke();
        } else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r*(.4 + .6*p.life), 0, 6.283); ctx.fill(); }
      }
      for(let i=rings.length-1;i>=0;i--){
        const r = rings[i]; r.t += dt/36;
        if(r.t>=1){ rings.splice(i,1); continue; }
        const e = 1 - Math.pow(1-r.t, 3);
        ctx.globalAlpha = (1-r.t)*.9; ctx.strokeStyle = r.c; ctx.lineWidth = 3*(1-r.t) + .5;
        ctx.beginPath(); ctx.arc(r.x, r.y, Math.max(0.1, r.r0 + e*r.r1), 0, 6.283); ctx.stroke();
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      if(parts.length || rings.length) requestAnimationFrame(step);
      else { running = false; ctx.clearRect(0,0,innerWidth,innerHeight); }
    };
    requestAnimationFrame(step);
  }

  fx.burst = function(x, y, o){
    if(reduce || !layer()) return;
    o = o || {};
    const cols = (o.colors && o.colors.length) ? o.colors : DEFAULT_COLS;
    const n = Math.min(260, o.count || 26), sp = o.speed || 4.2, sz = o.size || 2.4;
    for(let i=0;i<n;i++){
      const a = Math.random()*6.283, v = R(.25, 1)*sp;
      parts.push({x, y, vx:Math.cos(a)*v, vy:Math.sin(a)*v - (o.up||0), g: o.gravity!==undefined ? o.gravity : .07, drag:.955,
        life:1, decay:R(.014,.03)*(o.fast ? 1.6 : 1), r:R(.6,1.2)*sz, c:pick(cols), streak: Math.random() < (o.streaks!==undefined ? o.streaks : .45)});
    }
    if(parts.length > 900) parts.splice(0, parts.length - 900);
    loop();
  };
  fx.ring = function(x, y, color, size){
    if(reduce || !layer()) return;
    rings.push({x, y, c: color || '#FFC864', t:0, r0:6, r1: size || 70});
    loop();
  };
  fx.floatText = function(x, y, text, color){
    if(reduce || !document.body) return;
    const d = document.createElement('div'); d.className = 'sgfx-float'; d.textContent = text;
    d.style.left = x+'px'; d.style.top = y+'px'; d.style.color = color || '#FFC864';
    document.body.appendChild(d); setTimeout(()=> d.remove(), 1300);
  };
  fx.shake = function(el, px){
    if(reduce) return;
    el = el || boardEl() || document.body;
    el.style.setProperty('--sk', (px||6)+'px');
    el.classList.remove('sgfx-shake'); void el.offsetWidth; el.classList.add('sgfx-shake');
    setTimeout(()=> el.classList.remove('sgfx-shake'), 450);
  };
  fx.flash = function(color){
    if(reduce || !document.body) return;
    const d = document.createElement('div'); d.className = 'sgfx-flash';
    d.style.background = 'radial-gradient(80% 70% at 50% 50%, transparent 30%, ' + (color||'#FFC864') + '55)';
    document.body.appendChild(d); setTimeout(()=> d.remove(), 600);
  };
  // the board area of a game page (canvas, svg or grid in the left column)
  function boardEl(){
    return document.querySelector('.board-col .board-wrap, .board-col canvas, .board-col svg, .board-col .board, .board-col, #board, main');
  }
  fx.center = function(el){
    el = el || boardEl();
    if(!el){ return {x:innerWidth/2, y:innerHeight/2}; }
    const r = el.getBoundingClientRect();
    return {x:r.left + r.width/2, y:r.top + r.height/2};
  };
  let lastTap = {x:0, y:0, t:0};
  fx.lastTap = ()=> lastTap;
  // A big moment: sparks + ring where the player last touched the board, else its middle.
  fx.hit = function(colors, o){
    o = o || {};
    let p;
    if(o.x!==undefined) p = {x:o.x, y:o.y};
    else if(o.el) p = fx.center(o.el);
    else if(performance.now() - lastTap.t < 1600) p = lastTap;
    else p = fx.center();
    const s = o.strength || 1;
    const cols = colors && colors.length ? colors : DEFAULT_COLS;
    fx.burst(p.x, p.y, {colors: cols, count: Math.round(30*s), speed: 3.6 + 2*s, size: 2 + s});
    fx.ring(p.x, p.y, cols[0], 50 + 40*s);
    if(s>=1.5) fx.shake(null, 3 + 3*s);
    if(o.text) fx.floatText(p.x, p.y - 10, o.text, cols[0]);
    if(o.sound) fx.sound(o.sound);
  };

  // ------------------------------------------------------------------ little synth for game moments
  // fx.sound('pop'|'thud'|'chime'|'boom'|'whoosh'|'coin'|'roll'). Quiet, and silent when the page is muted.
  let actx = null;
  function tone(f, d, type, v, delay, slide){
    if(SG.sfx && SG.sfx.muted) return;
    try{
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if(actx.state==='suspended') actx.resume();
      const t = actx.currentTime + (delay||0), o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
      if(slide) o.frequency.exponentialRampToValueAtTime(slide, t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v || .06, t + .012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + d + .05);
    }catch(e){}
  }
  const SOUNDS = {
    pop:   ()=>{ tone(520,.08,'triangle',.06,0,780); },
    thud:  ()=>{ tone(150,.18,'sine',.09,0,70); tone(90,.12,'triangle',.05,.02); },
    chime: ()=>{ [660,880,1175].forEach((f,i)=> tone(f,.35,'sine',.045,i*.07)); },
    boom:  ()=>{ tone(120,.45,'sawtooth',.05,0,40); tone(60,.5,'sine',.09,0,30); },
    whoosh:()=>{ tone(900,.3,'sine',.03,0,200); },
    coin:  ()=>{ tone(988,.08,'square',.03); tone(1319,.25,'square',.03,.07); },
    roll:  ()=>{ for(let i=0;i<6;i++) tone(300+Math.random()*400,.04,'square',.02,i*.045); }
  };
  fx.sound = k=>{ if(SOUNDS[k]) SOUNDS[k](); };

  // ------------------------------------------------------------------ helpers for games without an event stream
  // fx.track(key, list, fn): calls fn(entry, index) for every entry appended to `list` since the last call
  // (a log, a move list…). Not on the first look, and not when the list was reset (new game).
  const trackMem = {};
  fx.track = function(key, list, fn){
    list = list || [];
    const m = trackMem[key], head = list.length ? JSON.stringify(list[0]) : '';
    trackMem[key] = {n: list.length, head};
    if(!m || list.length < m.n || head!==m.head) return;
    for(let i=m.n;i<list.length;i++){ try{ fn(list[i], i); }catch(e){ console.warn('fx', e); } }
  };
  // fx.once(key, id, fn): calls fn() when `id` changes (not on the first look). For "lastEvent" style fields.
  const onceMem = {};
  fx.once = function(key, id, fn){
    const had = Object.prototype.hasOwnProperty.call(onceMem, key), prev = onceMem[key];
    onceMem[key] = id;
    if(had && id && id!==prev){ try{ fn(); }catch(e){ console.warn('fx', e); } }
  };

  // ------------------------------------------------------------------ taps: sparks on the board, ripples on buttons
  document.addEventListener('pointerdown', e=>{
    lastTap = {x:e.clientX, y:e.clientY, t:performance.now()};
    const btn = e.target.closest && e.target.closest('button');
    if(btn && !btn.disabled && !reduce){
      const r = btn.getBoundingClientRect(), d = Math.max(r.width, r.height)*2.2;
      const s = document.createElement('span'); s.className = 'sgfx-ripple';
      s.style.cssText = 'left:'+(e.clientX-r.left)+'px;top:'+(e.clientY-r.top)+'px;width:'+d+'px;height:'+d+'px;';
      btn.appendChild(s); setTimeout(()=> s.remove(), 650);
      return;
    }
    if(e.target.closest && e.target.closest('.board-col') && !e.target.closest('input,select,textarea,a')){
      fx.burst(e.clientX, e.clientY, {count:9, speed:2.6, size:1.8, gravity:.02, streaks:.2, fast:true,
        colors:[getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#FFC864', '#FFFFFF']});
    }
  }, {passive:true, capture:true});

  // ------------------------------------------------------------------ banners
  let bannerEl = null, bannerTimer = 0;
  fx.banner = function(title, sub, color){
    if(reduce || !document.body) return;
    if(bannerEl) bannerEl.remove();
    clearTimeout(bannerTimer);
    const b = bannerEl = document.createElement('div'); b.className = 'sgfx-banner';
    b.style.setProperty('--c', color || '#FFC864');
    const col = document.querySelector('.board-col');
    if(col){ const r = col.getBoundingClientRect(); if(r.height>80 && r.bottom>0 && r.top<innerHeight) b.style.top = Math.max(80, Math.min(innerHeight-80, r.top + r.height*.42))+'px'; }
    b.innerHTML = '<div class="bar"><div class="shine"></div>' + (sub ? '<div class="s"></div>' : '') + '<div class="t"></div></div>';
    if(sub) b.querySelector('.s').textContent = sub;
    b.querySelector('.t').textContent = title;
    document.body.appendChild(b);
    bannerTimer = setTimeout(()=>{ b.remove(); if(bannerEl===b) bannerEl = null; }, 1550);
  };

  let suppressTurnUntil = 0;
  fx.starter = function(name, color, n){
    suppressTurnUntil = performance.now() + 2800;
    if(reduce || !document.body) return;
    const old = document.querySelector('.sgfx-start'); if(old) old.remove();
    const d = document.createElement('div'); d.className = 'sgfx-start';
    d.style.setProperty('--c', color || '#FFC864');
    d.innerHTML = '<div class="box"><div class="die">🎲</div><div class="nm"></div><div class="sub">goes first</div></div>';
    document.body.appendChild(d);
    const nm = d.querySelector('.nm');
    const pool = (fx._names && fx._names.length ? fx._names : [name]).slice();
    let k = 0, delay = 45;
    const spin = ()=>{
      if(delay > 160 || pool.length<2){
        nm.textContent = name; nm.classList.add('lock'); d.querySelector('.sub').classList.add('on');
        const r = nm.getBoundingClientRect();
        fx.burst(r.left + r.width/2, r.top + r.height/2, {colors:[color||'#FFC864','#FFFFFF','#FFC864'], count:60, speed:6, size:2.6});
        fx.ring(r.left + r.width/2, r.top + r.height/2, color || '#FFC864', 160);
        return;
      }
      nm.textContent = pool[k++ % pool.length];
      delay *= 1.18; setTimeout(spin, delay);
    };
    setTimeout(spin, 350);
    setTimeout(()=> d.remove(), 2700);
  };
  // games may tell the dice which names to flicker through
  fx.setNames = function(list){ fx._names = (list||[]).filter(Boolean); };

  // ------------------------------------------------------------------ automatic turn banner
  // Watches the "current turn" name that every game shows and announces each change.
  const TURN_IDS = ['tbTurnName','turnName','turnLabel'];
  let lastTurnText = null, newGamePending = false, liveRound = null, liveActive = false;
  fx.markNewGame = function(){ newGamePending = true; };
  function turnEls(){
    for(const id of TURN_IDS){
      const el = document.getElementById(id);
      if(el && !(id==='turnLabel' && document.getElementById('turnName'))) return el;
    }
    return null;
  }
  function chipColor(el){
    const row = el.closest('.turn-row') || el.parentElement;
    const chip = row && row.querySelector('.chip,.swatch,#turnChip,#tbTurnChip,#turnSwatch');
    const c = chip ? getComputedStyle(chip).backgroundColor : '';
    return (c && c!=='rgba(0, 0, 0, 0)' && c!=='transparent') ? c : '#FFC864';
  }
  function visible(el){ return !!(el && el.offsetParent) && !el.closest('.hidden'); }
  function onTurnText(el){
    const txt = (el.textContent || '').trim();
    if(!txt || txt===lastTurnText) return;
    const prev = lastTurnText; lastTurnText = txt;
    if(!visible(el)) return;
    if(/\bwins?\b|draw|game over|^—$/i.test(txt)) return;
    if(performance.now() < suppressTurnUntil){ newGamePending = false; return; }
    const color = chipColor(el);
    if(newGamePending || prev===null){ newGamePending = false; fx.banner(txt, 'goes first', color); return; }
    const mine = /^you\b|your (move|turn)/i.test(txt);
    const name = txt.replace(/[’']s turn$/i, '').replace(/ to move$/i, '');
    fx.banner(name, mine ? 'your move' : 'turn', color);
  }
  onReady(function(){
    let watched = null, mo = null, tmr = 0;
    const attach = ()=>{
      const el = turnEls();
      if(el===watched) return;
      if(mo) mo.disconnect();
      watched = el; if(!el) return;
      mo = new MutationObserver(()=>{ clearTimeout(tmr); tmr = setTimeout(()=> onTurnText(el), 60); });
      mo.observe(el, {childList:true, characterData:true, subtree:true});
      // the card becoming visible counts too (start of a game)
      const card = el.closest('.card');
      if(card) new MutationObserver(()=>{
        if(!visible(el)){ lastTurnText = null; return; }
        clearTimeout(tmr); tmr = setTimeout(()=> onTurnText(el), 60);
      }).observe(card, {attributes:true, attributeFilter:['class']});
    };
    attach(); setInterval(attach, 1500);
  });
  // SG.live (sg-live.js) is called by every game on every render with the round number:
  // a new round = a new game, so the next turn banner says who goes first.
  fx._live = function(o){
    if(!o) return;
    const round = o.rematch ? o.rematch.round : null;
    if(o.active && (!liveActive || (round!==null && round!==liveRound))) newGamePending = true;
    liveActive = !!o.active; liveRound = round;
  };

  // ------------------------------------------------------------------ win overlay sparkle
  onReady(function(){
    const seen = new WeakSet();
    const check = ()=>{
      document.querySelectorAll('.overlay:not(.hidden) .overlay-card').forEach(card=>{
        if(seen.has(card) && card.dataset.sgfxShown==='1') return;
        seen.add(card); card.dataset.sgfxShown = '1';
        const r = card.getBoundingClientRect();
        if(r.width < 10) return;
        const h = card.querySelector('h2'), c = (h && h.style.color) || '#FFC864';
        fx.burst(r.left + r.width/2, r.top + 30, {colors:[c,'#FFC864','#FFFFFF'], count:80, speed:7, size:2.6});
        fx.ring(r.left + r.width/2, r.top + r.height/2, c, Math.max(r.width, r.height)*.7);
      });
      document.querySelectorAll('.overlay.hidden .overlay-card').forEach(card=>{ card.dataset.sgfxShown = '0'; });
    };
    new MutationObserver(()=> requestAnimationFrame(check)).observe(document.body, {subtree:true, attributes:true, attributeFilter:['class'], childList:true});
  });
})();
