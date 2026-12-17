-- Siri Shortcuts keys. A phone can make one for its owner: a token stored like
-- a phone's (hash only) that may only log quick entries and read the status
-- (POST/GET /api/quick). It shows under Connected phones and disconnects the same way.
ALTER TABLE devices ADD COLUMN kind TEXT NOT NULL DEFAULT 'phone' CHECK (kind IN ('phone', 'shortcut'));
