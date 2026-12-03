// 01-sql/demo.js — real PostgreSQL in your terminal with zero installs (PGlite = Postgres compiled to WASM)
// Run: node demo.js        (same SQL works on a real Postgres: psql -f schema.sql)
const { PGlite } = require("@electric-sql/pglite");
const fs = require("fs");
const path = require("path");

(async () => {
  const db = new PGlite();                                   // in-memory Postgres 18
  await db.exec(fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8"));
  console.log("1 JOIN — every attempt with the student's name:");
  console.table((await db.query(`SELECT s.name, q.title, a.score FROM attempts a
    JOIN students s ON s.id = a.student_id JOIN quizzes q ON q.id = a.quiz_id ORDER BY a.score DESC`)).rows);

  console.log("2 Referential integrity — enrol student 99 (does not exist):");
  try { await db.query("INSERT INTO attempts (student_id, quiz_id, score) VALUES (99, 1, 50)"); }
  catch (e) { console.log("   REJECTED →", e.message.split("\n")[0]); }

  console.log("3 UNIQUE — a second maria@yorku.ca:");
  try { await db.query("INSERT INTO students (name, email, year) VALUES ('Maria 2', 'maria@yorku.ca', 1)"); }
  catch (e) { console.log("   REJECTED →", e.message.split("\n")[0]); }

  console.log("4 ACID — a transaction that fails halfway is rolled back entirely:");
  try {
    await db.transaction(async (tx) => {
      await tx.query("INSERT INTO attempts (student_id, quiz_id, score) VALUES (3, 2, 88)"); // ok
      await tx.query("INSERT INTO attempts (student_id, quiz_id, score) VALUES (3, 2, 188)"); // CHECK fails
    });
  } catch (e) { console.log("   ROLLED BACK →", e.message.split("\n")[0]); }
  const n = (await db.query("SELECT count(*)::int AS n FROM attempts WHERE student_id = 3")).rows[0].n;
  console.log("   attempts by Priya after the failed transaction:", n, "(the 88 was undone too)");

  console.log("5 JSONB — flexible data inside a relational DB:");
  console.table((await db.query("SELECT student_id, answers->>0 AS q1 FROM attempts WHERE answers->>0 = 'b'")).rows);

  console.log("6 The query planner — ask Postgres how it will run a query:");
  const plan = await db.query("EXPLAIN SELECT * FROM attempts WHERE student_id = 1");
  console.log("   " + plan.rows.map(r => r["QUERY PLAN"]).join("\n   "));
})();
