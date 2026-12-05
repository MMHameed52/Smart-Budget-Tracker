// services/dashboard.service.js — one call for the dashboard: totals, per-category status, and the month-end forecast
// Forecast = spent so far ÷ days elapsed × days in the month (a straight-line projection of the current pace).
const budgets = require("./budgets.service");
const round = (x) => Math.round(x * 100) / 100;

async function summary(userId, month, today = new Date()) {
  const status = await budgets.status(userId, month);     // validates the user and the month, default this month
  const [y, m] = status.month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const thisMonth = today.toISOString().slice(0, 7);
  const daysElapsed = status.month < thisMonth ? daysInMonth : status.month > thisMonth ? 0 : today.getUTCDate();
  const project = (spent) => (daysElapsed ? round(spent / daysElapsed * daysInMonth) : null);   // null: a future month

  const categories = status.categories.map(c => {
    const forecast = project(c.spent);
    return { ...c, forecast, forecastOver: c.limit == null || forecast == null ? null : forecast > c.limit };
  });
  const total = round(categories.reduce((s, c) => s + c.spent, 0));
  const budgeted = categories.filter(c => c.limit != null);
  return {
    month: status.month, daysInMonth, daysElapsed,
    total, budgetTotal: round(budgeted.reduce((s, c) => s + c.limit, 0)),
    forecastTotal: project(total),
    counts: Object.fromEntries(["ok", "warning", "over", "no_budget"].map(s => [s, categories.filter(c => c.status === s).length])),
    forecastOver: categories.filter(c => c.forecastOver).map(c => c.category),
    categories,
  };
}
module.exports = { summary };
