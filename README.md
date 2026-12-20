# Quiz Arena — Frontend

A complete React + TypeScript single-page app for the Quiz Arena backend: build quizzes, host live multiplayer rooms, play in real time over Socket.io, and review results and game history afterwards.

The UI is a custom dark "midnight arcade" theme (violet/indigo palette, no CSS framework) built with Vite, React 19, React Router, and `socket.io-client`.

## Requirements

- Node.js 20+ and npm
- A running Quiz Arena backend (default `http://localhost:3000`)

## Quick start

```bash
npm install
cp .env.example .env   # only if .env does not exist yet
npm run dev
```

Open <http://localhost:5173>.

The dev server runs on port **5173** with `strictPort: true`. That port matters: the backend builds invite links as `${APP_BASE_URL}/join/<ROOM_CODE>?t=<INVITE_TOKEN>`, and its `APP_BASE_URL` / `CORS_ORIGINS` must include this origin (the defaults are already `http://localhost:5173`).

### Environment

| Variable             | Default                 | Purpose                                            |
| -------------------- | ----------------------- | -------------------------------------------------- |
| `VITE_API_BASE_URL`  | `http://localhost:3000` | Base URL for REST (`/api/v1/*`) and Socket.io.     |

REST calls go to `${VITE_API_BASE_URL}/api/v1/...`; health checks go to `${VITE_API_BASE_URL}/health`; the socket connects to `${VITE_API_BASE_URL}` with `transports: ['websocket']` and `handshake.auth.token`.

If the backend's `CORS_ORIGINS` does not include `http://localhost:5173`, browser requests will fail even when the backend is healthy.

## Scripts

| Command             | What it does                                        |
| ------------------- | --------------------------------------------------- |
| `npm run dev`       | Start the Vite dev server on port 5173.             |
| `npm run build`     | Type-check (`tsc --noEmit`) and build to `dist/`.   |
| `npm run preview`   | Serve the production build on port 5173.            |
| `npm run typecheck` | Type-check only.                                    |
| `npm test`          | Run the Vitest unit suite (48 tests).               |
| `npm run test:watch`| Run Vitest in watch mode.                           |

## Routes

| Path                | Access        | Description |
| ------------------- | ------------- | ----------- |
| `/`                 | Public        | Landing page with hero preview, public quizzes to play now, how-it-works, and a create-quiz call to action. |
| `/quizzes`          | Public        | Discover public quizzes: search by title/tag, filter by category, pagination. URL-driven state (`?q=`, `?category=`, `?page=`). |
| `/quizzes/:id`      | Public        | Quiz detail. Owners also see the correct answer per question, plus Edit / Delete / Host a live room. |
| `/quizzes/new`      | Signed in     | Quiz editor: title, description, category, tags, visibility, 1–50 questions, 2–4 options each, correct answer, time limit, points. |
| `/quizzes/:id/edit` | Owner         | Same editor, pre-filled. Owner-only. |
| `/quizzes/mine`     | Signed in     | "My quizzes" library with edit, host, delete (blocked with a clear message while a room uses the quiz). |
| `/join/:code`       | Gate          | Invite-link entry: `?t=<token>` redeems the invite and joins the lobby. Bad/expired/rotated invites are explained. |
| `/rooms/:code`      | Gate          | Room page: public preview → join gate → lobby → live question → interlude/reveal → finished. |
| `/history`          | Signed in     | Past games for the current user. |
| `/profile`          | Signed in     | Edit username and avatar URL, with validation and preview. |
| `/users/:id`        | Public        | Public player profile with stats. |
| `/status`           | Public        | Live backend health (`/health`), refreshed every 5 seconds. |
| `/login`, `/register` | Public      | Auth forms; `/login?next=...` returns you to a protected page after signing in. |
| `*`                 | Public        | Friendly 404. |

## What the app does

### Accounts and sessions

- Register, log in, log out. Validation mirrors the backend's strict schemas (username 3–24 chars `[A-Za-z0-9_]`, valid email, password 8–128 chars).
- Server field errors (`EMAIL_TAKEN`, `USERNAME_TAKEN`, `VALIDATION_ERROR` details) are mapped onto the matching inputs; everything else surfaces as a toast or alert with the server's message.
- The session (user, access token, refresh token, expiry timestamps) is kept in a module store and mirrored to `localStorage` under `quiz-arena.session.v1`, so a reload keeps you signed in.
- **Access-token refresh:** the app refreshes proactively shortly before `accessTokenExpiresAt` (and when a tab becomes visible again), and reactively on a `401` with a single retry. Refresh is single-flight within a tab and coordinated across tabs with the Web Locks API (`navigator.locks`, lock name `quiz-arena-auth-refresh`) so the backend's single-use refresh-token rotation never trips over two simultaneous refreshes. If the refresh token is rejected (revoked/reused/expired), the session is cleared and you land back on `/login?next=...` where appropriate.
- `storage` events keep tabs in sync when you log in or out elsewhere.

### Quizzes

- Browse/search/filter public quizzes; owners see their private quizzes in **My quizzes** only.
- Full question builder: add/remove/reorder questions, 2–4 options, pick the correct option, per-question time limit (5–120 s) and points (1–100,000), tag chips (up to 10, max 30 chars), public/private visibility.
- The `correctIndex` field is only present in responses for the quiz owner; the UI shows the correct answer only when the backend sends it.
- Deleting a quiz that is currently used by a lobby/live game is rejected (`QUIZ_IN_USE`) and the message is shown on the detail page.

