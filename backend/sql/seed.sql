-- seed.sql — demo data, loaded only when the users table is empty. Both accounts use the password "password123".
INSERT INTO users (name, email, password_hash) VALUES
  ('Maria Chen', 'maria@example.com', 'scrypt$e2wjaesyEYEelCnkwlsedg==$/1Gsawbya7g5rY5LwShWQgqJZWay7rUW7Xt4JBthIE3ZVo++ur/lBGqDtbc6+PsWQMl1XLJZppMaVLy+swEdEw=='),
  ('Omar Ali',   'omar@example.com',  'scrypt$gc+b28AOw1NhvECj1Nr1iw==$CmURn/ehgKZOxkxLShY439alFLAUzS284HelV7wYEx+O5Oytw6DC+BBC/nsleqsSX/91Iwly+eoWsy/l79mGxw==');
INSERT INTO budgets (user_id, category, monthly_limit)
  SELECT u.id, b.category, b.monthly_limit FROM users u
  JOIN (VALUES ('maria@example.com', 'groceries', 400), ('maria@example.com', 'dining', 150),
               ('maria@example.com', 'transport', 120), ('omar@example.com', 'groceries', 300)) AS b(email, category, monthly_limit)
    ON b.email = u.email;
INSERT INTO transactions (user_id, description, amount, category, spent_on)
  SELECT u.id, t.description, t.amount, t.category, date_trunc('month', current_date)::date FROM users u
  JOIN (VALUES ('maria@example.com', 'Loblaws weekly shop', 182.40, 'groceries'), ('maria@example.com', 'Uber to campus', 24.10, 'transport'),
               ('maria@example.com', 'Starbucks', 12.35, 'dining'), ('maria@example.com', 'Pizza Nova', 128.00, 'dining'),
               ('omar@example.com', 'No Frills', 96.75, 'groceries')) AS t(email, description, amount, category)
    ON t.email = u.email;
