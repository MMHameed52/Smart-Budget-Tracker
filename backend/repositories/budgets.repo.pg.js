// repositories/budgets.repo.pg.js — ALL SQL for budgets lives here
const { db, ready } = require("../db/client");
module.exports = {
  async findByUser(userId) {
    await ready;
    return (await db.query("SELECT id, user_id AS \"userId\", category, monthly_limit::float AS \"limit\" FROM budgets WHERE user_id = $1 ORDER BY category", [userId])).rows;
  },
  async upsert({ userId, category, limit }) {
    await ready;
    return (await db.query(`INSERT INTO budgets (user_id, category, monthly_limit) VALUES ($1, $2, $3)
      ON CONFLICT (user_id, category) DO UPDATE SET monthly_limit = EXCLUDED.monthly_limit
      RETURNING id, user_id AS "userId", category, monthly_limit::float AS "limit"`, [userId, category, limit])).rows[0];
  },
};
