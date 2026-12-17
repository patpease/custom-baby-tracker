-- Medicine schedules. A daily medicine has set times each day
-- (`times`, "09:00,21:00"), or is given every N hours (`every_hours`).
-- `schedule` stays 'daily' for both (its CHECK can't change without
-- rebuilding the table); 'as_needed' has neither.
ALTER TABLE medicines ADD COLUMN times TEXT;
ALTER TABLE medicines ADD COLUMN every_hours REAL;
UPDATE medicines SET times = '09:00' WHERE schedule = 'daily' AND times IS NULL;
INSERT INTO changes (area) VALUES ('health');
