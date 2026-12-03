// db/client.js — the ONE place a connection is opened (PGlite here; swap for `pg` Pool + DATABASE_URL on RDS)
const { PGlite } = require("@electric-sql/pglite");
const fs = require("fs"); const path = require("path");
const db = new PGlite();
const ready = db.exec(fs.readFileSync(path.join(__dirname, "..", "..", "01-sql", "schema.sql"), "utf8"));
module.exports = { db, ready };
