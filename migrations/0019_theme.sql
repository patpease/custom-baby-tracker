-- The picture theme: which friend (elephant, lion, bear) the scenes,
-- stickers and avatars show, and the app's colours (shared/themes.ts).
-- A family setting, so both phones match.
INSERT INTO settings (key, value) VALUES ('theme', 'elephant') ON CONFLICT(key) DO NOTHING;
