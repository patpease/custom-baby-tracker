-- Health, part 1: medicines and the doses given. The family adds their own
-- in Baby → Health (none to start). A medicine is never deleted, only made inactive, so
-- its history stays. Doses are soft-deleted for Undo, like log entries.
CREATE TABLE medicines (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  dose       TEXT,                    -- how much, as written: "1 drop"
  schedule   TEXT NOT NULL DEFAULT 'daily' CHECK (schedule IN ('daily', 'as_needed')),
  active     INTEGER NOT NULL DEFAULT 1,
  note       TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE doses (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id    TEXT NOT NULL UNIQUE,
  medicine_id  INTEGER NOT NULL REFERENCES medicines(id),
  given_at     TEXT NOT NULL,
  tz_offset    INTEGER NOT NULL DEFAULT 0,
  caregiver_id INTEGER REFERENCES caregivers(id),
  device_id    INTEGER,
  note         TEXT,
  deleted      INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX doses_given ON doses (given_at);

-- Medicine reminders, per phone: 9 AM and 7 PM if a daily medicine hasn't
-- been given yet that day. sent_med is the last one sent ("2026-11-22:evening").
ALTER TABLE push_subs ADD COLUMN med_alert INTEGER NOT NULL DEFAULT 1;
ALTER TABLE push_subs ADD COLUMN sent_med TEXT;
INSERT INTO changes (area) VALUES ('health');
