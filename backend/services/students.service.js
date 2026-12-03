// services/students.service.js — business rules; knows nothing about HTTP or SQL
const repo = process.env.REPO === "memory" ? require("../repositories/students.repo.memory") : require("../repositories/students.repo.pg");
module.exports = {
  list: () => repo.findAll(),
  get: async (id) => { const s = await repo.findById(id); if (!s) { const e = new Error("student not found"); e.status = 404; throw e; } return s; },
  register: async (data) => {
    if (!data.name || !data.email?.includes("@")) { const e = new Error("name and a valid email are required"); e.status = 400; throw e; }
    if (data.year !== undefined && !(data.year >= 1 && data.year <= 5)) { const e = new Error("year must be 1–5"); e.status = 400; throw e; }
    try { return await repo.create({ name: data.name.trim(), email: data.email.toLowerCase(), year: data.year ?? 1 }); }
    catch (err) { if (err.code === "23505") { const e = new Error("email already registered"); e.status = 409; throw e; } throw err; }
  },
  report: async (id) => ({ student: await module.exports.get(id), best: await repo.bestScores(id) }),
};
