// repositories/memory.js — same interfaces as the *.repo.pg.js files, no database (for tests, or week 1 of a project)
const month0 = new Date().toISOString().slice(0, 10);
const users = [                                            // demo accounts, both with the password "password123"
  { id: 1, name: "Maria Chen", email: "maria@example.com", passwordHash: "scrypt$e2wjaesyEYEelCnkwlsedg==$/1Gsawbya7g5rY5LwShWQgqJZWay7rUW7Xt4JBthIE3ZVo++ur/lBGqDtbc6+PsWQMl1XLJZppMaVLy+swEdEw==" },
  { id: 2, name: "Omar Ali", email: "omar@example.com", passwordHash: "scrypt$gc+b28AOw1NhvECj1Nr1iw==$CmURn/ehgKZOxkxLShY439alFLAUzS284HelV7wYEx+O5Oytw6DC+BBC/nsleqsSX/91Iwly+eoWsy/l79mGxw==" },
];
const publicUser = ({ id, name, email }) => ({ id, name, email });   // the hash never leaves the repository except via findByEmail
const budgets = [{ id: 1, userId: 1, category: "groceries", limit: 400 }, { id: 2, userId: 1, category: "dining", limit: 150 }, { id: 3, userId: 1, category: "transport", limit: 120 }];
const transactions = [
  { id: 1, userId: 1, description: "Loblaws weekly shop", amount: 182.4, category: "groceries", source: "manual", date: month0 },
  { id: 2, userId: 1, description: "Uber to campus", amount: 24.1, category: "transport", source: "manual", date: month0 },
  { id: 3, userId: 1, description: "Pizza Nova", amount: 128, category: "dining", source: "manual", date: month0 },
];
const corrections = [];
let nextTx = 4;                                             // ids must not be reused after a delete
const n = (v) => (v === undefined || v === null ? null : Number(v));
module.exports = {
  health: { async ping() { return "in-memory"; } },
  users: {
    async findById(id) { const u = users.find(u => u.id === Number(id)); return u ? publicUser(u) : null; },
    async findByEmail(email) { return users.find(u => u.email === email) ?? null; },
    async create(u) {
      if (users.some(x => x.email === u.email)) { const e = new Error("duplicate email"); e.code = "23505"; throw e; }
      const row = { id: users.length + 1, ...u }; users.push(row); return publicUser(row);
    },
  },
  budgets: {
    async findByUser(userId) { return budgets.filter(b => b.userId === Number(userId)); },
    async upsert({ userId, category, limit }) {
      const hit = budgets.find(b => b.userId === Number(userId) && b.category === category);
      if (hit) { hit.limit = limit; return hit; }
      const row = { id: budgets.length + 1, userId: Number(userId), category, limit }; budgets.push(row); return row;
    },
  },
  corrections: {
    async find(userId, merchant) { return corrections.find(c => c.userId === Number(userId) && c.merchant === merchant) ?? null; },
    async findByUser(userId) { return corrections.filter(c => c.userId === Number(userId)); },
    async upsert({ userId, merchant, category }) {
      const hit = corrections.find(c => c.userId === Number(userId) && c.merchant === merchant);
      if (hit) hit.category = category; else corrections.push({ userId: Number(userId), merchant, category });
    },
  },
  transactions: {
    async find({ userId, category, month, from, to, limit = 100 }) {
      return transactions.filter(t => (!userId || t.userId === n(userId)) && (!category || t.category === category) && (!month || t.date.startsWith(month)) && (!from || t.date >= from) && (!to || t.date <= to))
        .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).slice(0, limit);
    },
    async create(t) { const row = { id: nextTx++, ...t, userId: Number(t.userId), source: "manual", date: t.date ?? new Date().toISOString().slice(0, 10) }; transactions.push(row); return row; },
    async createMany(rows) { for (const t of rows) transactions.push({ id: nextTx++, ...t, userId: Number(t.userId), source: "csv" }); return rows.length; },
    async keysBetween(userId, from, to) { return transactions.filter(t => t.userId === Number(userId) && t.date >= from && t.date <= to); },
    async findById(id) { return transactions.find(t => t.id === Number(id)) ?? null; },
    async update(id, f) {
      const t = transactions.find(x => x.id === Number(id)); if (!t) return null;
      for (const k of ["description", "amount", "category", "date"]) if (f[k] !== undefined) t[k] = f[k];
      return t;
    },
    async remove(id) { const i = transactions.findIndex(t => t.id === Number(id)); if (i < 0) return false; transactions.splice(i, 1); return true; },
    async spendingByCategory(userId, month) {
      const sums = {};
      for (const t of transactions) if (t.userId === Number(userId) && t.date.startsWith(month)) sums[t.category] = (sums[t.category] ?? 0) + t.amount;
      return Object.entries(sums).map(([category, spent]) => ({ category, spent }));
    },
  },
};
