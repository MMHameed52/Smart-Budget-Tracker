// repositories/corrections.repo.pg.js — ALL SQL for merchant corrections lives here
const { db, ready } = require("../db/client");
module.exports = {
  async find(userId, merchant) {
    await ready;
    return (await db.query("SELECT merchant, category FROM merchant_corrections WHERE user_id = $1 AND merchant = $2", [userId, merchant])).rows[0] ?? null;
  },
  async findByUser(userId) {
    await ready;
    return (await db.query("SELECT merchant, category FROM merchant_corrections WHERE user_id = $1", [userId])).rows;
  },
  async upsert({ userId, merchant, category }) {
    await ready;
    await db.query(`INSERT INTO merchant_corrections (user_id, merchant, category) VALUES ($1, $2, $3)
      ON CONFLICT (user_id, merchant) DO UPDATE SET category = EXCLUDED.category`, [userId, merchant, category]);
  },
};
