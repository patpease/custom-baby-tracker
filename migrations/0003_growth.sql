-- Phase 4: growth measurements (at home or at the doctor). Birth measurements
-- stay on the baby profile and are drawn as the first point. Metric at full
-- precision with the typed unit kept, like everything else.
CREATE TABLE growth (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id   TEXT NOT NULL UNIQUE,
  measured_on TEXT NOT NULL,                           -- YYYY-MM-DD
  weight_g    REAL,
  weight_unit TEXT CHECK (weight_unit IN ('lb', 'kg')),
  length_mm   REAL,
  length_unit TEXT CHECK (length_unit IN ('in', 'cm')),
  head_mm     REAL,
  head_unit   TEXT CHECK (head_unit IN ('in', 'cm')),
  source      TEXT NOT NULL DEFAULT 'home' CHECK (source IN ('home', 'doctor')),
  caregiver_id INTEGER REFERENCES caregivers(id),
  note        TEXT,
  deleted     INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX growth_on ON growth (measured_on);
