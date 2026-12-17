-- A pumping session where only the combined amount was measured (both sides
-- into one bottle, or history imported from Huckleberry, which keeps one total).
-- left_ml / right_ml stay NULL for these; the total is pumped milk either way.
ALTER TABLE events ADD COLUMN total_ml REAL;
