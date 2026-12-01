# Varispeed Studio

A full-stack web app for playing music **varispeed**: speed and pitch change together, like a
tape deck or turntable (0.8× = slower *and* lower, "slowed"; 1.25× = faster *and* higher, "nightcore").

* Load an audio file from your computer — it is decoded and analysed **in the browser** and never uploaded.
* The app detects the tempo (BPM), plays the file at any speed from 0.5× to 2×, and shows the
  resulting pitch shift in semitones and the new tempo.
* Tracks (metadata only), tags, presets and listening history are stored in PostgreSQL per user.
* The Mix planner ranks which tracks can be beat-matched to each other and orders a whole set.
* The Stats page summarises listening habits and fits a regression line.

**Demo account:** `demo` / `demo1234` (created by `seed.sql`, with a few presets and no songs).
Add real songs on the Player page: open a file, then **Add track**. The track's details go to the
database; the audio itself is kept in the browser (IndexedDB, `public/js/audio-cache.js`), so the
**▶ Play** button in the Library works without choosing the file again — in that same browser.
The **Use the demo loop** button synthesises a 96 BPM drum loop for testing without any music files.

## Project layout

```
Dockerfile, docker-entrypoint.sh, render.yaml   deployment (Render Blueprint)
schema.sql                                      tables, keys, constraints, indexes
seed.sql                                        demo account + presets
public/                                         web root (only this folder is served)
  index.html, css/style.css
  js/main.js        entry point, view switching
  js/api.js         the one central API client (fetch + async/await, CSRF header, errors)
  js/ui.js          safe DOM helpers (textContent only) + status messages
  js/bpm.js         JS algorithm: tempo detection
  js/varispeed.js   speed <-> semitone maths
  js/charts.js      canvas charts (waveform, line, bars, scatter)
  js/audio-files.js SHA-256 of files, demo-loop synthesis, WAV encoder
  js/audio-cache.js keeps audio files in the browser (IndexedDB), keyed by SHA-256
  js/auth.js, player.js, library.js, mix.js, stats.js   one module per view
  api/index.php     single entry point of the JSON API
src/                PHP classes, outside the web root (one class per file)
  Core/          Database (only DB-specific code), Router, Request, Response, Session, Validator, HttpException
  Repositories/  all SQL: User, Track, Tag, Preset, Play
  Services/      rules and algorithms: Auth, Track, Preset, Mix, Stats
  Controllers/   HTTP layer only (no SQL, no HTML)
  App.php        wiring + routes + error handling
test/bpm.test.mjs   node test of the BPM detector on synthetic beats
```

## Database (schema.sql)

| Table | Purpose | ON DELETE |
|---|---|---|
| `users` | accounts (bcrypt `password_hash`) | — |
| `tracks` | metadata of a local file (title, artist, SHA-256, duration, BPM) | CASCADE from users: a library belongs to its owner |
| `tags` | shared tag names | — |
| `track_tags` | **many-to-many** tracks ↔ tags | CASCADE from both sides: a link without either end is meaningless |
| `presets` | saved speeds per user | CASCADE from users |
| `plays` | listening history (rate, time) | CASCADE from tracks; **SET NULL** from presets (the listen still happened) |

Constraints: NOT NULL, UNIQUE (`username`, `email`, `(user_id, file_hash)`, `(user_id, name)`, tag `name`),
CHECK (BPM 40–250, rate 0.5–2.0, duration > 0, username pattern, lower-case tags).
Indexes on every foreign key / filter column (`tracks.user_id`, `(user_id, title)`, `track_tags.tag_id`, …).
Both SQL files are idempotent, so the container applies them on every start.

## API (JSON)

All routes are under `api/index.php`. Every POST/PUT/DELETE must send the `X-CSRF-Token` header
(the token comes from `GET /auth/me` and the login/logout responses).

