// db/client.js — the ONE place a connection is opened.
// DATABASE_URL set (AWS RDS or any PostgreSQL) → a `pg` connection pool; not set → PGlite in memory (local dev and tests).
// Both give the repositories the same query(sql, params) → { rows, affectedRows }.
const fs = require("fs");
const path = require("path");
const sqlFile = (name) => fs.readFileSync(path.join(__dirname, "..", "sql", name), "utf8");

function connect() {
  if (process.env.DATABASE_URL) {
    const { Pool } = require("pg");
    const ca = process.env.DATABASE_CA_FILE;               // RDS: AWS's certificate bundle, so the connection is encrypted and verified
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000,   // fail fast, don't hang, when the database is unreachable
                            ...(ca && { ssl: { ca: fs.readFileSync(ca, "utf8") } }) });
    // an idle connection the database drops (restart, maintenance) emits "error"; unhandled, it would crash the whole API
    pool.on("error", (err) => console.error("database connection lost:", err.message));
    return {
      kind: "PostgreSQL (DATABASE_URL)",
      query: async (text, params) => { const r = await pool.query(text, params); return { rows: r.rows, affectedRows: r.rowCount }; },
      exec: (text) => pool.query(text),                    // several statements, no parameters
    };
  }
  const { PGlite } = require("@electric-sql/pglite");
  const lite = new PGlite();
  return { kind: "PGlite in memory", query: (text, params) => lite.query(text, params), exec: (text) => lite.exec(text) };
}

const db = connect();
// create missing tables (never drops anything), then load the demo data only into an empty database, so restarts keep data
const ready = (async () => {
  await db.exec(sqlFile("schema.sql"));
  if ((await db.query("SELECT count(*)::int AS n FROM users")).rows[0].n === 0) await db.exec(sqlFile("seed.sql"));
})();
module.exports = { db, ready, kind: db.kind };
