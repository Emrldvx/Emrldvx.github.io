# Kiro

Kiroku, a trading habit tracker: journal, watchlist, analytics and missed-trade review.

A static site, no build step. Works fully offline in the browser once loaded. Optional Google sign-in syncs the journal across devices. Installable on a phone home screen.

## Files
| File | Purpose |
|---|---|
| `index.html` | The page shell: head metadata, fonts, and script order |
| `styles.css` | All styles: colour tokens (light, dark and six palettes, contrast-checked), layout, components, sheets, onboarding, motion |
| `lock.js` | App lock: fingerprint, face or screen-lock unlock through WebAuthn, loaded first so the lock screen shows before the journal |
| `core.js` | State and storage, formatting, hash router, dialog (sheet) helper, toast with Undo, segmented control, count-up |
| `trades.js` | Add and edit trade, trade detail, missed trades, watch item editor |
| `views.js` | Shell (tab bar, sidebar), Today, Journal, Watchlist, swipe rows |
| `stats.js` | Analytics: range control, charts, rules, patterns, report |
| `settings.js` | Settings pages, editors, appearance, backup and CSV, Account and sync screens |
| `onboarding.js` | First-run flow (5 steps) and the sign-in welcome |
| `main.js` | Click and form wiring, sync glue, start-up |
| `cloud.js` | Sign-in and sync engine (Firebase Auth + Firestore), loaded on demand |
| `firebase-config.js` | Firebase web config. `firebase: null` turns sign-in off |
| `firestore.rules` | Security rules: each user can only read and write their own data |
| `manifest.webmanifest`, `icon.svg`, `icon-*.png`, `apple-touch-icon.png`, `favicon-32.png` | Install metadata and icons |
| `privacy.html`, `terms.html` | Legal pages linked from onboarding and About. Have the owner review before launch |

## Design
- **Typeface:** Poppins (400, 500, 600, 700) from Google Fonts.
- **Icons:** Material Symbols Rounded from Google Fonts, loaded as a subset (`icon_names=` in the stylesheet link in `index.html`). When you use a new icon, add its name to that list, keeping it alphabetical. Icon text stays hidden until the font has loaded, so no raw icon names flash on screen.
- **Colour (Hanko):** about 70% deep green (cards, bars), 20% orange (actions, the add button, due items) and 10% light brown (links, active labels, warnings). Dark mode is the default: true black page, green cards, white text. Light mode is a neutral light page with the same accents. Sand (cream) is an extra theme in Settings, Appearance, alongside Plum and Black and white. Every text and fill pair passes WCAG AA (4.5:1). The website uses the same tokens (`welcome/css/tokens.css`); on its dark state the orange button uses a burnt orange with light-brown text.
- **Logo:** the Hanko stamp: a vermilion seal (`#E5472E`) with a cream K on sand (`#F9DBAC`). Sources are `icon.svg` and the `LOGO` constant in `views.js`; the PNG icons are full-bleed squares of the same artwork.
- **Motion:** 140 / 200 / 300 ms, ease-out. Only transform, opacity and SVG strokes animate. With reduced motion on, sheets and pages cross-fade and everything else stops.
- **Navigation:** every view and every open sheet has its own history entry, so the browser or phone Back button closes a sheet or goes up a level. Routes are hash based: `#/today`, `#/journal`, `#/watch`, `#/stats`, `#/settings/...`.

## Onboarding
A new person sees a five-step flow: welcome, account (balance and risk), daily limit, rules, done. It can be skipped from step 2. Existing users and signed-in users never see it. The flag `kiroku_ob` in local storage records that it ran. Settings, About, "Show the welcome tour again" replays it.

## Run locally
Serve the folder with any static server (for example `npx serve`) and open it. Opening `index.html` directly also works for everything except the install metadata. Without a Firebase config the app is device-only.

