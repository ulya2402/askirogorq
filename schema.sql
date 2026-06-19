CREATE TABLE IF NOT EXISTS users (
  user_id INTEGER PRIMARY KEY,
  language TEXT DEFAULT 'en',
  message_count INTEGER DEFAULT 0,
  last_message_date TEXT,
  current_model TEXT DEFAULT 'google/gemma-4-26b-a4b-it:free'
);

CREATE TABLE IF NOT EXISTS threads (
  thread_id INTEGER,
  user_id INTEGER,
  history TEXT DEFAULT '[]',
  PRIMARY KEY (thread_id, user_id)
);