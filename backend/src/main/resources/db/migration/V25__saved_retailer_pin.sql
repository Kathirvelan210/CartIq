ALTER TABLE rs_saved_search ADD COLUMN pin VARCHAR(6);
CREATE INDEX rs_saved_search_pin ON rs_saved_search(pin, saved_ms);
