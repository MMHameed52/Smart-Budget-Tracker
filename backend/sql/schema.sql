-- schema.sql — Smart Budget Tracker core tables (runs on PostgreSQL and PGlite)
DROP TABLE IF EXISTS transactions; DROP TABLE IF EXISTS budgets; DROP TABLE IF EXISTS users;

CREATE TABLE users (
  id    SERIAL PRIMARY KEY,
  name  TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL
);
CREATE TABLE budgets (
  id            SERIAL PRIMARY KEY,
  user_id       INT  NOT NULL REFERENCES users(id),
  category      TEXT NOT NULL,
  monthly_limit NUMERIC(10,2) NOT NULL CHECK (monthly_limit > 0),
  UNIQUE (user_id, category)                      -- one budget per category per user
);
CREATE TABLE transactions (
  id          SERIAL PRIMARY KEY,
  user_id     INT  NOT NULL REFERENCES users(id),
  description TEXT NOT NULL,
  amount      NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  category    TEXT NOT NULL,                      -- set automatically when the client does not send one
  spent_on    DATE NOT NULL DEFAULT current_date
);

INSERT INTO users (name, email) VALUES ('Maria Chen', 'maria@example.com'), ('Omar Ali', 'omar@example.com');
INSERT INTO budgets (user_id, category, monthly_limit) VALUES
  (1, 'groceries', 400), (1, 'dining', 150), (1, 'transport', 120), (2, 'groceries', 300);
INSERT INTO transactions (user_id, description, amount, category, spent_on) VALUES
  (1, 'Loblaws weekly shop',  182.40, 'groceries', date_trunc('month', current_date)::date),
  (1, 'Uber to campus',        24.10, 'transport', date_trunc('month', current_date)::date),
  (1, 'Starbucks',             12.35, 'dining',    date_trunc('month', current_date)::date),
  (1, 'Pizza Nova',           128.00, 'dining',    date_trunc('month', current_date)::date),
  (2, 'No Frills',             96.75, 'groceries', date_trunc('month', current_date)::date);
