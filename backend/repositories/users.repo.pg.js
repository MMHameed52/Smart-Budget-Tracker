// repositories/users.repo.pg.js — ALL SQL for users lives here. Only findByEmail returns the password hash (for login).
const { db, ready } = require("../db/client");
module.exports = {
  async findById(id)       { await ready; return (await db.query("SELECT id, name, email FROM users WHERE id = $1", [id])).rows[0] ?? null; },
  async findByEmail(email) { await ready; return (await db.query(`SELECT id, name, email, password_hash AS "passwordHash" FROM users WHERE email = $1`, [email])).rows[0] ?? null; },
  async create(u) {
    await ready;
    return (await db.query("INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email", [u.name, u.email, u.passwordHash])).rows[0];
  },
};
