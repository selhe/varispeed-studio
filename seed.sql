-- Starter data: a demo account and a few presets. Login: demo / demo1234
-- No songs are seeded: tracks are added from real audio files on the Player page.
-- Idempotent: ON CONFLICT DO NOTHING lets the entrypoint run it on every start.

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

-- Clean-up: an earlier version seeded 14 made-up tracks whose "file hash" was one
-- digit repeated 64 times. They had no real audio, so remove them (their tags
-- links and plays are removed too, by ON DELETE CASCADE).
DELETE FROM tracks
WHERE file_hash IN (REPEAT('1', 64), REPEAT('2', 64), REPEAT('3', 64), REPEAT('4', 64), REPEAT('5', 64),
                    REPEAT('6', 64), REPEAT('7', 64), REPEAT('8', 64), REPEAT('9', 64), REPEAT('a', 64),
                    REPEAT('b', 64), REPEAT('c', 64), REPEAT('d', 64), REPEAT('e', 64));
