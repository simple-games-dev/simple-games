/* ==========================================================================
   sg-art.js — the drawing kit behind every card picture (window.SG.art)

   All card pictures are original vector drawings made in code: no image files, no downloads.
   Loaded on every game page by boot.js. A game's own pictures live in its art.js
   (games/merchants, games/colonist, games/heist); the pictures on the big-moment cards
   (SG.cards.show) are at the bottom of this file because every game uses them.

     SG.art.add('name', w, h, ()=> svgMarkup)   register a picture, drawn only when first used
     SG.art.cls('name')                         -> CSS class that paints it as a background, or '' if unknown
     SG.art.warm()                              draw every registered picture in quiet moments, so none appears late
     SG.art.svg('name')                         -> the picture as a complete <svg> string

   Pictures are painted through a CSS class, so a card can be redrawn, cloned and flown around
   without its picture being built again.
   ========================================================================== */
(function(){
  const SG = window.SG = window.SG || {}; if(SG.art) return;
  const A = SG.art = {}, book = {}, made = {}, kept = [];
  let defs = [];

  // ------------------------------------------------------------------ brushes (each returns SVG markup)
  A.p = (d, fill, more)=> `<path d="${d}" fill="${fill}" ${more||''}/>`;
  A.l = (d, stroke, w, more)=> `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w||2}" stroke-linecap="round" stroke-linejoin="round" ${more||''}/>`;
  A.c = (x, y, r, fill, more)=> `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more||''}/>`;
  A.e = (x, y, rx, ry, fill, more)=> `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${more||''}/>`;
  A.r = (x, y, w, h, fill, rx, more)=> `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" rx="${rx||0}" ${more||''}/>`;
  A.at = (x, y, s, body, rot)=> `<g transform="translate(${x} ${y}) rotate(${rot||0}) scale(${s})">${body}</g>`;
  A.flip = body=> `<g transform="scale(-1 1)">${body}</g>`;
  A.fade = (o, body)=> `<g opacity="${o}">${body}</g>`;
  // top-to-bottom gradient (dir 'h' = left to right), and a soft glow that fades to nothing
  A.g = (a, b, dir)=>{ const id = 'g'+defs.length; defs.push(`<linearGradient id="${id}" x1="0" y1="0" x2="${dir==='h'?1:0}" y2="${dir==='h'?0:1}"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`); return `url(#${id})`; };
  A.glow = (x, y, r, col, o)=>{ const id = 'g'+defs.length; defs.push(`<radialGradient id="${id}"><stop stop-color="${col}" stop-opacity="${o===undefined?.8:o}"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>`); return A.c(x, y, r, `url(#${id})`); };
  // the same "random" numbers every time, so a card always looks the same
  A.rng = seed=>{ let s = (seed*7919 + 17) % 2147483647; return ()=> (s = s*48271 % 2147483647) / 2147483647; };
  A.stars = (rnd, n, w, h, col)=>{ let s = ''; for(let i=0;i<n;i++) s += A.c((rnd()*w).toFixed(1), (rnd()*h).toFixed(1), (.35+rnd()*.7).toFixed(2), col||'#fff', `opacity="${(.4+rnd()*.6).toFixed(2)}"`); return s; };
  // a cut gem seen from the side, centred on 0,0
  A.gem = (s, lite, mid, dark)=> A.at(0, 0, s,
    A.p('M-10 -4 L-5 -10 L5 -10 L10 -4 L0 11Z', mid) + A.p('M-10 -4 L-5 -10 L-3 -4Z M3 -4 L5 -10 L10 -4Z', lite, 'opacity=".75"') + A.p('M-5 -10 L5 -10 L3 -4 L-3 -4Z', lite) + A.p('M-3 -4 L3 -4 L0 11Z', lite, 'opacity=".45"') + A.p('M3 -4 L10 -4 L0 11Z', dark, 'opacity=".7"'));

  // ------------------------------------------------------------------ the picture book
  A.add = (name, w, h, draw)=>{ book[name] = {w, h, draw}; };
  A.names = ()=> Object.keys(book);
  A.svg = name=>{
    const b = book[name]; if(!b) return '';
    defs = [];
    const body = b.draw();
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${b.w} ${b.h}" width="${b.w*4}" height="${b.h*4}" preserveAspectRatio="xMidYMid slice"><defs>${defs.join('')}</defs>${body}</svg>`;
  };
  let sheet = null;
  A.cls = name=>{
    if(!book[name]) return '';
    if(!made[name]){
      made[name] = 'art-' + name.replace(/[^\w-]/g, '-');
      if(!sheet){ sheet = document.createElement('style'); sheet.textContent = '.sg-art{background-size:cover; background-position:center; background-repeat:no-repeat;}'; document.head.appendChild(sheet); }
      const url = 'data:image/svg+xml,' + encodeURIComponent(A.svg(name));
      sheet.sheet.insertRule(`.${made[name]}{background-image:url("${url}")}`, sheet.sheet.cssRules.length);
      const im = new Image(); im.src = url; kept.push(im);      // the browser keeps a picture that is still in use
    }
    return 'sg-art ' + made[name];
  };
  A.warm = ()=>{
    const todo = Object.keys(book), later = window.requestIdleCallback || (f=> setTimeout(f, 60));
    const step = ()=>{ todo.splice(0, 4).forEach(A.cls); if(todo.length) later(step); };
    later(step);
  };

  // ------------------------------------------------------------------ big-moment cards (158 × 112)
  const {p, l, c, e, r, g, at, glow, rng, stars} = A;
  const moment = (name, a, b, draw)=> A.add('m-'+name, 158, 112, ()=> r(0, 0, 158, 112, g(a, b)) + draw());
  const ghost = (col, shade)=> p('M-24 34 V-6 C-24 -40 24 -40 24 -6 V34 L16 27 L8 35 L0 27 L-8 35 L-16 27Z', col) + p('M8 -30 C20 -26 24 -16 24 -6 V34 L16 27 L10 33 C16 10 16 -14 8 -30Z', shade);

  moment('ghost-good', '#16456B', '#0B1A38', ()=> stars(rng(3), 26, 158, 70) + glow(79, 52, 62, '#8BE9FF', .55) + at(79, 58, 1.15, ghost('#F2FCFF', '#BFE6F5') + e(-8, -8, 3.4, 5, '#17324D') + e(8, -8, 3.4, 5, '#17324D') + l('M-7 5 C-3 10 3 10 7 5', '#17324D', 2.6) + e(-14, 1, 4, 2.4, '#FFB7C5') + e(14, 1, 4, 2.4, '#FFB7C5')) + e(79, 106, 34, 4, '#050B1C', 'opacity=".5"'));
  moment('ghost-evil', '#5B1426', '#1A0714', ()=> glow(79, 54, 66, '#FF5A3C', .5) + p('M0 112 V88 L14 78 L22 92 L36 74 L44 96 L58 112Z M158 112 V84 L146 74 L136 92 L122 72 L114 96 L100 112Z', '#12040C') +
    at(79, 58, 1.15, p('M-20 -20 L-26 -40 L-8 -30Z M20 -20 L26 -40 L8 -30Z', '#C93A54') + ghost('#E8577A', '#A92B50') + p('M-15 -14 L-3 -8 L-6 -2 C-11 0 -15 -6 -15 -14Z M15 -14 L3 -8 L6 -2 C11 0 15 -6 15 -14Z', '#FFE45C') + p('M-12 6 L-8 11 L-4 6 L0 11 L4 6 L8 11 L12 6 C10 20 -10 20 -12 6Z', '#2A0614')));
  moment('ghost-door', '#1B2A55', '#0A1026', ()=> r(0, 92, 158, 20, '#0A0F22') + p('M88 92 L30 112 H150 L124 92Z', '#FFE9A8', 'opacity=".5"') + r(82, 16, 48, 78, '#4A3323', 3) + r(88, 22, 36, 70, g('#FFF6CF', '#FFC95C')) + glow(106, 56, 56, '#FFE9A8', .7) + p('M124 22 L142 12 V104 L124 92Z', '#7A5436') + c(138, 60, 2, '#FFD678') + at(60, 60, .92, ghost('#F2FCFF', '#BFE6F5') + e(-1, -8, 3.2, 5, '#17324D') + e(13, -8, 3.2, 5, '#17324D') + l('M1 4 C5 8 9 8 12 4', '#17324D', 2.6)) + l('M18 46 H30 M12 60 H28 M18 74 H30', '#BFE6F5', 2.6, 'opacity=".6"'));
  moment('pearl', '#0E5A78', '#062238', ()=> p('M30 0 L52 0 L36 112 H0Z M84 0 L98 0 L108 112 H78Z', '#9BE8FF', 'opacity=".12"') + glow(79, 56, 60, '#FFE3F6', .6) + [0,60,120,180,240].map(a=>{ const x = 79 + Math.cos((a-30)*Math.PI/180)*39, y = 56 + Math.sin((a-30)*Math.PI/180)*39; return at(x.toFixed(1), y.toFixed(1), 1, p('M0 -20 L17 -10 V10 L0 20 L-17 10 V-10Z', '#1F7A8C', 'stroke="#59C9D6" stroke-width="2"') + c(0, 0, 6, '#59C9D6', 'opacity=".6"')); }).join('') + c(79, 56, 17, g('#FFFFFF', '#E9B9DC')) + c(73, 49, 5, '#fff'));
  moment('hedge', '#BFE59A', '#4F8F46', ()=> c(128, 24, 13, '#FFF6C7') + p('M0 70 C40 52 90 60 158 50 V112 H0Z', '#5FA64C') + at(79, 92, 1, r(-44, -40, 88, 44, '#1F6A3A', 10) + [-36,-22,-8,8,22,36].map((x,i)=> c(x, -38 + (i%2)*4, 11, i%2 ? '#2F8A4B' : '#38A057')).join('') + [-30,-10,12,32].map((x,i)=> c(x, -18 + (i%2)*6, 9, '#2A7D44')).join('') + [-34,-14,6,20,36].map((x,i)=> c(x, -30 + (i*7)%20, 2.6, ['#FF9EB5','#fff','#FFD65C'][i%3])).join('') + e(0, 6, 52, 5, '#2C5E2B', 'opacity=".5"')));
  moment('boxed', '#4B1710', '#170807', ()=> glow(79, 66, 74, '#FF7A2E', .6) + [[14,96,1.2],[42,102,1],[120,102,1.05],[146,96,1.25],[24,58,.7],[134,58,.7]].map(([x,y,s])=> at(x, y, s, p('M0 4 C-18 4 -18 -16 -8 -26 C-8 -18 -3 -18 -2 -36 C10 -26 18 -10 12 -2 C10 2 6 4 0 4Z', '#FF6A2B') + p('M0 4 C-9 3 -9 -8 -3 -14 C-2 -9 3 -12 3 -18 C10 -10 10 2 0 4Z', '#FFD45C'))).join('') + at(79, 98, 1, e(0, 1, 18, 4, '#0D0403', 'opacity=".6"') + p('M-13 0 C-14 -26 -8 -36 0 -36 C8 -36 14 -26 13 0Z', '#3C4C86') + c(0, -42, 9, '#F0BE94') + p('M-10 -42 C-10 -56 10 -56 10 -42 C5 -48 -5 -48 -10 -42Z', '#5B2A1C') + l('M9 -24 L20 -40', '#3C4C86', 6) + l('M20 -34 L22 -50', '#8A5A34', 3.4) + p('M22 -48 C14 -54 20 -60 22 -70 C30 -60 30 -52 22 -48Z', '#FFD45C')));
  moment('swap', '#0F3A5E', '#081226', ()=> [20,50,80,110,140].map(x=> l(`M${x} 0 V112`, '#46D2F0', .7, 'opacity=".25"')).join('') + [16,46,76,106].map(y=> l(`M0 ${y} H158`, '#46D2F0', .7, 'opacity=".25"')).join('') + glow(48, 56, 38, '#46D2F0', .6) + glow(110, 56, 38, '#F5B342', .6) + l('M52 30 C68 14 92 14 106 28', '#8FEBFF', 5) + p('M112 34 L98 33 L108 21Z', '#8FEBFF') + l('M106 82 C90 98 66 98 52 84', '#FFD27A', 5) + p('M46 78 L60 79 L50 91Z', '#FFD27A') + [[48,'#46D2F0','#CFF7FF'],[110,'#F5B342','#FFEBC0']].map(([x,a,b])=> at(x, 56, 1, p('M0 -19 L16.5 -9.5 V9.5 L0 19 L-16.5 9.5 V-9.5Z', '#0A1630', `stroke="${a}" stroke-width="4"`) + p('M3 -11 L-7 2 H-1 L-3 11 L7 -2 H1Z', b))).join(''));
  moment('blackhole', '#1E1446', '#070414', ()=> stars(rng(8), 50, 158, 112) + glow(79, 56, 74, '#A25BFF', .6) + at(79, 56, 1, e(0, 0, 62, 15, '#FF8A4C', 'opacity=".55"') + e(0, 0, 50, 11, '#FFD27A', 'opacity=".8"') + c(0, 0, 23, '#04020B') + c(0, 0, 24, 'none', 'stroke="#FFE3A8" stroke-width="2.4"') + p('M-50 1 C-30 14 30 14 50 1 C34 20 -34 20 -50 1Z', '#FFB057'), -14) + at(134, 22, .8, p('M0 -10 L3 -3 L10 0 L3 3 L0 10 L-3 3 L-10 0 L-3 -3Z', '#FFF3C4')) + l('M128 27 C116 36 108 42 100 46', '#FFF3C4', 2, 'stroke-dasharray="1 5"'));
  moment('fall', '#F6B27A', '#7E4A86', ()=> c(30, 28, 12, '#FFF1C9') + e(120, 30, 22, 5, '#fff', 'opacity=".5"') + e(34, 58, 20, 4, '#fff', 'opacity=".4"') + at(100, 112, 1, r(-26, -26, 52, 26, '#E9E4F2') + r(-26, -26, 14, 26, '#fff') + r(-20, -50, 40, 24, '#D7CFE6') + r(-20, -50, 11, 24, '#F3EFFA') + r(-14, -72, 28, 22, '#C3B7D9') + r(-14, -72, 8, 22, '#E6DEF3') + p('M-13 -72 C-13 -90 13 -90 13 -72Z', '#4366B8')) + at(52, 58, 1, l('M0 -4 L-14 -18 M4 -4 L16 -16 M-2 14 L-14 24 M4 14 L12 28', '#C8402F', 6) + p('M-8 -8 H10 L8 16 H-6Z', '#E8573F') + c(1, -15, 8, '#F0BE94') + p('M-8 -16 C-8 -28 10 -28 10 -16Z', '#FFD45C') + r(-10, -17, 22, 3, '#E0A72E', 1.5), -24) + l('M36 20 V32 M50 16 V26 M66 20 V32', '#fff', 2.4, 'opacity=".7"'));
  moment('knife', '#4A2B78', '#160B2B', ()=> glow(79, 50, 64, '#C99BFF', .5) + [[30,98],[52,102],[104,102],[128,97],[79,104]].map(([x,y])=> e(x, y, 13, 5, '#B77A16') + e(x, y-3, 13, 5, '#F5C451') + e(x, y-3, 8, 2.6, '#FFE59A')).join('') + at(79, 52, 1, p('M-6 -8 H6 L4 34 L0 46 L-4 34Z', '#E8EEF8') + p('M0 -8 H6 L4 34 L0 46Z', '#A9B4CC') + r(-17, -14, 34, 7, '#F5C451', 3.5) + r(-4.5, -36, 9, 23, '#5B2338', 3) + l('M-4 -31 L4 -28 M-4 -24 L4 -21', '#F5C451', 1.8) + c(0, -39, 5.5, '#F5C451') + c(0, -39, 2.6, '#E0483E'), 14));
})();
