-- Family details that used to be fixed: how the app talks about the baby
-- (she / he / they) and who pumps and nurses.

-- NULL means "from sex": girl → she, boy → he, not set → they (shared/pronouns.ts).
ALTER TABLE baby ADD COLUMN pronouns TEXT CHECK (pronouns IN ('she', 'he', 'they'));

-- Which caregiver slot pumping and nursing are tagged to ('a' or 'b'), or
-- 'any' to pick Who on each entry like everything else.
INSERT INTO settings (key, value) VALUES ('feeding_parent', 'a') ON CONFLICT(key) DO NOTHING;
