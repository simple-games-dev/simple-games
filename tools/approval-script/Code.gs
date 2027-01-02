/* ==========================================================================
   Simple Games — approval script (Google Apps Script, runs in the owner's Google account)

   What it does
   - Every minute: looks for new applications to join (Firestore "applications" with
     notified == false), emails each one to YOU (the Google account that runs this
     script), and marks it as notified so it is only emailed once.
   - Makes you the owner on the website: setup() writes admins/<your email>, which opens
     the admin page (admin/) for you. The email's button goes there, and that is where you
     approve or reject.

   Why it is safe
   - The owner address is never in the website: mail goes to whoever runs this script.
   - The admin page only works for a verified sign-in with that address (firestore.rules).
   - Opening the link changes nothing by itself: you press a button on the page.
   - It talks to Firestore with your own Google credentials, so it does not need, and
     the website cannot use, any extra keys.

   It used to have its own web page for approving. Google often refuses to open those on a
   phone with several Google accounts ("unable to open the file at this time"), so that page
   is gone. An old deployment or Page file in your script project can simply be deleted.

   Setup: see "Owner approval" in FIREBASE_SETUP.md.
   ========================================================================== */

// The Firebase project id (Firebase console -> Project settings -> Project ID).
const PROJECT_ID = 'ascent-game-92126';

// The admin page of the website.
const ADMIN_PAGE = 'https://simple-games-dev.github.io/simple-games/admin/';

const FS = 'https://firestore.googleapis.com/v1/projects/' + PROJECT_ID + '/databases/(default)/documents';

// ---------- run this once by hand (Run -> setup) ----------
function setup() {
  call_('patch', FS + '/admins/' + encodeURIComponent(owner_().toLowerCase()), { fields: { owner: { booleanValue: true } } });
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'checkNewApplications')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('checkNewApplications').timeBased().everyMinutes(1).create();
  checkNewApplications();
  Logger.log('Ready. New applications will be emailed to ' + owner_() + ', and that account opens ' + ADMIN_PAGE);
}

// ---------- every minute ----------
function checkNewApplications() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;            // the previous run is still going
  try {
    const rows = query_({ fieldFilter: { field: { fieldPath: 'notified' }, op: 'EQUAL', value: { booleanValue: false } } }, 20);
    rows.forEach(app => {
      sendEmail_(app);
      patch_(app.email, { notified: { booleanValue: true } });
    });
  } finally {
    lock.releaseLock();
  }
}

function sendEmail_(app) {
  const url = ADMIN_PAGE + '?email=' + encodeURIComponent(app.email);
  const who = app.name ? app.name + ' (' + app.email + ')' : app.email;
  const how = app.provider === 'google.com' ? 'Google' : 'email + password';
  MailApp.sendEmail({
    to: owner_(),
    name: 'Simple Games',
    subject: 'Simple Games: ' + who + ' wants to join',
    body: who + ' asked to join Simple Games (signed in with ' + how + ').\n\nApprove or reject: ' + url,
    htmlBody:
      '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5">' +
      '<p><b>' + esc_(who) + '</b> asked to join Simple Games.</p>' +
      '<p style="color:#555">Signed in with ' + esc_(how) + (app.createdAt ? ' on ' + esc_(fmt_(app.createdAt)) : '') + '.</p>' +
      '<p><a href="' + esc_(url) + '" style="display:inline-block;background:#F5B342;color:#1A1206;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">Approve or reject</a></p>' +
      '<p style="color:#888;font-size:12px">Sign in there with this email address. Nothing changes until you press a button there.</p>' +
      '</div>'
  });
}

// ---------- helpers ----------
function owner_() { return Session.getEffectiveUser().getEmail(); }

function call_(method, url, body) {
  const res = UrlFetchApp.fetch(url, {
    method: method,
    contentType: 'application/json',
    payload: body ? JSON.stringify(body) : undefined,
    headers: {
      Authorization: 'Bearer ' + ScriptApp.getOAuthToken(),
      'x-goog-user-project': PROJECT_ID      // bill/quota the call to the Firebase project, not the script's own
    },
    muteHttpExceptions: true
  });
  const code = res.getResponseCode();
  if (code >= 300) throw new Error('Firestore ' + method + ' failed (' + code + '): ' + res.getContentText().slice(0, 500));
  return JSON.parse(res.getContentText() || '{}');
}

function query_(where, limit) {
  const q = { from: [{ collectionId: 'applications' }], limit: limit };
  if (where) q.where = where;
  return call_('post', FS + ':runQuery', { structuredQuery: q })
    .filter(r => r.document)
    .map(r => {
      const f = r.document.fields || {};
      const v = k => f[k] ? (f[k].stringValue ?? f[k].booleanValue ?? f[k].timestampValue ?? null) : null;
      return {
        email: decodeURIComponent(r.document.name.split('/').pop()),
        name: v('name') || '',
        provider: v('provider') || '',
        status: v('status') || 'pending',
        createdAt: v('createdAt') || '',
        decidedAt: v('decidedAt') || ''
      };
    });
}

function patch_(email, fields) {
  const mask = Object.keys(fields).map(k => 'updateMask.fieldPaths=' + k).join('&');
  call_('patch', FS + '/applications/' + encodeURIComponent(email) + '?' + mask + '&currentDocument.exists=true', { fields: fields });
}

function fmt_(iso) { return Utilities.formatDate(new Date(iso), Session.getScriptTimeZone(), 'd MMM yyyy, HH:mm'); }
function esc_(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
