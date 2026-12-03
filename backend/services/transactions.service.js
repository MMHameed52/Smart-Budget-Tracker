// services/transactions.service.js — validation, auto-categorization and the over-budget warning
const repo = require("../repositories").transactions;
const users = require("./users.service");
const budgets = require("./budgets.service");
const { categorize } = require("./categorizer");
const { httpError } = require("./errors");

module.exports = {
  list: ({ userId, category, month, from, to, limit } = {}) => {
    const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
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
    if (data.date && !/^\d{4}-\d{2}-\d{2}$/.test(data.date)) throw httpError(400, "date must look like 2026-12-02");
    const category = data.category?.trim().toLowerCase() || categorize(data.description);   // automatic unless the user chose one
    const transaction = await repo.create({ userId: Number(data.userId), description: data.description.trim(), amount, category, date: data.date });
    // warn BEFORE it becomes a surprise: check the budget for that category in that month
    const { categories } = await budgets.status(data.userId, transaction.date.slice(0, 7));
    const c = categories.find(x => x.category === category);
    const warning = c?.status === "over" ? `Over budget: ${category} is at $${c.spent} of $${c.limit}.`
                  : c?.status === "warning" ? `Heads up: ${category} is at ${c.percent}% of its $${c.limit} budget ($${c.remaining} left).` : null;
    return { transaction, autoCategorized: !data.category, warning };
  },
};
