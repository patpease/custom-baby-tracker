-- Push reminders, per phone. A phone that turns reminders on stores its push
-- subscription here with what it wants; the scheduled Worker reads it every
-- 5 minutes. Tied to the phone, so disconnecting the phone removes it, and
-- it's not in backups (a restored tracker asks each phone to turn them on again).
CREATE TABLE push_subs (
  device_id    INTEGER PRIMARY KEY REFERENCES devices(id) ON DELETE CASCADE,
  endpoint     TEXT NOT NULL,
  p256dh       TEXT NOT NULL,
  auth         TEXT NOT NULL,
  feed_minutes INTEGER,              -- after the last feed started; NULL = off
  pump_minutes INTEGER,              -- after the last pumping ended; NULL = off
  timer_alert  INTEGER NOT NULL DEFAULT 1,
  sent_feed    TEXT,                 -- the entry last reminded about, so each comes once
  sent_pump    TEXT,
  sent_timer   TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- The server's own push signing key (VAPID, a P-256 private key as a JWK),
-- made the first time it's needed. Not in backups: after a restore a new one
-- is made and each phone turns reminders on again.
CREATE TABLE push_key (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  jwk        TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
