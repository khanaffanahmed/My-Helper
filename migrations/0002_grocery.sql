CREATE TABLE grocery_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  quantity TEXT NOT NULL DEFAULT '',
  needed_date TEXT NOT NULL,
  bought INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX grocery_items_user ON grocery_items(user_id);
