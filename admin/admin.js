/* The admin page: the owner's switches and buttons, one below the other.
   Loaded by admin/index.html only after shared/sg-auth.js has checked that the account is the owner's.

   Everything is saved the moment it is tapped, in one record: site/settings
     open    the site is on                         access  'approved' | 'everyone'
     apply   new people may ask to join             online  online rooms work
     off     ids of the games that are off          offRooms   the same games' rooms, for firestore.rules
     noteOn, note   the message on the menu
   Every open page watches that record (shared/sg-auth.js) and firestore.rules checks it again.
   Requests to join are the records in applications/<email>.

   A new game: its card in ../index.html is enough for the switch. Its rooms go in ROOMS below
   and in isRoomCol() in firestore.rules. */
(function(){
  const ROOMS = {
    alley:'alleyRooms', ascent:'ascentRooms', barrowlight:'barrowRooms', brink:'brinkRooms', caravan:'caravanRooms', charades:'charadeRooms',
    chess:'tempoRooms', colonist:'colonistRooms', croc:'crocRooms', dawnrail:'dawnRooms', dontsay:'dontsayRooms', doodlechain:'chainRooms',
    embers:'emberRooms', ghosts:'ghostRooms', hedgerow:'hedgeRooms', heist:'heistRooms', hush:'hushRooms', impostor:'impostorRooms',
    'liars-cove':'liarRooms', livewire:'wireRooms', manor:'manorRooms', merchants:'merchantRooms', nightbites:'biteRooms', ninthbell:'bellRooms',
    oddoodler:'oddRooms', overgrowth:'vineRooms', palermo:'palermoRooms', papersea:'paperRooms', rails:'railRooms', saltcrown:'saltRooms',
    seedbearers:'seedRooms', shove:'shoveRooms', spook:'spookRooms', supernova:'novaRooms', terraces:'terraceRooms', threefold:'threefoldRooms',
    tidepool:'tideRooms', tilerummy:'rummyRooms', twins:'twinRooms', unseen:'unseenRooms', wildlands:'wildRooms', wirecrew:'crewRooms',
    wolves:'wolfRooms', wordsmith:'wordRooms'
  };
  const db = firebase.firestore(), FV = firebase.firestore.FieldValue, settings = db.collection('site').doc('settings');
  const esc = s=> String(s==null ? '' : s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const $ = id=> document.getElementById(id);
  const FOCUS = (new URLSearchParams(location.search).get('email') || '').toLowerCase();      // the email's button names one request
  document.title = 'Admin page · Simple Games';

  const css = document.createElement('style');
  css.textContent = `
    *{box-sizing:border-box;} html{-webkit-text-size-adjust:100%;}
    body{color:#ECEAF4; font:15px/1.45 Inter,system-ui,sans-serif; -webkit-font-smoothing:antialiased;}
    #admin{max-width:600px; margin:0 auto; padding:max(18px,env(safe-area-inset-top)) 16px 90px;}
    .top{display:flex; align-items:center; gap:10px; margin-bottom:22px;} .top h1{flex:1; min-width:0; font:700 24px/1.2 'Space Grotesk',sans-serif; margin:0;}
    .sect{margin:0 0 26px;} .sect > h2{font:700 13px 'Space Grotesk',sans-serif; letter-spacing:.1em; text-transform:uppercase; color:#F5B342; margin:0 0 10px;}
    .list{border:1px solid rgba(255,255,255,.09); border-radius:16px; background:#101729; overflow:hidden;}
    .it{display:flex; align-items:center; gap:12px; width:100%; min-height:60px; padding:11px 14px; border:0; border-top:1px solid rgba(255,255,255,.07); background:none; color:inherit; font:inherit; text-align:left;}
    .list > .it:first-child{border-top:0;} button.it{cursor:pointer; -webkit-tap-highlight-color:transparent; touch-action:manipulation;} button.it:active{background:rgba(255,255,255,.04);}
    .it .tx{flex:1; min-width:0;} .it b{display:block; font-weight:600; overflow-wrap:anywhere;} .it small{display:block; color:#9AA3BD; font-size:13px; overflow-wrap:anywhere;}
    .it img{flex:0 0 40px; width:40px; height:40px; border-radius:10px; object-fit:cover;} .it[aria-checked="false"] img{filter:grayscale(1); opacity:.5;}
    .it .sw{position:relative; flex:0 0 50px; width:50px; height:30px; border-radius:99px; background:#3A4460; transition:background .18s;}
    .it .sw::after{content:""; position:absolute; left:3px; top:3px; width:24px; height:24px; border-radius:50%; background:#fff; transition:transform .18s;}
    .it[aria-checked="true"] .sw{background:#2FB985;} .it[aria-checked="true"] .sw::after{transform:translateX(20px);}
    :focus-visible{outline:2px solid #F5B342; outline-offset:-2px;}
    .big{min-height:76px;} .big b{font:700 19px 'Space Grotesk',sans-serif;} .off-site .big{background:rgba(240,97,79,.16);}
    .two{display:flex; gap:10px; margin:0 0 10px;} .two button{flex:1;}
    .bt{min-height:44px; padding:9px 14px; border-radius:11px; border:1px solid #2C395A; background:#151E35; color:#ECEAF4; font:600 14px Inter,sans-serif; cursor:pointer; touch-action:manipulation;}
    .bt.ok{background:#2FB985; border-color:#2FB985; color:#04120C;} .bt.no{background:none; border-color:#F0614F; color:#FF8A7A;} .bt[disabled]{opacity:.5;}
    .rq{flex-wrap:wrap;} .rq .tx{flex:1 1 220px;} .rq .acts{display:flex; gap:8px;} .rq.focus{background:rgba(245,179,66,.12); box-shadow:inset 3px 0 0 #F5B342;}
    .box{display:block; padding:12px 14px; border-top:1px solid rgba(255,255,255,.07);} .box textarea{display:block; width:100%; min-height:72px; padding:10px 12px; border-radius:10px; border:1px solid #2C395A; background:#080C18; color:#ECEAF4; font:16px/1.4 Inter,sans-serif; resize:vertical;} .box .bt{margin-top:8px;}
    .warn{padding:12px 14px; border-top:1px solid rgba(255,255,255,.07); background:rgba(245,179,66,.12); font-size:14px;} .warn a{color:#F5B342;} .warn .bt{margin-top:10px; display:block;} [hidden]{display:none !important;}
    details > summary{cursor:pointer; padding:14px; color:#9AA3BD; font-weight:600; border-top:1px solid rgba(255,255,255,.07);} .list > details:first-child > summary{border-top:0;}
    .st-approved{color:#3FD9A0;} .st-rejected{color:#FF8A7A;}
    #say{position:fixed; left:16px; right:16px; bottom:max(16px,env(safe-area-inset-bottom)); margin:0 auto; max-width:568px; padding:12px 16px; border-radius:12px; background:#232E4D; box-shadow:0 10px 30px rgba(0,0,0,.5); font-weight:600;} #say.bad{background:#8E2F25;}
    .foot{display:flex; gap:18px; flex-wrap:wrap;} .foot a,.foot button{color:#9AA3BD; background:none; border:0; padding:8px 0; font:inherit; text-decoration:underline; cursor:pointer;}`;
  document.head.appendChild(css);

  // ---------- small things ----------
  let sayT = 0;
  function say(text, bad){ const s = $('say'); s.textContent = text; s.className = bad ? 'bad' : ''; s.hidden = false; clearTimeout(sayT); sayT = setTimeout(()=>{ s.hidden = true; }, bad ? 9000 : 3500); }
  function failed(e){
    console.warn(e);
    say(e && e.code==='permission-denied' ? 'The database refused this. Publish the new firestore.rules in the Firebase console first.' : 'That wasn’t saved. Check your connection and try again.', true);
  }
  // The record is changed field by field, so two open admin pages never undo each other.
  const save = o=> settings.set(o, {merge:true}).catch(failed);
  const row = (id, title, text, big)=> `<button type="button" class="it${big ? ' big' : ''}" role="switch" aria-checked="true" data-sw="${id}"><span class="tx"><b>${title}</b><small id="t-${id}">${text || ''}</small></span><span class="sw"></span></button>`;

  $('admin').innerHTML = `
    <div class="top"><h1>Admin page</h1></div>
    <section class="sect" id="reqSect"><h2>Requests to join</h2><div class="list" id="reqs"><div class="it"><small>Loading…</small></div></div></section>
    <section class="sect" id="siteSect"><h2>The site</h2><div class="list">
      ${row('open', 'Site', '', 1)}
      ${row('everyone', 'Everyone can play')}
      <div class="warn" id="guestWarn" hidden><div>Guests can play on one device, but not online yet. Open Firebase, switch on <b>Anonymous</b> in the list of sign-in methods, and check again.</div>
        <a id="guestLink" target="_blank" rel="noopener">Open the sign-in methods</a><button type="button" class="bt" id="guestCheck">Check again</button></div>
      ${row('apply', 'New requests to join')}
      ${row('online', 'Online rooms')}
      ${row('noteOn', 'Message on the menu')}
      <div class="box" id="noteBox" hidden><textarea id="note" maxlength="300" aria-label="Your message" placeholder="Write a message for everybody"></textarea><button type="button" class="bt" id="noteSave">Save the message</button></div>
    </div></section>
    <section class="sect"><h2>Games <span id="gCount"></span></h2>
      <div class="two"><button type="button" class="bt" id="allOn">All games on</button><button type="button" class="bt" id="allOff">All games off</button></div>
      <div class="list" id="games"><div class="it"><small>Loading…</small></div></div></section>
    <section class="sect"><h2>Tools</h2><div class="list">
      <div class="it"><span class="tx"><b>Old rooms</b><small id="roomsText">Counts the open rooms and deletes the ones nobody uses any more.</small></span><button type="button" class="bt" id="clean">Clean up</button></div>
      <div class="it"><span class="tx"><b>Back to normal</b><small>Everything on, and only approved accounts can play.</small></span><button type="button" class="bt" id="reset">Reset</button></div>
    </div></section>
    <div class="foot"><a href="../">Open the site</a><button type="button" id="out">Sign out</button></div>
    <div id="say" role="status" hidden></div>`;
  if(window.SGi18n) document.querySelector('.top').appendChild(SGi18n.button());

  // ---------- the switches ----------
  let S = {}, games = [];
  const isOn = id=> id==='everyone' ? S.access==='everyone' : id==='noteOn' ? !!S.noteOn : S[id]!==false;
  const TEXT = {
    open: ['People can come in and play.', 'The site is off for everybody except you.'],
    everyone: ['No account needed.', 'Only signed-in people you have approved.'],
    apply: ['New people can ask to join.', 'Nobody new can ask to join.'],
    online: ['People can play together from different phones.', 'Only games on one device work.'],
    noteOn: ['Everybody sees it at the top of the menu.', 'No message is showing.']
  };
  const setText = (el, t)=>{ if(el.getAttribute('data-t')!==t){ el.setAttribute('data-t', t); el.textContent = t; } };   // only when it changed, so the Greek text stays
  const check = (b, on)=> b.setAttribute('aria-checked', String(on));
  function paint(){
    document.body.classList.toggle('off-site', S.open===false);
    Object.keys(TEXT).forEach(id=>{ const on = isOn(id); check(document.querySelector(`[data-sw="${id}"]`), on); setText($('t-'+id), TEXT[id][on ? 0 : 1]); });
    $('noteBox').hidden = !S.noteOn;
    if(document.activeElement!==$('note')) $('note').value = S.note || '';
    if(S.access!=='everyone') $('guestWarn').hidden = true;
    const off = S.off || [];
    document.querySelectorAll('[data-game]').forEach(b=> check(b, off.indexOf(b.dataset.game)===-1));
    setText($('gCount'), games.length ? games.filter(g=> off.indexOf(g.id)===-1).length+' / '+games.length : '');
  }
  settings.onSnapshot(s=>{ S = s.exists ? s.data() : {}; paint(); }, failed);

  document.addEventListener('click', e=>{
    const b = e.target.closest('[data-sw],[data-game]'); if(!b) return;
    const on = b.getAttribute('aria-checked')!=='true', id = b.dataset.sw;
    if(b.dataset.game){ const g = b.dataset.game, f = on ? FV.arrayRemove : FV.arrayUnion; save(Object.assign({off: f(g)}, ROOMS[g] ? {offRooms: f(ROOMS[g])} : {})); return; }
    if(id==='everyone'){ save({access: on ? 'everyone' : 'approved'}); if(on) checkGuests(); return; }
    save({[id]: on});
    if(id==='noteOn' && on) setTimeout(()=> $('note').focus(), 50);
  });
  $('noteSave').onclick = ()=>{ const t = $('note').value.trim(); settings.set({note:t}, {merge:true}).then(()=> say('Saved.')).catch(failed); };
  $('allOn').onclick = ()=> save({off: [], offRooms: []});
  $('allOff').onclick = ()=> save({off: games.map(g=> g.id), offRooms: Object.values(ROOMS)});
  $('out').onclick = ()=> SGAuth.signOut();
  let sure = 0;
  $('reset').onclick = e=>{
    const b = e.target;
    if(!sure){ b.textContent = 'Tap again'; sure = setTimeout(()=>{ sure = 0; b.textContent = 'Reset'; }, 4000); return; }
    clearTimeout(sure); sure = 0; b.textContent = 'Reset';
    settings.set({open:true, access:'approved', apply:true, online:true, off:[], offRooms:[], noteOn:false}, {merge:true}).then(()=> say('Everything is back to normal.')).catch(failed);
  };

  // Guests need the Anonymous sign-in method for online rooms. Try it in a second, separate connection, so you stay signed in.
  $('guestLink').href = 'https://console.firebase.google.com/project/'+FIREBASE_CONFIG.projectId+'/authentication/providers';
  async function checkGuests(tell){
    let app = null;
    try{
      app = firebase.initializeApp(FIREBASE_CONFIG, 'guest-'+Date.now());
      const a = app.auth(); await a.setPersistence(firebase.auth.Auth.Persistence.NONE);
      const r = await a.signInAnonymously(); await r.user.delete().catch(()=>{});
      $('guestWarn').hidden = true; if(tell) say('Guests can play online too.');
    }catch(e){
      console.warn(e);
      if(/operation-not-allowed|admin-restricted/.test(e.code || '')){ $('guestWarn').hidden = S.access!=='everyone'; if(tell) say('Anonymous is still off.', true); }
      else if(tell) say('Couldn’t check. Try again.', true);
    }
    if(app) app.delete().catch(()=>{});
  }
  $('guestCheck').onclick = ()=> checkGuests(true);

  // ---------- the games, read from the menu itself ----------
  fetch('../index.html').then(r=> r.text()).then(t=>{
    const d = new DOMParser().parseFromString(t, 'text/html');
    games = [...d.querySelectorAll('a.game')].map(a=>({id:a.getAttribute('href').split('/')[1], name:a.dataset.name, img:a.querySelector('img').getAttribute('src').replace(/^images\/(.+)\.\w+$/, 'images/thumbs/$1.webp')}));
    $('games').innerHTML = games.map(g=> `<button type="button" class="it" role="switch" aria-checked="true" data-game="${esc(g.id)}"><img src="../${esc(g.img)}" alt="" loading="lazy"><span class="tx"><b>${esc(g.name)}</b></span><span class="sw"></span></button>`).join('');
    paint();
  }).catch(()=>{ $('games').innerHTML = '<div class="it"><small>The list of games didn’t load. Open the page again.</small></div>'; });

  // ---------- requests to join ----------
  let focused = false, showAll = false;
  const when = t=> t && t.toDate ? t.toDate().toLocaleString(window.SGi18n && SGi18n.lang==='el' ? 'el-GR' : 'en-GB', {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'}) : '';
  const STAT = {approved:'Approved', rejected:'Rejected', pending:'Waiting'};
  function person(a){
    const ok = `<button type="button" class="bt ok" data-set="approved">Approve</button>`, no = `<button type="button" class="bt no" data-set="rejected">Reject</button>`;
    return `<div class="it rq${a.email===FOCUS ? ' focus' : ''}" data-email="${esc(a.email)}"><span class="tx"><b data-notr>${esc(a.name || a.email)}</b>${a.name ? `<small data-notr>${esc(a.email)}</small>` : ''}
      <small>${a.status==='pending' ? '' : `<span class="st-${esc(a.status)}">${STAT[a.status] || ''}</span> · `}<span>${a.provider==='google.com' ? 'Google' : 'Email and password'}</span> · <span data-notr>${esc(when(a.createdAt))}</span></small></span>
      <span class="acts">${a.status==='pending' ? ok+no : a.status==='approved' ? `<button type="button" class="bt no" data-set="rejected">Remove</button>` : ok}</span></div>`;
  }
  db.collection('applications').onSnapshot(snap=>{
    const all = []; snap.forEach(d=> all.push(Object.assign({}, d.data(), {email:d.id})));
    const ms = a=> a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : 0; all.sort((a, b)=> ms(b)-ms(a));
    const wait = all.filter(a=> a.status==='pending'), rest = all.filter(a=> a.status!=='pending'), hit = rest.some(a=> a.email===FOCUS);
    const old = $('reqs').querySelector('details'); if(old) showAll = old.open;
    $('reqs').innerHTML = (wait.length ? wait.map(person).join('') : '<div class="it"><small>Nobody is waiting.</small></div>')+
      (rest.length ? `<details${showAll || (hit && !focused) ? ' open' : ''}><summary>Answered: ${rest.length}</summary>${rest.map(person).join('')}</details>` : '');
    if(!focused && FOCUS){ const f = $('reqs').querySelector('.focus'); if(f) f.scrollIntoView({block:'center'}); }
    focused = true;
  }, e=>{ $('reqs').innerHTML = '<div class="it"><small>The requests didn’t load.</small></div>'; failed(e); });
  $('reqs').addEventListener('click', e=>{
    const b = e.target.closest('[data-set]'); if(!b) return;
    const st = b.dataset.set, r = b.closest('[data-email]');
    r.querySelectorAll('button').forEach(x=>{ x.disabled = true; });
    db.collection('applications').doc(r.dataset.email).update({status:st, decidedAt:FV.serverTimestamp(), notified:true})
      .then(()=> say(st==='approved' ? 'Approved. They can play now.' : 'Done. They can’t play.'))
      .catch(err=>{ r.querySelectorAll('button').forEach(x=>{ x.disabled = false; }); failed(err); });
  });

  // ---------- old rooms ----------
  $('clean').onclick = async e=>{
    const b = e.target, now = firebase.firestore.Timestamp.now(); let open = 0, gone = 0, bad = null;
    b.disabled = true; setText($('roomsText'), 'Cleaning up…');
    await Promise.all(Object.values(ROOMS).map(async col=>{
      try{
        open += (await db.collection(col).where('expireAt', '>=', now).limit(200).get()).size;
        const old = await db.collection(col).where('expireAt', '<', now).limit(200).get();
        await Promise.all(old.docs.map(d=> d.ref.delete().then(()=>{ gone++; }).catch(()=>{})));
      }catch(err){ bad = err; }
    }));
    try{ const old = await db.collection('ghostPrivate').where('expireAt', '<', now).limit(200).get(); await Promise.all(old.docs.map(d=> d.ref.delete().catch(()=>{}))); }catch(err){ bad = err; }
    b.disabled = false; if(bad) failed(bad);
    setText($('roomsText'), 'Open rooms: '+open+'. Deleted: '+gone+'.');
  };
})();
