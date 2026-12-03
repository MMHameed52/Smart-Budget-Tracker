-- schema.sql — the quiz-system project's core tables (runs on PostgreSQL and PGlite)
DROP TABLE IF EXISTS attempts; DROP TABLE IF EXISTS quizzes; DROP TABLE IF EXISTS students;

CREATE TABLE students (
  id    SERIAL PRIMARY KEY,            -- PK: unique id, assigned by the database
  name  TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,          -- the DB refuses a duplicate e-mail
  year  INT  CHECK (year BETWEEN 1 AND 5)
);
CREATE TABLE quizzes (
  id    SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  course TEXT NOT NULL
);
CREATE TABLE attempts (
  id         SERIAL PRIMARY KEY,
  student_id INT NOT NULL REFERENCES students(id),   -- FK: must point at a real student
  quiz_id    INT NOT NULL REFERENCES quizzes(id),
  score      NUMERIC(5,2) NOT NULL CHECK (score BETWEEN 0 AND 100),
  taken_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  answers    JSONB                                   -- flexible data inside Postgres
);

INSERT INTO students (name, email, year) VALUES
  ('Maria Chen', 'maria@yorku.ca', 3), ('Omar Ali', 'omar@yorku.ca', 2), ('Priya Shah', 'priya@yorku.ca', 4);
INSERT INTO quizzes (title, course) VALUES ('HTTP basics', 'ITEC 4020'), ('REST design', 'ITEC 4020');
INSERT INTO attempts (student_id, quiz_id, score, answers) VALUES
  (1, 1, 90, '["b","d","a"]'), (1, 2, 72.5, '["a","a","c"]'), (2, 1, 64, '["b","c","a"]');
