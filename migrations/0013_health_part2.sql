-- Health, part 2 (v2): temperatures and sick days, doctor visits (with
-- developmental screenings), and vaccines. Rules and the AAP schedules are in
-- shared/care.ts. All soft-deleted for Undo; all in backups.
CREATE TABLE temps (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id    TEXT NOT NULL UNIQUE,
  taken_at     TEXT NOT NULL,
  tz_offset    INTEGER NOT NULL DEFAULT 0,
  temp_c       REAL NOT NULL,                 -- stored in °C at full precision
  temp_unit    TEXT NOT NULL DEFAULT 'F' CHECK (temp_unit IN ('F', 'C')),  -- as typed
  method       TEXT NOT NULL DEFAULT 'rectal' CHECK (method IN ('rectal', 'armpit', 'forehead', 'ear', 'oral')),
  symptoms     TEXT,                          -- comma list: cough, runny-nose, …
  note         TEXT,
  caregiver_id INTEGER REFERENCES caregivers(id),
  device_id    INTEGER,
  deleted      INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX temps_taken ON temps (taken_at);

CREATE TABLE visits (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id   TEXT NOT NULL UNIQUE,
  kind        TEXT NOT NULL DEFAULT 'well' CHECK (kind IN ('well', 'sick', 'other')),
  well_key    TEXT,                           -- which AAP well-child visit ('1m', '2m', …)
  visit_on    TEXT NOT NULL,                  -- YYYY-MM-DD
  visit_time  TEXT,                           -- HH:MM, optional
  doctor      TEXT,
  questions   TEXT,                           -- to ask, written before
  notes       TEXT,                           -- what was said, written after
  screenings  TEXT,                           -- JSON: [{"key":"dev","result":"ok"|"follow-up","note":…}]
  growth_cid  TEXT,                           -- the Growth entry made from this visit's measurements
  done        INTEGER NOT NULL DEFAULT 0,     -- 1 once it has happened
  deleted     INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX visits_on ON visits (visit_on);

CREATE TABLE vaccine_doses (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id   TEXT NOT NULL UNIQUE,
  vaccine     TEXT NOT NULL,                  -- key from the schedule ('hepb', 'dtap', …) or 'other'
  dose_no     INTEGER,                        -- 1, 2, … (null for yearly flu or other)
  name        TEXT,                           -- for 'other'
  given_on    TEXT NOT NULL,                  -- YYYY-MM-DD
  visit_cid   TEXT,
  reaction    TEXT,
  note        TEXT,
  deleted     INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX vaccine_doses_given ON vaccine_doses (given_on);
INSERT INTO changes (area) VALUES ('health');
