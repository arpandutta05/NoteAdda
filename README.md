# NoteAdda · Notepad

NoteAdda is a React and Express notebook backed by MongoDB. Register for a private workspace, write with the Tiptap editor, and organize notes with categories, tags, pins, favorites, archive and trash. Explore lists explicitly published writing. Unlisted links work without an account.

On a public frontend without VITE_API_URL, NoteAdda keeps all navigation visible, with browser storage and read-only snapshot sharing available. Accounts, public feeds and transfer rooms need a separately hosted API.

## Run in VS Code

Use Node 24 LTS and npm. Open the project root in PowerShell. Install the locked dependencies once on a fresh checkout.

```powershell
npm.cmd ci
npm.cmd --prefix backend ci
npm.cmd --prefix frontend ci
```

For a local development workspace, run these in **separate terminals**.

```powershell
npm.cmd --prefix backend run local
```

```powershell
npm.cmd --prefix frontend run dev -- --strictPort
```

Open http://localhost:5173 and register. Use localhost consistently. The local command starts a single-member MongoDB replica set using mongodb-memory-server-core and WiredTiger. The first launch downloads a MongoDB binary (allow about 1 GB for the download and additional disk space for extraction and data). It uses backend/.local-db, prefers port 27028 and generates a fresh signing key per launch. Sign in again after restarting. Use Ctrl+C to stop. Local database access is unauthenticated on loopback. Only use this mode on a trusted development computer. It ignores backend/.env and does not contain your original notes.

## Run against your own database

Use a replica set for account deletion transactions. For Atlas, create a database user restricted to the intended database, grant the application read/write and index creation privileges there, allow the backend's outbound IP addresses in Network Access and copy the driver URI into backend/.env. Specify the database name in the URI and URL-encode reserved characters in credentials. Preserve existing settings. Do not put secrets in frontend files.

```powershell
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
if (!(Test-Path frontend/.env)) { Copy-Item frontend/.env.example frontend/.env }
```

| Variable | Purpose |
| --- | --- |
| MONGO_URI | Backend MongoDB driver URI, required |
| JWT_SECRET | Random private signing key of at least 32 characters, required |
| CLIENT_URL | Exact browser origin, default http://localhost:5173, no trailing slash |
| NODE_ENV | development locally, production for HTTPS |
| PORT | API port, default 5000 |
| VITE_API_URL | Public API base, default http://localhost:5000/api |

If the signing key is missing, generate one locally without printing it. Run only for initial setup with a blank JWT_SECRET line.

```powershell
node -e "const fs=require('fs'),p='backend/.env',s=fs.readFileSync(p,'utf8');if(/^JWT_SECRET=\r?$/m.test(s))fs.writeFileSync(p,s.replace(/^JWT_SECRET=\r?$/m,'JWT_SECRET='+require('crypto').randomBytes(48).toString('hex')))"
```

Stop the local launcher first. Run the frontend as above and start the configured API in a second terminal.

```powershell
npm.cmd --prefix backend start
Invoke-RestMethod http://localhost:5000/api/health
```

Run the health check in another terminal. The backend connects and creates indexes before listening. Startup failure leaves the API offline.

### Legacy data

The original notes collection held unowned plain text. These records stay untouched and invisible. Never assign them to the first registrant. Back up the database and verify ownership independently before any transfer. For each verified record, import the text through the owner's workspace as a new private note, compare the saved text and retain the original for rollback. Do not render historical text as trusted HTML. No automatic migration or destructive index synchronization runs.

## Writing and sharing

- Ctrl/Command+Alt+N creates a note in the workspace. Ctrl/Command+S saves. Tiptap supports undo, redo and basic formatting shortcuts.
- New note immediately creates a private record. Autosave waits 800 ms and serializes writes in the open editor. Avoid simultaneous edits in multiple tabs. The last successful write wins.
- Pending edits are stored in session storage for same-tab recovery when available. Reopen the same note to recover after a reload. Closing a tab can lose this copy. There is no full offline mode.
- Import .txt or .md as literal text up to 30 KB. Export text or Markdown, or choose Print / PDF and select Save as PDF. Markdown conversion may omit formatting. Settings exports a JSON backup including trash and active sharing identifiers. Keep it private.
- Publishing exposes the note, author username, category, tags and subsequent edits. Unlisted notes require the link. Making a note private, archiving it or trashing it revokes the link. Restoration keeps it private. Copies already made by visitors cannot be recalled.
- Log out revokes all sessions. Normal sessions last eight hours. Remember me lasts 30 days. Password changes revoke earlier sessions.

## Source map

```text
backend/
  app.js                     Express middleware and session verification
  server.js, local.js        Configured and local startup
  config/db.js               MongoDB connection and indexes
  models/Note.js, User.js    Mongoose documents
  routes/account.js          Account, preferences and authentication
  routes/notes.js, public.js Owner operations and anonymous reads
  services/notes.js          Sanitization, plain text and paging
  validators/index.js        Zod input schemas
  tests/api.test.js          Supertest isolation and lifecycle checks
  tests/browser.cjs          Edge smoke test against built assets
frontend/
  index.html, vercel.json    Vite entry and SPA routing
  public/alps.svg            Original landing illustration
  src/main.jsx, App.jsx      React entry, router, landing and static pages
  src/Account.jsx            Authentication and settings
  src/ui.jsx, styles.css     Axios, dialogs, notifications and themes
  src/components/
    NoteList.jsx             Workspace, discovery and reader
    NoteEditor.jsx           Lazy-loaded rich text editor
docs/API.md                  HTTP contract
docs/DEPLOYMENT.md           Hosting and operations
eslint.config.mjs            Lint rules
```

