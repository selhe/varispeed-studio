-- Varispeed Studio schema. Applied on every start by docker-entrypoint.sh,
-- so every statement is idempotent (IF NOT EXISTS).

-- Accounts. Passwords are stored only as password_hash() output.
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  username      VARCHAR(30)  NOT NULL UNIQUE CHECK (username ~ '^[A-Za-z0-9_]{3,30}$'),
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- A track is metadata only: the audio file stays on the user's computer and is
-- recognised again by its SHA-256 hash.
-- ON DELETE CASCADE: a library belongs to its owner, so deleting the user deletes it.
CREATE TABLE IF NOT EXISTS tracks (
  id           SERIAL PRIMARY KEY,
  user_id      INTEGER      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  title        VARCHAR(200) NOT NULL,
  artist       VARCHAR(200) NOT NULL DEFAULT '',
  file_hash    CHAR(64)     NOT NULL,
  duration_sec NUMERIC(8,2) NOT NULL CHECK (duration_sec > 0),
  bpm          NUMERIC(5,1)          CHECK (bpm BETWEEN 40 AND 250),   -- NULL until detected
  created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, file_hash)            -- the same file is added to a library only once
);
CREATE INDEX IF NOT EXISTS idx_tracks_user  ON tracks (user_id);
CREATE INDEX IF NOT EXISTS idx_tracks_title ON tracks (user_id, title);

-- Tags are shared by everyone (e.g. "shoegaze"); tracks <-> tags is the many-to-many.
CREATE TABLE IF NOT EXISTS tags (
  id   SERIAL PRIMARY KEY,
  name VARCHAR(40) NOT NULL UNIQUE CHECK (name = LOWER(name) AND LENGTH(name) > 0)
);

-- ON DELETE CASCADE on both sides: a link means nothing once either end is gone.
CREATE TABLE IF NOT EXISTS track_tags (
  track_id INTEGER NOT NULL REFERENCES tracks (id) ON DELETE CASCADE,
  tag_id   INTEGER NOT NULL REFERENCES tags (id)   ON DELETE CASCADE,
  PRIMARY KEY (track_id, tag_id)
);
CREATE INDEX IF NOT EXISTS idx_track_tags_tag ON track_tags (tag_id);

-- Saved varispeed settings, e.g. "Slowed" = 0.80x.
-- CASCADE: presets are personal settings of their owner.
CREATE TABLE IF NOT EXISTS presets (
  id      SERIAL PRIMARY KEY,
  user_id INTEGER     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name    VARCHAR(40) NOT NULL,
  rate    NUMERIC(4,3) NOT NULL CHECK (rate BETWEEN 0.5 AND 2.0),
  UNIQUE (user_id, name)
);
CREATE INDEX IF NOT EXISTS idx_presets_user ON presets (user_id);

-- One row per listen, used for the statistics page.
-- CASCADE from tracks: history of a deleted track is meaningless.
-- SET NULL from presets: the listen still happened even if the preset is later deleted.
CREATE TABLE IF NOT EXISTS plays (
  id        SERIAL PRIMARY KEY,
  track_id  INTEGER      NOT NULL REFERENCES tracks (id)  ON DELETE CASCADE,
  preset_id INTEGER               REFERENCES presets (id) ON DELETE SET NULL,
  rate      NUMERIC(4,3) NOT NULL CHECK (rate BETWEEN 0.5 AND 2.0),
  played_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_plays_track ON plays (track_id);
