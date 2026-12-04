// repositories/transactions.repo.pg.js — ALL SQL for transactions lives here. Values are always $n parameters.
const { db, ready } = require("../db/client");
const COLS = `id, user_id AS "userId", description, amount::float AS amount, category, to_char(spent_on, 'YYYY-MM-DD') AS "date"`;
module.exports = {
  async find({ userId, category, month, from, to, limit = 100 }) {
    await ready;
    const where = [], params = [];
    if (userId)   { params.push(userId);   where.push(`user_id = $${params.length}`); }
    if (category) { params.push(category); where.push(`category = $${params.length}`); }
    if (month)    { params.push(month);    where.push(`to_char(spent_on, 'YYYY-MM') = $${params.length}`); }
    if (from)     { params.push(from);     where.push(`spent_on >= $${params.length}::date`); }
    if (to)       { params.push(to);       where.push(`spent_on <= $${params.length}::date`); }
    params.push(limit);
    return (await db.query(`SELECT ${COLS} FROM transactions ${where.length ? "WHERE " + where.join(" AND ") : ""}
                            ORDER BY spent_on DESC, id DESC LIMIT $${params.length}`, params)).rows;
  },
  async create(t) {
    await ready;
    return (await db.query(`INSERT INTO transactions (user_id, description, amount, category, spent_on)
      VALUES ($1, $2, $3, $4, COALESCE($5::date, current_date)) RETURNING ${COLS}`,
      [t.userId, t.description, t.amount, t.category, t.date ?? null])).rows[0];
  },
  async findById(id) {
    await ready;
    return (await db.query(`SELECT ${COLS} FROM transactions WHERE id = $1`, [id])).rows[0] ?? null;
  },
  async update(id, f) {                                       // only the fields that were sent change
    await ready;
    return (await db.query(`UPDATE transactions SET description = COALESCE($2, description), amount = COALESCE($3, amount),
      category = COALESCE($4, category), spent_on = COALESCE($5::date, spent_on) WHERE id = $1 RETURNING ${COLS}`,
      [id, f.description ?? null, f.amount ?? null, f.category ?? null, f.date ?? null])).rows[0] ?? null;
  },
  async remove(id) {
    await ready;
    return (await db.query("DELETE FROM transactions WHERE id = $1", [id])).affectedRows > 0;
  },
  async spendingByCategory(userId, month) {
    await ready;
    return (await db.query(`SELECT category, SUM(amount)::float AS spent FROM transactions
      WHERE user_id = $1 AND to_char(spent_on, 'YYYY-MM') = $2 GROUP BY category`, [userId, month])).rows;
  },
};
