/* ==========================================================================
   sg-table-multi.js — the "table" (2–4 players, used by Brink and Supernova) around any game written in the standard game shape.
   Home screen, same-device setup, online rooms (create / join / lobby / seats / colours),
   turn timer, computer players, rematch votes, chat, reactions, stats, the win overlay
   and a How-to-play sheet. A game page only brings its rules, its board and its computer player.

   Usage (see games/brink/index.html):
     const T = SG.table({
       rules: Brink,            // the standard-shape rules object
       id: 'brink',             // stats key
       rooms: 'brinkRooms',     // Firestore collection (also listed in firestore.rules)
       colors: ['#..',...],     // default colour for each seat
       counts: [2,3,4],         // player counts offered
       bot(g, seat, level),     // -> a legal move for a computer seat
       busy(),                  // optional: true while the board is still animating (computer waits)
       timeoutMove(g, seat),    // optional: move to make when a turn timer runs out (default: random)
       instruction(T),          // -> text under "Current turn"
       status(g, i),            // -> short text in the players list ("4 pieces", "out")
       actions(T, el),          // optional: fill the turn card's button row (e.g. "End turn")
       onRender(T),             // called after every change: draw the board from T.g
       howTo: '<html>'          // rules sheet
     });
   The page reads T.g (the rules' state, or null), T.canAct(), T.colors(), T.names(), T.mySeat(),
   and sends moves with T.play(move). The room document looks like
     {phase:'lobby'|'play'|'over', numPlayers, seats[], seatNames[], seatColors[], botLevel,
      turnTimerSeconds, deadline, g, gamesPlayed, owner, chat, rematchVotes, reaction, expireAt}
   ========================================================================== */
