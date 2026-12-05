// services/budgets.service.js — budgets, plus the "warn before they go over" rule
const { budgets, transactions } = require("../repositories");
const users = require("./users.service");
const { httpError } = require("./errors");
const { isCategory, CATEGORIES } = require("./categorizer");
const WARN_AT = 0.8;                                         // warn once 80% of a budget is used
const currentMonth = () => new Date().toISOString().slice(0, 7);
const round = (x) => Math.round(x * 100) / 100;

function statusOf(spent, limit) {
  if (limit == null) return "no_budget";
  if (spent > limit) return "over";
  return spent >= limit * WARN_AT ? "warning" : "ok";
}
const service = {
  list: async (userId) => { await users.get(userId); return budgets.findByUser(userId); },
  set: async ({ userId, category, limit } = {}) => {
    await users.get(userId);
    const name = typeof category === "string" ? category.toLowerCase().trim() : "";
    if (!isCategory(name)) throw httpError(400, `category must be one of: ${CATEGORIES.join(", ")}`);
    if (!(Number(limit) > 0)) throw httpError(400, "limit must be a positive number");
    return budgets.upsert({ userId: Number(userId), category: name, limit: Number(limit) });
  },
  // spending vs. budget for each category in a month (default: this month)
  status: async (userId, month = currentMonth()) => {
    await users.get(userId);
    if (!/^\d{4}-\d{2}$/.test(month)) throw httpError(400, "month must look like 2026-12");
    const [limits, spent] = await Promise.all([budgets.findByUser(userId), transactions.spendingByCategory(userId, month)]);
    const cats = new Set([...limits.map(b => b.category), ...spent.map(s => s.category)]);
    const rows = [...cats].map(category => {
      const limit = limits.find(b => b.category === category)?.limit ?? null;
      const total = round(spent.find(s => s.category === category)?.spent ?? 0);
      return { category, spent: total, limit, remaining: limit == null ? null : round(limit - total),
               percent: limit == null ? null : Math.round(total / limit * 100), status: statusOf(total, limit) };
    });
    return { userId: Number(userId), month, categories: rows.sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1)) };
  },
};
module.exports = service;
