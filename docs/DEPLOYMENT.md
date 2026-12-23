# Deployment checklist

1. Back up MongoDB, review legacy ownership and test a restore. Use separate staging and production replica sets. Restrict database network access to backend egress IPs and require TLS.
2. Set the backend service root to backend. Use Node 24, build with `npm ci --omit=dev` and start with `npm start`. Configure MONGO_URI and a fresh JWT_SECRET in the hosting secret store. Use NODE_ENV=production, the host's PORT and CLIENT_URL=https://notes.example.com. Check /api/health.
3. Set the frontend root to frontend. Install with `npm ci`, build with `npm run build` and serve dist. Set VITE_API_URL=https://api.example.com/api before building. Vercel routing is included. On other hosts rewrite non-file requests to index.html. Never cache API responses.
4. Use HTTPS on both origins and a shared registrable domain. Unrelated provider domains break strict cookies. A same-origin /api reverse proxy also works if it forwards Origin, cookies and Set-Cookie and takes precedence over SPA routing. Keep cookie flags enabled.
5. Check sign-in, reload, logout, private access from another session, link revocation and SPA deep links on staging. Review legal copy, hostname and retention settings before launch.

## Operational limits and troubleshooting

- Startup fails when MongoDB is unreachable, the URI is invalid, credentials lack privileges, indexes conflict or the signing key is too short. Check the selected database, DNS, firewall, Atlas allowlist, TLS and secret settings without printing connection strings.
- A local connection refused usually means mongod is stopped or bound to a different address. The separate local command does not repair or read that database.
- Account deletion needs replica set transactions. A standalone server cannot complete it.
- A 403 or a login loop often means a mismatched browser origin, trailing slash, mixed localhost and 127.0.0.1, unrelated domains or missing HTTPS. Rebuild after changing Vite variables.
- The limiter currently counts by socket IP in process. Before putting it behind a proxy, configure trusted proxy addresses for the actual deployment topology and ensure the proxy replaces spoofed forwarding headers. Use shared rate-limit storage or a gateway for multiple processes. Test 429 responses and avoid a shared proxy-wide limit.
- Search uses escaped substring matching within indexed ownership or visibility scopes. Benchmark with realistic note volume before scaling. Monitor query timeouts and avoid logging share URLs, request bodies, cookies or secrets.
- Keep encrypted backups, plan retention and verify recovery. Rotate any exposed credentials through the provider. A JWT key change ends active sessions.
- If downloads fail during testing, allow the MongoDB binary host or point MONGOMS_SYSTEM_BINARY at an approved compatible mongod executable. Keep test ports free.
- A 404 on refreshing /notes or /s/* indicates a missing SPA rewrite. A blank editor after an asset deploy may require retaining old lazy-loaded chunks until clients refresh.
## Transfer storage

Use Node 24 and a private persistent volume for TRANSFER_DIR, separate from the system disk. Run one server process. Monitor disk space and avoid buffering uploads in the proxy. Rooms do not expire and anonymous users can fill available storage. Verify infrastructure request size and duration limits before advertising large transfers. Do not log room secrets or download tickets.
