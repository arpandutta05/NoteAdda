# HTTP API

Prefix all paths with /api. Send JSON, credentials and the X-Notepad header set to 1 for mutations. Browser origins must match CLIENT_URL. The server uses HttpOnly, SameSite=Strict cookies, an origin check and a required non-simple header on writes. Secure cookies are required in production. JSON bodies are capped at 1 MB.

| Method and path | Request or result |
| --- | --- |
| GET /health | ready boolean |
| GET /auth/available?username=... | available boolean |
| POST /auth/register | username, password, optional email and remember. Returns 201 and signed-in profile |
| POST /auth/login | username, password, optional remember. Returns profile |
| POST /auth/logout | Revokes all current tokens, 204 |
| GET /auth/me or /users/profile | Current account only |
| PATCH /auth/password | current and password. Reissues session, 204 |
| PATCH /users/profile | displayName, email or avatar (small PNG, JPEG or WebP data URI) |
| PATCH /users/preferences | theme (light, dark, system), size (14–26), color, discover (show publish option) |
| DELETE /users/account | current password in current and normalized username in confirm. Transactional, 204 |
| GET /notes | Owner page of items and more |
| GET /notes/filters | Owner tags and categories |
| POST /notes | Private note, 201 |
| GET or PATCH /notes/:id | Read or edit an owned note |
| DELETE /notes/:id | Trash and revoke |
| PATCH /notes/:id/restore | Restore from trash |
| DELETE /notes/:id/permanent | Erase trashed note |
| PATCH /notes/:id/visibility | visibility of private, unlisted or public. Non-private requests issue a new shareId |
| GET /public/notes | Published feed |
| GET /public/users/:username | Published notes by author |
| GET /public/notes/:shareId | Published or unlisted note |

Registration and login accept 3–30 ASCII letters, digits or underscores, normalized to lowercase. Passwords require at least 10 characters and at most 72 UTF-8 bytes. Confirmation is checked in the registration form.

Editable note fields are title (200), content (200000 characters of HTML), category (50), tags (20 strings up to 32 characters), color (cream, mint, lilac, sky, peach, rose), isPinned, isFavorite and isArchived. Duplicate by posting a copy of editable content. Server derives plainText. Public responses omit owner IDs, account details and private flags.

List parameters include page (one-based, 12 per page), q (literal substring up to 100 characters), tag, category and sort (new, old, title). Owner view accepts All notes, Recent, Pinned, Favorites, Archive, Trash and Export. Export includes archived and deleted notes.

Expect 400 invalid input, 401 missing or expired session, 403 origin/header or verification failure, 404 missing or inaccessible record, 409 duplicate, 413 oversized body, 429 throttling and 500 generic failure. Some errors use plain HTTP status text.

## Anonymous transfer rooms

Room operations use POST under /api/transfers. Create with /create or /join with a five-character code. Keep the returned token private. Supply the code as X-Code and the token as X-Transfer on room calls. Use /status with after (last seen item ID) for incremental history and active members. Send /upload as application/octet-stream with URL-encoded filename X-Name and X-Text set to 1 for text. Download with /receive using an item id. Use /leave to invalidate membership or /cancel as host to end the room. There is no timer. The host closes the room to delete its contents. Follow the more flag on /status using the last seen ID to read additional batches. For browser downloads, POST /download with an item id, then GET /download/:ticket using the returned single-use ticket. Do not log download URLs.

POST /api/transfers/name with a name string to set the current member?s display name (up to 40 characters). An empty string restores the default label. The names field on /status maps member IDs to their current names. Names stay with the room history until the host ends the room.
