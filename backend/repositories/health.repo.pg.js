// repositories/health.repo.pg.js — proves the database answers; returns which database is in use
const { db, ready, kind } = require("../db/client");
module.exports = {
  async ping() { await ready; await db.query("SELECT 1"); return kind; },
};
