/* ==========================================================================
   Simple Games — sign-in gate (window.SGAuth)
   Loaded by boot.js on every page, right after the Firebase SDK. Nothing on the
   page is shown until the visitor is signed in AND their application has been
   approved by the site owner:

     signed out            -> sign-in card (Google, or email + password)
     email not verified    -> "check your inbox" card (password accounts only)
     no application yet    -> one is filed automatically: applications/<email>
     application pending   -> "waiting for approval" card (updates live)
     application rejected  -> "not approved" card
     application approved  -> the page unlocks; SGAuth.ready resolves to the user

   The owner's switches (admin/) come first. They live in one record, site/settings, which is watched
   live, so an open page follows a switch within a second or so:

     site off, or this game off  -> "closed" card for everybody but the owner
     online rooms off            -> the "Play online" buttons go, invite links show a card
     everyone may play           -> no card at all: visitors without an account become guests
     new requests off            -> new accounts see "not taking requests"

   This gate is only the friendly front door. The real lock is firestore.rules:
   rooms can only be read or written by a verified account whose application is
   "approved", and an application can only be filed once per email address.
   The owner is whoever has a record in admins/<email>, which only they can read,
   so the owner's address is nowhere in these files.
   ========================================================================== */
(function(){
  var SGAuth = window.SGAuth = {};
  var configured = typeof FIREBASE_CONFIGURED !== 'undefined' && FIREBASE_CONFIGURED && window.firebase && firebase.auth;
  var resolveReady;
  SGAuth.ready = new Promise(function(r){ resolveReady = r; });
  SGAuth.user = null;

  // One place that starts the Firebase app (sg.js uses it too).
  SGAuth.app = function(){
    if(!window.firebase) return null;
    if(!firebase.apps.length){
      firebase.initializeApp(FIREBASE_CONFIG);
      try{
        if(typeof APP_CHECK_SITE_KEY !== 'undefined' && APP_CHECK_SITE_KEY && firebase.appCheck){
          firebase.appCheck().activate(APP_CHECK_SITE_KEY, true);
        }
      }catch(e){ console.warn('App Check failed to start', e); }
    }
    return firebase.app();
  };

  SGAuth.site = {};
  SGAuth.onSite = function(){};
  if(!configured){ resolveReady(null); return; }   // no Firebase project set: nothing to guard

  function lsGet(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
  function lsSet(k,v){ try{ if(v==null) localStorage.removeItem(k); else localStorage.setItem(k,v); }catch(e){} }

  // ---------- hide the page until approved ----------
  var root = document.documentElement;
  root.classList.add('sg-locked');
  var css = document.createElement('style');
  css.textContent =
    'html.sg-locked body{visibility:hidden;overflow:hidden;}' +
    '#sg-gate{position:fixed;inset:0;z-index:2147483000;visibility:visible;display:flex;align-items:center;justify-content:center;' +
      'padding:24px 16px;overflow:auto;background:radial-gradient(1200px 600px at 20% -10%,rgba(139,124,255,.18),transparent 60%),' +
      'radial-gradient(900px 500px at 110% 110%,rgba(245,179,66,.14),transparent 60%),#06080F;color:#ECEAF4;' +
      'font:15px/1.5 Inter,system-ui,-apple-system,Segoe UI,sans-serif;-webkit-font-smoothing:antialiased;}' +
    'html:not(.sg-locked) #sg-gate{display:none;}' +
    '#sg-gate .g-card{width:100%;max-width:380px;margin:auto;background:rgba(16,23,41,.78);border:1px solid rgba(255,255,255,.09);' +
      'border-radius:18px;padding:28px 24px;box-shadow:0 20px 60px rgba(0,0,0,.45);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);}' +
    '#sg-gate .g-logo{display:flex;align-items:center;gap:10px;font:700 18px "Space Grotesk",Inter,sans-serif;margin-bottom:18px;} #sg-gate .g-logo .sg-lang{margin-left:auto;}' +
    '#sg-gate h1{font:600 22px/1.25 "Space Grotesk",Inter,sans-serif;margin:0 0 6px;}' +
    '#sg-gate p{margin:0 0 14px;color:#9AA3BD;}' +
    '#sg-gate p b{color:#ECEAF4;font-weight:600;word-break:break-all;}' +
    '#sg-gate .g-tabs{display:flex;gap:4px;background:#080C18;border:1px solid rgba(255,255,255,.07);border-radius:11px;padding:4px;margin:0 0 16px;}' +
    '#sg-gate .g-tabs button{flex:1;border:0;background:none;color:#9AA3BD;font:600 14px Inter,sans-serif;padding:8px;border-radius:8px;cursor:pointer;}' +
    '#sg-gate .g-tabs button.on{background:rgba(255,255,255,.08);color:#ECEAF4;}' +
    '#sg-gate label{display:block;font-size:13px;color:#9AA3BD;margin:0 0 10px;}' +
    '#sg-gate input{display:block;width:100%;margin-top:5px;padding:11px 12px;border-radius:10px;border:1px solid #26324F;background:#080C18;' +
      'color:#ECEAF4;font:15px Inter,sans-serif;outline:none;box-sizing:border-box;}' +
    '#sg-gate input:focus{border-color:#F5B342;box-shadow:0 0 0 3px rgba(245,179,66,.2);}' +
    '#sg-gate .g-btn{display:flex;width:100%;align-items:center;justify-content:center;gap:10px;margin:6px 0 0;padding:12px 14px;border-radius:11px;' +
      'border:1px solid transparent;font:600 15px Inter,sans-serif;cursor:pointer;background:linear-gradient(135deg,#F5B342,#FF7A45);color:#1A1206;box-sizing:border-box;}' +
    '#sg-gate .g-btn.alt{background:#fff;color:#1F1F1F;}' +
    '#sg-gate .g-btn.ghost{background:none;border-color:#26324F;color:#ECEAF4;}' +
    '#sg-gate .g-btn[disabled]{opacity:.6;cursor:default;}' +
    '#sg-gate .g-or{display:flex;align-items:center;gap:10px;color:#69738F;font-size:12px;margin:16px 0;}' +
    '#sg-gate .g-or:before,#sg-gate .g-or:after{content:"";flex:1;height:1px;background:rgba(255,255,255,.09);}' +
    '#sg-gate .g-link{background:none;border:0;padding:0;color:#F5B342;font:inherit;font-size:13px;cursor:pointer;text-decoration:underline;}' +
    '#sg-gate .g-msg{min-height:20px;font-size:13px;margin:10px 0 0;color:#F0614F;}' +
    '#sg-gate .g-msg.ok{color:#3FD9A0;}' +
    '#sg-gate .g-foot{margin-top:16px;font-size:13px;color:#69738F;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;}' +
    '#sg-gate .g-dot{width:10px;height:10px;border-radius:50%;background:#F5B342;display:inline-block;margin-right:8px;animation:sgpulse 1.6s infinite;}' +
    'html.sg-noonline button#tbOnline, html.sg-noonline #tbOnlineBtn, html.sg-noonline #onlineBtn, html.sg-noonline [data-act="online"], html.sg-guestonly button#tbOnline, html.sg-guestonly #tbOnlineBtn, html.sg-guestonly #onlineBtn, html.sg-guestonly [data-act="online"]{display:none !important;}' +
    '#sg-gate .g-note{border-left:3px solid #F5B342;padding-left:12px;color:#ECEAF4;white-space:pre-line;overflow-wrap:anywhere;}' +
    '#sg-owner{position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:2147482000;font:600 12px Inter,system-ui,sans-serif;color:#1A1206;background:#F5B342;' +
      'padding:6px 12px;border-radius:99px;text-decoration:none;white-space:nowrap;box-shadow:0 6px 20px rgba(0,0,0,.5);}' +
    '@keyframes sgpulse{0%,100%{opacity:.35}50%{opacity:1}}';
  (document.head || root).appendChild(css);

  var LOGO = '<svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#0D1322"/>' +
    '<path d="M16 5l9 5.2v10.6L16 26l-9-5.2V10.2z" fill="none" stroke="#F5B342" stroke-width="2.4" stroke-linejoin="round"/>' +
    '<circle cx="16" cy="15.5" r="3" fill="#F5B342"/></svg><span>Simple Games</span>';
  var GOOGLE = '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>' +
    '<path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>' +
    '<path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>' +
    '<path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

  var gate = null, mode = 'signin', appUnsub = null;
  function esc(s){ return String(s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function onBody(fn){ if(document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }
  var latest = '';
  function show(html){
    latest = html;                                        // the newest screen wins, even if body isn't ready yet
    onBody(function(){
      if(!gate){ gate = document.createElement('div'); gate.id = 'sg-gate'; gate.setAttribute('role','dialog'); gate.setAttribute('aria-modal','true'); document.body.appendChild(gate); }
      var want = '<div class="g-card"><div class="g-logo">' + LOGO + '</div>' + latest + '</div>';
      if(gate.getAttribute('data-shown') === latest) return;
      gate.setAttribute('data-shown', latest);
      gate.innerHTML = want;
      if(window.SGi18n) gate.querySelector('.g-logo').appendChild(SGi18n.button());
      var first = gate.querySelector('input'); if(first && window.matchMedia('(pointer: fine)').matches) first.focus();
    });
  }
  function $(id){ return gate && gate.querySelector('#' + id); }
  function msg(text, ok){ var m = $('g-msg'); if(m){ m.textContent = text || ''; m.className = 'g-msg' + (ok ? ' ok' : ''); } }
  function busy(on){ if(!gate) return; [].forEach.call(gate.querySelectorAll('button'), function(b){ b.disabled = !!on; }); }
  function lock(){ root.classList.add('sg-locked'); }
  function unlock(){ root.classList.remove('sg-locked'); }
  function signOutLink(){ return '<button class="g-link" data-act="signout">Sign out</button>'; }

  function errText(e){
    var c = (e && e.code) || '';
    var map = {
      'auth/invalid-email': 'That email address doesn’t look right.',
      'auth/missing-password': 'Enter your password.',
      'auth/weak-password': 'Use a password of at least 8 characters.',
      'auth/email-already-in-use': 'This email already has an account. Sign in instead (or use Continue with Google).',
      'auth/invalid-credential': 'Email or password is wrong. If you signed up with Google, use Continue with Google.',
      'auth/wrong-password': 'Email or password is wrong.',
      'auth/user-not-found': 'Email or password is wrong.',
      'auth/user-disabled': 'This account has been switched off.',
      'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
      'auth/network-request-failed': 'No connection. Check your internet and try again.',
      'auth/account-exists-with-different-credential': 'This email already has an account with a password. Sign in with email and password.',
      'auth/operation-not-allowed': 'This sign-in method isn’t switched on yet.',
      'auth/unauthorized-domain': 'Sign-in isn’t allowed on this web address yet.',
      'permission-denied': 'The server refused this. Please try again later.'
    };
    return map[c] || (e && e.message) || 'Something went wrong.';
  }

  // ---------- screens ----------
  function screenLoading(text){
    show('<p><span class="g-dot"></span>' + esc(text || 'Checking your account…') + '</p>');
  }
  function screenSignIn(){
    var create = mode === 'create' && !ADMIN;
    show(
      '<h1>' + (create ? 'Create your account' : ADMIN ? 'Sign in' : 'Sign in to play') + '</h1>' +
      '<p>' + (ADMIN ? 'This page is only for the site owner.' : everyone() ? 'You don’t need an account to play. Sign in if you have one.' : create ? 'New accounts are checked by the site owner before you can play.' : 'Simple Games is invite-only. Sign in, or create an account and ask to join.') + '</p>' +
      '<button class="g-btn alt" data-act="google">' + GOOGLE + 'Continue with Google</button>' +
      '<div class="g-or">or with email</div>' +
      (ADMIN ? '' : '<div class="g-tabs"><button data-act="tab-signin" class="' + (create ? '' : 'on') + '">Sign in</button>' +
        '<button data-act="tab-create" class="' + (create ? 'on' : '') + '">Create account</button></div>') +
      '<form id="g-form" novalidate>' +
        (create ? '<label>Your name<input id="g-name" autocomplete="name" maxlength="60" placeholder="What friends call you"></label>' : '') +
        '<label>Email<input id="g-email" type="email" autocomplete="email" inputmode="email" required></label>' +
        '<label>Password<input id="g-pass" type="password" autocomplete="' + (create ? 'new-password' : 'current-password') + '" minlength="8" required></label>' +
        '<button class="g-btn" type="submit">' + (create ? 'Create account' : 'Sign in') + '</button>' +
      '</form>' +
      '<div class="g-msg" id="g-msg" role="status"></div>' +
      '<div class="g-foot">' + (create ? '<span></span>' : '<button class="g-link" data-act="reset">Forgot password?</button>') +
        (everyone() && !ADMIN ? '<button class="g-link" data-act="guest">Play without an account</button>' : '') + '</div>'
    );
  }
  function screenVerify(user){
    show(
      '<h1>Check your inbox</h1>' +
      '<p>We sent a link to <b>' + esc(user.email) + '</b>. Open it to confirm the address is yours, then come back here.</p>' +
      '<button class="g-btn" data-act="verified">I’ve confirmed it</button>' +
      '<button class="g-btn ghost" data-act="resend">Send the link again</button>' +
      '<div class="g-msg" id="g-msg" role="status"></div>' +
      '<div class="g-foot"><span>Not seeing it? Check spam.</span>' + signOutLink() + '</div>'
    );
  }
  function screenPending(user){
    show(
      '<h1>Waiting for approval</h1>' +
      '<p><span class="g-dot"></span>Your request to join has been sent. This page opens by itself as soon as it’s approved.</p>' +
      '<p>Signed in as <b>' + esc(user.email) + '</b></p>' +
      '<div class="g-foot"><span>You can close this tab and come back later.</span>' + signOutLink() + '</div>'
    );
  }
  function screenRejected(user){
    show(
      '<h1>Not approved</h1>' +
      '<p>Your request to join with <b>' + esc(user.email) + '</b> wasn’t approved, so this account can’t play. Each email address can only ask once.</p>' +
      '<div class="g-foot"><span></span>' + signOutLink() + '</div>'
    );
  }
  function screenClosed(why){
    var note = site.noteOn && site.note ? '<p class="g-note" data-notr>' + esc(site.note) + '</p>' : '';
    show(
      '<h1>' + {site: 'Closed for now', game: 'This game is taking a break', online: 'Online games are paused'}[why] + '</h1>' +
      '<p>' + {site: 'Simple Games is switched off at the moment. This page opens by itself when it’s back.',
               game: 'It isn’t available at the moment. This page opens by itself when it’s back.',
               online: 'You can still play together on one device.'}[why] + '</p>' + note +
      (why === 'site' ? '' : '<button class="g-btn" data-act="menu">See all the games</button>')
    );
  }
  function screenNoApply(user){
    show(
      '<h1>Not taking new players</h1>' +
      '<p>New requests to join are paused. Please try again another day.</p>' +
      '<p>Signed in as <b>' + esc(user.email) + '</b></p>' +
      '<div class="g-foot"><span></span>' + signOutLink() + '</div>'
    );
  }
  function screenNothing(user){
    show(
      '<h1>There’s nothing here</h1>' +
      '<p>Signed in as <b>' + esc(user.email) + '</b></p>' +
      '<button class="g-btn" data-act="menu">See all the games</button>' +
      '<div class="g-foot"><span></span>' + signOutLink() + '</div>'
    );
  }
  function screenError(text){
    show(
      '<h1>Can’t check your account</h1>' +
      '<p>' + esc(text) + '</p>' +
      '<button class="g-btn" data-act="retry">Try again</button>' +
      '<div class="g-foot"><span></span>' + signOutLink() + '</div>'
    );
  }

  // ---------- actions ----------
  function auth(){ SGAuth.app(); return firebase.auth(); }
  function db(){ SGAuth.app(); return firebase.firestore(); }

  function google(){
    var p = new firebase.auth.GoogleAuthProvider();
    p.setCustomParameters({prompt: 'select_account'});
    busy(true); msg('');
    auth().signInWithPopup(p).catch(function(e){
      busy(false);
      if(e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment'){
        try{ sessionStorage.setItem('sg_redirect', '1'); }catch(_){}
        return auth().signInWithRedirect(p).catch(function(e2){ msg(errText(e2)); });
      }
      if(e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return;
      msg(errText(e));
    });
  }
  function submitForm(){
    var email = ($('g-email').value || '').trim(), pass = $('g-pass').value || '';
    if(!email){ msg('Enter your email.'); return; }
    if(mode === 'create'){
      if(pass.length < 8){ msg('Use a password of at least 8 characters.'); return; }
      var name = (($('g-name') && $('g-name').value) || '').trim().slice(0, 60);
      busy(true); msg('');
      auth().createUserWithEmailAndPassword(email, pass).then(function(cred){
        var steps = [];
        if(name) steps.push(cred.user.updateProfile({displayName: name}));
        steps.push(cred.user.sendEmailVerification());
        return Promise.all(steps);
      }).catch(function(e){ busy(false); msg(errText(e)); });
    } else {
      if(!pass){ msg('Enter your password.'); return; }
      busy(true); msg('');
      auth().signInWithEmailAndPassword(email, pass).catch(function(e){ busy(false); msg(errText(e)); });
    }
  }
  function resetPassword(){
    var email = (($('g-email') && $('g-email').value) || '').trim();
    if(!email){ msg('Type your email above first, then tap “Forgot password?” again.'); return; }
    busy(true);
    auth().sendPasswordResetEmail(email).then(function(){
      busy(false); msg('If that address has an account, a reset link is on its way.', true);
    }).catch(function(e){ busy(false); msg(errText(e)); });
  }
  function checkVerified(){
    var u = auth().currentUser; if(!u) return;
    busy(true); msg('');
    u.reload().then(function(){
      if(!auth().currentUser.emailVerified){ busy(false); msg('Not confirmed yet. Open the link in the email first.'); return; }
      return auth().currentUser.getIdToken(true).then(function(){ route(auth().currentUser); });
    }).catch(function(e){ busy(false); msg(errText(e)); });
  }
  function resend(){
    var u = auth().currentUser; if(!u) return;
    busy(true);
    u.sendEmailVerification().then(function(){ busy(false); msg('Sent. Check your inbox.', true); })
      .catch(function(e){ busy(false); msg(errText(e)); });
  }
  SGAuth.signOut = function(){
    lsSet('sg_approved', null); lsSet('sg_admin', null);
    if(appUnsub){ appUnsub(); appUnsub = null; }
    return auth().signOut().then(function(){ location.reload(); });
  };

  document.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('#sg-gate [data-act]'); if(!b) return;
    var a = b.getAttribute('data-act');
    if(a === 'google') google();
    else if(a === 'tab-signin'){ mode = 'signin'; screenSignIn(); }
    else if(a === 'tab-create'){ mode = 'create'; screenSignIn(); }
    else if(a === 'reset') resetPassword();
    else if(a === 'verified') checkVerified();
    else if(a === 'resend') resend();
    else if(a === 'guest'){ wantSignIn = false; route(auth().currentUser); }
    else if(a === 'menu') location.href = ROOT;
    else if(a === 'signout') SGAuth.signOut();
    else if(a === 'retry') route(auth().currentUser);
  });
  document.addEventListener('submit', function(e){
    if(e.target && e.target.id === 'g-form'){ e.preventDefault(); submitForm(); }
  });

  // ---------- the application record ----------
  function provider(user){
    var p = (user.providerData && user.providerData[0] && user.providerData[0].providerId) || 'password';
    return p === 'google.com' ? 'google.com' : 'password';
  }
  // Opens the page. Games keep the id they started with, so a different account means loading the page again.
  var opened;                                             // undefined, or the uid the page was opened with (null = no account at all)
  function open(user){
    var id = user ? user.uid : null;
    if(opened !== undefined && opened !== id){ location.reload(); return; }
    opened = id;
    SGAuth.user = user;
    unlock();
    resolveReady(user);
  }
  function approve(user){ lsSet('sg_approved', user.uid); open(user); }
  function watchApplication(user){
    var email = user.email.toLowerCase();
    var ref = db().collection('applications').doc(email);
    if(appUnsub) appUnsub();
    appUnsub = ref.onSnapshot(function(snap){
      var st = snap.exists ? snap.data().status : null;
      if(st === 'approved') approve(user);
      else if(SGAuth.user && snap.metadata && snap.metadata.fromCache) return;   // weak connection, nothing from the server yet: keep playing
      else if(SGAuth.user){ lsSet('sg_approved', null); location.reload(); }  // approval was withdrawn while playing
      else if(st === 'rejected'){ lsSet('sg_approved', null); screenRejected(user); }
      else if(st === 'pending'){ lsSet('sg_approved', null); screenPending(user); }
      else if(site.apply === false) screenNoApply(user);
      else fileApplication(user, ref);
    }, function(err){
      console.warn('Could not read the application', err);
      if(SGAuth.user) return;                               // already playing from the cached approval
      screenError(err && err.code === 'unavailable' ? 'You seem to be offline.' : errText(err));
    });
  }
  var filed = false;
  function fileApplication(user, ref){
    if(filed) return;                                     // only try once per visit (a refused write would loop)
    filed = true;
    screenLoading('Sending your request to join…');
    // create-only: the rules refuse this if an application for this email already exists
    ref.set({
      email: user.email.toLowerCase(),
      uid: user.uid,
      name: String(user.displayName || '').slice(0, 60),
      provider: provider(user),
      status: 'pending',
      notified: false,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    }).catch(function(e){
      console.warn('Could not file the application', e);
      screenError('Your request to join could not be sent (' + errText(e) + ')');
    });
  }

  // ---------- the owner's switches ----------
  var ADMIN = window.SG_PAGE === 'admin', ROOT = new URL('../', document.currentScript.src).href;
  var GAME = (/\/games\/([\w-]+)\//.exec(location.pathname) || [])[1] || null;
  var site = {}, siteKnown = false, wantSignIn = false, shut = null, adminAsked = null, adminSure = null;
  try{ var kept = JSON.parse(lsGet('sg_site')); if(kept){ site = kept; siteKnown = true; } }catch(e){}   // what it was last time, so nothing waits for the network

  function everyone(){ return site.access === 'everyone'; }
  function closedWhy(){
    if(site.open === false) return 'site';
    if(GAME && (site.off || []).indexOf(GAME) !== -1) return 'game';
    if(GAME && site.online === false && /[?&]room=/.test(location.search)) return 'online';
    return null;
  }
  // Is this account the owner's? Only asked when it matters: on the admin page, or when something is closed.
  function askAdmin(user, then){
    if(!user || user.isAnonymous || !user.email){ then(false); return; }
    if(adminSure !== null && adminAsked === user.uid){ then(adminSure); return; }
    db().collection('admins').doc(user.email.toLowerCase()).get().then(function(snap){
      adminAsked = user.uid; adminSure = !!snap.exists;
      if(lsGet('sg_admin') !== (adminSure ? user.uid : null)) lsSet('sg_admin', adminSure ? user.uid : null);
      then(adminSure);
    }).catch(function(e){ console.warn('Could not check for the owner', e); then(false, e); });
  }
  function ownerBadge(on){
    onBody(function(){
      var b = document.getElementById('sg-owner');
      if(!on){ if(b) b.remove(); return; }
      if(!b){ b = document.createElement('a'); b.id = 'sg-owner'; b.href = ROOT + 'admin/'; document.body.appendChild(b); }
      var t = on === 'site' ? 'The site is off. Only you can see it.' : on === 'game' ? 'This game is off. Only you can see it.' : 'Online games are off for others.';
      if(b.getAttribute('data-t') !== t){ b.setAttribute('data-t', t); b.textContent = t; }
    });
  }
  // Games that are off disappear from the menu (cards, scrolling names, floating pieces).
  var offCss = document.createElement('style'); (document.head || root).appendChild(offCss);
  function paintSite(){
    SGAuth.site = site;
    offCss.textContent = ADMIN ? '' : (site.off || []).filter(function(id){ return /^[\w-]+$/.test(id); })
      .map(function(id){ return 'a[href$="games/' + id + '/"]{display:none !important;}'; }).join('');
    root.classList.toggle('sg-noonline', site.online === false);
    SGAuth.onSite(site);
  }
  function siteChanged(next, keep){
    var was = JSON.stringify(site);
    site = next; lsSet('sg_site', keep ? JSON.stringify(next) : null);
    if(siteKnown && JSON.stringify(site) === was) return;
    siteKnown = true; paintSite();
    if(authKnown) route(auth().currentUser);
  }
  function watchSite(){
    db().collection('site').doc('settings').onSnapshot(function(snap){
      if(!snap.exists && snap.metadata && snap.metadata.fromCache) return;    // offline: keep what we had
      var d = snap.exists ? snap.data() : {}, o = {};
      Object.keys(d).sort().forEach(function(k){ o[k] = d[k]; });
      siteChanged(o, true);
    }, function(e){ console.warn('Could not read the site switches', e); siteChanged({}, false); });   // e.g. the new rules aren't published yet
    setTimeout(function(){ if(!siteKnown) siteChanged({}, false); }, 5000);
  }

  // ---------- who gets in ----------
  var authKnown = false, guestTry = null;
  function route(user){
    authKnown = true;
    if(ADMIN){ routeAdmin(user); return; }
    if(!siteKnown) return;                                     // watchSite calls again
    var why = closedWhy();
    if(!why){
      if(shut && opened !== undefined){ location.reload(); return; }    // it was closed while this page was open: start clean
      shut = null; ownerBadge(null); admit(user); return;
    }
    if(user && lsGet('sg_admin') === user.uid){ ownerBadge(why); admit(user); }   // the owner's own browser
    else { shut = why; lock(); screenClosed(why); }
    askAdmin(user, function(yes, err){
      if(closedWhy() !== why || auth().currentUser !== user || err) return;
      if(yes){ if(shut){ shut = null; ownerBadge(why); admit(user); } }
      else if(!shut){ shut = why; ownerBadge(null); lock(); screenClosed(why); }
    });
  }
  function routeAdmin(user){
    if(!user || user.isAnonymous){ if(opened !== undefined){ location.reload(); return; } lock(); screenSignIn(); return; }
    if(provider(user) === 'password' && !user.emailVerified){ lock(); screenVerify(user); return; }
    if(opened === user.uid) return;
    screenLoading();
    askAdmin(user, function(yes, err){
      if(auth().currentUser !== user) return;
      if(yes) open(user);
      else if(err) screenError(err.code === 'unavailable' ? 'You seem to be offline.' : errText(err));
      else screenNothing(user);
    });
  }
  function admit(user){
    if(everyone()){
      if(appUnsub){ appUnsub(); appUnsub = null; }
      if(wantSignIn && (!user || user.isAnonymous)){ lock(); screenSignIn(); return; }
      if(user){ open(user); return; }
      if(opened === null) return;
      if(guestTry) return;
      screenLoading('Opening…');
      guestTry = auth().signInAnonymously().catch(function(e){
        console.warn('Guests can’t use online rooms: switch on Anonymous sign-in in the Firebase console', e);
        root.classList.add('sg-guestonly');
        if(auth().currentUser || !everyone() || closedWhy()) return;
        if(GAME && /[?&]room=/.test(location.search)){ screenSignIn(); return; }   // an invite needs an account then
        open(null);                                            // one-device games still work
      }).then(function(){ guestTry = null; });
      return;
    }
    if(!user){ if(opened !== undefined){ location.reload(); return; } lock(); screenSignIn(); return; }
    if(user.isAnonymous){ auth().signOut(); return; }          // a guest, and guests are no longer welcome
    if(!user.email){ screenError('This account has no email address.'); return; }
    if(provider(user) === 'password' && !user.emailVerified){ lock(); screenVerify(user); return; }
    // Played here before? Open straight away (also works offline); the live check below still runs.
    if(lsGet('sg_admin') === user.uid){ open(user); return; }   // the owner doesn't need approving
    if(lsGet('sg_approved') === user.uid) approve(user);
    else if(opened === undefined) screenLoading();
    watchApplication(user);
  }
  // A guest who has an account after all (the menu's "Sign in" link).
  SGAuth.signIn = function(){ wantSignIn = true; mode = 'signin'; route(auth().currentUser); };

  // ---------- start ----------
  screenLoading();
  var a = auth();
  var redirected = false;
  try{ redirected = sessionStorage.getItem('sg_redirect') === '1'; sessionStorage.removeItem('sg_redirect'); }catch(_){}
  if(redirected) a.getRedirectResult().catch(function(e){ onBody(function(){ screenSignIn(); msg(errText(e)); }); });
  paintSite();
  watchSite();
  a.onAuthStateChanged(route);
  // a password user who confirms their email in another tab: pick it up when they come back
  window.addEventListener('focus', function(){
    var u = a.currentUser;
    if(u && !u.isAnonymous && provider(u) === 'password' && !u.emailVerified && gate && $('g-msg')){
      u.reload().then(function(){ if(a.currentUser.emailVerified) a.currentUser.getIdToken(true).then(function(){ route(a.currentUser); }); }).catch(function(){});
    }
  });
})();