Each package has its own manifest and lockfile. The root package supplies development tools. Backend and frontend each have an environment template.

## Verification

Stop other servers on 5000 and 4178 first. Browser tests use Microsoft Edge and a default local frontend build. They block external browser requests. Both test programs start disposable replica sets and ignore the configured database. The first run requires download access.

```powershell
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run smoke
npm.cmd --prefix backend audit
npm.cmd --prefix frontend audit
```

API checks cover authentication, expired tokens, session revocation, case-insensitive duplicates, sanitization, ownership, search, publication, revocation, trash, password change and account deletion. Browser checks cover registration, a 375px viewport, theme selection, writing, reload persistence, sharing and restore. Also manually test target devices, keyboard navigation, printing and hosted cookie behavior before release.

See [API](docs/API.md) and [deployment and troubleshooting](docs/DEPLOYMENT.md).

Built by [Arpan Dutta](https://arpandutta.vercel.app) · [GitHub](https://github.com/arpandutta05)
## No-login notes and transfers

Open /device to write without registration. Device notes stay in localStorage in this browser profile and origin, separate from account notes. They are readable by anyone using that profile. Clearing site data or closing a private browsing session can erase notes. Export important writing. Browser storage limits apply.

Open /transfer and choose Create room. You can optionally start with a message or file. Give the five-character code only to people you trust. Anyone with it can join without signing in, read earlier messages, download all files and post. After joining, choose Set name to add an optional room display name. Edit name changes it on earlier messages and files too. Save a blank name to reset to Host or Guest. Names are visible to room members and are not verified identities. Send files with Attach file or drag one onto the composer. Ctrl/Command+Enter sends a message. Messages above 8 KiB appear as downloadable text. There are no application caps on file size, room size, item count, participant count or room duration. Available disk, browser capacity and upstream network constraints still apply. Incorrect-code throttling and request rate limits remain enabled. Room presence lists sessions active in the last 20 seconds. The lobby counts other Transfer tabs seen within 16 seconds.

Reloading restores membership in the same tab. The host can return to the lobby and resume a room from the same browser profile. Clearing browser data loses host controls. Leaving as a guest does not delete your messages. Rooms close when the host ends them or after 30 minutes without a join, rename, upload, message, preview or download. Status polling does not extend the timer. Anyone with the code can join and read the history. Only share with trusted people. Content is not end-to-end encrypted.

Node 24 is recommended. The server uses built-in node:sqlite for room metadata and streams attachments to private disk storage. MongoDB still stores account notes. Local, configured and nearby instances use separate backend/.transfers subdirectories. Set TRANSFER_DIR to a private persistent directory for the configured server. Use one process per directory. Never expose this directory as static files. Monitor free disk and keep transfers on a dedicated volume, especially before allowing anonymous uploads. Reverse proxies and hosting services may impose body size and timeout limits.

### Multiple devices on a trusted private network

From the root run `npm.cmd run nearby`. This builds the frontend and starts a separate transfer-only HTTP service on the first private IPv4 interface, port 5180. Open the printed /nearby address on all devices. This is separate from /transfer. For a different local interface, run `node backend/nearby.js YOUR_PRIVATE_IPV4` after building. Do not expose this listener to the internet. Use only on trusted Wi-Fi for non-sensitive content. HTTP can be intercepted or modified. Stop with Ctrl+C. For remote use prefer the normal /transfer route over HTTPS.

With the development servers running, `node backend/tests/guest.cjs` tests isolated Edge sessions on localhost. It uses dummy browser-local notes and a temporary transfer.

### Share a note without a sign-in

Choose Share on a card or in the editor. Send text prepares a copy for WhatsApp or the system share menu on supported browsers. You choose the recipient and send it yourself. Use Save TXT for longer messages.

Read-only link creates a fixed copy for a device note (up to 5,700 UTF-8 bytes including markup and title). The URL fragment contains the copy. Anyone with it can read or forward it, even after the original is deleted. For account notes, create an unlisted link to show future edits and revoke it in the editor. A localhost link works only on this computer. Use direct text sharing until the site has a reachable URL.

### Sticky board

Select a colored plus to create a note. Drag a paper or tap its four-arrow button and then a destination. Focus the move button and press the arrow keys for small adjustments, or Shift plus an arrow for larger steps. Tap the body to edit. Tidy up arranges the displayed notes into rows if they overlap. Positions are stored in this browser for each workspace and column count. They do not sync between devices. Sorting switches to the ordered list view.

With the local frontend running, run node backend/tests/board.cjs to check dragging, tap placement, reload persistence and mobile layout in an isolated Edge profile.

### Hosted NoteAdda

The [public site](https://noteadda.vercel.app) uses the frontend directory as its Vercel project root. Set VITE_API_URL to /api at build time, configure a private Blob store with BLOB_READ_WRITE_TOKEN and set a random JWT_SECRET on the server. Keep both secrets out of Vite variables and source control. The function in frontend/api uses frontend/server for accounts, notes and rooms. Its data is separate from the local backend. Device notes remain in the originating browser.

Uploads use 3 MiB chunks. Hosting quotas apply. Expired rooms lose access immediately. Stored files are cleaned up on access or during a later sweep. Monitor usage, especially during active polling. Presence and request counters are per function instance.

With Edge and the backend test dependencies installed, run `node backend/tests/hosted.cjs https://noteadda.vercel.app` to exercise the live site. This creates a temporary account and room and attempts to remove both on exit.
