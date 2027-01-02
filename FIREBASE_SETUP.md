# Firebase setup — Simple Games

## 0. Point the site at your new Firebase project
Create the project (e.g. `simple-games`), add a **Web app**, create a **Firestore database**, then copy the
`firebaseConfig` it shows you into **`shared/firebase-config.js`** (replace the `FIREBASE_CONFIG` block).
That one file is the only place the config lives — all six games read it, so there is nothing else to change.

## 1. Turn on sign-in (Google + email/password)
Login is required: nothing on the site opens until the visitor is signed in **and** you have approved them.
Firebase console → Build → **Authentication** → Sign-in method:
- **Email/Password** → Enable (leave "Email link" off) → Save.
- **Google** → Enable → pick a support email → Save.
- **Anonymous** → only needed if you switch on "Everyone can play" on the admin page (step 6) and want those
  guests to play online. Otherwise leave it off. The rules refuse guests while only approved accounts may play.

Authentication → **Settings**:
- **User account linking** → keep **"Link accounts that use the same email"** (the default). This is what
  makes one email address = one account, whether the person uses Google or a password.
- **Authorized domains** → make sure `simple-games-dev.github.io` is listed (add it if not). Google
  sign-in is refused on any address not in this list.
- Optional: **Templates** → Email address verification → set the sender name to "Simple Games".

How it works: password accounts must click the link in a verification email first (so nobody can
use someone else's address). Then the site files one application, `applications/<email>`, with
status `pending`. Your approval script (step 6) emails it to you; you press Approve or Reject on the admin page; the
waiting screen opens by itself. An email address can only ever file one application, so a rejected
address can't ask again.

## 2. Publish the rules
Firebase console → Build → Firestore Database → **Rules** → paste `firestore.rules` → **Publish**.

Order when switching on login (do it in one sitting, it takes a few minutes):
1. Step 1 above (sign-in methods).
2. Publish the rules. From this moment the old site can't reach rooms any more, which is intended.
3. Merge the pull request so the site with the sign-in screen goes live.
4. Set up the approval script (step 6), then open the site yourself, sign in, and approve your own
   application from the email. Open rooms from before the switch are lost; just create new ones.

To check the rules locally before publishing (needs Node and Java):
`cd tools/rules-test && npm install && npm test`.

## 3. Restrict the API key to your website
Google Cloud Console → (select the same project) → APIs & Services → **Credentials** →
open "Browser key (auto created by Firebase)":
- **Application restrictions → Websites**, add:
  - `https://simple-games-dev.github.io/*`
  - `http://localhost:*/*` (only while developing; remove later)
- **API restrictions → Restrict key**, allow only: Cloud Firestore API, Firebase App Check API,
  Firebase Installations API, Token Service API, Identity Toolkit API (needed for sign-in).
Save. Changes take a few minutes. If a game stops connecting, check the browser console for a
"referer not allowed" or "API not enabled" message and adjust.

## 4. App Check (stronger than the referrer check)
Firebase console → Build → **App Check** → register your web app with **reCAPTCHA v3**
(create the site key at google.com/recaptcha/admin, domain `simple-games-dev.github.io`).
Leave Firestore in **Monitor** mode for a few days, then click **Enforce**.
The reCAPTCHA *site key* is public by design; keep the *secret key* only in the Firebase console.
Then paste the reCAPTCHA **site key** into `APP_CHECK_SITE_KEY` in `shared/firebase-config.js` — the shared code starts App Check for every game automatically as soon as that value is non-empty.

## 5. Budget alert
Google Cloud Console → Billing → Budgets & alerts → set a small monthly budget with email alerts.

## 6. The admin page and the approval emails (Google Apps Script, free)
The **admin page** is https://simple-games-dev.github.io/simple-games/admin/. It opens only for the owner and keeps
working when the site is off. It has switches for the site, who can play, new requests, online rooms, a message on the
menu and every game, and it is where you approve or reject people.

The owner is whoever has a record `admins/<their email>` in Firestore. The address never appears in the website.
The site can't send email itself, so a small script in **your own Google account** does it, and the same script makes
you the owner. It is free (no Blaze plan); mail goes to whichever account runs it.

**Already have the script?** Publish the new rules (step 2), open the project on script.google.com, replace all of
`Code.gs` with the file from `tools/approval-script/`, save, pick **`setup`** and press Run. There is nothing to deploy.

From scratch, signed in to the Google account that should receive the applications, which must also be an
**Owner** of the Firebase project (Firebase console → Project settings → Users and permissions):
1. Go to **script.google.com** → New project. Name it "Simple Games approvals".
2. Project Settings (gear) → tick **Show "appsscript.json" manifest file in editor**.
3. Back in the editor, replace the contents of `Code.gs` and `appsscript.json` with the files from
   `tools/approval-script/`. Check `PROJECT_ID` at the top of `Code.gs` matches Project settings → Project ID.
4. In the function menu pick **`setup`** → Run. Approve the permissions it asks for (Firestore, send email, run on a
   timer). It makes you the owner, starts a check every minute and logs which address will get the emails.
5. Open the admin page and sign in with that same address.
6. Test: sign up on the site with another address. Within about a minute you get an email "… wants to join"; its button
   opens the admin page at that person.

To add a second owner, or if you would rather sign in with another address: Firestore Database → Data → collection
`admins` → add a document whose ID is the email address in small letters (any field will do).

If the log shows "Cloud Firestore API has not been used in project …", the Google account running
the script isn't an Owner/Editor of the Firebase project; add it under Project settings → Users and permissions.
Free Gmail can send 100 emails a day from scripts, far more than this needs.
