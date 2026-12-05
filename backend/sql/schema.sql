-- schema.sql — Smart Budget Tracker tables (PostgreSQL, PGlite). Safe to run on every start: it only creates what is missing.
-- Demo data is in seed.sql and is loaded only into an empty database.
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,                    -- scrypt$<salt>$<hash>, never the password itself
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- the fixed list shared by the keyword rules, the AI categorizer and the UI (must match CATEGORIES in services/categorizer.js)
CREATE TABLE IF NOT EXISTS categories (
  id   SERIAL PRIMARY KEY,
  name TEXT UNIQUE NOT NULL
);
INSERT INTO categories (name) VALUES ('groceries'), ('dining'), ('transport'), ('rent'), ('utilities'),
  ('entertainment'), ('shopping'), ('health'), ('other') ON CONFLICT (name) DO NOTHING;

CREATE TABLE IF NOT EXISTS budgets (
  id            SERIAL PRIMARY KEY,
  user_id       INT  NOT NULL REFERENCES users(id),
  category      TEXT NOT NULL REFERENCES categories(name),
  monthly_limit NUMERIC(10,2) NOT NULL CHECK (monthly_limit > 0),
  UNIQUE (user_id, category)                      -- one budget per category per user
);
CREATE TABLE IF NOT EXISTS transactions (
  id          SERIAL PRIMARY KEY,
  user_id     INT  NOT NULL REFERENCES users(id),
  description TEXT NOT NULL,
  amount      NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  category    TEXT NOT NULL REFERENCES categories(name),   -- set automatically when the client does not send one
  source      TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'csv')),
  spent_on    DATE NOT NULL DEFAULT current_date,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS transactions_user_date ON transactions (user_id, spent_on);
-- when a user changes a transaction's category, it is remembered for that merchant and wins over the categorizer
CREATE TABLE IF NOT EXISTS merchant_corrections (
  user_id  INT  NOT NULL REFERENCES users(id),
  merchant TEXT NOT NULL,                         -- the description normalized: lowercase letters only ("UBER *TRIP 4521" → "uber trip")
  category TEXT NOT NULL REFERENCES categories(name),
  PRIMARY KEY (user_id, merchant)
);
