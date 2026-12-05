// backend/sql/demo.js — real PostgreSQL in your terminal with zero installs (PGlite = Postgres compiled to WASM)
// Run: npm run sql:demo        (the same files work on a real Postgres: psql -f schema.sql -f seed.sql)
const { PGlite } = require("@electric-sql/pglite");
const fs = require("fs");
const path = require("path");

(async () => {
  const db = new PGlite();
  await db.exec(fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8"));
  await db.exec(fs.readFileSync(path.join(__dirname, "seed.sql"), "utf8"));

  console.log("1 JOIN — every transaction with the user's name:");
  console.table((await db.query(`SELECT u.name, t.description, t.amount::float AS amount, t.category
    FROM transactions t JOIN users u ON u.id = t.user_id ORDER BY t.id`)).rows);

  console.log("2 Budget vs. spending this month for user 1:");
  console.table((await db.query(`SELECT b.category, b.monthly_limit::float AS "limit", COALESCE(SUM(t.amount), 0)::float AS spent
    FROM budgets b LEFT JOIN transactions t ON t.user_id = b.user_id AND t.category = b.category
    WHERE b.user_id = 1 GROUP BY b.category, b.monthly_limit`)).rows);

  console.log("3 Referential integrity — a transaction for user 99 (does not exist):");
  try { await db.query("INSERT INTO transactions (user_id, description, amount, category) VALUES (99, 'x', 5, 'other')"); }
  catch (e) { console.log("   REJECTED →", e.message.split("\n")[0]); }

  console.log("4 CHECK — a negative amount:");
  try { await db.query("INSERT INTO transactions (user_id, description, amount, category) VALUES (1, 'x', -5, 'other')"); }
  catch (e) { console.log("   REJECTED →", e.message.split("\n")[0]); }

  console.log("5 UNIQUE — a second budget for the same category:");
  try { await db.query("INSERT INTO budgets (user_id, category, monthly_limit) VALUES (1, 'groceries', 500)"); }
  catch (e) { console.log("   REJECTED →", e.message.split("\n")[0]); }
})();
