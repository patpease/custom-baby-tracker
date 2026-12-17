-- Baby tracker — foundation schema (Phase 1): phones, caregivers, the
-- baby's profile, settings and the change log. Feeds, pumping, diapers and the
-- rest arrive in later migrations.

-- Who logs. Every entry is tagged with a caregiver; each phone belongs to one.
-- `role` is a fixed slot, 'a' or 'b' (what pairing asks for); `name` is
-- whatever the family calls them (Mom, Dad, Mama, Papa, Grandma…) and can be changed.
CREATE TABLE caregivers (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  role       TEXT NOT NULL UNIQUE CHECK (role IN ('a', 'b')),
  name       TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE devices (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  label        TEXT NOT NULL,
  token_hash   TEXT NOT NULL UNIQUE,
  caregiver_id INTEGER REFERENCES caregivers(id),
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen    TEXT
);

CREATE TABLE pair_codes (
  code_hash  TEXT PRIMARY KEY,
  expires_at TEXT NOT NULL,
  failures   INTEGER NOT NULL DEFAULT 0
);

-- One baby, one row. Measurements are stored in metric at full precision, with
-- the unit they were typed in kept alongside, so showing them back in that unit
-- gives exactly what was typed (shared/units.ts).
CREATE TABLE baby (
  id                INTEGER PRIMARY KEY CHECK (id = 1),
  name              TEXT NOT NULL,
  sex               TEXT CHECK (sex IN ('girl', 'boy')),   -- picks the WHO growth curves
  birth_date        TEXT,                                   -- YYYY-MM-DD
  birth_time        TEXT,                                   -- HH:MM, optional
  birth_weight_g    REAL,
  birth_weight_unit TEXT CHECK (birth_weight_unit IN ('lb', 'kg')),
  birth_length_mm   REAL,
  birth_length_unit TEXT CHECK (birth_length_unit IN ('in', 'cm')),
  birth_head_mm     REAL,
  birth_head_unit   TEXT CHECK (birth_head_unit IN ('in', 'cm')),
  updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Small key/value settings shared by both phones (default units for reports).
CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- One row per write. Phones poll GET /api/changes?since=<id> and refetch only
-- the areas that changed (live updates between the two phones).
CREATE TABLE changes (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  area TEXT NOT NULL,
  at   TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO caregivers (role, name, sort_order) VALUES ('a', 'Parent 1', 1), ('b', 'Parent 2', 2);
-- The name is set in the app the first time it's opened (Welcome screen).
INSERT INTO baby (id, name, sex) VALUES (1, '', NULL);
INSERT INTO settings (key, value) VALUES ('volume_unit', 'oz'), ('weight_unit', 'lb'), ('length_unit', 'in');