### Live rooms and gameplay

1. **Host a live room** from a quiz detail page. Options: max players (1–100), invite link lifetime (15 min – 24 h), pause between questions (0, 3, 5, 10, 15, 30 s).
2. **Lobby**
   - Host sees the room code, the invite link/panel (copy link, preview, regenerate — regenerating invalidates the old link immediately, while seated players keep their seats), the player roster, **Start game**, and **Cancel room**.
   - Players wait in the lobby, see the roster, and can leave. If the host disconnects, the backend promotes a player after its grace window; the UI switches that player to host controls while keeping their seat and answering UI.
3. **Joining** via `/rooms/:code` or an invite link. The gate handles: not signed in (sign in / sign up, then return), invite expired/rotated, room full (disabled "Room full" button with capacity explanation), room cancelled, room already started, and room finished.
4. **Question** — countdown computed from server time (`endsAt - serverNow`, adjusted for clock offset), options as large tap targets, optional selection then submit, locked state after answering or timing out, and a live "answered" counter and progress bar.
5. **Reveal / interlude** — correct answer, per-player results table, running leaderboard, and countdown to the next question.
6. **Finish** — winner celebration with confetti (or a tie / no-winner state), final leaderboard, tabs for **Your answers** (player review via `/answers/me`) and, for hosts, **All answers** (`/answers`).
7. **Reconnect** — the socket reconnects with a fresh access token and re-emits `room:join`; the returned `room:state` restores the current phase, selected/answered state, and timers. Reloading mid-game rejoins the same seat. Navigating away or reloading does **not** emit `room:leave`; leaving is always an explicit action.
8. **Finished rooms** — once a room is finished, `room:join` is closed by the backend, so opening or reloading `/rooms/:code` loads results from REST (`GET /rooms/:code/results`, plus `/answers/me` and `/answers` based on role). Non-participants who open a finished room are told they weren't in that game.
9. **Host controls during a game** — hosts who joined as observers watch the live question; hosts who are also players answer like everyone else. Hosts can cancel an active game from the top bar.
10. **Connection status** — a Live / Reconnecting… / Finished pill in the room top bar.

### Post-game, profile, history, status

- Game history (`/history`) lists past games with links into the finished room review.
- Profile editing validates the avatar URL (`http://` or `https://`, max 500 chars) and falls back to generated initials when an avatar fails to load.
- Public profiles show username, avatar, and aggregate stats.
- `/status` polls `/health` and shows API/database/socket status.

## Backend contract notes

The app relies on these backend conventions:

- Error envelope: `{ "error": { "code", "message", "details"? } }`. Only the fields the API defines are used; requests are sent with exactly the fields the API expects (strict Zod schemas reject unknown keys).
- Auth tokens are refreshed with `POST /api/v1/auth/refresh` (`{ refreshToken }`) and rotated on every use.
- Socket acks: `{ ok: true, data }` or `{ ok: false, error: { code, message, details? } }`.
- Server events used: `room:state`, `room:updated`, `host:changed`, `game:started`, `question:start`, `answer:count`, `question:end`, `game:finished`, `room:closed`, plus `connect`/`disconnect`/`connect_error`.
- Client events used: `room:join`, `answer:submit`, `game:start`, `room:leave`.

### Rate limits

Rate limits are enforced by the backend (per IP/window), not by the frontend. The default backend `.env.example` allows 10 auth requests per 15 minutes (shared across register/login/refresh) and 20 room creations per minute. If you see `RATE_LIMITED` errors during development, restart the backend with higher `AUTH_RATE_MAX` / `ROOM_*_RATE_MAX` values for local testing.

## Testing

- `npm test` runs the Vitest suite covering form validation, formatters, and the room state reducer (`src/lib/validation.test.ts`, `src/lib/format.test.ts`, `src/features/room/roomReducer.test.ts`).
- The app was verified end to end against a real backend instance with headless Chromium (Playwright): auth guards, validation errors, refresh-token rotation across two tabs, quiz CRUD, invite regeneration, full multiplayer game flows, mid-game reload/reconnect, host transfer, cancelling/leaving rooms, finished-room reloads through REST, history, profiles, mobile layout, and error states. Those browser scripts are kept outside the repository.

## Project structure

```
src/
  api/client.ts           Typed REST client for every endpoint
  context/                AuthContext (session lifecycle) and ToastContext
  features/room/          Room orchestrator, socket hook, reducer, and views
                          (gate, lobby, question, interlude, finished, invite panel)
  hooks/                  Async data, countdown, document title, health polling
  lib/                    Auth store, refresh coordination, HTTP helpers,
                          socket ack wrapper, errors, formatting, validation, confetti
  pages/                  Route pages (home, discover, editor, detail, my quizzes,
                          history, profile, user profile, status, auth, 404)
  components/             Shared UI, layout (navbar/footer), quiz components
  styles/                 Hand-written CSS (tokens, base, layout, components, pages, room)
  types/                  API and socket payload types
```

## Design notes

- Fonts (`Inter Variable`, `Space Grotesk Variable`) are bundled via `@fontsource-variable`, so no external requests are needed.
- All icons come from `lucide-react`; the only static asset is `public/favicon.svg`.
- Avatar images are plain `<img>` tags with an initials fallback when the URL is missing or fails to load.
- Toast notifications report successful actions and server errors by their backend message, so messages stay consistent with the API.
