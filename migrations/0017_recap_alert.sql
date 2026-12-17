-- a push on their month-birthday when the new monthly recap is
-- ready (on unless turned off), and the last one sent ("month-N") so each
-- comes once.
ALTER TABLE push_subs ADD COLUMN recap_alert INTEGER NOT NULL DEFAULT 1;
ALTER TABLE push_subs ADD COLUMN sent_recap TEXT;
