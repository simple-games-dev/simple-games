/* sg-draw.js — a finger-friendly drawing pad, and pictures that travel as short text.
   A picture is a string of strokes joined with "|": "colour,width:x y x y …" (x 0–999, y 0–749, colour = place in the palette).
     SG.draw.ok(str, maxStrokes)            is this a well-formed picture? (use it in isLegal through SGDraw, which has no DOM)
     SG.draw.svg(str, {pal, cls})           the picture as an <svg>
     const pad = SG.draw.pad({maxStrokes, tools:true, onChange})    one pad per page
     pad.html({base, pal, color})           the pad to put in the page (base = picture underneath)
     pad.value, pad.clear()
   SGDraw (strings only) also works in Node for the rules files. */
(function(root){
  var PAL = ['#1B1F2E','#E5484D','#F5A524','#F7D23E','#3FA45B','#3A8DDE','#8E57D9','#F08BB4','#8B5A34','#FFFFFF'], MAX = 16000;
  var S = {
    PAL: PAL, MAX: MAX,
    ok: function(str, max){ return typeof str==='string' && str.length>0 && str.length<=MAX && /^\d,\d{1,2}:\d{1,3} \d{1,3}( \d{1,3} \d{1,3})*(\|\d,\d{1,2}:\d{1,3} \d{1,3}( \d{1,3} \d{1,3})*)*$/.test(str) && (!max || str.split('|').length<=max); },
    // a scribble, for random test games
    sample: function(k){ var o = []; for(var i=0;i<(k||1);i++){ var x = 200+i*70, p = []; for(var j=0;j<6;j++) p.push((x+j*60)%999, 150+((i*97+j*131)%450)); o.push((i%8)+',8:'+p.join(' ')); } return o.join('|'); }
  };
  root.SGDraw = S; if(typeof module!=='undefined' && module.exports){ module.exports = S; return; }
  var SG = root.SG; if(!SG) return;
  function path(n){ if(n.length<=2) return 'M'+n[0]+' '+n[1]+'l0.1 0'; var d = 'M'+n[0]+' '+n[1]; for(var i=2;i<n.length-2;i+=2) d += 'Q'+n[i]+' '+n[i+1]+' '+(n[i]+n[i+2])/2+' '+(n[i+1]+n[i+3])/2; return d+'L'+n[n.length-2]+' '+n[n.length-1]; }
  function strokes(str, pal){ return !str || !S.ok(str) ? '' : str.split('|').map(function(s){ var a = s.split(':'), h = a[0].split(','); return '<path d="'+path(a[1].split(' ').map(Number))+'" stroke="'+(pal||PAL)[+h[0]]+'" stroke-width="'+(+h[1])+'"/>'; }).join(''); }
  var css = document.createElement('style');
  css.textContent = '.sg-pic{display:block; width:100%; background:#FFFDF6; border-radius:14px; box-shadow:0 10px 24px rgba(0,0,0,.45);} .sg-pic path{fill:none; stroke-linecap:round; stroke-linejoin:round;} .sg-pad{touch-action:none; cursor:crosshair; -webkit-user-select:none; user-select:none;}'+
    '.sg-pt{display:flex; gap:6px; flex-wrap:wrap; justify-content:center; margin-top:9px;} .kit .sg-pt button{width:34px; height:34px; min-height:0; padding:0; border-radius:50%; background:var(--k,rgba(255,255,255,.12)); color:#fff; border:2px solid rgba(255,255,255,.25); box-shadow:none; font-size:15px; display:grid; place-items:center;} .kit .sg-pt button.on{outline:3px solid #FFD25E; outline-offset:1px;} .sg-pt i{display:block; border-radius:50%; background:#fff;}';
  document.head.appendChild(css);
  SG.draw = {ok:S.ok, PAL:PAL, svg:function(str, o){ o = o || {}; return '<svg class="sg-pic '+(o.cls||'')+'" viewBox="0 0 1000 750">'+strokes(str, o.pal)+'</svg>'; },
    pad: function(o){
      var list = [], col = 0, wid = 9, cur = null, last = null, fixed = null, P;
      function xy(el, e){ var r = el.getBoundingClientRect(); return [Math.max(0, Math.min(999, Math.round((e.clientX-r.left)/r.width*1000))), Math.max(0, Math.min(749, Math.round((e.clientY-r.top)/r.height*750)))]; }
      function live(){ var p = document.querySelector('.sg-pad .live'); if(p && cur){ p.setAttribute('d', path(cur)); } }
      function changed(){ P.value = list.join('|'); if(o.onChange) o.onChange(P.value); }
      function end(){ if(!cur) return; var c = cur; cur = null; var s = (fixed===null?col:fixed)+','+wid+':'+c.join(' '); if(list.join('|').length+s.length<MAX-10) list.push(s); changed(); }
      document.addEventListener('pointerdown', function(e){ var el = e.target.closest && e.target.closest('.sg-pad'); if(!el || e.button>0) return; e.preventDefault(); if(cur) return; if(o.maxStrokes && list.length>=o.maxStrokes) list = list.slice(0, o.maxStrokes-1); last = e.pointerId; try{ el.setPointerCapture(e.pointerId); }catch(x){} cur = xy(el, e); var p = el.querySelector('.live'), b = el.querySelectorAll('.mine path'); if(o.maxStrokes===1) b.forEach(function(x){ x.remove(); }); p.setAttribute('stroke', (P.pal||PAL)[fixed===null?col:fixed]); p.setAttribute('stroke-width', wid); live(); });
      document.addEventListener('pointermove', function(e){ if(!cur || e.pointerId!==last) return; var el = document.querySelector('.sg-pad'); if(!el) return; (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]).forEach(function(x){ var p = xy(el, x), n = cur.length; if(cur.length<3000 && Math.hypot(p[0]-cur[n-2], p[1]-cur[n-1])>=7) cur.push(p[0], p[1]); }); live(); });
      document.addEventListener('pointerup', function(e){ if(e.pointerId===last) end(); }); document.addEventListener('pointercancel', function(e){ if(e.pointerId===last) end(); });
      document.addEventListener('click', function(e){ var b = e.target.closest && e.target.closest('[data-pad]'); if(!b) return; var k = b.dataset.pad; if(k==='undo') list.pop(); else if(k==='clear') list = []; else if(k[0]==='c') col = +k.slice(1); else if(k[0]==='w') wid = +k.slice(1); changed(); });
      return P = {value:'', pal:null, clear:function(){ list = []; cur = null; P.value = ''; },
        html:function(h){ h = h || {}; P.pal = h.pal || null; fixed = h.color===undefined ? null : h.color;
          return '<svg class="sg-pic sg-pad" viewBox="0 0 1000 750"><g>'+strokes(h.base, h.pal)+'</g><g class="mine">'+strokes(list.join('|'), h.pal)+'</g><path class="live" d="'+(cur?path(cur):'')+'" stroke="'+(h.pal||PAL)[fixed===null?col:fixed]+'" stroke-width="'+wid+'"/></svg>'+
            '<div class="sg-pt">'+(o.tools ? PAL.map(function(c, i){ return '<button data-pad="c'+i+'" class="'+(i===col?'on':'')+'" style="--k:'+c+'" aria-label="colour '+(i+1)+'"></button>'; }).join('')+[5,9,20,44].map(function(w){ return '<button data-pad="w'+w+'" class="'+(w===wid?'on':'')+'" aria-label="brush '+w+'"><i style="width:'+Math.min(22, 4+w*.42)+'px;height:'+Math.min(22, 4+w*.42)+'px"></i></button>'; }).join('') : '')+'<button data-pad="undo" aria-label="undo">↩</button>'+(o.tools ? '<button data-pad="clear" aria-label="clear all">🗑</button>' : '')+'</div>'; }};
    }};
})(typeof window!=='undefined' ? window : globalThis);
