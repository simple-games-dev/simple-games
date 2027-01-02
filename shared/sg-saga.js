/* sg-saga.js — what the long story games share (window.SG.saga): progress kept on this device, the daily run,
   full-screen story scenes with captions, and soft background music made in the browser. Load after boot.js.

     SG.saga.save(key, defaults) -> {d, put(obj)}      // d = the saved progress, put() merges and stores it
     SG.saga.day() -> 20270101                         // today's number (local date), a seed everyone shares
     SG.saga.story({scenes, paint, onEnd})             // scenes: [{text, by, …}], paint(ctx, w, h, scene, secondsInScene, totalSeconds)
     SG.saga.music({chords, beat(ac, out, t, n), bpm, key}) -> {start(), stop(), on, toggle()}   // obeys the site's mute button */
(function(){
  var SG = window.SG; if(!SG) return;
  var S = SG.saga = {}, reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  S.reduce = reduce;
  S.save = function(key, def){
    var k = 'sg_saga_'+key, d = Object.assign({}, def); try{ Object.assign(d, JSON.parse(localStorage.getItem(k)||'{}')); }catch(e){}
    return {d:d, put:function(o){ Object.assign(d, o); try{ localStorage.setItem(k, JSON.stringify(d)); }catch(e){} }};
  };
  S.day = function(){ var t = new Date(); return t.getFullYear()*10000+(t.getMonth()+1)*100+t.getDate(); };

  var css = document.createElement('style');
  css.textContent = '.sg-story{position:fixed; inset:0; z-index:300; background:#000; cursor:pointer; animation:sg-st-in .5s both; outline:none;} .sg-story.out{animation:sg-st-out .45s both;} .sg-story canvas{position:absolute; inset:0; width:100%; height:100%;}'+
    '.sg-story::before,.sg-story::after{content:""; position:absolute; left:0; right:0; height:9vh; background:#000; z-index:1;} .sg-story::before{top:0;} .sg-story::after{bottom:0;}'+
    '.sg-story .cap{position:absolute; z-index:2; left:50%; bottom:calc(9vh + 26px); transform:translateX(-50%); width:min(640px, calc(100% - 40px)); text-align:center; font:500 19px/1.5 Inter,sans-serif; color:#fff; text-shadow:0 2px 14px #000, 0 0 3px #000; min-height:86px;}'+
    '.sg-story .by{display:block; font:700 12px "Space Grotesk",sans-serif; letter-spacing:.16em; text-transform:uppercase; color:#F5C65B; margin-bottom:6px;} .sg-story .cap i{font-style:normal; opacity:0;}'+
    '.sg-story button{position:absolute; z-index:3; top:calc(9vh + 12px); right:16px; background:rgba(0,0,0,.45); color:#fff; border:1px solid rgba(255,255,255,.25); box-shadow:none; padding:9px 16px; font-size:13px; border-radius:99px;} .sg-story .dots{position:absolute; z-index:2; left:0; right:0; bottom:3.5vh; text-align:center; color:#8a8fa8; font-size:12px;}'+
    '@keyframes sg-st-in{from{opacity:0}to{opacity:1}} @keyframes sg-st-out{to{opacity:0; visibility:hidden}} @media (max-width:640px){.sg-story .cap{font-size:17px;}}';
  document.head.appendChild(css);

  S.story = function(o){
    if(document.querySelector('.sg-story')) return;
    if(window.SGi18n && SGi18n.lang!=='en') o = Object.assign({}, o, {scenes:o.scenes.map(function(s){ return Object.assign({}, s, {text:SGi18n.t(s.text)}, s.by ? {by:SGi18n.t(s.by)} : {}); })});   // it is typed letter by letter, so the whole text is translated first
    var el = document.createElement('div'), prev = document.activeElement; el.className = 'sg-story'; el.tabIndex = 0; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Story');
    el.innerHTML = '<canvas></canvas><div class="cap" aria-live="polite" data-notr></div><div class="dots">Tap to continue</div><button type="button">Skip</button>'; document.body.appendChild(el);
    var cv = el.querySelector('canvas'), cx = cv.getContext('2d'), cap = el.querySelector('.cap'), i = -1, at = 0, t0 = performance.now(), raf = 0, ended = false, shown = 0, last = 0;
    function next(){ i++; if(i>=o.scenes.length) return end(); at = performance.now(); shown = reduce ? 1e9 : 0; paintCap(); if(o.onScene) o.onScene(o.scenes[i], i); }
    function paintCap(){ var s = o.scenes[i], n = Math.min(s.text.length, shown), E = SG.escapeHtml; cap.innerHTML = (s.by ? '<span class="by">'+E(s.by)+'</span>' : '')+E(s.text.slice(0, n))+'<i>'+E(s.text.slice(n))+'</i>'; }
    function end(){ if(ended) return; ended = true; cancelAnimationFrame(raf); document.removeEventListener('keydown', key, true); el.classList.add('out'); setTimeout(function(){ el.remove(); if(prev && prev.focus) prev.focus({preventScroll:true}); }, 460); if(o.onEnd) o.onEnd(); }
    function tap(){ var s = o.scenes[i]; if(shown<s.text.length){ shown = s.text.length; paintCap(); } else next(); }
    function key(e){ if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation(); end(); } else if(e.key===' ' || e.key==='Enter' || e.key==='ArrowRight'){ if(e.target.tagName==='BUTTON') return; e.preventDefault(); e.stopPropagation(); tap(); } }
    function frame(now){
      if(ended) return; raf = requestAnimationFrame(frame); if(now-last<30) return; last = now;
      var d = Math.min(window.devicePixelRatio||1, 1.5), w = innerWidth, h = innerHeight; if(cv.width!==Math.round(w*d) || cv.height!==Math.round(h*d)){ cv.width = Math.round(w*d); cv.height = Math.round(h*d); }
      cx.setTransform(d, 0, 0, d, 0, 0); var s = o.scenes[i], el2 = (now-at)/1000; o.paint(cx, w, h, s, el2, (now-t0)/1000);
      var n = Math.floor(el2*38); if(shown<s.text.length && n>shown){ shown = n; paintCap(); }
      if(s.hold && el2>s.hold && shown>=s.text.length) next();
    }
    el.addEventListener('click', function(e){ e.stopPropagation(); if(e.target.tagName==='BUTTON') end(); else tap(); });
    document.addEventListener('keydown', key, true); el.focus({preventScroll:true}); next(); raf = requestAnimationFrame(frame); return {end:end};
  };

  // a slow chord bed plus whatever beat the game adds; scheduled a little ahead, stops in background tabs
  S.music = function(o){
    var ac = null, out = null, timer = null, n = 0, at = 0, k = 'sg_saga_music', on = true, want = false; try{ on = localStorage.getItem(k)!=='0'; }catch(e){}
    function muted(){ return !on || document.hidden || (SG.sfx && SG.sfx.muted); }
    function pad(t, notes, len){ notes.forEach(function(f, i){ [0, 1.004].forEach(function(det){ var v = ac.createOscillator(), g = ac.createGain(); v.type = i ? 'sine' : 'triangle'; v.frequency.value = f*(det||1); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.022/(1+i*.3), t+len*.35); g.gain.linearRampToValueAtTime(.0001, t+len*1.15); v.connect(g); g.connect(out); v.start(t); v.stop(t+len*1.2); }); }); }
    function tick(){
      if(!ac) return; out.gain.setTargetAtTime(muted() ? 0 : 1, ac.currentTime, .15); if(muted()){ at = 0; return; }
      if(at<ac.currentTime) at = ac.currentTime+.08; var q = 60/(o.bpm||80);
      while(at<ac.currentTime+.6){ var set = (api.mood && o.moods && o.moods[api.mood]) || o.chords; if(n%8===0) pad(at, set[(n/8)%set.length], q*8); if(o.beat) o.beat(ac, out, at, n, api.mood); n++; at += q; }
    }
    var api = {mood:null, get on(){ return on; }, start:function(){ want = true; if(timer) return; try{ ac = ac || new (window.AudioContext||window.webkitAudioContext)(); }catch(e){ return; } if(!out){ out = ac.createGain(); out.gain.value = 0; out.connect(ac.destination); } if(ac.state==='suspended') ac.resume(); timer = setInterval(tick, 250); },
      stop:function(){ want = false; clearInterval(timer); timer = null; if(out) out.gain.setTargetAtTime(0, ac.currentTime, .2); }, toggle:function(){ on = !on; try{ localStorage.setItem(k, on?'1':'0'); }catch(e){} if(want && !timer) api.start(); return on; }};
    document.addEventListener('pointerdown', function(){ if(want && ac && ac.state==='suspended') ac.resume(); });
    return api;
  };
})();