(function(){
  const SG = window.SG;
  const esc = s=> SG.escapeHtml(s);

  SG.table = function(cfg){
    const R = SG.rules.check(cfg.rules);
    const MAXP = R.maxPlayers, COUNTS = cfg.counts || [R.minPlayers];
    const PLAYER_COLORS = cfg.colors.slice();
    const colorizer = SG.colorizer(PLAYER_COLORS);
    const DEFAULT_NAMES = []; for(let i=0;i<MAXP;i++) DEFAULT_NAMES.push('Player '+(i+1));
    const $ = id=> document.getElementById(id);

    let mode = null;          // null | 'setup' | 'local' | 'online'
    let state = null;         // the room (local games keep the same shape)
    let roomRef = null, roomCode = null, unsub = null;
    let deviceId = SG.getDeviceId();
    let localCount = COUNTS[0], localTimer = 0, localBot = 'normal';
    let pending = null;       // moveNo of a move we made that the room hasn't confirmed yet
    const fbDb = SG.initFirestore();

    // ---------- panel markup ----------
    const panel = $('sgPanel');
    panel.innerHTML = `
      <div class="card menu-card" id="tbHome">
        <h2>How do you want to play?</h2>
        <div class="home-btns">
          <button id="tbLocalBtn">Play on this device</button>
          <button class="secondary" id="tbOnlineBtn">Play online with friends</button>
        </div>
        <button class="secondary tb-rules-btn" data-rules>📖 How to play</button>
      </div>

      <div class="card hidden" id="tbSetup">
        <h2>New game</h2>
        <p class="tb-label">Players</p>
        <div class="count-btns" id="tbCount"></div>
        <div id="tbBots"></div>
        <div id="tbTimer" class="row-gap"></div>
        <div id="tbColors"></div>
        <div class="tb-row">
          <button class="secondary" id="tbSetupBack">Back</button>
          <button id="tbStartLocal">Start game</button>
        </div>
      </div>

      <div class="card hidden" id="tbOnline">
        <h2>Play online</h2>
        <p id="tbNotConfigured" class="tb-note hidden">Online play isn't set up in this copy yet — see FIREBASE_SETUP.md. Same-device games and the computer still work.</p>
        <div id="tbConfigured" class="hidden">
          <div class="row-gap"><button id="tbCreate">Create a room</button></div>
          <div class="row-gap"><div class="inline-row">
            <input type="text" id="tbJoinCode" placeholder="Room code" maxlength="6" autocapitalize="characters">
            <button class="secondary" id="tbJoin">Join</button>
          </div></div>
        </div>
        <button class="secondary" id="tbOnlineBack" style="margin-top:14px;">Back</button>
      </div>

      <div class="card hidden" id="tbLobby">
        <h2>Room lobby</h2>
        <div class="room-code" id="tbCode"></div>
        <div class="inline-row" style="margin-bottom:12px;"><button class="secondary" id="tbCopy" style="flex:1;">Copy invite link</button></div>
        <p class="tb-label">Players</p>
        <div class="count-btns" id="tbLobbyCount"></div>
        <div id="tbLobbyTimer" class="row-gap"></div>
        <div id="tbLobbyBots" class="row-gap"></div>
        <div id="tbSeats" class="row-gap"></div>
        <p class="tb-note" id="tbLobbyNote"></p>
        <button id="tbStartOnline" class="hidden" style="margin-top:6px; width:100%;">Start game</button>
      </div>

      <div class="card hidden tb-turn" id="tbTurn">
        <h2 id="tbTurnLabel">Current turn</h2>
        <div class="turn-row">
          <div class="chip" id="tbTurnChip"></div>
          <div class="turn-name" id="tbTurnName"></div>
          <div class="turn-timer hidden" id="turnTimer">0s</div>
        </div>
        <p class="turn-instruction" id="tbInstr"></p>
        <div class="tb-actions" id="tbActions"></div>
      </div>

      <div class="card hidden" id="tbPlayers">
        <h2>Players</h2>
        <div class="players-list" id="tbPlayerList"></div>
      </div>

      <div class="card hidden" id="tbLog">
        <h2>What happened</h2>
        <div class="log" id="tbLogList"></div>
      </div>

      <div class="card tb-rules-card">
        <details id="tbRulesInline"><summary>How to play</summary><div class="tb-rules">${cfg.howTo}</div></details>
      </div>`;

    const extra = document.createElement('div');
    extra.innerHTML = `
      <div class="overlay hidden" id="tbOver">
        <div class="overlay-card">
          <h2 id="tbOverTitle"></h2>
          <p id="tbOverText"></p>
          <div class="tb-row" style="justify-content:center;">
            <button class="secondary" id="tbOverMenu">Menu</button>
            <button id="tbOverAgain">Play again</button>
          </div>
          <button class="secondary tb-peek" id="tbOverPeek">See the board</button>
        </div>
      </div>
      <div class="overlay hidden" id="tbRules">
        <div class="overlay-card tb-rules-sheet">
          <h2>How to play</h2>
          <div class="tb-rules">${cfg.howTo}</div>
          <button id="tbRulesClose" style="margin-top:16px;">Got it</button>
        </div>
      </div>`;
    while(extra.firstChild) document.body.appendChild(extra.firstChild);

    // ---------- helpers ----------
    const isBotId = id=> SG.bots.isBotId(id);
    const g = ()=> state && state.g;
    function mySeat(){
      if(!state || !state.seats) return -1;
      if(mode==='online') return state.seats.indexOf(deviceId);
      return -1;
    }
    function turnSeat(){ return (state && state.phase==='play' && state.g) ? R.turn(state.g) : -1; }
    function isBotSeat(i){ return !!state && !!state.seats && isBotId(state.seats[i]); }
    function iAmBotHost(){
      if(mode==='local') return true;
      if(mode!=='online' || !state || !state.seats) return false;
      return state.seats.slice(0, state.numPlayers).find(id=> id && !isBotId(id)) === deviceId;
    }
    function canAct(){
      const t = turnSeat();
      if(t<0 || isBotSeat(t)) return false;
      if(mode==='local') return true;
      return mode==='online' && state.seats[t]===deviceId;
    }
    function names(){ const n = state ? state.numPlayers : 0, out = []; for(let i=0;i<n;i++) out.push((state.seatNames && state.seatNames[i]) || DEFAULT_NAMES[i]); return out; }
    function colors(){ colorizer.apply(state ? state.seatColors : null); return PLAYER_COLORS.slice(0, state ? state.numPlayers : MAXP); }
    function otherColors(i){ return ((state && state.seatColors) || []).filter((c,j)=> c && j!==i); }
    function emptyArr(v){ const a = []; for(let i=0;i<MAXP;i++) a.push(v); return a; }

    function freshRoom(n){
      return {phase:'lobby', numPlayers:n||COUNTS[0], seats:emptyArr(null), seatNames:emptyArr(''), seatColors:emptyArr(null),
              botLevel:null, turnTimerSeconds:0, deadline:null, g:null, gamesPlayed:0, chat:[]};
    }

    // ---------- writing ----------
    const NEVER = ['chat','seats','seatNames','seatColors','gamesPlayed','owner','reaction','rematchVotes'];
    function commit(){
      if(mode==='online' && roomRef) SG.writeState(roomRef, state, NEVER);
      render();
    }
    function commitAll(keepChat){
      if(mode==='online' && roomRef) SG.writeState(roomRef, state, keepChat ? ['chat','owner','reaction'] : ['owner','reaction']);
      render();
    }
    async function mutate(keys, fn){
      if(mode!=='online' || !roomRef){ const r = fn(state); render(); return r; }
      return SG.mutateRoom(roomRef, keys, fn);
    }

    // ---------- moves ----------
    function afterMove(s){
      if(R.winner(s.g)){ s.phase = 'over'; s.deadline = null; }
      else s.deadline = s.turnTimerSeconds>0 ? Date.now() + s.turnTimerSeconds*1000 : null;
    }
    // every move goes through here; seat = who is moving (a bot's seat, or a timed-out player's)
    function doMove(move, seat){
      if(!state || state.phase!=='play' || !state.g) return 'No game running.';
      if(mode!=='online'){
        const err = SG.rules.play(R, state.g, move, seat);
        if(err) return err;
        afterMove(state); render(); return;
      }
      const before = state.g.moveNo || 0;
      const err = SG.rules.play(R, state.g, move, seat);        // show it straight away…
      if(err) return err;
      afterMove(state); pending = state.g.moveNo; render();
      SG.mutateRoom(roomRef, ['g','phase','deadline'], s=>{        // …and make it official
        if(!s.g || (s.g.moveNo||0)!==before || s.phase!=='play') return 'stale';
        const e = SG.rules.play(R, s.g, move, seat);
        if(e) return e;
        afterMove(s);
      }).then(res=>{
        if(res){ pending = null; botKey = null; roomRef.get().then(sn=>{ if(sn.exists){ state = sn.data(); fixRoom(); render(); } }); }
      });
    }
    function play(move){
      if(!canAct()) return 'Not your turn.';
      return doMove(move, turnSeat());
    }

    // ---------- computer players ----------
    let botKey = null, botTimer = null;
    function botTick(){
      const t = turnSeat();
      if(t<0 || !isBotSeat(t) || !iAmBotHost() || pending){ return; }
      const k = (state.g.moveNo||0)+'|'+t+'|'+(roomCode||'local');
      if(botKey===k) return;
      if(cfg.busy && cfg.busy()) return;
      botKey = k;
      clearTimeout(botTimer);
      botTimer = setTimeout(()=>{
        if(turnSeat()!==t || !state || ((state.g.moveNo||0)+'|'+t+'|'+(roomCode||'local'))!==k){ botKey = null; return; }
        const level = state.botLevel || 'normal';
        let m = null;
        try{ m = cfg.bot(state.g, t, level); }catch(e){ console.error('bot failed', e); }
        if(!m || doMove(m, t)){ const r = SG.rules.randomMove(R, state.g, t); if(r) doMove(r, t); }
      }, (cfg.botDelay||650) + Math.random()*500);
    }

    // ---------- turn timer ----------
    function timerTick(){
      if(!state || state.phase!=='play' || !state.deadline) return;
      SG.renderTurnTimer($('turnTimer'), state.deadline, true);
      const t = turnSeat(); if(t<0 || isBotSeat(t) || pending) return;
      const late = Date.now() - state.deadline;
      if(late<0) return;
      const mine = mode==='local' || state.seats[t]===deviceId;
      // the player's own device moves for them; if it's gone quiet, any seated player does it a bit later
      if(!mine && !(mode==='online' && mySeat()>=0 && late>6000)) return;
      if(timerKey===state.g.moveNo) return; timerKey = state.g.moveNo;
      const m = (cfg.timeoutMove && cfg.timeoutMove(state.g, t)) || SG.rules.randomMove(R, state.g, t);
      if(m){ if(cfg.onTimeout) cfg.onTimeout(T, t); doMove(m, t); }
    }
    let timerKey = null;
    setInterval(()=>{ try{ timerTick(); botTick(); }catch(e){ console.error(e); } }, 250);

    // ---------- local games ----------
    function startLocal(){
      mode = 'local'; roomRef = null; roomCode = null;
      const n = localCount, keep = state && state.gamesPlayed || 0;
      state = freshRoom(n);
      state.gamesPlayed = keep + 1;
      state.turnTimerSeconds = localTimer;
      state.botLevel = localBot;
      const cols = SG.getLocalColors(colorizer.defaults, MAXP);
      for(let i=0;i<n;i++){
        state.seatColors[i] = cols[i];
        if(localBot && i>0){ state.seats[i] = 'bot'+i; state.seatNames[i] = SG.bots.name(i-1); }
        else { state.seats[i] = 'local'+i; state.seatNames[i] = localBot ? 'You' : DEFAULT_NAMES[i]; }
      }
      // against the computer, take turns going first
      if(localBot && keep%2===1){
        ['seats','seatNames','seatColors'].forEach(k=>{ const a = state[k]; const first = a[0]; for(let i=0;i<n-1;i++) a[i] = a[i+1]; a[n-1] = first; });
      }
      beginGame(state);
      render();
    }
    function beginGame(s){
      s.g = R.setup(s.numPlayers, {});
      s.g.names = []; for(let i=0;i<s.numPlayers;i++) s.g.names.push(s.seatNames[i] || DEFAULT_NAMES[i]);
      s.phase = 'play';
      s.deadline = s.turnTimerSeconds>0 ? Date.now() + s.turnTimerSeconds*1000 : null;
      botKey = null; timerKey = null; pending = null;
    }

    // ---------- online games ----------
    function fixRoom(){
      if(!state) return;
      if(!state.chat) state.chat = [];
      ['seats','seatNames','seatColors'].forEach(k=>{ if(!Array.isArray(state[k])) state[k] = []; while(state[k].length<MAXP) state[k].push(k==='seatNames' ? '' : null); });
    }
    function setUrl(code){
      const url = new URL(location.href);
      if(code) url.searchParams.set('room', code); else url.searchParams.delete('room');
      history.replaceState(null, '', url.toString());
    }
    async function createRoom(){
      if(!fbDb) return;
      $('tbCreate').disabled = true;
      deviceId = await SG.signIn();
      SG.sweepOldRooms(cfg.rooms);
      roomCode = SG.genRoomCode();
      roomRef = fbDb.collection(cfg.rooms).doc(roomCode);
      mode = 'online';
      state = freshRoom(COUNTS[0]);
      state.expireAt = SG.expireTs();
      state.owner = deviceId;
      try{ await roomRef.set(state); }catch(e){ console.error(e); alert('Could not create the room. Check your connection (and that firestore.rules lists '+cfg.rooms+').'); mode = null; state = null; roomRef = null; render(); return; }
      finally{ $('tbCreate').disabled = false; }
      setUrl(roomCode); subscribe();
      claimSeat(0);
    }
    async function joinRoom(code){
      if(!fbDb || !code) return;
      deviceId = await SG.signIn();
      roomCode = code.trim().toUpperCase();
      roomRef = fbDb.collection(cfg.rooms).doc(roomCode);
      mode = 'online';
      let snap;
      try{ snap = await roomRef.get(); }catch(e){ snap = null; }
      if(!snap || !snap.exists){ alert('No room with that code. Check it and try again.'); roomRef = null; roomCode = null; mode = 'online'; state = null; setUrl(null); render(); return; }
      setUrl(roomCode); subscribe();
    }
    function subscribe(){
      if(unsub) unsub();
      unsub = roomRef.onSnapshot(snap=>{
        if(!snap.exists) return;
        const data = snap.data();
        // keep our own move on screen until the room has caught up with it
        if(pending && data.g && (data.g.moveNo||0) < pending && state && state.g){ data.g = state.g; data.phase = state.phase; data.deadline = state.deadline; }
        else pending = null;
        state = data; fixRoom(); render();
      }, err=> console.error('room subscription error', err));
    }
    async function claimSeat(idx){
      const res = await mutate(['seats','seatNames','seatColors'], s=>{
        if(!Array.isArray(s.seats)) s.seats = emptyArr(null);
        if(s.seats[idx]) return 'That seat was just taken.';
        if(s.seats.indexOf(deviceId)!==-1) return "You're already seated here. Use another browser or device for the next player.";
        while(s.seats.length<MAXP) s.seats.push(null);
        if(!Array.isArray(s.seatNames)) s.seatNames = emptyArr('');
        s.seats[idx] = deviceId;
        let nm = ''; try{ nm = localStorage.getItem('sg_name') || ''; }catch(e){}
        s.seatNames[idx] = nm || DEFAULT_NAMES[idx];
        SG.assignSeatColor(s, idx, colorizer.defaults);
      });
      if(typeof res==='string') alert(res);
    }
    function leaveSeat(idx){
      mutate(['seats','seatNames','seatColors'], s=>{ if(s.seats[idx]!==deviceId) return true; s.seats[idx] = null; s.seatNames[idx] = ''; s.seatColors[idx] = null; });
    }
    function renameSeat(idx){
      if(!state || state.seats[idx]!==deviceId) return;
      const nm = prompt('Your name?', state.seatNames[idx]||'');
      if(nm===null) return;
      const clean = nm.trim().slice(0,20); if(!clean) return;
      try{ localStorage.setItem('sg_name', clean); }catch(e){}
      mutate(['seatNames'], s=>{ if(s.seats[idx]!==deviceId) return true; s.seatNames[idx] = clean; });
    }
    function seatsReady(){
      const n = state.numPlayers, seats = state.seats.slice(0, n);
      const humans = seats.filter(x=> x && !isBotId(x)).length;
      return humans>0 && (seats.every(Boolean) || !!state.botLevel);
    }
    function startOnline(){
      if(!seatsReady()) return;
      const s = state, n = s.numPlayers;
      for(let i=0;i<n;i++){
        if(s.seats[i]) continue;
        s.seats[i] = 'bot'+i; s.seatNames[i] = SG.bots.name(i);
        SG.assignSeatColor(s, i, colorizer.defaults);
      }
      for(let i=n;i<MAXP;i++){ if(isBotId(s.seats[i])){ s.seats[i] = null; s.seatNames[i] = ''; s.seatColors[i] = null; } }
      SG.assignSides(s, n);
      beginGame(s);
      commitAll(true);
    }
    function backToLobby(){
      const keep = state, fresh = freshRoom(keep.numPlayers);
      ['seats','seatNames','seatColors','gamesPlayed','turnTimerSeconds','botLevel','numPlayers'].forEach(k=>{ fresh[k] = keep[k]; });
      // computer seats go back to being open seats
      for(let i=0;i<MAXP;i++) if(isBotId(fresh.seats[i])){ fresh.seats[i] = null; fresh.seatNames[i] = ''; fresh.seatColors[i] = null; }
      state = fresh; commitAll(true);
    }

    // ---------- rendering ----------
    const cards = ['tbHome','tbSetup','tbOnline','tbLobby','tbTurn','tbPlayers','tbLog'];
    function show(list){ cards.forEach(id=> $(id).classList.toggle('hidden', list.indexOf(id)===-1)); }
    function safe(fn, label){ try{ fn(); }catch(e){ console.error('render '+label+' failed', e); } }

    function renderSetup(){
      $('tbCount').innerHTML = COUNTS.map(n=> `<button class="${n===localCount?'':'secondary'}" data-n="${n}">${n}</button>`).join('');
      SG.bots.picker($('tbBots'), localBot, lvl=>{ localBot = lvl; renderSetup(); }, 'Opponents');
      SG.renderTimerPicker($('tbTimer'), secs=>{ localTimer = secs; renderSetup(); }, localTimer, 'Turn timer:');
      if(localBot) $('tbColors').innerHTML = '';
      else SG.renderLocalColors($('tbColors'), colorizer.defaults, localCount);
    }
    function renderLobby(){
      $('tbCode').textContent = roomCode;
      const me = mySeat(), seated = me>=0;
      $('tbLobbyCount').innerHTML = COUNTS.map(n=> `<button class="${n===state.numPlayers?'':'secondary'}" data-ln="${n}" ${seated?'':'disabled'}>${n}</button>`).join('');
      SG.renderTimerPicker($('tbLobbyTimer'), secs=>{ if(!seated) return; state.turnTimerSeconds = secs; commit(); }, state.turnTimerSeconds||0, 'Turn timer:');
      SG.bots.picker($('tbLobbyBots'), state.botLevel || null, lvl=>{ if(!seated) return; state.botLevel = lvl; commit(); }, 'Empty seats');
      const el = $('tbSeats'); el.innerHTML = '';
      for(let i=0;i<state.numPlayers;i++){
        const row = document.createElement('div'); row.className = 'seat-row';
        const chip = document.createElement('div'); chip.className = 'chip';
        SG.colorChip(chip, {mine: state.seats[i]===deviceId, current: PLAYER_COLORS[i], used: otherColors(i), onPick: hex=> SG.setSeatColor(roomRef, i, hex, MAXP)});
        row.appendChild(chip);
        const id = state.seats[i];
        if(id){
          const nm = document.createElement('div'); nm.className = 'tb-seatname'; nm.textContent = state.seatNames[i] || DEFAULT_NAMES[i]; row.appendChild(nm);
          if(id===deviceId){
            const b = document.createElement('button'); b.className = 'secondary tb-mini'; b.textContent = '✎'; b.title = 'Change your name'; b.onclick = ()=> renameSeat(i); row.appendChild(b);
            const l = document.createElement('button'); l.className = 'secondary tb-mini'; l.textContent = '↩'; l.title = 'Leave this seat'; l.onclick = ()=> leaveSeat(i); row.appendChild(l);
            const you = document.createElement('div'); you.className = 'you'; you.textContent = 'you'; row.appendChild(you);
          }
        } else {
          const lab = document.createElement('div'); lab.className = 'tb-seatname dim';
          lab.textContent = state.botLevel ? 'Open — the computer plays it' : 'Open seat'; row.appendChild(lab);
          if(!seated){ const b = document.createElement('button'); b.className = 'secondary'; b.style.marginLeft = 'auto'; b.textContent = 'Sit here'; b.onclick = ()=> claimSeat(i); row.appendChild(b); }
        }
        el.appendChild(row);
      }
      const ready = seatsReady();
      $('tbStartOnline').classList.toggle('hidden', !(ready && seated));
      $('tbLobbyNote').textContent = !seated ? 'Pick an open seat to join the game.' : ready ? 'Everyone is in. Anyone seated can start.' : 'Send the invite link to your friends, or let the computer fill the empty seats.';
    }
    function renderTurn(){
      const s = state, G = s.g, t = R.turn(G), cols = colors(), nm = names();
      const over = s.phase==='over';
      $('tbTurnLabel').textContent = over ? 'Game over' : (canAct() ? 'Your move' : 'Current turn');
      $('tbTurn').classList.toggle('mine', canAct());
      const who = over ? ((R.winner(G)||{seats:[]}).seats[0]) : t;
      $('tbTurnChip').style.background = who>=0 && who!==undefined ? cols[who] : 'transparent';
      $('tbTurnChip').style.color = who>=0 && who!==undefined ? cols[who] : 'transparent';
      $('tbTurnName').textContent = over ? (R.winner(G).seats.length===1 ? nm[R.winner(G).seats[0]]+' wins' : 'Draw') : nm[t];
      $('tbInstr').textContent = over ? R.winner(G).text : (cfg.instruction ? cfg.instruction(T) : '');
      const act = $('tbActions'); act.innerHTML = '';
      if(!over && cfg.actions) cfg.actions(T, act);
      if(over && peek) act.innerHTML = '<button data-peek-back>Show the result</button>';
      if(!s.deadline || over) $('turnTimer').classList.add('hidden'); else SG.renderTurnTimer($('turnTimer'), s.deadline, true);
    }
    function renderPlayers(){
      const G = state.g, t = R.turn(G), cols = colors(), nm = names(), list = $('tbPlayerList');
      list.innerHTML = '';
      for(let i=0;i<state.numPlayers;i++){
        const row = document.createElement('div'); row.className = 'player-row';
        const out = G.out && G.out[i];
        if(out) row.classList.add('out');
        if(i===t) row.classList.add('active');
        row.innerHTML = `<div class="chip" style="background:${cols[i]};color:${cols[i]};width:12px;height:12px"></div><div class="name">${esc(nm[i])}${mode==='online' && state.seats[i]===deviceId ? ' <span class="tb-you">you</span>':''}</div><div class="status">${esc(cfg.status ? cfg.status(G, i) : '')}</div>`;
        list.appendChild(row);
      }
    }
    function renderLog(){
      const el = $('tbLogList'); el.innerHTML = '';
      (state.g.log||[]).slice(-30).forEach(e=>{ const d = document.createElement('div'); if(e.win) d.className = 'win'; d.textContent = e.text; el.appendChild(d); });
    }
    let peek = false;
    function renderOver(){
      const ov = $('tbOver');
      if(!state || state.phase!=='over' || peek){ ov.classList.add('hidden'); return; }
      const w = R.winner(state.g), nm = names(), cols = colors();
      ov.classList.remove('hidden');
      const solo = w.seats.length===1, me = mySeat();
      $('tbOverTitle').textContent = !solo ? 'Draw!' : (mode==='online' && me===w.seats[0]) || (mode==='local' && state.botLevel && w.seats[0]===state.seats.indexOf('local0')) ? 'You win! 🏆' : nm[w.seats[0]]+' wins';
      $('tbOverTitle').style.cssText = solo ? `background:linear-gradient(100deg,#fff,${cols[w.seats[0]]});-webkit-background-clip:text;background-clip:text;` : '';
      $('tbOverText').textContent = w.text;
      $('tbOverMenu').textContent = mode==='online' ? 'Lobby' : 'Menu';
    }
    function rematchCtx(){
      return {online: mode==='online' && !!roomRef, roomRef, btn: $('tbOverAgain'),
        ids: ((state && state.seats) || []).slice(0, state ? state.numPlayers : 0).filter(id=> id && !isBotId(id)),
        round: state ? (state.gamesPlayed||0) : 0, votes: state && state.rematchVotes};
    }
    function resultCtx(){
      const me = mySeat(), over = !!state && state.phase==='over' && me>=0, w = over ? R.winner(state.g) : null;
      return {game: cfg.id, over, won: w ? (w.seats.length===1 ? w.seats[0]===me : null) : null, key: roomCode+':'+(state ? state.gamesPlayed||0 : 0)};
    }
    function live(){
      const online = mode==='online' && !!roomRef;
      SG.live({online, roomRef, reaction: state && state.reaction, active: !!state && state.phase==='play', rematch: rematchCtx(), result: resultCtx(),
        spectator: online && !!state && state.phase!=='lobby' && mySeat()<0, myTurn: online && canAct()});
      const w = state && state.phase==='over' ? R.winner(state.g) : null;
      const solo = w && w.seats.length===1 ? w.seats[0] : -1;
      const meWon = mode==='local' ? (!state.botLevel || solo===state.seats.indexOf('local0')) : (mySeat()<0 || mySeat()===solo);
      SG.celebrateOnce(solo>=0 && meWon, {colors: solo>=0 ? [colors()[solo]] : []});
    }

    function render(){
      colorizer.apply(state ? state.seatColors : null);
      safe(live, 'live');
      safe(chat.render, 'chat');
      if(mode===null){ show(['tbHome']); $('tbOver').classList.add('hidden'); }
      else if(mode==='setup'){ show(['tbSetup']); safe(renderSetup, 'setup'); }
      else if(mode==='online' && !state){
        show(['tbOnline']);
        $('tbConfigured').classList.toggle('hidden', !fbDb); $('tbNotConfigured').classList.toggle('hidden', !!fbDb);
      }
      else if(state.phase==='lobby'){ show(['tbLobby']); safe(renderLobby, 'lobby'); $('tbOver').classList.add('hidden'); }
      else {
        show(['tbTurn','tbPlayers','tbLog']);
        safe(renderTurn, 'turn'); safe(renderPlayers, 'players'); safe(renderLog, 'log');
      }
      safe(renderOver, 'over');
      if(state && state.phase!=='over') peek = false;
      document.body.classList.toggle('tb-playing', !!state && (state.phase==='play' || state.phase==='over'));
      if(cfg.onRender) safe(()=> cfg.onRender(T), 'board');
    }

    // ---------- chat ----------
    const chat = SG.createChat({
      getState: ()=> state, getRoomRef: ()=> roomRef, isOnline: ()=> mode==='online',
      get deviceId(){ return deviceId; },
      mySeatName: ()=>{ const i = mySeat(); return i>=0 ? (state.seatNames[i] || DEFAULT_NAMES[i]) : null; },
      canChat: ()=> mySeat()>=0
    });

    // ---------- events ----------
    function home(){
      if(unsub){ unsub(); unsub = null; }
      mode = null; state = null; roomRef = null; roomCode = null; pending = null; setUrl(null); render();
    }
    $('tbLocalBtn').onclick = ()=>{ mode = 'setup'; render(); };
    $('tbOnlineBtn').onclick = ()=>{ mode = 'online'; state = null; render(); };
    $('tbSetupBack').onclick = home;
    $('tbOnlineBack').onclick = home;
    $('tbStartLocal').onclick = startLocal;
    $('tbCount').addEventListener('click', e=>{ const b = e.target.closest('[data-n]'); if(b){ localCount = +b.dataset.n; renderSetup(); } });
    $('tbLobbyCount').addEventListener('click', e=>{
      const b = e.target.closest('[data-ln]'); if(!b || mySeat()<0) return;
      state.numPlayers = +b.dataset.ln; commit();
    });
    $('tbCreate').onclick = createRoom;
    $('tbJoin').onclick = ()=> joinRoom($('tbJoinCode').value);
    $('tbJoinCode').addEventListener('keydown', e=>{ if(e.key==='Enter') joinRoom($('tbJoinCode').value); });
    $('tbCopy').onclick = e=> SG.copyInviteLink(e.currentTarget);
    $('tbStartOnline').onclick = startOnline;
    $('tbOverAgain').onclick = ()=>{
      if(mode==='online'){
        if(!SG.rematchGate(rematchCtx())) return;
        startOnline();
      } else startLocal();
    };
    $('tbOverMenu').onclick = ()=>{ if(mode==='online'){ if(mySeat()>=0) backToLobby(); } else home(); };
    $('tbOverPeek').onclick = ()=>{ peek = true; render(); };
    document.addEventListener('click', e=>{
      if(e.target.closest('[data-rules]')){ $('tbRules').classList.remove('hidden'); }
      if(e.target.closest('[data-peek-back]')){ peek = false; render(); }
    });
    $('tbRulesClose').onclick = ()=> $('tbRules').classList.add('hidden');
    $('tbRules').addEventListener('click', e=>{ if(e.target.id==='tbRules') $('tbRules').classList.add('hidden'); });

    // header: "How to play" + "New game"
    const hdr = document.querySelector('header .tb-head-btns');
    if(hdr){
      hdr.innerHTML = '<button class="secondary" data-rules>📖 Rules</button><button class="secondary" id="tbNewGame">New game</button>';
      $('tbNewGame').onclick = ()=>{
        if(mode==='online' && roomRef && state && state.phase!=='lobby'){
          if(mySeat()<0) return;
          if(!confirm('End this game for everyone and go back to the lobby?')) return;
          backToLobby();
        } else home();
      };
    }

    // ---------- the object the page talks to ----------
    const T = {
      get g(){ return g(); }, get state(){ return state; }, get mode(){ return mode; },
      get phase(){ return state ? state.phase : null; },
      canAct, mySeat, names, colors, turnSeat, isBotSeat, play, render,
      flash: msg=> chat.flash(msg),
      get peeking(){ return peek; },
      unpeek(){ peek = false; render(); },
      localHuman(){ return mode==='local' && state && state.botLevel ? state.seats.indexOf('local0') : -1; }
    };
    if(/[?&]debug/.test(location.search)) window.__T = T;

    // ---------- start ----------
    // (after the page has its T, so its onRender can use it)
    const urlRoom = new URLSearchParams(location.search).get('room');
    setTimeout(()=>{
      render();
      if(urlRoom && fbDb){ mode = 'online'; render(); $('tbJoinCode').value = urlRoom; joinRoom(urlRoom); }
      // first visit: open the rules once
      try{ if(!localStorage.getItem('sg_rules_'+cfg.id) && !urlRoom && !/[?&]poster/.test(location.search)){ localStorage.setItem('sg_rules_'+cfg.id, '1'); $('tbRules').classList.remove('hidden'); } }catch(e){}
    }, 0);
    return T;
  };

  // ---------- shared styles for the table ----------
  const css = document.createElement('style');
  css.textContent = `
    .tb-label{font-size:13px; color:var(--paper-dim); margin:0 0 8px; text-align:center;}
    .tb-note{font-size:13px; color:var(--paper-dim); line-height:1.55; margin:10px 0 0;}
    .tb-row{display:flex; gap:10px; justify-content:center; margin-top:16px; flex-wrap:wrap;}
    .tb-row button{flex:1 1 120px;}
    #tbSetup .count-btns button, #tbLobby .count-btns button{min-width:56px;}
    .tb-rules-btn{margin-top:16px;}
    .tb-mini{padding:4px 9px; margin-left:4px;}
    .tb-seatname{white-space:nowrap; overflow:hidden; text-overflow:ellipsis;}
    .tb-seatname.dim{color:var(--paper-dim);}
    .tb-you{font-size:10px; font-weight:700; letter-spacing:.08em; text-transform:uppercase; color:#1b1204; background:var(--accent); padding:1px 6px; border-radius:99px; margin-left:4px; vertical-align:1px;}
    .tb-actions{display:flex; gap:8px; margin-top:12px; flex-wrap:wrap;}
    .tb-actions:empty{display:none;}
    .tb-actions button{flex:1 1 auto;}
    .tb-actions > :not(button){flex:1 1 100%;}
    .tb-turn.mine{border-color:rgba(245,179,66,.55); box-shadow:0 0 0 1px rgba(245,179,66,.25), 0 0 40px -12px rgba(245,179,66,.6), inset 0 1px 0 rgba(255,255,255,.07);}
    .tb-rules{font-size:14px; line-height:1.6; color:var(--paper); text-align:left;}
    .tb-rules ol, .tb-rules ul{padding-left:0; margin:6px 0; list-style:none; display:flex; flex-direction:column; gap:10px;}
    .tb-rules li{display:flex; gap:12px; align-items:flex-start;}
    .tb-rules li .ic{flex:0 0 34px; height:34px; border-radius:10px; display:grid; place-items:center; font-size:18px; background:rgba(255,255,255,.06); border:1px solid var(--hair);}
    .tb-rules b{color:#fff;}
    .tb-rules .tip{margin-top:12px; font-size:13px; color:var(--paper-dim); border-left:2px solid var(--accent); padding-left:10px;}
    .tb-rules-sheet{max-width:460px; max-height:calc(100vh - 40px); overflow:auto; text-align:left;}
    .tb-rules-sheet h2{text-align:center;}
    .tb-rules-card details summary{font-weight:600;}
    .tb-peek{margin-top:12px; font-size:12px; padding:7px 12px;}
    body.tb-playing .tb-rules-card{display:none;}
    @media (max-width:640px){
      header .tb-head-btns button{padding:8px 12px; font-size:13px;}
      .overlay-card{padding:28px 22px;}
    }
  `;
  document.head.appendChild(css);
})();
