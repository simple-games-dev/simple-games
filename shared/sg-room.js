/* ==========================================================================
   sg-room.js — what every online room shares, whatever the game (loaded by boot.js after sg.js)

     SG.paintRoomCode(el, code)   writes the room code in the lobby and puts a QR code of the join link under it
     SG.seat                      sits people down by themselves when they arrive by code, link or QR, and lets them leave
     SG.keep                      remembers a same-device game, so a page that reloads carries on where it was

   A game page needs these lines (see any game for an example):
     createRoom():       SG.seat.arrive(roomCode, true)
     joinRoom(code):     SG.seat.arrive(roomCode, typed)
     on every snapshot:  SG.seat.tick(state, deviceId, ()=> claimSeat())      claimSeat() without a number = first open seat
     claimSeat:          inside the transaction, idx = SG.seat.open(s, deviceId); return the error instead of showing it
     lobby, my own row:  row.appendChild(SG.seat.leaveButton(()=> SG.seat.leave(roomRef, deviceId)))
   ========================================================================== */
(function(){
  const SG = window.SG;
  const BASE = document.currentScript.src.replace(/sg-room\.js(\?.*)?$/, '');
  const ssGet = k=>{ try{ return sessionStorage.getItem(k); }catch(e){ return null; } };
  const ssSet = (k,v)=>{ try{ v===null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); }catch(e){} };

  // ---------------------------------------------------------------- QR code
  SG.roomLink = code=> location.origin + location.pathname + '?room=' + encodeURIComponent(code);
  let libP = null;
  function qrLib(){          // 20 KB, only fetched when somebody opens a lobby
    if(!libP) libP = new Promise((ok, no)=>{
      const s = document.createElement('script');
      s.src = BASE + 'vendor/qrcode.js'; s.onload = ()=> ok(window.qrcode); s.onerror = ()=>{ libP = null; s.remove(); no(new Error('QR code script did not load')); };
      document.head.appendChild(s);
    });
    return libP;
  }
  SG.paintRoomCode = function(el, code){
    el.textContent = code || '';
    let box = el.nextElementSibling;
    if(!box || !box.classList.contains('sg-qr')){
      box = document.createElement('div'); box.className = 'sg-qr'; box.hidden = true;
      el.insertAdjacentElement('afterend', box);
    }
    if(!code){ box.hidden = true; box.dataset.code = ''; return; }
    if(box.dataset.code===code) return;             // lobbies repaint on every change; the code stays the same
    box.dataset.code = code; box.hidden = true;
    qrLib().then(qrcode=>{
      if(box.dataset.code!==code) return;
      const q = qrcode(0, 'M'); q.addData(SG.roomLink(code)); q.make();
      // 4 modules of white all round: scanners need that quiet zone
      box.innerHTML = q.createSvgTag({cellSize:4, margin:16, scalable:true, alt:'QR code to join room ' + code, title:'Scan to join room ' + code}) + '<p>Scan with a phone camera to join</p>';
      box.hidden = false;
    }).catch(err=>{ console.error(err); box.dataset.code = ''; });
  };

  // ---------------------------------------------------------------- seats
  let waiting = false, busy = false, code = null, last = null, tries = 0;
  const isLobby = s=> (s.stage || s.phase)==='lobby';
  const leftKey = c=> 'sg_left_' + c;
  function note(text){
    const n = document.createElement('div'); n.className = 'chat-toast sg-note'; n.setAttribute('role','status'); n.textContent = text;
    document.body.appendChild(n); setTimeout(()=> n.remove(), 5000);
  }
  SG.seat = {
    // Someone just arrived in this room. typed = they entered the code (or made the room) themselves;
    // when the code came from the address and they had left their seat before, a refresh must not seat them again.
    arrive(roomCode, typed){
      code = roomCode; busy = false; last = null; tries = 0;
      if(typed) ssSet(leftKey(code), null);
      waiting = !ssGet(leftKey(code));
    },
    // first open seat, -1 = none (or already seated, or not in the lobby)
    open(s, me){
      if(!s || !isLobby(s) || !Array.isArray(s.seats) || s.seats.indexOf(me)!==-1) return -1;
      const n = s.numPlayers===undefined ? s.seats.length : s.numPlayers;
      for(let i=0;i<n;i++) if(!s.seats[i]) return i;
      return -1;
    },
    // Call after every room update. Sits the newcomer down once, then stays out of the way.
    // Before the host has picked how many players there are, it waits.
    // o.open / o.seated: for a game whose seats are not a plain list (chess).
    async tick(s, me, claim, o){
      last = [s, me, claim, o];
      if(!waiting || busy || !s) return;
      const seated = o ? o.seated : (s.seats||[]).indexOf(me)!==-1;
      if(seated){ waiting = false; return; }
      if(!isLobby(s)){ waiting = false; return; }          // game running: they watch
      if(!o && s.numPlayers===0) return;
      if(!(o ? o.open : SG.seat.open(s, me)>=0)){ waiting = false; note('Every seat is taken, so you are watching.'); return; }
      busy = true;
      const mine = code;
      let res; try{ res = await claim(); }catch(e){ console.error('could not sit down', e); res = 'failed'; }
      if(mine!==code) return;
      busy = false;
      if(!res){ waiting = false; return; }                  // seated
      // Two people scanning at once go for the same seat; the slower write is refused (by the Firestore rules, so it
      // looks like an error). Look again once the room has caught up: there may be another seat.
      if(tries++ < 4) setTimeout(()=>{ if(waiting && !busy && mine===code) SG.seat.tick(...last); }, 300 + Math.random()*500);
      else { waiting = false; if(typeof res==='string') alert(res); }
    },
    left(){ waiting = false; if(code) ssSet(leftKey(code), '1'); },
    async leave(roomRef, me){
      SG.seat.left();
      const res = await SG.mutateRoom(roomRef, ['seats','seatNames','seatColors'], s=>{
        const i = (s.seats||[]).indexOf(me);
        if(i<0) return true;
        if(!isLobby(s)) return 'The game has already started.';
        s.seats[i] = null;
        if(Array.isArray(s.seatNames)) s.seatNames[i] = '';
        if(Array.isArray(s.seatColors)) s.seatColors[i] = null;
      });
      if(typeof res==='string') alert(res);
    },
    leaveButton(onLeave){
      const b = document.createElement('button'); b.type = 'button'; b.className = 'secondary sg-leave';
      b.textContent = 'Leave'; b.title = 'Leave this seat'; b.setAttribute('aria-label', 'Leave this seat');
      b.addEventListener('click', ()=>{ b.disabled = true; Promise.resolve(onLeave()).then(()=>{ b.disabled = false; }); });
      return b;
    }
  };

  // ---------------------------------------------------------------- same-device games survive a reload
  // Phones throw a heavy page away when memory runs short and load it again. Online games come back through the
  // room code in the address; a same-device game only lived in the page, so it is copied to this tab's storage.
  const KEEP = 'sg_keep_' + location.pathname, KEEP_MS = 3*60*60*1000;
  SG.keep = {
    // call from render(): state while a same-device game is on the table, null otherwise
    save(state){
      if(!state){ ssSet(KEEP, null); return; }
      try{ ssSet(KEEP, JSON.stringify({at: Date.now(), state})); }catch(e){}
    },
    // call once before the first render(): the game to carry on with, or null
    load(){
      if(/[?&]room=/.test(location.search)) return null;
      let k = null; try{ k = JSON.parse(ssGet(KEEP) || 'null'); }catch(e){}
      if(!k || !k.state || Date.now()-k.at > KEEP_MS) return null;
      // the clock ran while the page was away: give the player a moment to look at the board again
      ['turnDeadline','turnPhaseDeadline','deadline'].forEach(d=>{ if(k.state[d]) k.state[d] = Math.max(k.state[d], Date.now()+10000); });
      return k.state;
    }
  };
  // leaving through the header (All games, or the game's title) means done with this game
  document.addEventListener('click', e=>{ if(e.target.closest && e.target.closest('header a[href]')) ssSet(KEEP, null); }, true);

  const css = document.createElement('style');
  css.textContent = `
    .sg-qr{text-align:center; margin:0 0 14px;} .sg-qr[hidden]{display:none;}
    .sg-qr svg{display:block; width:min(200px,60vw); height:auto; margin:0 auto; border-radius:12px; background:#fff;}
    .sg-qr p{margin:8px 0 0; font-size:12.5px; color:var(--paper-dim);}
    .sg-leave{padding:4px 10px; margin-left:6px; font-size:12.5px;}
    .sg-note{cursor:default;}
  `;
  document.head.appendChild(css);
})();
