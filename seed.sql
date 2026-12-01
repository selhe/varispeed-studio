-- Demo data (login: demo / demo1234). Safe to rerun: ON CONFLICT DO NOTHING.
INSERT INTO users (username, email, password_hash) VALUES
  ('demo', 'demo@example.com', '$2y$10$Mox0Of.CCiSIAkSpuP1K2.LPFhLzQ8RYzBINabwOw4t9IkX2Cjd4e')
ON CONFLICT DO NOTHING;

INSERT INTO tags (name) VALUES ('shoegaze'), ('noise pop'), ('dream pop'), ('slowcore'), ('electronic')
ON CONFLICT DO NOTHING;

INSERT INTO presets (user_id, name, rate)
SELECT u.id, p.name, p.rate
FROM users u, (VALUES ('Slowed', 0.80), ('Chopped', 0.70), ('Original', 1.00), ('Nightcore', 1.25)) AS p (name, rate)
WHERE u.username = 'demo'
ON CONFLICT DO NOTHING;

-- Remove old placeholder tracks from earlier versions
DELETE FROM tracks
WHERE file_hash IN (REPEAT('1', 64), REPEAT('2', 64), REPEAT('3', 64), REPEAT('4', 64), REPEAT('5', 64),
                    REPEAT('6', 64), REPEAT('7', 64), REPEAT('8', 64), REPEAT('9', 64), REPEAT('a', 64),
                    REPEAT('b', 64), REPEAT('c', 64), REPEAT('d', 64), REPEAT('e', 64));

-- Sample tracks so Library, Mix and Stats have data right after login.
-- Details only (no audio), so they can't be played. Fake hashes: 'sample' code padded with zeros.
INSERT INTO tracks (user_id, title, artist, file_hash, duration_sec, bpm)
SELECT u.id, s.title, 'Sample Data', LPAD(s.code, 64, '0'), s.seconds, s.bpm
FROM users u,
     (VALUES
       ('a01', 'Sample: Slowcore Ballad',     312.0,  72.0),
       ('a02', 'Sample: Lo-fi Drift',          245.0,  84.0),
       ('a03', 'Sample: Dream Pop Sway',       268.0,  90.0),
       ('a04', 'Sample: Hazy Waltz',           230.0,  96.0),
       ('a05', 'Sample: Mid-tempo Strummer',   221.0, 100.0),
       ('a06', 'Sample: Indie Walk',           204.0, 110.0),
       ('a07', 'Sample: Shoegaze Wall',        287.0, 118.0),
       ('a08', 'Sample: Fuzz Anthem',          243.0, 121.0),
       ('a09', 'Sample: Noise Pop Rush',       189.0, 124.0),
       ('a10', 'Sample: Synth Glow',           213.0, 126.0),
       ('a11', 'Sample: Disco Pulse',          226.0, 128.0),
       ('a12', 'Sample: Jangle Sprint',        176.0, 132.0),
       ('a13', 'Sample: Feedback Chase',       199.0, 140.0),
       ('a14', 'Sample: Fast Punk Burst',      142.0, 150.0)
     ) AS s (code, title, seconds, bpm)
WHERE u.username = 'demo'
ON CONFLICT DO NOTHING;

-- Many-to-many links for the sample tracks
INSERT INTO track_tags (track_id, tag_id)
SELECT t.id, g.id
FROM tracks t
JOIN (VALUES
  ('a01', 'slowcore'), ('a02', 'slowcore'), ('a02', 'dream pop'), ('a03', 'dream pop'), ('a04', 'dream pop'),
  ('a05', 'noise pop'), ('a06', 'noise pop'), ('a07', 'shoegaze'), ('a08', 'shoegaze'), ('a08', 'noise pop'),
  ('a09', 'noise pop'), ('a10', 'electronic'), ('a11', 'electronic'), ('a12', 'noise pop'),
  ('a13', 'shoegaze'), ('a14', 'noise pop')
) AS link (code, tag) ON t.file_hash = LPAD(link.code, 64, '0')
JOIN tags g ON g.name = link.tag
ON CONFLICT DO NOTHING;

-- Listening history for Stats (added once: skipped if sample plays already exist)
INSERT INTO plays (track_id, rate, played_at)
SELECT t.id, p.rate, CURRENT_TIMESTAMP - (p.days_ago || ' days')::INTERVAL
FROM tracks t
JOIN (VALUES
  ('a01', 0.80, 9), ('a01', 0.75, 6), ('a02', 0.80, 8), ('a03', 0.85, 7), ('a03', 0.80, 3),
  ('a04', 0.90, 6), ('a05', 0.90, 5), ('a06', 1.00, 5), ('a07', 0.80, 4), ('a07', 0.85, 2),
  ('a07', 1.00, 1), ('a08', 1.00, 4), ('a09', 1.10, 3), ('a10', 1.15, 3), ('a11', 1.20, 2),
  ('a12', 1.25, 2), ('a13', 1.20, 1), ('a14', 1.25, 1)
) AS p (code, rate, days_ago) ON t.file_hash = LPAD(p.code, 64, '0')
WHERE NOT EXISTS (
  SELECT 1 FROM plays pl JOIN tracks st ON st.id = pl.track_id WHERE st.artist = 'Sample Data'
);
