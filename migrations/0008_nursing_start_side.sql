-- Nursing records the side they started on. With last_side (where
-- they finished) and the minutes per side, that says whether both sides were
-- used, and the next feed starts on the other side from this one's start.
ALTER TABLE events ADD COLUMN start_side TEXT CHECK (start_side IN ('left', 'right'));