| Method & path | Description | Success |
|---|---|---|
| `GET /auth/me` | current user (or null) + CSRF token | 200 |
| `POST /auth/register` `{username,email,password}` | create account and log in | 201 |
| `POST /auth/login` `{username,password}` | log in | 200 |
| `POST /auth/logout` | log out | 200 |
| `GET /tracks?q=&tag=&sort=&page=&per_page=` | **search, filter, sort, paginate** the library | 200 |
| `GET /tracks/lookup?hash=` | is this file already in the library? | 200 |
| `GET /tracks/{id}` · `POST /tracks` · `PUT /tracks/{id}` · `DELETE /tracks/{id}` | CRUD | 200/201 |
| `GET /tags` | tags in use, with counts | 200 |
| `POST /plays` `{track_id, rate, preset_id?}` | log a listen | 201 |
| `GET /presets` · `POST /presets` · `DELETE /presets/{id}` | speed presets | 200/201 |
| `GET /mix/matches/{id}?rate=&max_shift=` | beat-match ranking | 200 |
| `POST /mix/order` `{track_ids:[...]}` | optimal set order | 200 |
| `GET /stats` | statistics + regression | 200 |

Errors: `{"error": "readable message"}` with 400 (invalid input), 401 (not logged in / wrong password),
403 (bad CSRF token), 404 (not found or not yours), 405 (wrong method), 409 (duplicate / conflict), 500.
Internal errors are written to the server log and never shown to users.

## Algorithms

**JavaScript – tempo detection (`public/js/bpm.js`).** Mono mix → energy of 1024-sample frames
(hop 256) → onset strength (positive jumps in log energy) → autocorrelation for every lag between
60 and 200 BPM → mild log-normal preference for ~120 BPM to reduce half/double-tempo errors →
parabolic interpolation around the peak for sub-frame accuracy. The autocorrelation curve is drawn
as a chart; ÷2 / ×2 buttons fix octave errors.

**PHP – beat matching (`src/Services/MixService.php`).** Varispeed at rate *r* multiplies tempo by
*r* and shifts pitch by 12·log₂(*r*) semitones. To make track B follow track A:
*bpm_B · r = bpm_A · k* with *k* ∈ {1, ½, 2} (same, half, double time); the *k* needing the
smallest pitch shift wins. `matches()` ranks all tracks by that shift.
`orderSet()` orders a set to minimise the total shift between neighbours (an open travelling-salesman
path): nearest-neighbour from every start track, improved with 2-opt.

**PHP – statistics (`src/Services/StatsService.php`).** Mean, median, standard deviation and
histogram of chosen speeds; least-squares regression *speed = a + b·BPM* with r². The Player uses
the fitted line to suggest a speed for a newly loaded track.

## Security

* SQL injection: only prepared statements (`Database::run`), sort column from a whitelist, LIKE wildcards escaped.
* XSS: the front end inserts data only with `textContent` (`ui.js`); JSON responses send `nosniff`.
* Sessions: `session_regenerate_id` on login, HttpOnly + SameSite=Lax (+ Secure on HTTPS) cookie.
* CSRF: per-session token required on every state-changing request.
* Access control: every track/preset query includes `user_id`, so users only reach their own data.
* Passwords: `password_hash` / `password_verify`; same error for unknown user and wrong password.
* Secrets: the database URL comes from the `DATABASE_URL` environment variable (set by Render).

## Run locally

Requirements: PHP 8.1+ with `pdo_pgsql`, PostgreSQL.

```bash
createdb varispeed
psql varispeed -f schema.sql -f seed.sql
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/varispeed php -S localhost:8000 -t public
```
Open http://localhost:8000. (Locally the `src/` folder is found at `../../src` from `public/api/`, the same
relative path as in the Docker image.)

Tempo detector test: `node test/bpm.test.mjs`

## Deploy on Render

1. Push this folder (with `render.yaml` at the top level) to GitHub.
2. Render → **New → Blueprint** → pick the repo. It creates the PostgreSQL database and the web service,
   and passes `DATABASE_URL` to the app.
3. On start, `docker-entrypoint.sh` applies `schema.sql` and `seed.sql` automatically.
   Note: Render allows only one free database per account.
