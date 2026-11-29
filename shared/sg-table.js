/* ==========================================================================
   sg-table.js — the whole "table" around a board, for games written in the standard
   game shape (see README). Menus, same-device setup, online rooms + lobby, seats,
   colours, turn timer, computer players, rematch, log, celebration and chat all live
   here, so a game page only has to draw its board and say what each turn means.

   Load it after boot.js:   <script src="../../shared/sg-table.js"></script>
   Then:
     const table = SG.table({
       game: LiveWire,                // rules object in the standard shape
       id: 'livewire', rooms: 'wireRooms',      // stats key + Firestore collection
       colors: ['#F5B342','#46D2F0'], sides: ['Top ↕ Bottom','Left ↔ Right'],
       options: [{key:'size', label:'Board', choices:[[7,'7×7'],[9,'9×9']], def:9}],
       panel: document.getElementById('panel'), howto: '<p>…</p>',
       draw(state, ui){ … },          // paint the board. ui: {myTurn, act(move), turn, mySeat, colors, mode, over}
       bot(state, level){ … },        // -> move, or a list of moves played one after another
       instruction(state, ui){ … },   // -> text under the turn card ("Tap a hex…")
       actions(state, ui){ … },       // optional -> [{label, move, secondary}] buttons in the turn card
       sound(state, move, seat){ … }, // optional, called after every move
       result(state){ … }             // optional -> {title, text}
     });
   State in a room = the rules' own state + these table fields: stage ('menu'|'lobby'|'play'),
   seats, seatNames, seatColors, gamesPlayed, opts, players[{name,color}], botLevel,
   turnTimerSeconds, turnDeadline, moveSeq, chat, owner, expireAt.
   ========================================================================== */
