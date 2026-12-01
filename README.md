# Varispeed Studio

Play songs faster or slower like a tape deck: speed and pitch change together
(0.8× = slower and lower, 1.25× = faster and higher).

- Open a song from your computer. It is analysed in the browser and never uploaded.
- The app detects the tempo (BPM), plays at 0.5×–2×, and shows the pitch shift and new tempo.
- **Add track** saves the song's details to your library. The audio is kept in your browser,
  so **▶ Play** in the Library works next time (same browser only).
- **Download at this speed** saves the song as a WAV at the chosen speed.
- **Mix** ranks which songs can be beat-matched and orders a set. **Stats** shows your listening habits.

Demo login: `demo` / `demo1234`. The **Use the demo loop** button makes a test beat, so no music files are needed.

## Algorithms
- **JS – tempo detection** (`public/js/bpm.js`): loudness jumps → autocorrelation → best beat period.
- **PHP – beat matching** (`src/Services/MixService.php`): rate *r* shifts pitch by 12·log₂(*r*) semitones;
  finds the rate (same, half or double tempo) with the smallest shift, and orders a set with
  nearest neighbour + 2-opt.
- **PHP – statistics** (`src/Services/StatsService.php`): mean, median, std dev, histograms,
  linear regression of speed vs BPM.

## Folders
- `public/` – web root: `index.html`, `css/style.css`, `js/` (one module per view, `api.js` = the only fetch client), `api/index.php` (API entry)
- `src/` – PHP classes, one per file: `Core/` (Database, Router, Session, Validator…), `Repositories/` (all SQL), `Services/` (rules + algorithms), `Controllers/` (HTTP only)
- `schema.sql` – 6 tables (tracks ↔ tags is many-to-many), keys, constraints, indexes
- `seed.sql` – demo account, presets, 14 labelled sample tracks with tags and plays (details only, no audio)

## API (JSON, under `api/index.php`)
`/auth/me|register|login|logout`, `/tracks` (GET with `q`, `tag`, `sort`, `page`; POST/PUT/DELETE),
`/tracks/lookup?hash=`, `/tags`, `/plays`, `/presets`, `/mix/matches/{id}`, `/mix/order`, `/stats`.
Errors return `{"error": "..."}` with 400, 401, 403, 404, 405, 409 or 500.

## Security
Prepared statements only · data shown with `textContent` · CSRF token on every change ·
bcrypt passwords · new session id on login · users only reach their own data · DB URL from an env variable.

## Run locally
```bash
createdb varispeed
psql varispeed -f schema.sql -f seed.sql
DATABASE_URL=postgresql://USER:PASS@localhost:5432/varispeed php -S localhost:8000 -t public
```
Tempo test: `node test/bpm.test.mjs`

## Deploy (Render)
Push to GitHub, then Render → **New → Blueprint** (or a Docker web service with `DATABASE_URL` set).
Tables and demo data are created automatically on start.
