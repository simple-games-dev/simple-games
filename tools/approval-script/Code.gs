/* ==========================================================================
   Simple Games — approval script (Google Apps Script, runs in the owner's Google account)

   What it does
   - Every minute: looks for new applications to join (Firestore "applications" with
     notified == false), emails each one to YOU (the Google account that runs this
     script), and marks it as notified so it is only emailed once.
   - Its web app page (only you can open it) lists applications with Approve / Reject
     buttons. The email links straight to it.

   Why it is safe
   - The owner address is never in the website: mail goes to whoever runs this script.
   - The web app is deployed "Execute as: Me" + "Who has access: Only myself", so Google
     only opens it for your account; the script checks that again on every call.
   - Approve / Reject are button presses on that page (not plain links), so a link
     someone sends you can't approve anyone by itself.
   - It talks to Firestore with your own Google credentials, so it does not need, and
     the website cannot use, any extra keys.

   Setup: see "Owner approval" in FIREBASE_SETUP.md.
   ========================================================================== */

// The Firebase project id (Firebase console -> Project settings -> Project ID).
const PROJECT_ID = 'ascent-game-92126';

const FS = 'https://firestore.googleapis.com/v1/projects/' + PROJECT_ID + '/databases/(default)/documents';

// ---------- run this once by hand (Run -> setup) ----------
function setup() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'checkNewApplications')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('checkNewApplications').timeBased().everyMinutes(1).create();
  checkNewApplications();
  Logger.log('Ready. New applications will be emailed to ' + owner_());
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
  const url = pageUrl_() + '?email=' + encodeURIComponent(app.email);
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
      '<p style="color:#888;font-size:12px">The page opens only for your Google account. Nothing changes until you press a button there.</p>' +
      '</div>'
  });
}

// ---------- the owner-only page ----------
function doGet(e) {
  assertOwner_();
  const t = HtmlService.createTemplateFromFile('Page');
  t.focus = (e && e.parameter && e.parameter.email) || '';
  return t.evaluate().setTitle('Simple Games: applications');
}

// Called from the page (google.script.run). Returns the fresh list.
function listApplications() {
  assertOwner_();
  const order = { pending: 0, approved: 1, rejected: 2 };
  return query_(null, 300).sort((a, b) =>
    (order[a.status] ?? 3) - (order[b.status] ?? 3) || String(b.createdAt).localeCompare(String(a.createdAt)));
}

function decide(email, status) {
  assertOwner_();
  if (['approved', 'rejected', 'pending'].indexOf(status) < 0) throw new Error('Unknown status');
  if (!/^[^\s@/]+@[^\s@/]+$/.test(String(email))) throw new Error('Bad email');
  patch_(email, {
    status: { stringValue: status },
    decidedAt: { timestampValue: new Date().toISOString() },
    notified: { booleanValue: true }
  });
  return listApplications();
}

// ---------- helpers ----------
function owner_() { return Session.getEffectiveUser().getEmail(); }
function assertOwner_() {
  const me = Session.getActiveUser().getEmail();
  if (!me || me.toLowerCase() !== owner_().toLowerCase()) throw new Error('Only the owner can do this.');
}
function pageUrl_() {
  return PropertiesService.getScriptProperties().getProperty('WEB_APP_URL') || ScriptApp.getService().getUrl();
}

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