(function(){
  const SG = window.SG;

  SG.table = function(cfg){
    const R = SG.rules.check(cfg.game);
    const N = cfg.game.maxPlayers;              // these tables are fixed-size (2 for now)
    const ROOMS = cfg.rooms;
    const COLORS = cfg.colors.slice();
    const colorizer = SG.colorizer(COLORS);
    const SIDES = cfg.sides || [];
    const NEVER_COMMIT = ['chat','seats','seatNames','seatColors','gamesPlayed','rematchVotes','reaction'];

    let mode = null, state = null, roomCode = null, roomRef = null, deviceId = SG.getDeviceId();
    let localBot = null, localTimer = 0, localOpts = defaultOpts(), localHumanSeat = 0, overlayHidden = false;
    const fbDb = SG.initFirestore();

    function defaultOpts(){ const o = {}; (cfg.options||[]).forEach(op=>{ o[op.key] = op.def; }); return o; }
    function freshState(){
      return {stage:'menu', numPlayers:N, botLevel:null, seats:Array(N).fill(null), seatNames:Array(N).fill(''),
              seatColors:Array(N).fill(null), gamesPlayed:0, opts:defaultOpts(), players:[], log:[], chat:[],
              turnTimerSeconds:0, turnDeadline:null, moveSeq:0};
    }

    // ---------- panel markup ----------
    const panel = cfg.panel;
    panel.innerHTML = `
      <div class="card menu-card" id="homeCard"></div>
      <div class="card hidden" id="onlineSetupCard">
        <h2>Play online</h2>
        <p id="notConfiguredNote" class="hidden" style="font-size:13px;color:var(--paper-dim);line-height:1.6;">Online play isn't set up in this copy yet. See FIREBASE_SETUP.md.</p>
        <div id="configuredControls" class="hidden">
          <div class="row-gap"><button id="createRoomBtn">Create a room</button></div>
          <div class="row-gap"><div class="inline-row">
            <input type="text" id="joinCodeInput" placeholder="Room code" maxlength="6">
            <button class="secondary" id="joinRoomBtn">Join</button></div></div>
        </div>
        <button class="secondary" id="backHomeBtn" style="margin-top:14px;">Back</button>
      </div>
      <div class="card hidden" id="lobbyCard">
        <h2>Room lobby</h2>
        <div class="room-code" id="lobbyCode"></div>
        <div class="inline-row" style="margin-bottom:12px;"><button class="secondary" id="copyLinkBtn" style="flex:1;">Copy invite link</button></div>
        <div id="lobbyOpts" class="row-gap"></div>
        <div id="lobbyTimerPick" class="row-gap"></div>
        <div id="lobbyBots" class="row-gap"></div>
        <div id="lobbySeats" class="row-gap"></div>
        <button id="startOnlineBtn" class="hidden" style="margin-top:6px;">Start game</button>
      </div>
      <div class="card hidden" id="turnCard">
        <h2 id="phaseLabel">Current turn</h2>
        <div class="turn-row"><div class="chip" id="turnChip"></div><div class="turn-name" id="turnName"></div><div class="turn-timer hidden" id="turnTimer"></div></div>
        <p class="turn-instruction" id="turnInstruction"></p>
        <div class="tb-actions" id="turnActions"></div>
      </div>
      <div class="card hidden" id="playersCard"><h2>Players</h2><div class="players-list" id="playersList"></div></div>
      <div class="card hidden" id="logCard"><h2>Game log</h2><div class="log" id="log"></div></div>
      <div class="card"><details id="howDetails"><summary>How to play</summary>${cfg.howto||''}</details></div>`;
    const ov = document.createElement('div');
    ov.className = 'overlay hidden'; ov.id = 'overlay';
    ov.innerHTML = `<div class="overlay-card"><h2 id="overlayTitle"></h2><p id="overlayText"></p>
      <div class="tb-ov-btns"><button id="overlayBtn">Play again</button><button class="secondary" id="overlayView">See the board</button></div></div>`;
    document.body.appendChild(ov);
    const css = document.createElement('style');
    css.textContent = `.tb-actions{display:flex; gap:8px; flex-wrap:wrap; margin-top:10px;} .tb-actions:empty{display:none;}
      .tb-actions button{flex:1 1 auto;} .tb-ov-btns{display:flex; gap:10px; justify-content:center; flex-wrap:wrap;}
      .tb-opt{margin-top:10px; text-align:center;} .tb-opt p{font-size:13px; opacity:.75; margin:0 0 6px;}
      .tb-opt .row{display:flex; gap:6px;} .tb-opt .row button{flex:1 1 0; padding:9px 6px; font-size:13px;}
      .tb-side{font-size:11px; color:var(--paper-dim); margin-left:auto; white-space:nowrap;}
      .player-row .tb-side{margin-left:8px;}
      @media (max-width:640px){ main{flex-wrap:nowrap;} .board-col{flex:0 0 auto;} }`;   /* column + wrap mis-sizes a tall board in Chrome */
    document.head.appendChild(css);
    const $ = id=> document.getElementById(id);

    // ---------- chat ----------
    const chat = SG.createChat({
      getState: ()=>state, getRoomRef: ()=>roomRef, isOnline: ()=>mode==='online',
      get deviceId(){ return deviceId; },
      mySeatName: ()=>{ const i = mySeat(); return i>=0 ? (state.seatNames[i] || `Player ${i+1}`) : null; },
      canChat: ()=> mySeat()>=0
    });

    // ---------- helpers ----------
    const isBotId = id=> SG.bots.isBotId(id);
    const isBotSeat = i=> !!state && !!state.seats && isBotId(state.seats[i]);
    function mySeat(){ return (mode==='online' && state && state.seats) ? state.seats.indexOf(deviceId) : -1; }
    function playing(){ return !!state && state.stage==='play'; }
    function over(){ return playing() && !!R.winner(state); }
    function turnSeat(){ return playing() ? R.turn(state) : -1; }
    function canAct(){
      const t = turnSeat();
      if(t<0 || isBotSeat(t)) return false;
      if(mode!=='online') return true;
      return state.seats[t]===deviceId;
    }
    function iAmBotHost(){
      if(mode==='local') return true;
      if(mode!=='online' || !state || !state.seats) return false;
      return state.seats.find(id=> id && !isBotId(id))===deviceId;
    }
    function colorOf(i){ return (state && state.seatColors && state.seatColors[i]) || colorizer.defaults[i]; }
    function otherColors(i){ return ((state && state.seatColors) || []).filter((c,j)=> c && j!==i); }

    // ---------- commit ----------
    function commit(){ if(mode==='online' && roomRef) SG.writeState(roomRef, state, NEVER_COMMIT); render(); }
    function commitSeats(){ if(mode==='online' && roomRef) SG.writeState(roomRef, state, ['chat','rematchVotes','reaction']); render(); }
    function commitReset(){ if(mode==='online' && roomRef) SG.writeState(roomRef, state, ['rematchVotes','reaction']); render(); }
    async function mutate(keys, fn){
      if(mode!=='online' || !roomRef){ const r = fn(state); render(); return r; }
      return SG.mutateRoom(roomRef, keys, fn);
    }

    // ---------- moves ----------
    function resetDeadline(){ state.turnDeadline = state.turnTimerSeconds>0 ? Date.now()+state.turnTimerSeconds*1000 : null; }
    function act(move){
      if(!playing()) return 'No game.';
      const seat = R.turn(state), err = SG.rules.play(R, state, move, seat);
      if(err){ if(SG.sfx) SG.sfx.error(); return err; }
      state.moveSeq = (state.moveSeq||0) + 1;
      if(R.winner(state)) state.turnDeadline = null; else resetDeadline();
      overlayHidden = false;
      try{ if(cfg.sound) cfg.sound(state, move, seat); }catch(e){}
      commit();
    }
    const ui = {
      act,
      get state(){ return state; }, get mode(){ return mode; },
      get myTurn(){ return canAct(); }, get turn(){ return turnSeat(); }, get mySeat(){ return mySeat(); },
      get over(){ return over(); }, get colors(){ return COLORS; },
      isBot: isBotSeat, name: i=> (state && state.players[i] && state.players[i].name) || `Player ${i+1}`,
      // the seat this screen "plays from" (for which way to face the board): mine online, the human locally
      get viewSeat(){ if(mode==='online') return Math.max(0, mySeat()); if(state && state.botLevel) return state.seats.findIndex(x=>!isBotId(x)); return -1; },
      render: ()=> render()
    };

    // ---------- local games ----------
    function startLocal(){
      mode = 'local';
      state = freshState();
      state.stage = 'play';
      state.opts = Object.assign({}, localOpts);
      state.turnTimerSeconds = localTimer;
      state.seatColors = SG.getLocalColors(colorizer.defaults, N).slice();
      if(localBot){
        state.botLevel = localBot;
        for(let i=0;i<N;i++) state.seats[i] = i===localHumanSeat ? 'local'+i : 'bot'+i;
      }
      Object.assign(state, R.setup(N, state.opts));
      state.players = [];
      for(let i=0;i<N;i++) state.players.push({name: isBotSeat(i) ? SG.bots.name(i) : (localBot ? 'You' : `Player ${i+1}`), color: colorOf(i)});
      resetDeadline();
      overlayHidden = false;
      commit();
    }

    // ---------- online ----------
    async function createRoom(){
      if(!fbDb) return;
      deviceId = await SG.signIn();
      SG.sweepOldRooms(ROOMS);
      roomCode = SG.genRoomCode();
      roomRef = fbDb.collection(ROOMS).doc(roomCode);
      mode = 'online';
      state = freshState(); state.stage = 'lobby'; state.expireAt = SG.expireTs(); state.owner = deviceId;
      roomRef.set(state).then(()=>{ subscribe(); setUrl(); }).catch(err=>{ console.error(err); alert('Could not create the room. Check your connection.'); });
    }
    async function joinRoom(code){
      if(!fbDb || !code) return;
      deviceId = await SG.signIn();
      roomCode = code.trim().toUpperCase();
      roomRef = fbDb.collection(ROOMS).doc(roomCode);
      mode = 'online';
      roomRef.get().then(snap=>{
        if(!snap.exists){ alert('No room with that code. Check it and try again.'); roomRef = null; roomCode = null; mode = 'online'; state = null; render(); return; }
        setUrl(); subscribe();
      }).catch(err=>{ console.error(err); alert('Could not reach that room.'); });
    }
    function setUrl(){ const u = new URL(location.href); u.searchParams.set('room', roomCode); history.replaceState(null, '', u.toString()); }
    let unsub = null;
    function subscribe(){
      if(unsub) unsub();
      unsub = roomRef.onSnapshot(snap=>{
        if(!snap.exists) return;
        state = snap.data();
        if(!state.chat) state.chat = [];
        if(!state.log) state.log = [];
        render();
      }, err=> console.error('room subscription error', err));
    }
    async function claimSeat(i){
      const res = await mutate(['seats','seatNames','seatColors'], s=>{
        if(s.seats[i]) return 'That seat was just taken.';
        if(s.seats.indexOf(deviceId)!==-1) return "You're already seated here. Use another browser or device for the other player.";
        s.seats[i] = deviceId; s.seatNames[i] = `Player ${i+1}`;
        SG.assignSeatColor(s, i, colorizer.defaults);
      });
      if(res && res!==true) alert(res);
    }
    function renameSeat(i){
      if(!state || state.seats[i]!==deviceId) return;
      const nm = prompt('Your name?', state.seatNames[i]||''); if(nm===null) return;
      const clean = nm.trim().slice(0,20); if(!clean) return;
      mutate(['seatNames'], s=>{ if(s.seats[i]!==deviceId) return true; s.seatNames[i] = clean; });
    }
    function startOnline(){
      for(let i=0;i<N;i++){
        if(state.seats[i]) continue;
        if(!state.botLevel) return;
        state.seats[i] = 'bot'+i; state.seatNames[i] = SG.bots.name(i);
        SG.assignSeatColor(state, i, colorizer.defaults);
      }
      SG.assignSides(state, N);
      Object.assign(state, R.setup(N, state.opts || defaultOpts()));
      state.players = [];
      for(let i=0;i<N;i++) state.players.push({name: state.seatNames[i] || `Player ${i+1}`, color: colorOf(i)});
      state.stage = 'play'; state.moveSeq = 0; resetDeadline();
      commitSeats();
    }

    // ---------- computer player ----------
    let botBusy = false;
    function botPlay(){
      if(!playing() || over()) return;
      const seat = R.turn(state);
      const level = state.botLevel || 'normal';
      let plan;
      try{ plan = cfg.bot(state, level); }catch(e){ console.error('bot failed', e); plan = null; }
      const list = Array.isArray(plan) ? plan.slice() : [plan];
      const step = ()=>{
        if(!playing() || over() || R.turn(state)!==seat){ botBusy = false; return; }
        const m = list.shift();
        if(!m || act(m)){ const r = SG.rules.randomMove(R, state, seat); if(r) act(r); }
        if(list.length && playing() && !over() && R.turn(state)===seat) setTimeout(step, cfg.botStepMs || 520);
        else botBusy = false;
      };
      botBusy = true; step();
    }
    const botDrive = SG.bots.driver({
      active: ()=> playing() && !over() && isBotSeat(R.turn(state)) && iAmBotHost() && !botBusy,
      key: ()=> (state.moveSeq||0)+'|'+R.turn(state),
      play: botPlay, min: cfg.botMinMs || 700, spread: 600
    });

    // ---------- turn timer ----------
    const ticker = SG.createTicker(()=>{
      if(!playing() || !state.turnDeadline) return;
      if(!over() && Date.now()>=state.turnDeadline && canAct()){
        const seat = R.turn(state), m = SG.rules.randomMove(R, state, seat);
        if(m){ state.log.push({text:`${ui.name(seat)} ran out of time — a random move was made.`, win:false}); act(m); return; }
      }
      SG.renderTurnTimer($('turnTimer'), state.turnDeadline, !over());
    });

    // ---------- render ----------
    const cards = ['homeCard','onlineSetupCard','lobbyCard','turnCard','playersCard','logCard'];
    function show(list){ cards.forEach(id=> $(id).classList.toggle('hidden', list.indexOf(id)<0)); }
    function rematchCtx(){
      return {online: mode==='online' && !!roomRef, roomRef, btn: $('overlayBtn'),
        ids: ((state && state.seats) || []).filter(id=> id && !isBotId(id)), round: state ? (state.gamesPlayed||0) : 0, votes: state && state.rematchVotes};
    }
    function liveCheck(){
      const me = mySeat(), w = over() ? R.winner(state) : null;
      SG.live({online: mode==='online' && !!roomRef, roomRef, reaction: state && state.reaction, active: playing(),
        rematch: rematchCtx(),
        result: {game: cfg.id, over: me>=0 && !!w, won: w ? w.seats.indexOf(me)!==-1 : null, key: roomCode+':'+(state ? (state.gamesPlayed||0) : 0)},
        spectator: mode==='online' && playing() && me<0,
        myTurn: mode==='online' && playing() && !over() && canAct()});
      const won = w && w.seats.length ? w.seats[0] : null;
      const mine = mode!=='online' || me<0 || me===won;
      const humanLost = mode==='local' && state && state.botLevel && won!==null && isBotSeat(won);
      SG.celebrateOnce(won!==null && mine && !humanLost, {colors: won!==null ? [colorOf(won)] : []});
    }
    function render(){
      colorizer.apply(state ? state.seatColors : null);
      liveCheck();
      chat.render();
      if(!mode || mode==='pending-local'){
        if(mode!=='pending-local') paintHome();
        show(['homeCard']); hideOverlay(); ticker.stop(); draw(); return;
      }
      if(mode==='online' && !state){
        show(['onlineSetupCard']); paintOnlineSetup(); hideOverlay(); ticker.stop(); draw(); return;
      }
      if(state.stage==='lobby'){
        show(['lobbyCard']); paintLobby(); hideOverlay(); ticker.stop(); draw(); return;
      }
      show(['turnCard','playersCard','logCard']);
      draw(); paintTurn(); paintPlayers(); paintLog();
      if(state.turnDeadline && !over()) ticker.start(); else { ticker.stop(); SG.renderTurnTimer($('turnTimer'), null, false); }
      botDrive.tick();
      if(over() && !overlayHidden){
        const res = cfg.result ? cfg.result(state, ui) : null, w = R.winner(state);
        const wi = w.seats.length ? w.seats[0] : -1;
        $('overlayTitle').textContent = res ? res.title : (wi>=0 ? `${ui.name(wi)} wins` : 'Draw');
        $('overlayTitle').style.color = wi>=0 ? colorOf(wi) : '';
        $('overlayText').textContent = res ? res.text : w.text;
        ov.classList.remove('hidden');
      } else hideOverlay();
    }
    function hideOverlay(){ ov.classList.add('hidden'); }
    function draw(){ try{ cfg.draw(playing() ? state : null, ui); }catch(e){ console.error('draw failed', e); } }

    function optPicker(el, opts, onPick){
      el.innerHTML = '';
      (cfg.options||[]).forEach(op=>{
        const box = document.createElement('div'); box.className = 'tb-opt';
        box.innerHTML = `<p>${op.label}</p><div class="row"></div>`;
        op.choices.forEach(([v, label])=>{
          const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
          if(opts[op.key]!==v) b.className = 'secondary';
          b.addEventListener('click', ()=> onPick(op.key, v));
          box.querySelector('.row').appendChild(b);
        });
        el.appendChild(box);
      });
    }
    function paintHome(){
      const h = $('homeCard');
      h.innerHTML = `<h2>How do you want to play?</h2><div class="home-btns">
        <button id="localBtn">Play on this device</button><button class="secondary" id="onlineBtn">Play online with friends</button></div>`;
      $('localBtn').onclick = ()=>{ mode = 'pending-local'; paintLocalSetup(); render(); };
      $('onlineBtn').onclick = goOnline;
    }
    function paintLocalSetup(){
      const h = $('homeCard');
      h.innerHTML = `<h2>New game</h2><div id="lsOpts"></div><div id="lsBots"></div><div id="lsSide" class="tb-opt"></div>
        <div id="lsTimer" style="margin-top:12px;"></div><div id="lsColors"></div>
        <div style="margin-top:14px; display:flex; gap:10px; justify-content:center;">
          <button class="secondary" id="lsBack">Back</button><button id="lsStart">Start game</button></div>`;
      const paint = ()=>{
        optPicker($('lsOpts'), localOpts, (k,v)=>{ localOpts[k] = v; paint(); });
        SG.bots.picker($('lsBots'), localBot, lvl=>{ localBot = lvl; paint(); }, 'Opponent');
        const side = $('lsSide');
        if(localBot){
          side.innerHTML = `<p>You play</p><div class="row">${[0,1].map(i=>`<button type="button" data-side="${i}" class="${localHumanSeat===i?'':'secondary'}">${i===0?'First':'Second'}${SIDES[i]?' · '+SIDES[i]:''}</button>`).join('')}</div>`;
          side.querySelectorAll('button').forEach(b=> b.onclick = ()=>{ localHumanSeat = +b.dataset.side; paint(); });
        } else side.innerHTML = '';
        SG.renderTimerPicker($('lsTimer'), secs=>{ localTimer = secs; paint(); }, localTimer, 'Turn timer (per move):');
      };
      paint();
      SG.renderLocalColors($('lsColors'), colorizer.defaults, N);
      $('lsBack').onclick = ()=>{ mode = null; render(); };
      $('lsStart').onclick = startLocal;
    }
    function goOnline(){ mode = 'online'; state = null; render(); }
    function paintOnlineSetup(){
      $('configuredControls').classList.toggle('hidden', !FIREBASE_CONFIGURED);
      $('notConfiguredNote').classList.toggle('hidden', !!FIREBASE_CONFIGURED);
    }
    function paintLobby(){
      $('lobbyCode').textContent = roomCode;
      const member = mySeat()>=0 || state.owner===deviceId;
      const lo = $('lobbyOpts');
      optPicker(lo, state.opts || defaultOpts(), (k,v)=>{ if(!member) return; state.opts = Object.assign({}, state.opts, {[k]:v}); commit(); });
      SG.renderTimerPicker($('lobbyTimerPick'), secs=>{ if(!member) return; state.turnTimerSeconds = secs; commit(); }, state.turnTimerSeconds||0, 'Turn timer (per move):');
      SG.bots.picker($('lobbyBots'), state.botLevel || null, lvl=>{ if(!member) return; state.botLevel = lvl; commit(); }, 'Empty seat');
      const seatsEl = $('lobbySeats'); seatsEl.innerHTML = '';
      for(let i=0;i<N;i++){
        const row = document.createElement('div'); row.className = 'seat-row';
        const chip = document.createElement('div'); chip.className = 'chip';
        SG.colorChip(chip, {mine: state.seats[i]===deviceId, current: colorOf(i), used: otherColors(i), onPick: hex=> SG.setSeatColor(roomRef, i, hex, N)});
        row.appendChild(chip);
        const nm = document.createElement('div');
        if(state.seats[i]){
          nm.textContent = state.seatNames[i]; row.appendChild(nm);
          if(isBotId(state.seats[i])){ const t = document.createElement('div'); t.className = 'you'; t.textContent = 'computer'; row.appendChild(t); }
          if(state.seats[i]===deviceId){
            const rn = document.createElement('button'); rn.className = 'secondary'; rn.textContent = '✎'; rn.title = 'Change your name';
            rn.style.cssText = 'padding:4px 8px; margin-left:8px;'; rn.onclick = ()=> renameSeat(i); row.appendChild(rn);
            const you = document.createElement('div'); you.className = 'you'; you.textContent = 'you'; row.appendChild(you);
          }
        } else {
          nm.textContent = state.botLevel ? `Seat ${i+1} — open (computer plays it if nobody joins)` : `Seat ${i+1} — open`; row.appendChild(nm);
          const b = document.createElement('button'); b.className = 'secondary'; b.style.marginLeft = 'auto'; b.textContent = 'Join';
          b.onclick = ()=> claimSeat(i); row.appendChild(b);
        }
        seatsEl.appendChild(row);
      }
      const seated = state.seats.slice(0,N);
      const ready = seated.every(Boolean) || (!!state.botLevel && seated.some(x=> x && !isBotId(x)));
      const startBtn = $('startOnlineBtn');
      startBtn.classList.toggle('hidden', !(ready && mySeat()>=0));
      if(!ready || mySeat()<0) return;
      const p = document.createElement('p'); p.style.cssText = 'font-size:12px;color:var(--paper-dim);margin:10px 0 0;';
      p.textContent = 'Sides are drawn at random for the first game, then swap every rematch.'; seatsEl.appendChild(p);
    }
    function paintTurn(){
      const t = turnSeat(), ch = $('turnChip');
      if(over()){
        const w = R.winner(state), wi = w.seats.length ? w.seats[0] : -1;
        $('phaseLabel').textContent = 'Game over';
        ch.style.background = wi>=0 ? colorOf(wi) : 'transparent';
        $('turnName').textContent = wi>=0 ? `${ui.name(wi)} wins` : 'Draw';
        $('turnInstruction').textContent = w.text;
      } else {
        $('phaseLabel').textContent = canAct() ? 'Your move' : 'Current turn';
        ch.style.background = colorOf(t);
        $('turnName').textContent = ui.name(t);
        $('turnInstruction').textContent = canAct() ? (cfg.instruction ? cfg.instruction(state, ui) : 'Your move.')
          : (isBotSeat(t) ? `${ui.name(t)} is thinking…` : `Waiting for ${ui.name(t)}.`);
      }
      const box = $('turnActions'); box.innerHTML = '';
      const acts = (!over() && canAct() && cfg.actions) ? cfg.actions(state, ui) : [];
      acts.forEach(a=>{ const b = document.createElement('button'); b.textContent = a.label; if(a.secondary) b.className = 'secondary'; b.onclick = ()=> a.move ? act(a.move) : a.run(); box.appendChild(b); });
      if(over()){
        const b = document.createElement('button'); b.textContent = 'Play again'; b.onclick = rematch; box.appendChild(b);
        if(mode==='online' && rematchCtx().ids.length>1) b.title = 'Everyone seated has to tap Play again';
      }
    }
    function paintPlayers(){
      const list = $('playersList'); list.innerHTML = '';
      const t = turnSeat();
      for(let i=0;i<N;i++){
        const row = document.createElement('div'); row.className = 'player-row' + (i===t && !over() ? ' active' : '');
        const chip = document.createElement('div'); chip.className = 'chip'; chip.style.cssText = `background:${colorOf(i)};width:12px;height:12px;`;
        const nm = document.createElement('div'); nm.className = 'name'; nm.textContent = ui.name(i);
        const st = document.createElement('div'); st.className = 'status';
        st.textContent = cfg.status ? cfg.status(state, i, ui) : (SIDES[i] || '');
        row.appendChild(chip); row.appendChild(nm); row.appendChild(st); list.appendChild(row);
      }
    }
    function paintLog(){
      const el = $('log'); el.innerHTML = '';
      (state.log||[]).slice(-30).forEach(e=>{ const d = document.createElement('div'); if(e.win) d.className = 'win'; d.textContent = e.text; el.appendChild(d); });
      el.scrollTop = el.scrollHeight;
    }

    // ---------- rematch / new game ----------
    function rematch(){
      if(!SG.rematchGate(rematchCtx())) return;
      if(mode==='online' && roomRef){
        const keep = state, fresh = freshState();
        fresh.stage = 'lobby';
        ['seats','seatNames','seatColors','gamesPlayed','turnTimerSeconds','botLevel','opts','owner'].forEach(k=>{ if(keep[k]!==undefined) fresh[k] = keep[k]; });
        state = fresh;
        startOnline();               // straight into the next game, sides rotated
      } else {
        if(localBot) localHumanSeat = 1 - localHumanSeat;     // take turns going first against the computer
        startLocal();
      }
    }
    $('overlayBtn').onclick = rematch;
    $('overlayView').onclick = ()=>{ overlayHidden = true; hideOverlay(); };
    $('backHomeBtn').onclick = ()=>{ mode = null; state = null; roomRef = null; roomCode = null; clearUrl(); render(); };
    $('createRoomBtn').onclick = createRoom;
    $('joinRoomBtn').onclick = ()=> joinRoom($('joinCodeInput').value);
    $('copyLinkBtn').onclick = e=> SG.copyInviteLink(e.currentTarget);
    $('startOnlineBtn').onclick = startOnline;
    function clearUrl(){ const u = new URL(location.href); u.searchParams.delete('room'); history.replaceState(null, '', u.toString()); }
    const ng = document.getElementById('newGameBtn');
    if(ng) ng.onclick = ()=>{
      if(mode==='online' && roomRef){
        if(mySeat()<0 && state && state.owner!==deviceId) return;
        if(!confirm('Reset this room for everyone and go back to the lobby?')) return;
        const keep = state, fresh = freshState(); fresh.stage = 'lobby';
        ['seats','seatNames','seatColors','gamesPlayed','turnTimerSeconds','botLevel','opts','owner'].forEach(k=>{ if(keep[k]!==undefined) fresh[k] = keep[k]; });
        state = fresh; commitReset();
      } else { if(unsub){ unsub(); unsub = null; } mode = null; state = null; roomRef = null; roomCode = null; clearUrl(); render(); }
    };
    window.addEventListener('resize', ()=> draw());

    // ---------- start ----------
    if(/[?&]debug/.test(location.search)) window.__table = ui;
    render();
    const urlRoom = new URLSearchParams(location.search).get('room');
    if(urlRoom && FIREBASE_CONFIGURED && fbDb){ $('joinCodeInput').value = urlRoom; joinRoom(urlRoom); }
    return ui;
  };

  // A tiny synth for game sounds. Respects the shared mute button.
  let actx = null;
  SG.tone = function(freq, dur, type, vol, delay, slideTo){
    if(SG.sfx && SG.sfx.muted) return;
    try{
      if(!actx) actx = new (window.AudioContext||window.webkitAudioContext)();
      if(actx.state==='suspended') actx.resume();
      const t = actx.currentTime + (delay||0), o = actx.createOscillator(), g = actx.createGain();
      o.type = type||'sine'; o.frequency.setValueAtTime(freq, t);
      if(slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t+dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol||0.08, t+0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
      o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t+dur+0.02);
    }catch(e){}
  };
  SG.noise = function(dur, vol, delay, hp){
    if(SG.sfx && SG.sfx.muted) return;
    try{
      if(!actx) actx = new (window.AudioContext||window.webkitAudioContext)();
      const len = Math.floor(actx.sampleRate*dur), buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0);
      for(let i=0;i<len;i++) d[i] = (Math.random()*2-1) * Math.pow(1-i/len, 2);
      const src = actx.createBufferSource(), g = actx.createGain(), f = actx.createBiquadFilter();
      f.type = 'highpass'; f.frequency.value = hp||800;
      src.buffer = buf; g.gain.value = vol||0.05;
      src.connect(f); f.connect(g); g.connect(actx.destination); src.start(actx.currentTime + (delay||0));
    }catch(e){}
  };
})();
