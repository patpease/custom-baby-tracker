-- what a freezer bag is for. 'feed' (the default, and every bag
-- already stored), 'bath' (milk baths: not for drinking), 'sick' (pumped
-- while the nursing parent was sick, held for when the baby has the same thing; the note
-- says what, e.g. "cold") or 'other' (the note says what). Only feeding milk
-- counts in the freezer total. Bath and other bags are never thawed into the
-- pitcher: "Used" sets spent_at instead.
ALTER TABLE stash ADD COLUMN purpose TEXT NOT NULL DEFAULT 'feed' CHECK (purpose IN ('feed', 'bath', 'sick', 'other'));
ALTER TABLE stash ADD COLUMN spent_at TEXT;
