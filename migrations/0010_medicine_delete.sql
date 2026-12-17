-- Medicines can be removed (Baby → Health → Edit → Delete), with Undo, like
-- log entries: a soft delete. A removed medicine and its doses no longer
-- show anywhere; restoring brings both back.
ALTER TABLE medicines ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0;