## Sign-in and sync
- Google sign-in creates the account on first use. Guests can keep using the app on one device.
- Local first: the app always reads and writes the browser first, then mirrors changes to the user's space in Firestore (`users/{uid}/records`, `users/{uid}/images`). Offline edits are kept and sent on reconnect.
- Conflicts resolve per record, last write wins. Deletes sync as tombstones.
- First sign-in on a device with existing local data merges it into the account. Signing out wipes the journal from that browser (it stays in the account).
- Theme and palette stay per device.
- Screenshots are stored as compressed images in Firestore documents (limit about 950 KB each) and are kept in localStorage on each device, so a device with little free storage may hold only the newest ones. The Account screen says when some did not fit.

## Set up Google sign-in (one time)
1. Create a Firebase project (free Spark plan). The Google account needs 2-Step Verification.
2. Authentication → Sign-in method → turn on **Google**.
3. Firestore Database → create in production mode, then paste `firestore.rules` into the Rules tab and publish.
4. Authentication → Settings → Authorised domains → add the production domain (for example `kiro-vert.vercel.app`).
5. Project settings → Your apps → add a Web app and copy its config into `firebase-config.js`.

## Deploy
Import this repo in Vercel as a static site (Framework Preset: Other, no build command). Every push to `main` redeploys.

## App lock (biometric unlock)
Settings, App lock turns on unlock with fingerprint, face or the phone's screen lock. It uses a WebAuthn platform credential (`lock.js`), so it works in Chrome, the Android app and installed iPhone web apps. The credential id is kept in local storage on that phone only; nothing goes to a server. Kiroku locks on open and after the chosen time away (right away, 1 or 5 minutes). It is a gate in front of the journal, not encryption of the data in browser storage. "Can't unlock?" offers a reset that signs out and clears the journal from that phone. The credential is tied to the site address, so the lock must be set up on the production domain.

## Admin, sharing and support access
Three features built on Firestore security rules (`firestore.rules`), so privacy is enforced by the database, not by the app.

| Feature | Where | Who | What they can see |
|---|---|---|---|
| Admin dashboard | `/admin/` | The owner's verified Google account (set in `firestore.rules` and nowhere else) | Per user: name, email, photo, joined, last seen, counts of trades, missed trades and watch items, app version, platform, whether a record is shared, and whether support access is on. Totals, weekly sign-ups, versions. **Not** journals. |
| Support access | Settings, Sharing and privacy | The user turns it on for 7 days | Lets the admin page open that one journal read-only (trades and notes). Every opening writes a line to `users/{uid}/access`, which the user sees in the app. Off by default. |
| Track record link | Settings, Sharing and privacy; viewer at `/track/#<token>` | Anyone who has the link | Trades, win rate, average and total R, plus the extras the user ticked (equity curve, rules score, streaks, best pairs). Never balances, money, notes or screenshots. Revocable, optional expiry. No search, no leaderboard. |

### Turn it on (one time)
1. Firebase console, Firestore Database, Rules: paste the whole of `firestore.rules`, Publish. Until this is done the new pages show "permission denied".
2. Change the owner address in two places if it is not `olayinkus262@gmail.com`: `isAdmin()` in `firestore.rules` and nothing else (the admin page works out access from the rules).
3. Authentication, Settings, Authorised domains: the production domain must already be listed (sign-in needs it).
4. Open `/admin/` on the production site and continue with the owner's Google account.
5. Optional but recommended: Google Cloud console, IAM and Admin, Audit Logs, Cloud Firestore API, turn on **Data Read**. The in-app access list only records openings made through `/admin/`; Cloud audit logs also record anyone who reads the database directly (for example the Firebase console).

Users who have not opened an updated build yet show "—" for counts and join date until they do.

### How the dashboard numbers are made
- **Source:** each signed-in app writes its own account-facts document (`users/{uid}`) on open, when a count changes (at most once a minute) and at least every 15 minutes while open. The dashboard only reads those documents. It never counts journal records.
- **Time:** "last seen" uses the server's clock (`ts`). Older app versions only wrote the phone's clock (`seen`), which the dashboard falls back to.
- **Joined:** from the Google account's creation time, so it is correct for old accounts too once they open the updated app.
- **Coverage:** usage figures and percentages use only accounts that have reported counts, and say so ("3 of 5"). Totals are shown as a minimum until everyone has updated.
- **What is counted:** signed-in accounts only; guests are never recorded. Watching = open (not done) items. Sharing = links that have not expired. Active = last seen within the window.
- **Limit:** counts are written by each user's own app, so a user could edit their own numbers. They are for product insight, not billing or ranking.

