// repositories/students.repo.pg.js — the data layer: ALL SQL for students lives here, nowhere else
const { db, ready } = require("../db/client");
module.exports = {
  async findAll()      { await ready; return (await db.query("SELECT id, name, email, year FROM students ORDER BY id")).rows; },
  async findById(id)   { await ready; return (await db.query("SELECT id, name, email, year FROM students WHERE id = $1", [id])).rows[0] ?? null; },
  async create(s)      { await ready; return (await db.query("INSERT INTO students (name, email, year) VALUES ($1, $2, $3) RETURNING *", [s.name, s.email, s.year])).rows[0]; },
  async bestScores(id) { await ready; return (await db.query(`SELECT q.title, MAX(a.score)::float AS best FROM attempts a JOIN quizzes q ON q.id = a.quiz_id
                                                              WHERE a.student_id = $1 GROUP BY q.title ORDER BY best DESC`, [id])).rows; },
};
// $1, $2 … are PARAMETERS: the driver sends values separately from the SQL text, so "Robert'); DROP TABLE students;--" is just a name.
