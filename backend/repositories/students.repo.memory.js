// repositories/students.repo.memory.js — same interface, no database (for tests, or week 1 of a project)
let students = [{ id: 1, name: "Maria Chen", email: "maria@yorku.ca", year: 3 }, { id: 2, name: "Omar Ali", email: "omar@yorku.ca", year: 2 }];
let next = 3;
module.exports = {
  async findAll()    { return students; },
  async findById(id) { return students.find(s => s.id === Number(id)) ?? null; },
  async create(s)    { if (students.some(x => x.email === s.email)) { const e = new Error("duplicate email"); e.code = "23505"; throw e; } const row = { id: next++, ...s }; students.push(row); return row; },
  async bestScores() { return []; },
};