### Real join dates for every account (one environment variable)
The browser cannot list other people's sign-in records, so `/api/admin-users` does it on the server and returns only account facts (join date, last sign-in, last activity, name, email, photo). It checks that the caller is signed in as the admin email before answering.
1. Firebase console, Project settings, Service accounts, **Generate new private key**. A JSON file downloads. Keep it private; never commit it.
2. Vercel project, Settings, Environment Variables, add `FIREBASE_SERVICE_ACCOUNT` for Production and paste the whole JSON as the value. Optionally add `ADMIN_EMAIL` if the admin is not `olayinkus262@gmail.com`.
3. Redeploy (Deployments, latest, Redeploy). Reload `/admin/`. The Data quality panel should say **Live**.
With this on, accounts that never opened the updated app still show their true join date and last activity, and accounts that signed in but have no profile document are counted too.

### Flag or block an account
In `/admin/`, every account has a **Moderate** button.
- **Flag**: a marker and a private reason for you. The account keeps working.
- **Block**: cloud writes, sync and sharing stop (enforced by `firestore.rules`, so a modified app cannot get around it). The person can still use the app on their device and export. Existing share links stop working. Tick **Also disable sign-in** to sign them out everywhere and stop them signing in again (needs `FIREBASE_SERVICE_ACCOUNT`).
- **Clear**: removes the flag or block and re-enables sign-in if it was disabled.
- **Notify or not**: *Yes* shows your message on their Today screen (an in-app notice, written to `notices/{uid}`). *No* tells them nothing. A hard block signs them out, so it cannot be combined with a message they can read.
- Where it lives: `moderation/{uid}` (admin only: status, private reason, who, when), `moderation/{uid}/events` (history), `blocked/{uid}` (a marker the rules check; present only while blocked) and `notices/{uid}` (what the person may see). **Publish the current `firestore.rules`** for this to work: until you do, the admin page shows "Missing or insufficient permissions".
- You cannot restrict your own account.

## Sign in with an emailed code
A second way in, next to Google: the person types their email, gets a 6-digit code, types it, and is signed in. It reaches the same account as Google sign-in for the same email address.
- `POST /api/login-code`: emails a code. Stored only as a keyed hash in `loginCodes` (server-only), valid 10 minutes, 5 tries, one per 45 seconds and 6 an hour per email, 20 an hour per address.
- `POST /api/login-verify`: checks the code and returns a Firebase custom token, which the app turns into a normal session. A disabled account cannot sign in this way (see moderation).
- The "Continue with email" button only appears once `/api/status` reports `"emailLogin": true`.

### Turn it on
It needs a way to send email. Set one pair in Vercel, Production, then redeploy:
| Provider | Variables | Note |
|---|---|---|
| Resend | `RESEND_API_KEY`, `MAIL_FROM` = `Kiroku <login@your-domain.com>` | Sending to anyone needs your own domain verified in Resend |
| Brevo | `BREVO_API_KEY`, `MAIL_FROM` = `login@your-domain.com` or a verified single sender | Works with a verified sender address; mail from a free address may land in spam |
`FIREBASE_SERVICE_ACCOUNT` must already be set. Nothing needs to be switched on in Firebase Authentication.

### Activity on the admin page
- **Admin activities** is an append-only log of everything done from `/admin/`: sign-ins (once per browser session), flagging, blocking and clearing (with the reason and whether the person was told), opening a journal, and CSV exports. It is stored in `adminLog` and the security rules refuse any edit or delete from the app, so entries cannot be quietly changed. Each entry shows who did it and when.
- **Account activity** shows who joined in the last 30 days and who was last active in the last 7.
- Publish the current `firestore.rules` for the log to save. Until then the page shows a note and the actions still work.
