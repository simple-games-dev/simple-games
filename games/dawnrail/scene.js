/* Dawnrail — the world outside the windows, painted on a canvas: behind every fight and in the story scenes.
   DawnScene.world(ctx, w, h, {land, t, speed, dawn, ground}) and DawnScene.story(name) -> scenes for SG.saga.story. */
(function(root){
  var A = root.DawnArt, LAND = [
    {sky:['#070a1c','#16284a','#2f5566'], far:'#14273a', mid:'#0e1c2b', near:'#081019', glow:'#7fd6c8'},
    {sky:['#080a22','#1c2a5c','#5a7fa8'], far:'#2a4569', mid:'#1b3050', near:'#0c1930', glow:'#bfeaff'},
    {sky:['#08060f','#150f22','#2b1c2c'], far:'#1d1524', mid:'#140e1a', near:'#0a070e', glow:'#ff9d5c'}];
  function R(i){ var x = Math.sin(i*127.1+311.7)*43758.5453; return x-Math.floor(x); }
  function mix(a, b, k){ var p = function(h){ return [1,3,5].map(function(i){ return parseInt(h.substr(i, 2), 16); }); }, x = p(a), y = p(b); return 'rgb('+x.map(function(v, i){ return Math.round(v+(y[i]-v)*k); }).join(',')+')'; }
  // things that pass by: calls draw(x, seed) for every one on the screen
  function pass(w, off, gap, draw){ var i = Math.floor(off/gap)-1, end = Math.ceil((off+w)/gap)+1; for(;i<=end;i++) draw(i*gap-off+R(i)*gap*.5, i); }
  function world(c, w, h, o){
    var L = LAND[o.land||0], k = o.dawn||0, t = o.t, v = o.speed===undefined ? 1 : o.speed, x = o.x!==undefined ? o.x : t*120*v, g = h*(o.ground||.8), i, s = Math.max(.6, h/420), gr = c.createLinearGradient(0, 0, 0, g);
    gr.addColorStop(0, mix(L.sky[0], '#2a3a7a', k)); gr.addColorStop(.55, mix(L.sky[1], '#d9667a', k)); gr.addColorStop(1, mix(L.sky[2], '#ffd27a', k)); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    var sea = k>.3, tunnel = o.land===2 && !sea;
    if(!tunnel){
      c.fillStyle = '#fff'; for(i=0;i<70;i++){ c.globalAlpha = (1-k)*(.25+.6*Math.abs(Math.sin(t*.7+i))); c.fillRect(R(i)*w, R(i+99)*g*.75, 1.3+R(i+7), 1.3+R(i+7)); } c.globalAlpha = 1;
      if(k>0){ var sy = g-(k-.25)*h*.3, sg = c.createRadialGradient(w*.68, sy, 0, w*.68, sy, h*.8); sg.addColorStop(0, 'rgba(255,240,190,'+k+')'); sg.addColorStop(.14, 'rgba(255,205,120,'+k*.75+')'); sg.addColorStop(1, 'rgba(255,160,100,0)'); c.fillStyle = sg; c.fillRect(0, 0, w, g); c.fillStyle = '#fff6d8'; c.globalAlpha = Math.min(1, k*1.3); c.beginPath(); c.arc(w*.68, sy, h*.055, 0, 7); c.fill(); c.globalAlpha = 1; }
      else { var dm = c.createRadialGradient(w*.78, h*.2, h*.03, w*.78, h*.2, h*.16); dm.addColorStop(0, '#05060e'); dm.addColorStop(.42, '#05060e'); dm.addColorStop(.5, 'rgba(190,200,255,.5)'); dm.addColorStop(1, 'rgba(120,130,220,0)'); c.fillStyle = dm; c.fillRect(0, 0, w, h*.5); }     // the sun that went out
      c.fillStyle = mix(L.far, '#9a5a7a', k); c.beginPath(); c.moveTo(0, g); for(i=0;i<=w+20;i+=20){ var q = (i+x*.08)*.006/s; c.lineTo(i, g-h*(.15+.07*Math.sin(q)+.045*Math.sin(q*2.3+1))); } c.lineTo(w+20, g); c.fill();
    }
    if(sea){ c.fillStyle = mix('#16284a', '#e08a72', k); c.fillRect(0, g-h*.1, w, h*.2); c.fillStyle = 'rgba(255,240,190,.5)'; for(i=0;i<34;i++){ var ww = (20+R(i)*60)*s, yy = g-h*.095+R(i+3)*h*.09; c.fillRect(w*.68-ww/2+Math.sin(t*1.3+i)*w*.05*(R(i+5)+.4)+(R(i+8)-.5)*w*.16, yy, ww, 1.6); } }
    else if(o.land===0){
      pass(w, x*.25, 210*s, function(a, n){ var r = R(n+40), y = g-h*.07; c.fillStyle = L.mid; if(r<.5){ var bw = (46+r*50)*s, bh = (26+r*26)*s; c.fillRect(a, y-bh, bw, bh+h*.08); c.beginPath(); c.moveTo(a-7*s, y-bh); c.lineTo(a+bw/2, y-bh-24*s); c.lineTo(a+bw+7*s, y-bh); c.fill(); if(r<.16){ c.fillStyle = '#ffd27a'; c.globalAlpha = .8; c.fillRect(a+bw*.4, y-bh*.6, 7*s, 8*s); c.globalAlpha = 1; } } else { c.fillRect(a, y-52*s, 4*s, 70*s); c.fillRect(a-15*s, y-50*s, 34*s, 3*s); } });
      var wt = c.createLinearGradient(0, g-h*.06, 0, g+h*.06); wt.addColorStop(0, '#24505e'); wt.addColorStop(1, '#0a1824'); c.fillStyle = wt; c.fillRect(0, g-h*.06, w, h*.3); c.fillStyle = 'rgba(160,230,220,.2)'; for(i=0;i<26;i++){ var wx = ((R(i)*w*1.3-x*(.35+R(i+2)*.2))%(w*1.3)+w*1.3)%(w*1.3)-w*.15; c.fillRect(wx, g-h*.05+R(i+9)*h*.07, (18+R(i+4)*46)*s, 1.4); }
      c.strokeStyle = L.near; c.lineWidth = 2.4*s; pass(w, x*.8, 34*s, function(a, n){ var rh = (24+R(n)*46)*s, b = Math.sin(t*1.6+n)*4*s; c.beginPath(); c.moveTo(a, g+8); c.quadraticCurveTo(a, g-rh*.5, a+b+6*s, g-rh); c.stroke(); if(R(n+3)>.5){ c.fillStyle = '#2c2029'; c.beginPath(); c.ellipse(a+b+6*s, g-rh, 2.6*s, 8*s, .15, 0, 7); c.fill(); } });
    } else if(o.land===1){
      [[.25,120,1,L.mid,.5],[.6,86,1.5,L.near,.35]].forEach(function(q, m){ pass(w, x*q[0], q[1]*s, function(a, n){ var th = (80+R(n+m*50)*90)*s*q[2], tw = th*.2, y = g+4; for(var j=0;j<3;j++){ var yy = y-th*(.22+j*.26), z = tw*(1.2-j*.3); c.fillStyle = q[3]; c.beginPath(); c.moveTo(a, yy-th*.3); c.lineTo(a+z, yy); c.lineTo(a-z, yy); c.fill(); c.fillStyle = 'rgba(190,236,255,'+(.11+.16*Math.pow(Math.abs(Math.sin(t*.8+n)), 6))*q[4]*2+')'; c.beginPath(); c.moveTo(a, yy-th*.3); c.lineTo(a+z*.15, yy); c.lineTo(a-z, yy); c.fill(); } c.fillStyle = q[3]; c.fillRect(a-3*s, y-th*.25, 6*s, th*.28); }); });
      c.fillStyle = '#dff6ff'; for(i=0;i<44;i++){ var fx = ((R(i)*w-t*(30+R(i)*60)*(.4+v))%w+w)%w, fy = (R(i+5)*g+t*(16+R(i+6)*26))%g; c.globalAlpha = .3+.5*R(i+2); c.fillRect(fx, fy, 2, 2); } c.globalAlpha = 1;
    } else {
      pass(w, x*.5, 230*s, function(a, n){ c.fillStyle = L.far; c.fillRect(a, 0, 46*s, g); c.fillStyle = L.mid; c.fillRect(a+34*s, 0, 12*s, g); var ly = h*.3, lx = a+120*s, on = R(n)>.35 && Math.sin(t*7+n*3)>-.93; if(on){ var lg = c.createRadialGradient(lx, ly, 0, lx, ly, 100*s); lg.addColorStop(0, 'rgba(255,170,90,.5)'); lg.addColorStop(1, 'rgba(255,140,60,0)'); c.fillStyle = lg; c.fillRect(lx-100*s, ly-100*s, 200*s, 200*s); } c.fillStyle = on ? '#ffe0a8' : '#3a2c35'; c.fillRect(lx-4*s, ly-6*s, 8*s, 12*s); });
      c.fillStyle = L.near; pass(w, x*.75, 62*s, function(a, n){ var z = (22+R(n)*58)*s; c.beginPath(); c.moveTo(a-15*s, 0); c.lineTo(a+15*s, 0); c.lineTo(a+2, z); c.fill(); });
    }
    c.fillStyle = mix(L.near, '#4a2c3a', k*.8); c.fillRect(0, g, w, h-g); c.fillStyle = mix('#3a2f2c', '#7a5040', k); pass(w, x*1.25, 30*s, function(a, n){ a = n*30*s-x*1.25; c.fillRect(a, g+5*s, 16*s, 5*s); }); c.fillStyle = mix('#7d828f', '#ffe0b0', k); c.fillRect(0, g+2*s, w, 2.6*s);
  }

  // ---- pictures of the train and its enemies for the canvas ----
  var pics = {};
  function pic(key, text){ if(!pics[key]){ var i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(text().replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="'+(key[0]==='c' ? 253 : 400)+'" ')); pics[key] = i; } return pics[key]; }
  function put(c, im, x, y, w, h){ if(im.complete && im.naturalWidth) c.drawImage(im, x, y, w, h); }
  function train(c, x, y, s, t, v){     // x,y = front of the engine on the rail
    var w = 114*s, h = 72*s, i; for(i=0;i<3;i++) put(c, pic('c'+i, function(){ return A.car(i); }), x-w-i*w*.955, y-h*.97+Math.sin(t*9+i*2)*.5*s*(v?1:0), w, h);
    var lg = c.createLinearGradient(x, 0, x+150*s, 0); lg.addColorStop(0, 'rgba(255,226,150,.55)'); lg.addColorStop(1, 'rgba(255,226,150,0)'); c.fillStyle = lg; c.beginPath(); c.moveTo(x-9*s, y-38*s); c.lineTo(x+160*s, y-66*s); c.lineTo(x+160*s, y+4*s); c.closePath(); c.fill();
    for(i=0;i<16;i++){ var a = ((t*.55+i/16)%1), px = x-37*s-a*150*s*(v?1:.15), py = y-70*s-a*44*s-Math.sin(i*2+t)*5*s; c.globalAlpha = .34*(1-a); c.fillStyle = '#cfd3e6'; c.beginPath(); c.arc(px, py, (4+a*17)*s, 0, 7); c.fill(); } c.globalAlpha = 1;
  }
  function paint(c, w, h, s, t, all){
    var z = Math.max(.7, Math.min(w/360, h/300)), g = .66, v = s.speed===undefined ? 1 : s.speed, dawn = s.dawn ? Math.min(1, s.dawn[0]+(s.dawn[1]-s.dawn[0])*t/5) : 0;
    world(c, w, h, {land:s.land, t:all, speed:v, dawn:dawn, ground:g}); var gy = h*g+4;
    if(s.foe){ var k = Math.min(1, t/1.8), fh = h*.5*(1+t*.012); c.globalAlpha = k*.96; put(c, pic('f'+s.foe, function(){ return A.foe(s.foe); }), w*.5-fh/2+(s.train ? w*.17 : 0), h*g-fh*.93+Math.sin(t*1.4)*4, fh, fh); c.globalAlpha = 1; }
    if(s.faces){ var n = s.faces.length, fw = Math.min(w/(n+.6), h*.27); s.faces.forEach(function(f, i){ var a = Math.max(0, Math.min(1, t*1.6-i*.35)); c.globalAlpha = a; put(c, pic('p'+f, function(){ return A.face(f); }), w/2+(i-n/2)*fw+fw*.04, h*g-fw*.96+(1-a)*18, fw*.92, fw*.92); c.globalAlpha = 1; }); c.fillStyle = '#05060c'; c.fillRect(0, h*g, w, h); }
    if(s.train!==false && !s.faces) train(c, w*(s.train||.72)+(s.drive||0)*t*w*.04, gy, z*.82, all, v);
    var vg = c.createRadialGradient(w/2, h*.45, h*.3, w/2, h*.45, Math.max(w, h)*.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.72)'); c.fillStyle = vg; c.fillRect(0, 0, w, h); if(t<.5){ c.fillStyle = 'rgba(0,0,0,'+(1-t*2)+')'; c.fillRect(0, 0, w, h); }
  }
  var ST = {
    intro:[{land:0, speed:0, train:false, text:'One evening the sun went down as usual. In the morning it forgot to come back.'},{land:0, speed:0, train:.62, text:'People waited a week, then a month. Then they asked who still had coal.'},{land:0, faces:['s','i','o','m'], text:'A stoker, a signaller, a tinker and a cook. Nobody braver was available.'},{land:0, by:'Iva', drive:1, train:.6, text:'“The old timetable says this line ends at the sea. If morning is anywhere, it is there.”'}],
    land1:[{land:1, train:.6, drive:1, text:'Behind us the fields sink back under the water. Ahead, the trees begin to ring.'},{land:1, by:'Mari', train:.66, text:'“Do not touch the branches. They were warm once, and they remember it.”'}],
    land2:[{land:2, train:.5, drive:1, text:'The line goes into the mountain. There is no light at the other end. There is not supposed to be one, says Odu, until there is.'},{land:2, by:'Bram', train:.66, text:'“Then we had better bring our own.”'}],
    heron:[{land:0, foe:'heron', train:.5, text:'Something tall is standing on the line. It has one yellow eye, and it took that from a lighthouse.'}], stag:[{land:1, foe:'stag', train:.5, text:'The whole wood leans aside. What walks out is made of every window it ever broke.'}], night:[{land:2, foe:'night', train:.5, text:'So this is what ate the sun. It smiles at us. It is still hungry.'},{land:2, foe:'night', train:.5, by:'All', text:'“Full steam.”'}],
    short:[{land:0, train:.55, drive:1, text:'The Heron folds up like an umbrella and the water closes over it. The line to the wood is open.'},{land:1, train:.6, speed:.6, text:'We have made it through the fields. The rest of the night is still out there, whenever you are ready.'}],
    dawn:[{land:2, train:.55, drive:1, text:'There is a sound like a curtain being drawn. Then the tunnel ends.'},{land:0, dawn:[.35,.75], train:.55, drive:1, text:'Nobody says anything. Mari puts the kettle on, because somebody should.'},{land:0, dawn:[.75,1], train:.6, speed:.35, text:'Gold on the sea. Gold on the rails. The last train is on time.'}],
    lost:[{land:0, speed:.3, train:.5, text:'One by one the windows go dark. But somewhere up the line a signal turns green. There is always another train.'}]
  };
  root.DawnScene = {world:world, paint:paint, story:function(n, land){ return ST[n].map(function(s){ return n==='lost' ? Object.assign({}, s, {land:land||0}) : s; }); }};
})(window);
