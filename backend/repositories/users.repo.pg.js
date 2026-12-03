// repositories/users.repo.pg.js — ALL SQL for users lives here
const { db, ready } = require("../db/client");
module.exports = {
  async findAll()    { await ready; return (await db.query("SELECT id, name, email FROM users ORDER BY id")).rows; },
  async findById(id) { await ready; return (await db.query("SELECT id, name, email FROM users WHERE id = $1", [id])).rows[0] ?? null; },
  async create(u)    { await ready; return (await db.query("INSERT INTO users (name, email) VALUES ($1, $2) RETURNING id, name, email", [u.name, u.email])).rows[0]; },
};
