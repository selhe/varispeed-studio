
-- User accounts (passwords stored as hashes only)
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  username      VARCHAR(30)  NOT NULL UNIQUE CHECK (username ~ '^[A-Za-z0-9_]{3,30}$'),
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Song details only; the audio stays in the browser, matched by file hash.
-- CASCADE: a user's library is deleted with the user.
CREATE TABLE IF NOT EXISTS tracks (
  id           SERIAL PRIMARY KEY,
  user_id      INTEGER      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  title        VARCHAR(200) NOT NULL,
  artist       VARCHAR(200) NOT NULL DEFAULT '',
  file_hash    CHAR(64)     NOT NULL,
  duration_sec NUMERIC(8,2) NOT NULL CHECK (duration_sec > 0),
  bpm          NUMERIC(5,1)          CHECK (bpm BETWEEN 40 AND 250),  
  created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, file_hash)  
);
CREATE INDEX IF NOT EXISTS idx_tracks_user  ON tracks (user_id);
CREATE INDEX IF NOT EXISTS idx_tracks_title ON tracks (user_id, title);

-- Tag names, shared by all users
CREATE TABLE IF NOT EXISTS tags (
  id   SERIAL PRIMARY KEY,
  name VARCHAR(40) NOT NULL UNIQUE CHECK (name = LOWER(name) AND LENGTH(name) > 0)
);

-- Many-to-many tracks <-> tags.
-- CASCADE both ways: a link is useless once the track or tag is gone.
CREATE TABLE IF NOT EXISTS track_tags (
  track_id INTEGER NOT NULL REFERENCES tracks (id) ON DELETE CASCADE,
  tag_id   INTEGER NOT NULL REFERENCES tags (id)   ON DELETE CASCADE,
  PRIMARY KEY (track_id, tag_id)
);
CREATE INDEX IF NOT EXISTS idx_track_tags_tag ON track_tags (tag_id);

-- Saved speeds per user. CASCADE: deleted with the user.
CREATE TABLE IF NOT EXISTS presets (
  id      SERIAL PRIMARY KEY,
  user_id INTEGER     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name    VARCHAR(40) NOT NULL,
  rate    NUMERIC(4,3) NOT NULL CHECK (rate BETWEEN 0.5 AND 2.0),
  UNIQUE (user_id, name)
);
CREATE INDEX IF NOT EXISTS idx_presets_user ON presets (user_id);

-- One row per listen (for Stats).
-- CASCADE from tracks: no history for deleted songs.
-- SET NULL from presets: the listen still happened.
CREATE TABLE IF NOT EXISTS plays (
  id        SERIAL PRIMARY KEY,
  track_id  INTEGER      NOT NULL REFERENCES tracks (id)  ON DELETE CASCADE,
  preset_id INTEGER               REFERENCES presets (id) ON DELETE SET NULL,
  rate      NUMERIC(4,3) NOT NULL CHECK (rate BETWEEN 0.5 AND 2.0),
  played_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_plays_track ON plays (track_id);
