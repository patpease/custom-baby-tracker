-- Phase 5: milestones from the CDC checklist (shared/milestones.ts), when they
-- reached each one, a note, and photos. A row exists once a milestone has been
-- touched; achieved_on NULL means "not yet" (unticked after being ticked).
CREATE TABLE milestones (
  key          TEXT PRIMARY KEY,
  achieved_on  TEXT,                                  -- YYYY-MM-DD
  note         TEXT,
  caregiver_id INTEGER REFERENCES caregivers(id),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Photos live in R2 (bucket baby-tracker-photos) under random keys and
-- are only served to paired phones (GET /api/photos/:key).
CREATE TABLE milestone_photos (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id     TEXT NOT NULL UNIQUE,
  milestone_key TEXT NOT NULL,
  photo_key     TEXT NOT NULL,
  deleted       INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX milestone_photos_key ON milestone_photos (milestone_key);
