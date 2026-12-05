// services/transactions.service.js — validation, auto-categorization and the over-budget warning
const { transactions: repo, corrections } = require("../repositories");
const users = require("./users.service");
const budgets = require("./budgets.service");
const { categorize, categorizeMany, merchantOf, isCategory, CATEGORIES } = require("./categorizer");
const { httpError } = require("./errors");
const { parseCsv } = require("./csv");
const MAX_IMPORT_ROWS = 5000;

const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
const UNKNOWN_CATEGORY = `category must be one of: ${CATEGORIES.join(", ")}`;

// the user's own correction for this merchant wins; otherwise the AI categorizer, falling back to keyword rules
async function autoCategory(userId, description) {
  const merchant = merchantOf(description);
  const fix = merchant ? await corrections.find(userId, merchant) : null;
  return fix ? { category: fix.category, by: "correction" } : categorize(description);
}

// warn BEFORE it becomes a surprise: check the budget for that category in that month
async function warningFor(userId, category, month) {
  return warningIn((await budgets.status(userId, month)).categories, category);
}
function warningIn(categories, category) {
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
    const chosen = typeof data.category === "string" ? data.category.trim().toLowerCase() : "";
    if (chosen && !isCategory(chosen)) throw httpError(400, UNKNOWN_CATEGORY);
    const { category, by } = chosen ? { category: chosen, by: null } : await autoCategory(data.userId, data.description);   // automatic unless the user chose one
    const transaction = await repo.create({ userId: Number(data.userId), description: data.description.trim(), amount, category, date: data.date });
    return { transaction, autoCategorized: !chosen, categorizedBy: by, warning: await warningFor(data.userId, category, transaction.date.slice(0, 7)) };
  },
  // PATCH: change any of description, amount, category, date; the budget warning is re-checked.
  // A category change is remembered for that merchant, so the next transaction from it gets the user's category.
  update: async (id, userId, data = {}) => {
    const old = await owned(id, userId);
    const f = {};
    if (data.description !== undefined) { if (!String(data.description).trim()) throw httpError(400, "description cannot be empty"); f.description = String(data.description).trim(); }
    if (data.amount !== undefined) { if (!(Number(data.amount) > 0)) throw httpError(400, "amount must be a positive number"); f.amount = Number(data.amount); }
    if (data.category !== undefined) { f.category = String(data.category).trim().toLowerCase(); if (!isCategory(f.category)) throw httpError(400, UNKNOWN_CATEGORY); }
    if (data.date !== undefined) { if (!isDate(data.date)) throw httpError(400, "date must look like 2026-12-02"); f.date = data.date; }
    if (!Object.keys(f).length) throw httpError(400, "nothing to update: send description, amount, category or date");
    const oldCategory = old.category;                          // read before the update: the in-memory store changes the same object
    const transaction = await repo.update(old.id, f);
    const merchant = merchantOf(transaction.description);
    if (f.category && f.category !== oldCategory && merchant) await corrections.upsert({ userId: Number(userId), merchant, category: f.category });
    return { transaction, warning: await warningFor(userId, transaction.category, transaction.date.slice(0, 7)) };
  },
  // CSV import: header with date, description, amount (category optional). Bad rows are reported, not fatal.
  // A row that matches an existing transaction (same date, amount, description) is skipped, so re-importing a file adds nothing.
  importCsv: async (userId, text) => {
    await users.get(userId);
    if (typeof text !== "string" || !text.trim()) throw httpError(400, "send the CSV file as the request body with Content-Type: text/csv");
    const [header, ...records] = parseCsv(text);
    const cols = header.map(h => h.trim().toLowerCase());
    const missing = ["date", "description", "amount"].filter(c => !cols.includes(c));
    if (missing.length) throw httpError(400, `CSV header needs date, description and amount columns (missing: ${missing.join(", ")})`);
    if (records.length > MAX_IMPORT_ROWS) throw httpError(400, `at most ${MAX_IMPORT_ROWS} rows per import`);

    const valid = [], errors = [];
    records.forEach((cells, i) => {
      const row = i + 2;                                       // spreadsheet numbering: the header is row 1
      if (cells.every(c => !c.trim())) return;                 // blank line
      const get = (name) => (cells[cols.indexOf(name)] ?? "").trim();
      const description = get("description"), date = get("date"), amountText = get("amount").replace(/[$,\s]/g, "");
      const category = get("category").toLowerCase();
      const reason = !description ? "description is required"
        : !isDate(date) ? "date must look like 2026-12-02"
        : category && !isCategory(category) ? UNKNOWN_CATEGORY
        : !/^\d+(\.\d{1,2})?$/.test(amountText) || !(Number(amountText) > 0) || Number(amountText) >= 1e8 ? "amount must be a positive number with at most 2 decimals"
        : null;
      if (reason) return errors.push({ row, reason });
      valid.push({ userId: Number(userId), description, amount: Number(amountText), date, category: category || null });
    });

    // duplicates: each existing transaction cancels out at most one identical row in the file
    const key = (t) => `${t.date}|${Number(t.amount).toFixed(2)}|${t.description.toLowerCase()}`;
    const dates = valid.map(t => t.date).sort();
    const existing = new Map();
    for (const t of valid.length ? await repo.keysBetween(userId, dates[0], dates.at(-1)) : []) existing.set(key(t), (existing.get(key(t)) ?? 0) + 1);
    const fresh = valid.filter(t => { const n = existing.get(key(t)); if (n) { existing.set(key(t), n - 1); return false; } return true; });

    // rows without a category, after duplicates are dropped: the user's corrections first, then the AI or the rules
    const fixes = new Map((await corrections.findByUser(userId)).map(c => [c.merchant, c.category]));
    for (const t of fresh) if (!t.category) t.category = fixes.get(merchantOf(t.description)) ?? null;
    const open = fresh.filter(t => !t.category);
    const guessed = await categorizeMany(open.map(t => t.description));
    for (const t of open) t.category = guessed.get(t.description).category;
    const imported = await repo.createMany(fresh);

    // budget warnings for every category and month the import touched
    const warnings = [];
    for (const month of [...new Set(fresh.map(t => t.date.slice(0, 7)))].sort()) {
      const { categories } = await budgets.status(userId, month);
      for (const category of new Set(fresh.filter(t => t.date.startsWith(month)).map(t => t.category))) {
        const w = warningIn(categories, category);
        if (w) warnings.push(`${month}: ${w}`);
      }
    }
    return { imported, skipped: valid.length - fresh.length, errors, warnings };
  },
  // DELETE: owner only
  remove: async (id, userId) => { const t = await owned(id, userId); await repo.remove(t.id); },
};
