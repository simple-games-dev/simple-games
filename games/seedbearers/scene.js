/* The Seedbearers — story scenes on a canvas (original art), for SG.saga.story. */
(function(root){
  var D = root.SeedStory, A = root.SeedArt, pics = {};
  function R(i){ var x = Math.sin(i*61.7+5.3)*43758.5453; return x-Math.floor(x); }
  function put(c, k, text, x, y, w){ if(!pics[k]){ pics[k] = new Image(); pics[k].src = 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(text.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="420" height="420" ')); } var i = pics[k]; if(i.complete && i.naturalWidth) c.drawImage(i, x, y, w, w); }
  function glow(c, x, y, r, a, col){ var g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba('+(col||'255,225,150')+','+a+')'); g.addColorStop(1, 'rgba('+(col||'255,225,150')+',0)'); c.fillStyle = g; c.fillRect(x-r, y-r, r*2, r*2); }
  function hill(c, w, h, y, a, f, col, sh){ c.fillStyle = col; c.beginPath(); c.moveTo(0, h); for(var x=0;x<=w+10;x+=10) c.lineTo(x, y+Math.sin(x*f+sh)*a+Math.sin(x*f*2.3+sh*2)*a*.35); c.lineTo(w, h); c.fill(); }
  function tree(c, x, y, z, t, pink){ c.fillStyle = '#5a3a24'; c.beginPath(); c.moveTo(x-9*z, y); c.quadraticCurveTo(x-3*z, y-60*z, x-5*z, y-100*z); c.lineTo(x+5*z, y-100*z); c.quadraticCurveTo(x+4*z, y-60*z, x+10*z, y); c.fill(); for(var i=0;i<9;i++){ c.fillStyle = pink ? ['#ffc4dc','#ffdcea','#f79fc4'][i%3] : ['#6fbf5a','#8fe06a','#4f9a48'][i%3]; c.beginPath(); c.arc(x+Math.cos(i*2.4)*(18+i*4.5)*z+Math.sin(t+i)*2, y-(118+Math.sin(i*2.4)*(12+i*3.4))*z, (28-i)*z, 0, 7); c.fill(); } }
  function paint(c, w, h, s, t, all){
    var b = h*.66, z = Math.max(.6, h/720), i, g, P = {stub:['#3a2a4a','#f09a58','#c99a4e','#6b4a28'], glass:['#14264a','#9fd4ea','#8fc4dc','#3c6a8c'], works:['#150d1a','#9a4630','#3a2830','#1a1218'], garden:['#4f8fc8','#ffe9c0','#7fb85a','#3f7a3c'], night:['#060a1a','#27385e','#1f2a3c','#0c1220']}[s.set];
    g = c.createLinearGradient(0, 0, 0, b); g.addColorStop(0, P[0]); g.addColorStop(1, P[1]); c.fillStyle = g; c.fillRect(0, 0, w, h);
    if(s.set==='night' || s.set==='glass'){ c.fillStyle = '#fff'; for(i=0;i<80;i++){ c.globalAlpha = .25+R(i)*.6; c.fillRect(R(i)*w, R(i+90)*b*.8, 1.7, 1.7); } c.globalAlpha = 1; }
    if(s.set==='stub' || s.set==='garden') glow(c, w*.72, b-70*z, 260*z, .75); if(s.set==='stub'){ c.fillStyle = '#fff0c8'; c.beginPath(); c.arc(w*.72, b-70*z, 34*z, 0, 7); c.fill(); }
    if(s.set==='glass') for(i=0;i<6;i++){ var mx = w*(i/5), mh = (170+R(i)*190)*z, mw = (130+R(i+4)*60)*z; c.fillStyle = 'rgba(170,220,240,.85)'; c.beginPath(); c.moveTo(mx-mw, b+20); c.lineTo(mx, b-mh); c.lineTo(mx+mw, b+20); c.fill(); c.fillStyle = 'rgba(70,125,165,.8)'; c.beginPath(); c.moveTo(mx, b-mh); c.lineTo(mx+mw, b+20); c.lineTo(mx+mw*.15, b+20); c.fill(); }
    if(s.set==='works') for(i=0;i<8;i++){ var X = w*(i/7)-50*z, H = (120+R(i+2)*170)*z; c.fillStyle = '#241820'; c.fillRect(X, b-H, 96*z, H+30); c.fillRect(X+60*z, b-H-50*z, 18*z, 52*z); for(var q=0;q<6;q++){ c.fillStyle = R(i*7+q)>.5 ? '#ffb05c' : '#1a1016'; c.fillRect(X+(12+q%3*27)*z, b-H+(16+Math.floor(q/3)*34)*z, 15*z, 18*z); } c.fillStyle = 'rgba(190,150,140,.13)'; for(q=0;q<4;q++){ c.beginPath(); c.arc(X+69*z+Math.sin(all*.4+q)*12+q*13*z, b-H-(70+q*30)*z, (16+q*9)*z, 0, 7); c.fill(); } }
    hill(c, w, h, b-26*z, 14*z, .006, P[2], 1); hill(c, w, h, b, 9*z, .009, P[3], 3);
    if(s.set==='stub'){ c.strokeStyle = '#e0b868'; c.lineWidth = 2*z; c.beginPath(); for(i=0;i<130;i++){ var sx = R(i)*w, sy = b+R(i+200)*(h-b)*.8; c.moveTo(sx, sy); c.lineTo(sx+Math.sin(all+i)*1.5, sy-(9+R(i+5)*9)*z); } c.stroke(); }
    if(s.set==='glass'){ c.fillStyle = '#fff'; for(i=0;i<90;i++){ c.globalAlpha = .7; c.beginPath(); c.arc((R(i)*w*1.2+all*40*(.5+R(i+3)))%(w*1.05), (R(i+50)*h+all*55*(.4+R(i)))%h, 1+R(i+8)*1.8, 0, 7); c.fill(); } c.globalAlpha = 1; }
    if(s.trees){ var nT = Math.min(s.trees, 14); for(i=0;i<nT;i++) tree(c, w*(.08+.84*((i*.381966)%1)), b+(8+R(i+3)*26)*z, (.55+R(i)*.5)*z, all+i, i%3===0); }
    if(s.hunt){ var k = s.hunt, sz = 130*z; for(i=0;i<k;i++){ var px = w*(.5+(i-(k-1)/2)*Math.min(.26, .9/k))-sz/2; glow(c, px+sz*.3, b-sz*.3, 50*z, .5, '255,90,60'); put(c, 'scy', A.scyther(), px, b-sz*.84+Math.abs(Math.sin(all*3+i*1.3))*-6, sz*(1+t*.012)); } }
    if(s.seed!==undefined){ var ps = Math.min(w*.62, 300*z), gy = b+20*z-ps; glow(c, w/2, gy+ps*.45, ps*.8, .5, '190,255,140'); put(c, 'pl'+s.seed, A.plant(s.seed), w/2-ps/2, gy, ps); for(i=0;i<16;i++){ c.fillStyle = 'rgba(225,255,170,.8)'; c.beginPath(); c.arc(w/2+Math.sin(all*.5+i*2)*ps*.5, gy+ps*.9-((all*16+R(i)*ps)%ps), 1.8, 0, 7); c.fill(); } }
    if(s.who){ var fw = Math.min(w/(s.who.length+.6), 120*z); s.who.forEach(function(f, j){ var a = Math.max(0, Math.min(1, t*1.8-j*.25)); c.globalAlpha = a; put(c, 'h'+f, A.face(f), w/2+(j-s.who.length/2)*fw, b-fw+12*z+(1-a)*16+Math.sin(all*1.3+j)*2, fw); c.globalAlpha = 1; }); hill(c, w, h, b+12*z, 4*z, .009, P[3], 3); }
    g = c.createRadialGradient(w/2, h*.42, h*.28, w/2, h*.42, Math.max(w, h)*.76); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.78)'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(0, h*.72, w, h*.28); if(t<.5){ c.fillStyle = 'rgba(0,0,0,'+(1-t*2)+')'; c.fillRect(0, 0, w, h); }
  }
  var SET = ['stub','glass','works'];
  function story(n, s, x){
    var who = s ? s.tr.filter(function(t){ return t.hp>0; }).map(function(t){ return t.r; }) : [];
    if(n==='intro') return [{set:'stub', text:'They were built to bring in the harvest. Nobody ever told them which harvest was the last.'},{set:'stub', hunt:3, text:'So the Scythers cut the wheat, and then the grass, and then the woods. They still cut anything that is green.'},{set:'night', seed:0, text:'One seed was missed. It lived in a matchbox, in a coat, in a cupboard, for thirty-one years. Yesterday it put out a leaf.'},{set:'stub', who:['juno','ansel','mirelle','bo'], text:'There is a garden with a wall around it, far away. Somebody has to carry it there. Somebody always has to.'}];
    if(n==='land') return [{set:SET[x], who:who, by:D.LAND[x].n, text:D.LAND[x].tx}];
    if(n==='gate') return [{set:SET[x], who:who, text:D.GATE[x].w}];
    if(n==='garden') return [{set:'garden', who:who, text:'A wall, a door, a key under a flowerpot. Inside, the soil is black, and soft, and has been waiting.'},{set:'works', hunt:5, text:'Behind you, all at once, every Scyther in the world turns its head.'}];
    if(n==='won') return [{set:'night', seed:Math.max(1, s.grow), text:'Nothing happens. Nothing happens. Nothing happens. And then, very quietly, it does.'},{set:'garden', who:who, trees:Math.max(1, x||1), text:who.length===s.tr.length ? 'In spring the Scythers come to the wall, and stop. Nobody ever told them about blossom. They stand there for a long time, looking.' : 'You plant one more tree, for those who stayed behind on the road. It always flowers first.'}];
    return [{set:'night', hunt:4, text:'The road is very straight, and very clean.'},{set:'stub', seed:0, text:'But a seed is a patient thing. Somewhere, in some other coat, there is another matchbox.'}];
  }
  root.SeedScene = {paint:paint, story:story};
})(window);
