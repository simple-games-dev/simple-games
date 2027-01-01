/* Overgrowth — story scenes, painted on a canvas (original art). OvergrowthScene.paint and .story(name) are for SG.saga.story. */
(function(root){
  var A = root.DawnArt, pics = {};
  // the crew, drawn with the same portrait maker as Dawnrail
  Object.assign(A.W, {og_mower:['#e0a583','#b5532a','wild','band','#FF8A5C','#7a3d2a','freck'], og_mason:['#8b5a3e','#2a211c','short','cap','#8a7030','#5c5140','beard'], og_runner:['#f0c6a6','#2d2a3a','short','goggles','#5CC8FF','#24557a','smile'], og_brewer:['#6f4531','#b9a6d8','bun','none','','#5a3a86','glasses'], og_kite:['#c48a62','#17131c','curls','scarf','#6BE3A4','#2c6e55','smile']});
  function R(i){ var x = Math.sin(i*91.7+13.1)*43758.5453; return x-Math.floor(x); }
  function face(c, k, x, y, w){ if(!pics[k]){ pics[k] = new Image(); pics[k].src = 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(A.face(k).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" ')); } var i = pics[k]; if(i.complete && i.naturalWidth) c.drawImage(i, x, y, w, w); }
  function stem(c, x, y, len, a, t, seed, s){     // a vine that grows from (x,y); t 0..1
    var n = Math.floor(26*t), i, px = x, py = y; c.lineCap = 'round'; for(i=0;i<n;i++){ a += (R(seed+i)-.5)*.5; var q = px+Math.cos(a)*len/26, r = py+Math.sin(a)*len/26; c.strokeStyle = i%2 ? '#1f5a3a' : '#256b43'; c.lineWidth = (11-i*.35)*s; c.beginPath(); c.moveTo(px, py); c.lineTo(q, r); c.stroke();
      if(i>2){ var d = i%2 ? 1 : -1, z = (10+R(seed*3+i)*13)*s*Math.min(1, (26*t-i)/4); c.fillStyle = ['#2f8a4e','#3fa85c','#267a47'][i%3]; c.beginPath(); c.ellipse(q+Math.cos(a+d*1.4)*z*.8, r+Math.sin(a+d*1.4)*z*.8, z, z*.5, a+d*1.1, 0, 7); c.fill(); } px = q; py = r; }
    if(t>=1){ c.fillStyle = '#ff5c8a'; c.beginPath(); c.arc(px, py, 7*s, 0, 7); c.fill(); }
  }
  function paint(c, w, h, s, t, all){
    var g = h*.62, z = Math.max(.6, h/700), k = s.sun||0, i, sky = c.createLinearGradient(0, 0, 0, g); sky.addColorStop(0, k ? '#4aa3c8' : '#12324a'); sky.addColorStop(1, k ? '#ffe2ae' : '#3f8f8c'); c.fillStyle = sky; c.fillRect(0, 0, w, h);
    c.fillStyle = k ? 'rgba(255,246,214,.95)' : 'rgba(220,255,230,.5)'; c.beginPath(); c.arc(w*.76, h*.27, 34*z, 0, 7); c.fill();
    c.fillStyle = k ? '#2f8fa8' : '#14506a'; c.fillRect(0, g, w, h-g); c.fillStyle = 'rgba(255,255,255,.16)'; for(i=0;i<40;i++) c.fillRect((R(i)*w*1.2+Math.sin(all*.5+i)*18)-w*.1, g+R(i+50)*(h-g), (20+R(i+9)*70)*z, 2);
    var cx = w/2, iw = Math.min(w*.44, 430*z); c.fillStyle = '#1d4a3c'; c.beginPath(); c.moveTo(cx-iw*1.1, g+10*z); c.quadraticCurveTo(cx-iw*.5, g-120*z, cx, g-95*z); c.quadraticCurveTo(cx+iw*.55, g-170*z, cx+iw*1.1, g+10*z); c.quadraticCurveTo(cx, g+46*z, cx-iw*1.1, g+10*z); c.fill();
    for(i=0;i<9;i++){ var hx = cx-iw*.72+i*iw*.18, hy = g-(36+Math.sin(i*1.3)*16)*z, q = 24*z; c.fillStyle = ['#efe3cb','#e7c9a6','#d9dfe0'][i%3]; c.fillRect(hx, hy, q, q*1.1); c.fillStyle = ['#c9573e','#a9443a','#d58242'][i%3]; c.beginPath(); c.moveTo(hx-5*z, hy); c.lineTo(hx+q/2, hy-16*z); c.lineTo(hx+q+5*z, hy); c.fill(); c.fillStyle = (s.vine||0)>.6 && i%3 ? '#26343a' : '#ffd98a'; c.fillRect(hx+q*.35, hy+q*.35, q*.3, q*.35); }
    var v = (s.vine||0)*Math.min(1, .35+t/5); for(i=0;i<9*(s.vine||0)+(s.vine?2:0);i++) stem(c, cx-iw+R(i+3)*iw*2, g+14*z, (150+R(i)*200)*z, -Math.PI/2+(R(i+8)-.5)*1.5, v, i*17+4, z);
    if(s.boat){ var bx = w*.06+t*w*.03, by = g+70*z+Math.sin(all*1.5)*4; c.fillStyle = '#7a3f2c'; c.beginPath(); c.moveTo(bx, by); c.lineTo(bx+110*z, by); c.lineTo(bx+92*z, by+26*z); c.lineTo(bx+16*z, by+26*z); c.fill(); c.fillStyle = '#efe3cb'; c.fillRect(bx+34*z, by-28*z, 40*z, 28*z); c.fillStyle = '#c9573e'; c.fillRect(bx+48*z, by-50*z, 12*z, 22*z); }
    if(s.crew){ var n = 5, fw = Math.min(w/(n+.4), h*.2); ['og_mower','og_mason','og_runner','og_brewer','og_kite'].forEach(function(f, j){ var a = Math.max(0, Math.min(1, t*1.7-j*.3)); c.globalAlpha = a; face(c, f, w/2+(j-n/2)*fw, h*.69-fw+(1-a)*20, fw*.98); c.globalAlpha = 1; }); c.fillStyle = '#0a2230'; c.fillRect(0, h*.69, w, h); }
    var vg = c.createRadialGradient(w/2, h*.42, h*.3, w/2, h*.42, Math.max(w, h)*.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,10,16,.8)'); c.fillStyle = vg; c.fillRect(0, 0, w, h); if(t<.5){ c.fillStyle = 'rgba(0,0,0,'+(1-t*2)+')'; c.fillRect(0, 0, w, h); }
  }
  var ST = {
    intro:[{sun:1, text:'Somebody brought a pretty flower home to the island, in a pot, as a present.'},{vine:.45, text:'By Tuesday it had left the pot. By Friday it had left the house.'},{vine:1, boat:1, text:'The ferry will not wait. It only brings the people who asked to come.'},{crew:1, by:'Oona', text:'“It always grows the way the wind blows. So it can be outsmarted. Probably.”'}],
    won:[{vine:.3, text:'The last heart comes out of the ground with a sigh, like a boot out of mud.'},{sun:1, boat:1, text:'In the morning the leaves are only leaves. Somebody opens a window, and then everybody does.'}],
    lost:[{vine:1, text:'From the sea the island looks greener than ever. No light is on. But the ferry still has room for people who want to try again.'}]
  };
  root.DawnScene = root.OvergrowthScene = {paint:paint, story:function(n){ return ST[n]; }};
})(window);
