/* sg-table-party.js — a whole "table" (2–12 players, hidden info, simultaneous moves; used by Liar's Cove and Honor Among Thieves) for any game written in the standard game shape (README.md):
   home screen, same-device play (with a pass-the-device curtain for hidden information), online rooms,
   lobby with seats / names / colours / options / turn timer / computer players, moves sent through
   SG.rules.play inside a transaction (so simultaneous moves like secret votes are safe), computer
   players run by the first human's browser, timeouts, game-over overlay with rematch vote, chat,
   reactions, stats and a few synthesized sound effects.

   A page loads it after boot.js and calls:
     const table = SG.table({
       R,                      // rules object (standard shape, with view() for hidden information)
       collection:'fooRooms',  // Firestore collection (must be listed in firestore.rules)
       colors:[6 hex],         // default seat colours
       botNames:[6 names],
       options:[{key, label, values:[..], labels:[..], def}],   // passed to R.setup(n, opts)
       botMove(view, seat, level) -> move   (default R.bot)
       render(ctx)             // draw the game; ctx is null when no game is on screen
       idle(stageEl, info)     // optional: draw the stage when no game is running
       result(ctx) -> html     // optional: extra text in the game-over box
       defaultCount, countWord // e.g. 4, 'players'
       people, race            // optional: no computer players / same-device play is one person against computers
       ownClock                // optional: the game has its own clock, so the turn timer isn't offered
       open                    // optional: nothing is secret, so no pass-the-device screen between turns
         shared(g) -> bool       // optional: on one device, this part of the game is played by everybody together around it (no viewer, no curtain)
       defaultBot              // optional: null = empty seats stay for people unless the computer is asked for
       botSeat(seats), botSpread // optional: which computer acts when several may, and how much its pause varies
     });
   ctx = {mode, room, g (full state), view (what the viewer may see), viewer, mySeat, n, names, colors,
          isBot(i), canAct(seat), act (seat the viewer acts for or -1), send(move), flash(msg), over, deadline, host, moves}
*/
(function(){
  var SG = window.SG; if(!SG) return;
  var esc = SG.escapeHtml;
  function lsGet(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
  function lsSet(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }

  // ---------------- synthesized effects (respect the shared mute button) ----------------
  var actx = null, noiseBuf = null;
  function ac(){
    if(SG.sfx && SG.sfx.muted) return null;
    if(!actx){ try{ actx = new (window.AudioContext||window.webkitAudioContext)(); }catch(e){ return null; } }
    if(actx.state==='suspended') actx.resume();
    return actx;
  }
  function noise(c){
    if(noiseBuf) return noiseBuf;
    noiseBuf = c.createBuffer(1, c.sampleRate*0.5, c.sampleRate);
    var d = noiseBuf.getChannelData(0); for(var i=0;i<d.length;i++) d[i] = Math.random()*2-1;
    return noiseBuf;
  }
  function burst(c, t, dur, freq, q, vol){
    var src = c.createBufferSource(); src.buffer = noise(c);
    var f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q||1.5;
    var g = c.createGain(); g.gain.setValueAtTime(vol||0.25, t); g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
    src.connect(f); f.connect(g); g.connect(c.destination); src.start(t, Math.random()*0.3); src.stop(t+dur+0.02);
  }
  function tone(c, t, freq, dur, type, vol, slide){
    var o = c.createOscillator(), g = c.createGain();
    o.type = type||'sine'; o.frequency.setValueAtTime(freq, t);
    if(slide) o.frequency.exponentialRampToValueAtTime(slide, t+dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol||0.08, t+0.01); g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t+dur+0.03);
  }
  var FX = {
    rattle: function(c,t){ for(var i=0;i<9;i++) burst(c, t+i*0.045+Math.random()*0.02, 0.05, 2200+Math.random()*1800, 3, 0.18); },
    slam:   function(c,t){ tone(c,t,110,0.25,'sine',0.25,45); burst(c,t,0.12,600,0.8,0.3); },
    coin:   function(c,t){ tone(c,t,1568,0.18,'triangle',0.06); tone(c,t+0.06,2093,0.3,'triangle',0.05); },
    coins:  function(c,t){ for(var i=0;i<5;i++){ tone(c,t+i*0.07,1400+Math.random()*900,0.16,'triangle',0.045); } },
    flip:   function(c,t){ burst(c,t,0.09,3000,1.2,0.16); },
    reveal: function(c,t){ tone(c,t,392,0.18,'sine',0.07); tone(c,t+0.12,523,0.18,'sine',0.07); tone(c,t+0.24,659,0.3,'sine',0.08); },
    gasp:   function(c,t){ tone(c,t,520,0.5,'sawtooth',0.04,130); },
    drum:   function(c,t){ for(var i=0;i<10;i++) tone(c,t+i*0.06,90+i*4,0.08,'sine',0.12+i*0.01); },
    tick:   function(c,t){ tone(c,t,880,0.05,'square',0.03); },
    bad:    function(c,t){ tone(c,t,240,0.3,'sawtooth',0.06,110); tone(c,t+0.15,180,0.4,'sawtooth',0.05,80); },
    good:   function(c,t){ tone(c,t,660,0.14,'triangle',0.07); tone(c,t+0.1,990,0.24,'triangle',0.07); }
  };
  // every named sound also gets a visual moment (sparks, shake, flash), shared with the rest of the site
  var LOOKS = {
    slam:  function(){ SG.fx.hit(['#F5B342','#FFFFFF'], {strength:1.6}); },
    reveal:function(){ SG.fx.hit(['#FFFFFF','#46D2F0','#F5B342'], {strength:1.4}); },
    good:  function(){ SG.fx.hit(['#3FD9A0','#FFFFFF'], {strength:1.6}); SG.fx.flash('#3FD9A0'); },
    bad:   function(){ SG.fx.shake(null, 7); SG.fx.flash('#F0614F'); },
    coins: function(){ var c = SG.fx.center(); SG.fx.burst(c.x, c.y, {colors:['#F5B342','#FFD27A','#FFFFFF'], count:70, speed:7, size:3, gravity:.2, up:3}); },
    gasp:  function(){ SG.fx.flash('#B98CE0'); SG.fx.shake(null, 4); }
  };
  function play(name, delay){
    if(LOOKS[name] && SG.fx) setTimeout(LOOKS[name], (delay||0)*1000);
    var c = ac(); if(!c || !FX[name]) return; FX[name](c, c.currentTime + (delay||0));
  }

  // ---------------- styles for the table pieces ----------------
  var css = document.createElement('style');
  css.textContent =
    '.tb-opt{margin:10px 0 0;} .tb-opt p{font-size:13px; color:var(--paper-dim); margin:0 0 6px;} .tb-opt .row{display:flex; gap:6px; flex-wrap:wrap;} .tb-opt .row button{flex:1 1 0; padding:9px 6px; font-size:13px; min-width:52px;}'+
    '.tb-name{display:flex; gap:8px; align-items:center; margin:0 0 12px;} .tb-name label{font-size:13px; color:var(--paper-dim); white-space:nowrap;} .tb-name input{flex:1;}'+
    '.tb-seat{display:flex; align-items:center; gap:10px; padding:8px 10px; border-radius:10px; background:rgba(255,255,255,.03); border:1px solid var(--hair); margin-top:6px; font-size:14px;}'+
    '.tb-seat .chip{width:16px; height:16px; border-radius:50%; flex:none;} .tb-seat .nm{flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;} .tb-seat .tag{font-size:11px; opacity:.65;} .tb-seat button{padding:5px 10px; font-size:12px;}'+
    '.tb-seat.open .nm{opacity:.6; font-style:italic;}'+
    '.tb-curtain{position:fixed; inset:0; z-index:80; display:flex; align-items:center; justify-content:center; padding:20px; background:rgba(6,8,15,.86); backdrop-filter:blur(18px); -webkit-backdrop-filter:blur(18px); animation:sg-fade .25s both;}'+
    '.tb-curtain .box{text-align:center; max-width:340px;} .tb-curtain .who{font:700 30px "Space Grotesk",sans-serif; margin:10px 0 6px;} .tb-curtain p{color:var(--paper-dim); font-size:14px; margin:0 0 18px;} .tb-curtain .eye{font-size:46px;}'+
    '.tb-over .close{position:absolute; top:10px; right:12px; background:transparent; border:0; color:var(--paper-dim); font-size:18px; padding:4px 8px; cursor:pointer;}'+
    '.tb-over .overlay-card{position:relative; max-height:88vh; overflow:auto;} .tb-over .extra{margin:6px 0 16px; text-align:left;}'+
    '.tb-over .btns{display:flex; gap:10px; justify-content:center; flex-wrap:wrap;}'+
    '.tb-peek{position:fixed; left:50%; bottom:16px; transform:translateX(-50%); z-index:58; padding:8px 14px; border-radius:99px; font-size:12px; background:rgba(20,24,40,.9); border:1px solid var(--hair); cursor:pointer;}'+
    '.tb-hidden{display:none !important;}';
  document.head.appendChild(css);

  SG.table = function(cfg){
    var R = SG.rules.check(cfg.R);
    var MAXS = Math.max(6, R.maxPlayers);      // seats in a room (the lists are always this long)
    var COLORS = cfg.colors.slice();
    SG.PALETTE.forEach(function(c){ if(COLORS.length<MAXS && COLORS.indexOf(c)===-1) COLORS.push(c); });
    var BOTN = cfg.botNames || SG.bots.names;
    var side = document.getElementById('tblSide'), stage = document.getElementById('tblStage');
    var fbDb = SG.initFirestore();
    var deviceId = SG.getDeviceId();
    var mode = null, room = null, roomRef = null, roomCode = null, unsub = null;
    var curtainOk = null, peeking = false;
    var word = cfg.countWord || 'players';

    function clampN(n){ return Math.max(R.minPlayers, Math.min(R.maxPlayers, n)); }
    function defaultOpts(){ var o = {}; (cfg.options||[]).forEach(function(op){ o[op.key] = op.def; }); return o; }
    function myName(){ return SG.names.mine(); }

    // ---------- cards in the side column ----------
    var wrap = document.createElement('div'); wrap.style.cssText = 'display:flex; flex-direction:column; gap:16px;';
    wrap.innerHTML =
      '<div class="card menu-card" id="tbHome"><h2>How do you want to play?</h2><div class="home-btns">'+
        '<button id="tbLocal">Play on this device</button><button class="secondary" id="tbOnline">Play online with friends</button></div></div>'+
      '<div class="card hidden" id="tbLocalCard"></div>'+
      '<div class="card hidden" id="tbOnlineCard"><h2>Play online</h2>'+
        '<div id="tbNoFb" class="hidden"><p style="font-size:13px;color:var(--paper-dim);line-height:1.6;">Online play isn\'t set up in this copy yet (see FIREBASE_SETUP.md).</p></div>'+
        '<div id="tbFb"><div class="tb-name"><label for="tbNameIn">Your name</label><input type="text" id="tbNameIn" maxlength="20" placeholder="Name"></div>'+
        '<div class="row-gap"><button id="tbCreate">Create a room</button></div>'+
        '<div class="row-gap"><div class="inline-row"><input type="text" id="tbCode" placeholder="Room code" maxlength="6"><button class="secondary" id="tbJoin">Join</button></div></div></div>'+
        '<button class="secondary" id="tbOnlineBack" style="margin-top:14px;">Back</button></div>'+
      '<div class="card hidden" id="tbLobby"><h2>Room lobby</h2><div class="room-code" id="tbLobbyCode"></div>'+
        '<div class="inline-row" style="margin-bottom:12px;"><button class="secondary" id="tbCopy" style="flex:1;">Copy invite link</button></div>'+
        '<div id="tbLobbyBody"></div><button id="tbStartOnline" class="hidden" style="margin-top:12px; width:100%;">Start game</button>'+
        '<p id="tbLobbyWait" class="waiting-note hidden" style="margin-top:10px;"></p></div>';
    side.insertBefore(wrap, side.firstChild);
    var $ = function(id){ return document.getElementById(id); };
    $('tbNameIn').value = myName();
    $('tbNameIn').addEventListener('input', function(e){ lsSet('sg_name', e.target.value.trim().slice(0,20)); });

    var over = document.createElement('div'); over.className = 'overlay hidden tb-over'; over.id = 'tbOver';
    over.innerHTML = '<div class="overlay-card"><button class="close" id="tbOverClose" aria-label="Close">✕</button><h2 id="tbOverTitle"></h2><p id="tbOverText"></p><div class="extra" id="tbOverExtra"></div>'+
      '<div class="btns"><button id="tbAgain">Play again</button></div></div>';
    document.body.appendChild(over);
    var overHiddenFor = null;
    var curtain = document.createElement('div'); curtain.className = 'tb-curtain tb-hidden';
    curtain.innerHTML = '<div class="box"><div class="eye">🙈</div><div class="who" id="tbCurWho"></div><p id="tbCurTxt">Pass the device. Everyone else, look away!</p><button id="tbCurBtn">I\'m ready, show me</button></div>';
    document.body.appendChild(curtain);

    var chat = SG.createChat({
      getState: function(){ return room; }, getRoomRef: function(){ return roomRef; }, isOnline: function(){ return mode==='online'; },
      get deviceId(){ return deviceId; },
      mySeatName: function(){ var i = mySeat(); return i>=0 ? (room.seatNames[i] || 'Player '+(i+1)) : null; },
      canChat: function(){ return mySeat()>=0; }
    });

    // ---------- helpers ----------
    function isBotId(id){ return SG.bots.isBotId(id); }
    function isBot(i){ return !!room && !!room.seats && isBotId(room.seats[i]); }
    function mySeat(){
      if(mode!=='online' || !room || !room.seats) return -1;
      var i = room.seats.indexOf(deviceId);
      return (i>=0 && i<(room.numPlayers||0)) ? i : -1;
    }
    function names(){ var out = []; for(var i=0;i<MAXS;i++) out.push((room && room.seatNames && room.seatNames[i]) || ('Player '+(i+1))); return out; }
    function colors(){ var out = []; for(var i=0;i<MAXS;i++) out.push((room && room.seatColors && room.seatColors[i]) || COLORS[i]); return out; }
    function isHost(){
      if(mode==='local') return true;
      if(!room || !room.seats) return false;
      for(var i=0;i<(room.numPlayers||0);i++){ var id = room.seats[i]; if(id && !isBotId(id)) return id===deviceId; }
      return false;
    }
    function inGame(){ return !!room && room.phase==='game' && !!room.g; }
    function gameOver(){ return inGame() && !!R.winner(room.g); }
    // seats that may act right now (a seat with legal moves)
    function pending(){
      if(!inGame() || gameOver()) return [];
      var t = R.turn(room.g);
      if(t>=0) return [t];
      var out = []; for(var i=0;i<room.g.n;i++) if(R.legalMoves(room.g, i).length) out.push(i);
      return out;
    }
    function humans(){ var out = []; if(room) for(var i=0;i<(room.numPlayers||0);i++) if(!isBot(i)) out.push(i); return out; }
    // one device lying on the table: everybody looks at it together and anyone may tap
    function onTable(){ return mode==='local' && !!cfg.shared && humans().length>1 && inGame() && !gameOver() && !!cfg.shared(room.g); }
    // whose eyes are on the screen
    function viewerSeat(){
      if(!inGame()) return -1;
      if(mode==='online') return mySeat();
      var hs = humans();
      if(hs.length===1) return hs[0];
      if(onTable()) return -1;
      var p = pending().filter(function(i){ return !isBot(i); });
      return p.length ? p[0] : -1;
    }
    function needCurtain(){
      if(cfg.open || mode!=='local' || !inGame() || gameOver()) return false;
      if(humans().length<2) return false;
      var v = viewerSeat();
      return v>=0 && curtainOk!==v;
    }

    // ---------- writes ----------
    function clockOf(g){ return R.clock ? R.clock(g) : R.turn(g); }   // the clock starts again when this changes
    function setDeadline(s, prevTurn){
      var secs = s.turnTimerSeconds||0;
      if(!secs || !s.g || R.winner(s.g)){ s.deadline = null; return; }
      if(clockOf(s.g)===prevTurn && R.turn(s.g)===-1 && s.deadline) return;     // simultaneous phase: one clock for everybody
      s.deadline = Date.now() + secs*1000*(R.slow ? R.slow(s.g) : 1);
    }
    async function send(move, seat){
      if(seat===undefined) seat = actSeat();
      if(seat<0) return 'Not your turn.';
      if(mode==='local'){
        var prev = clockOf(room.g);
        var err = SG.rules.play(R, room.g, move, seat);
        if(err){ flash(err); return err; }
        room.moves = (room.moves||0) + 1;
        setDeadline(room, prev);
        render();
        return;
      }
      if(!roomRef) return;
      var res = await SG.mutateRoom(roomRef, ['g','deadline','moves'], function(s){
        if(s.phase!=='game' || !s.g) return 'The game is not running.';
        if(s.seats[seat]!==deviceId && !(isBotId(s.seats[seat]) && iAmHostIn(s)) && !hostCovers(s, seat)) return 'That seat is not yours.';
        var prev = clockOf(s.g);
        var e = SG.rules.play(R, s.g, move, seat);
        if(e) return e;
        s.moves = (s.moves||0) + 1;
        setDeadline(s, prev);
      });
      if(typeof res==='string'){ flash(res); return res; }
    }
    function iAmHostIn(s){ for(var i=0;i<(s.numPlayers||0);i++){ var id = s.seats[i]; if(id && !isBotId(id)) return id===deviceId; } return false; }
    var covering = {};   // seats the host may move for after they time out (players who left)
    function hostCovers(s, seat){ return iAmHostIn(s) && covering[seat]; }
    function actSeat(){ if(onTable()){ var ps = pending().filter(function(i){ return !isBot(i); }); return ps.length ? ps[0] : -1; } var v = viewerSeat(); if(v<0 || needCurtain()) return -1; return pending().indexOf(v)!==-1 ? v : -1; }
    function flash(m){ if(mode==='online') chat.flash(m); else { var el = $('tbFlash'); if(!el){ el = document.createElement('div'); el.id = 'tbFlash'; el.className = 'chat-toast'; document.body.appendChild(el); } el.textContent = m; el.classList.remove('hidden'); clearTimeout(el._t); el._t = setTimeout(function(){ el.classList.add('hidden'); }, 2400); } if(SG.sfx) SG.sfx.error(); }

    function newGame(s){
      var n = s.numPlayers;
      for(var i=0;i<n;i++){
        if(s.seats[i]) continue;
        s.seats[i] = 'bot'+i; s.seatNames[i] = BOTN[i % BOTN.length];
        SG.assignSeatColor(s, i, COLORS);
      }
      if(mode==='online') SG.assignSides(s, n); else s.gamesPlayed = (s.gamesPlayed||0) + 1;
      var o = {}; Object.keys(s.opts||{}).forEach(function(k){ if(s.opts[k]) o[k] = s.opts[k]; });
      o.names = s.seatNames.slice(0, n).map(function(x, i){ return x || ('Player '+(i+1)); });   // display only, for the first log line
      s.g = R.setup(n, o);
      if(s.g.players) for(i=0;i<n;i++){ s.g.players[i] = s.g.players[i] || {}; s.g.players[i].name = s.seatNames[i] || ('Player '+(i+1)); }
      s.phase = 'game'; s.moves = 0; s.deadline = null; s.rematchVotes = {};
      setDeadline(s, null);
      curtainOk = null; overHiddenFor = null; covering = {};
    }

    // ---------- local ----------
    // c comes from SG.localSetup: players already in play order (players[0] moves first)
    function startLocal(c){
      mode = 'local';
      var n = c.n;
      room = {phase:'lobby', numPlayers:n, seats:[], seatNames:[], seatColors:[], botLevel:c.bot || null, turnTimerSeconds:c.timer || 0,
              opts:Object.assign(defaultOpts(), c.opts), gamesPlayed:(c.game||1) - 1};
      var h = 0;
      for(var i=0;i<MAXS;i++){
        var p = c.players[i];
        room.seats.push(p ? (p.bot ? 'bot'+i : 'local'+(h++)) : null);
        room.seatNames.push(p ? p.name : '');
        room.seatColors.push(p ? p.color : null);
      }
      newGame(room);
      render();
    }
    function renderLocalSetup(){
      var opts = (cfg.options||[]).map(function(op){
        return {key:op.key, label:op.label, def:op.def, choices:function(n){
          return op.values.map(function(v, j){ var lab = op.labels ? op.labels[j] : String(v); return [v, typeof lab==='function' ? lab(n) : lab]; });
        }};
      });
      var counts = []; for(var n=R.minPlayers;n<=R.maxPlayers;n++) counts.push(n);
      SG.localSetup({key: R.id, el: $('tbLocalCard'), counts: counts, defaultCount: clampN(cfg.defaultCount || 4), colors: COLORS,
        bots: !cfg.people, defaultBot: cfg.defaultBot===undefined ? 'normal' : cfg.defaultBot, botNames: BOTN, options: opts, timer: !cfg.ownClock,
        onBack: function(){ mode = null; render(); }, onStart: function(c){ if(cfg.race && !c.bot){ flash('This game is a race. On one device you play against the computer: pick Easy, Normal or Hard, or play online with friends.'); renderLocalSetup(); return; } startLocal(c); }});
    }
    function optsHtml(o, pre, n){
      var h = '';
      (cfg.options||[]).forEach(function(op){
        h += '<div class="tb-opt"><p>'+esc(op.label)+'</p><div class="row">';
        op.values.forEach(function(v, j){
          var lab = op.labels ? op.labels[j] : String(v);
          if(typeof lab==='function') lab = lab(n);
          h += '<button data-'+pre+'="'+op.key+'" data-v="'+j+'" class="'+(o[op.key]===v?'':'secondary')+'">'+esc(lab)+'</button>';
        });
        h += '</div></div>';
      });
      return h;
    }
    // ---------- online ----------
    function freshRoom(){
      var r = {phase:'lobby', owner:deviceId, numPlayers:clampN(cfg.defaultCount||4), seats:[], seatNames:[], seatColors:[], botLevel:cfg.people || cfg.defaultBot===null ? null : 'normal',
               turnTimerSeconds:0, opts:defaultOpts(), g:null, moves:0, deadline:null, chat:[], log:[], gamesPlayed:0, rematchVotes:{}, expireAt:SG.expireTs()};
      for(var i=0;i<MAXS;i++){ r.seats.push(null); r.seatNames.push(''); r.seatColors.push(null); }
      return r;
    }
    async function createRoom(){
      if(!fbDb) return;
      deviceId = await SG.signIn();
      SG.sweepOldRooms(cfg.collection);
      roomCode = SG.genRoomCode();
      roomRef = fbDb.collection(cfg.collection).doc(roomCode);
      mode = 'online';
      var r = freshRoom();
      r.seats[0] = deviceId; r.seatNames[0] = myName() || 'Player 1'; SG.assignSeatColor(r, 0, COLORS);
      try{ await roomRef.set(r); }catch(e){ console.error(e); alert('Could not create the room. Check your connection.'); mode = null; roomRef = null; render(); return; }
      SG.seat.arrive(roomCode, true);
      setUrl(roomCode); subscribe();
    }
    async function joinRoom(code, fromLink){
      if(!fbDb || !code) return;
      deviceId = await SG.signIn();
      roomCode = code.trim().toUpperCase();
      roomRef = fbDb.collection(cfg.collection).doc(roomCode);
      mode = 'online';
      var snap;
      try{ snap = await roomRef.get(); }catch(e){ snap = null; }
      if(!snap || !snap.exists){ alert('No room with that code. Check it and try again.'); roomRef = null; roomCode = null; mode = 'online'; room = null; render(); return; }
      SG.seat.arrive(roomCode, !fromLink);
      setUrl(roomCode); subscribe();
    }
    function setUrl(code){ var u = new URL(location.href); if(code) u.searchParams.set('room', code); else u.searchParams.delete('room'); history.replaceState(null, '', u.toString()); }
    function subscribe(){
      if(unsub) unsub();
      unsub = roomRef.onSnapshot(function(snap){
        if(!snap.exists) return;
        room = snap.data();
        if(!room.chat) room.chat = [];
        render();
        SG.seat.tick(room, deviceId, function(){ return claimSeat(); });
      }, function(err){ console.error('room subscription error', err); });
    }
    function mutate(keys, fn){
      if(mode!=='online' || !roomRef){ var r = fn(room); render(); return Promise.resolve(r); }
      return SG.mutateRoom(roomRef, keys, fn);
    }
    async function claimSeat(i){
      var auto = i===undefined;            // no seat named: the first open one
      var res = await mutate(['seats','seatNames','seatColors'], function(s){
        if(auto){ i = SG.seat.open(s, deviceId); if(i<0) return true; }
        if(s.phase!=='lobby') return 'The game has already started.';
        if(s.seats[i]) return 'That seat was just taken.';
        if(s.seats.indexOf(deviceId)!==-1) return 'You already have a seat. Use another browser or device for the next player.';
        s.seats[i] = deviceId; s.seatNames[i] = myName() || ('Player '+(i+1)); SG.assignSeatColor(s, i, COLORS);
      });
      if(typeof res==='string' && !auto) alert(res);
      return res;
    }
    function renameSeat(i){
      var nm = prompt('Your name?', room.seatNames[i]||''); if(nm===null) return;
      nm = nm.trim().slice(0,20); if(!nm) return; SG.names.setMine(nm);
      mutate(['seatNames'], function(s){ if(s.seats[i]!==deviceId) return true; s.seatNames[i] = nm; });
    }
    function setRoom(keys, fn){ return mutate(keys, fn); }
    async function startOnline(){
      var res = await mutate(['seats','seatNames','seatColors','g','phase','moves','deadline','rematchVotes','gamesPlayed'], function(s){
        if(s.phase!=='lobby') return true;
        var n = s.numPlayers, humansIn = 0;
        for(var i=0;i<n;i++){ if(s.seats[i] && !isBotId(s.seats[i])) humansIn++; else if(!s.seats[i] && !s.botLevel) return 'Fill every seat, or let the computer play the empty ones.'; }
        if(!humansIn) return 'Somebody has to sit down first.';
        for(i=n;i<MAXS;i++){ if(isBotId(s.seats[i])){ s.seats[i] = null; s.seatNames[i] = ''; } }
        newGame(s);
      });
      if(typeof res==='string') alert(res);
    }
    function renderLobby(){
      SG.paintRoomCode($('tbLobbyCode'), roomCode);
      var me = room.seats.indexOf(deviceId), h = '', n = room.numPlayers;
      h += '<div class="tb-opt" style="margin-top:0"><p>How many '+word+'?</p><div class="row">';
      for(var k=R.minPlayers;k<=R.maxPlayers;k++) h += '<button data-on="'+k+'" class="'+(k===n?'':'secondary')+'">'+k+'</button>';
      h += '</div></div>' + optsHtml(room.opts||{}, 'oo', n) + '<div id="tbOTimer" class="tb-opt"></div><div id="tbOBots"></div><div class="tb-opt"><p>Seats</p><div id="tbSeats"></div></div>';
      $('tbLobbyBody').innerHTML = h;
      if(!cfg.ownClock) SG.renderTimerPicker($('tbOTimer'), function(s){ setRoom(['turnTimerSeconds'], function(r){ r.turnTimerSeconds = s; }); }, room.turnTimerSeconds||0, 'Turn timer:');
      if(!cfg.people) SG.bots.picker($('tbOBots'), room.botLevel||null, function(l){ setRoom(['botLevel'], function(r){ r.botLevel = l; }); }, 'Empty seats');
      var seatsEl = $('tbSeats'), cols = colors();
      for(var i=0;i<n;i++){
        var row = document.createElement('div'); row.className = 'tb-seat' + (room.seats[i] ? '' : ' open');
        var chip = document.createElement('div'); chip.className = 'chip'; row.appendChild(chip);
        SG.colorChip(chip, {mine: room.seats[i]===deviceId, current: cols[i], used: cols.filter(function(c,j){ return j!==i && j<n && room.seats[j]; }), onPick: (function(idx){ return function(hex){ SG.setSeatColor(roomRef, idx, hex, MAXS); }; })(i)});
        var nm = document.createElement('div'); nm.className = 'nm';
        nm.textContent = room.seats[i] ? (room.seatNames[i] || 'Player '+(i+1)) : (room.botLevel ? 'Open — computer plays if nobody joins' : 'Open seat');
        row.appendChild(nm);
        if(room.seats[i]===deviceId){
          var t = document.createElement('span'); t.className = 'tag'; t.textContent = 'you'; row.appendChild(t);
          var rn = document.createElement('button'); rn.className = 'secondary'; rn.textContent = '✎'; rn.title = 'Change your name'; rn.onclick = (function(idx){ return function(){ renameSeat(idx); }; })(i); row.appendChild(rn);
          row.appendChild(SG.seat.leaveButton(function(){ return SG.seat.leave(roomRef, deviceId); }));
        } else if(!room.seats[i] && me===-1){
          var sit = document.createElement('button'); sit.textContent = 'Sit here'; sit.onclick = (function(idx){ return function(){ claimSeat(idx); }; })(i); row.appendChild(sit);
        } else if(isBotId(room.seats[i])){ var bt = document.createElement('span'); bt.className = 'tag'; bt.textContent = 'computer'; row.appendChild(bt); }
        seatsEl.appendChild(row);
      }
      var seatedHumans = 0, open = 0;
      for(i=0;i<n;i++){ if(room.seats[i] && !isBotId(room.seats[i])) seatedHumans++; else if(!room.seats[i]) open++; }
      var canStart = mySeat()>=0 || room.owner===deviceId;
      var ready = seatedHumans>0 && (open===0 || !!room.botLevel);
      $('tbStartOnline').classList.toggle('hidden', !(canStart && ready));
      var w = $('tbLobbyWait');
      w.classList.toggle('hidden', ready && canStart);
      w.textContent = !ready ? (open+' open seat'+(open===1?'':'s')+'. Send the invite link'+(cfg.people ? '.' : ', or let the computer fill them.')) : 'Waiting for a seated player to start.';
    }
    $('tbLobbyBody').addEventListener('click', function(e){
      var b = e.target.closest('button'); if(!b) return;
      if(b.dataset.on){ var k = +b.dataset.on; setRoom(['numPlayers'], function(r){ r.numPlayers = k; }); return; }
      if(b.dataset.oo){ var op = cfg.options.find(function(x){ return x.key===b.dataset.oo; }); var v = op.values[+b.dataset.v]; setRoom(['opts'], function(r){ r.opts = Object.assign({}, r.opts||{}); r.opts[op.key] = v; }); }
    });

    // ---------- computer players + timeouts ----------
    function botMove(seat, level){
      var v = R.view ? R.view(room.g, seat) : room.g;
      var m = (cfg.botMove || R.bot)(v, seat, level || room.botLevel || 'normal');
      if(!m || !(R.isLegal ? R.isLegal(room.g, m, seat) : R.legalMoves(room.g, seat).some(function(x){ return SG.rules.sameMove(x, m); }))) m = SG.rules.randomMove(R, room.g, seat);
      return m;
    }
    var driver = SG.bots.driver({
      active: function(){ return isHost() && inGame() && !gameOver() && pending().some(isBot); },
      key: function(){ return (room.gamesPlayed||0)+':'+(room.moves||0); },
      min: cfg.botDelay || 1100, spread: cfg.botSpread || 900, paused: cfg.paused,
      play: function(){
        var bs = pending().filter(isBot), seat = cfg.botSeat ? cfg.botSeat(bs) : bs[0];
        if(seat===undefined) return;
        var m = botMove(seat);
        if(m) return send(m, seat);
      }
    });
    var timeoutBusy = false;
    var ticker = SG.createTicker(function(){
      var el = document.getElementById('turnTimer');
      var active = inGame() && !gameOver() && !!room.deadline;
      SG.renderTurnTimer(el, room && room.deadline, active);
      if(cfg.tick) cfg.tick();
      if(!active || timeoutBusy) return;
      var late = Date.now() - room.deadline;
      if(late < 0) return;
      var mine = [];
      pending().forEach(function(p){
        if(isBot(p)) return;
        if(mode==='local') mine.push(p);
        else if(room.seats[p]===deviceId) mine.push(p);
        else if(isHost() && late > 6000){ covering[p] = true; mine.push(p); }
      });
      if(!mine.length) return;
      timeoutBusy = true;
      var p = mine[0], m = botMove(p, 'easy');
      Promise.resolve(m ? send(m, p) : null).then(function(){ timeoutBusy = false; }, function(){ timeoutBusy = false; });
      if(m && mode==='local' && p===viewerSeat()) flash('Time is up — a move was made for you.');
    });

    // ---------- render ----------
    function show(id, on){ $(id).classList.toggle('hidden', !on); }
    function ctxOf(){
      var v = viewerSeat(), cur = needCurtain();
      var vs = cur ? -1 : v;
      var g = room.g;
      return {
        mode: mode, room: room, g: g, view: R.view ? R.view(g, vs) : g, viewer: vs, mySeat: mySeat(), n: g.n || room.numPlayers,
        names: names(), colors: colors(), isBot: isBot, act: actSeat(), host: isHost(), moves: room.moves||0, deadline: room.deadline,
        over: R.winner(g), pending: pending(), humans: humans(),
        table: onTable(), canAct: function(seat){ return actSeat()===seat && seat>=0; },
        send: function(m){ return send(m); }, flash: flash, sound: play
      };
    }
    var lastResultKey = null;
    function render(){
      SG.keep.save(mode==='local' ? room : null);
      var ig = inGame();
      show('tbHome', !mode);
      show('tbLocalCard', mode==='local-setup');
      show('tbOnlineCard', mode==='online' && !room);
      show('tbLobby', mode==='online' && !!room && room.phase==='lobby');
      if(mode==='online' && !room){ var fb = typeof FIREBASE_CONFIGURED!=='undefined' && FIREBASE_CONFIGURED && fbDb; show('tbNoFb', !fb); show('tbFb', !!fb); }
      if(mode==='online' && room && room.phase==='lobby') renderLobby();
      chat.render();
      var spectator = mode==='online' && ig && mySeat()<0;
      var me = mySeat();
      var w = ig ? R.winner(room.g) : null;
      SG.live({online: mode==='online' && !!roomRef, roomRef: roomRef, reaction: room && room.reaction, active: ig,
        rematch: rematchCtx(), spectator: spectator,
        result: {game: R.id, over: mode==='online' && me>=0 && !!w, won: w ? w.seats.indexOf(me)!==-1 : null, key: roomCode+':'+(room ? room.gamesPlayed||0 : 0)},
        myTurn: mode==='online' && ig && !w && pending().indexOf(me)!==-1});
      if(!ig){
        curtain.classList.add('tb-hidden'); over.classList.add('hidden');
        cfg.render(null);
        if(cfg.idle) cfg.idle(stage, {mode: mode, room: room});
        ticker.stop();
        return;
      }
      var c = ctxOf();
      // pass-the-device curtain
      if(needCurtain()){
        var v = viewerSeat();
        $('tbCurWho').textContent = names()[v];
        $('tbCurWho').style.color = colors()[v];
        curtain.classList.remove('tb-hidden');
      } else curtain.classList.add('tb-hidden');
      cfg.render(c);
      ticker.start();
      driver.tick();
      // game over
      var key = (roomCode||'local')+':'+(room.gamesPlayed||0);
      if(w){
        var mine = mode!=='online' || me<0 || w.seats.indexOf(me)!==-1 || (mode==='local' && humans().some(function(h){ return w.seats.indexOf(h)!==-1; }));
        if(mode==='local' && humans().length===1) mine = w.seats.indexOf(humans()[0])!==-1;
        SG.celebrateOnce(mine && w.seats.length>0, {colors: w.seats.map(function(s){ return colors()[s]; })});
        if(lastResultKey!==key){ lastResultKey = key; if(!mine) play('bad', 0.4); }
        if(overHiddenFor!==key){
          var nm = names(), t = $('tbOverTitle');
          t.textContent = w.seats.length ? w.seats.map(function(s){ return nm[s]; }).join(' & ') + (w.seats.length>1 ? ' win!' : ' wins!') : 'Nobody wins';
          t.style.color = w.seats.length===1 ? colors()[w.seats[0]] : '';
          $('tbOverText').textContent = '';
          $('tbOverExtra').innerHTML = cfg.result ? cfg.result(c) : esc(w.text);
          over.classList.remove('hidden');
        } else over.classList.add('hidden');
        showPeek(overHiddenFor===key);
      } else { SG.celebrateOnce(false); over.classList.add('hidden'); showPeek(false); }
    }
    var peekBtn = null;
    function showPeek(on){
      if(on && !peekBtn){ peekBtn = document.createElement('button'); peekBtn.className = 'tb-peek'; peekBtn.textContent = '🏆 Show the result'; peekBtn.onclick = function(){ overHiddenFor = null; render(); }; document.body.appendChild(peekBtn); }
      if(peekBtn) peekBtn.style.display = on ? '' : 'none';
    }
    function rematchCtx(){
      return {online: mode==='online' && !!roomRef, roomRef: roomRef, btn: $('tbAgain'),
        ids: room && room.seats ? room.seats.slice(0, room.numPlayers||0).filter(function(id){ return id && !isBotId(id); }) : [],
        round: room ? (room.gamesPlayed||0) : 0, votes: room && room.rematchVotes};
    }

    // ---------- events ----------
    $('tbLocal').onclick = function(){ mode = 'local-setup'; renderLocalSetup(); render(); };
    $('tbOnline').onclick = function(){ mode = 'online'; room = null; render(); };
    $('tbOnlineBack').onclick = function(){ mode = null; room = null; render(); };
    $('tbCreate').onclick = createRoom;
    $('tbJoin').onclick = function(){ joinRoom($('tbCode').value); };
    $('tbCode').addEventListener('keydown', function(e){ if(e.key==='Enter') joinRoom($('tbCode').value); });
    $('tbCopy').onclick = function(e){ SG.copyInviteLink(e.currentTarget); };
    $('tbStartOnline').onclick = startOnline;
    $('tbCurBtn').onclick = function(){ curtainOk = viewerSeat(); play('flip'); render(); };
    $('tbOverClose').onclick = function(){ overHiddenFor = (roomCode||'local')+':'+(room.gamesPlayed||0); render(); };
    $('tbAgain').onclick = function(){
      if(!SG.rematchGate(rematchCtx())) return;
      if(mode==='local'){ if(!SG.localSetup.again(R.id)){ newGame(room); render(); } return; }   // same table, next player starts
      mutate(['seats','seatNames','seatColors','g','phase','moves','deadline','rematchVotes','gamesPlayed'], function(s){
        if(s.phase!=='game' || !s.g || !R.winner(s.g)) return true;
        newGame(s);
      });
    };
    var ng = document.getElementById('newGameBtn');
    if(ng) ng.onclick = function(){
      if(mode==='online' && roomRef && room){
        if(mySeat()<0 && room.owner!==deviceId) return;
        if(room.phase==='game' && !gameOver() && !confirm('Stop this game for everyone and go back to the lobby?')) return;
        mutate(['phase','g','deadline','moves'], function(s){ s.phase = 'lobby'; s.g = null; s.deadline = null; s.moves = 0; for(var i=0;i<MAXS;i++) if(isBotId(s.seats[i])){ s.seats[i] = null; s.seatNames[i] = ''; } });
        return;
      }
      if(unsub){ unsub(); unsub = null; }
      mode = null; room = null; roomRef = null; roomCode = null; setUrl(null); render();
    };
    // reflect the "New game" label
    function paintNewBtn(){ if(ng) ng.textContent = (mode==='online' && room && room.phase==='game') ? 'Back to lobby' : 'New game'; }
    var _render = render; render = function(){ _render(); paintNewBtn(); };

    // ---------- start ----------
    var urlRoom = new URLSearchParams(location.search).get('room');
    var kept = SG.keep.load();             // a same-device game this tab was in the middle of
    render();
    if(kept) setTimeout(function(){ mode = 'local'; room = kept; render(); }, 0);   // after the page's own script has run: its drawing code needs it
    if(urlRoom && fbDb){ mode = 'online'; $('tbCode').value = urlRoom; joinRoom(urlRoom, true); }

    var api = {render: function(){ render(); }, sound: play, flash: flash, get room(){ return room; }, get mode(){ return mode; },
      // write screen-only keys to the room (e.g. a draft everyone can watch); does nothing on a shared device
      patch: function(obj){ if(mode==='online' && roomRef){ roomRef.update(Object.assign({expireAt: SG.expireTs()}, obj)).catch(function(e){ console.error('sync failed', e); }); } },
      debug: {send: send, pending: pending, viewer: viewerSeat, startLocal: function(n, bot, opts){
        bot = bot===undefined ? 'normal' : bot;
        var players = []; for(var i=0;i<n;i++) players.push({name: bot && i>0 ? BOTN[i % BOTN.length] : 'Player '+(i+1), color: COLORS[i], bot: !!bot && i>0});
        startLocal({n: n, bot: bot, timer: 0, opts: Object.assign(defaultOpts(), opts||{}), players: players, game: 1}); }}};
    return api;
  };
  SG.table.sound = play;
})();
