// services/transactions.service.js — validation, auto-categorization and the over-budget warning
const repo = require("../repositories").transactions;
const users = require("./users.service");
const budgets = require("./budgets.service");
const { categorize } = require("./categorizer");
const { httpError } = require("./errors");

const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));

// warn BEFORE it becomes a surprise: check the budget for that category in that month
async function warningFor(userId, category, month) {
  const { categories } = await budgets.status(userId, month);
  const c = categories.find(x => x.category === category);
  return c?.status === "over" ? `Over budget: ${category} is at $${c.spent} of $${c.limit}.`
       : c?.status === "warning" ? `Heads up: ${category} is at ${c.percent}% of its $${c.limit} budget ($${c.remaining} left).` : null;
}
// a transaction that does not exist, or belongs to someone else, is a 404 either way
async function owned(id, userId) {
  const t = Number.isInteger(Number(id)) ? await repo.findById(Number(id)) : null;
  if (!t || t.userId !== Number(userId)) throw httpError(404, "transaction not found");
  return t;
}

module.exports = {
  list: ({ userId, category, month, from, to, limit } = {}) => {
    if (from && !isDate(from)) throw httpError(400, "from must look like 2026-12-02");
    if (to && !isDate(to)) throw httpError(400, "to must look like 2026-12-02");
    if (from && to && from > to) throw httpError(400, "from must not be after to");
    return repo.find({ userId: userId ? Number(userId) : undefined, category: category?.toLowerCase(), month, from, to, limit: limit ? Math.min(Number(limit), 500) : 100 });
  },
  add: async (data = {}) => {
    await users.get(data.userId);
    if (!data.description?.trim()) throw httpError(400, "description is required");
    const amount = Number(data.amount);
    if (!(amount > 0)) throw httpError(400, "amount must be a positive number");
    if (data.date && !isDate(data.date)) throw httpError(400, "date must look like 2026-12-02");
    const category = data.category?.trim().toLowerCase() || categorize(data.description);   // automatic unless the user chose one
    const transaction = await repo.create({ userId: Number(data.userId), description: data.description.trim(), amount, category, date: data.date });
    return { transaction, autoCategorized: !data.category, warning: await warningFor(data.userId, category, transaction.date.slice(0, 7)) };
  },
  // PATCH: change any of description, amount, category, date; the budget warning is re-checked
  update: async (id, userId, data = {}) => {
    const old = await owned(id, userId);
    const f = {};
    if (data.description !== undefined) { if (!String(data.description).trim()) throw httpError(400, "description cannot be empty"); f.description = String(data.description).trim(); }
    if (data.amount !== undefined) { if (!(Number(data.amount) > 0)) throw httpError(400, "amount must be a positive number"); f.amount = Number(data.amount); }
    if (data.category !== undefined) { if (!String(data.category).trim()) throw httpError(400, "category cannot be empty"); f.category = String(data.category).trim().toLowerCase(); }
    if (data.date !== undefined) { if (!isDate(data.date)) throw httpError(400, "date must look like 2026-12-02"); f.date = data.date; }
    if (!Object.keys(f).length) throw httpError(400, "nothing to update: send description, amount, category or date");
    const transaction = await repo.update(old.id, f);
    return { transaction, warning: await warningFor(userId, transaction.category, transaction.date.slice(0, 7)) };
  },
  // DELETE: owner only
  remove: async (id, userId) => { const t = await owned(id, userId); await repo.remove(t.id); },
};
