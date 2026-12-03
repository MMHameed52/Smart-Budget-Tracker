-- queries.sql — read it like English
-- 1. a JOIN rebuilds the relationship at query time
SELECT s.name, q.title, a.score
FROM attempts a
JOIN students s ON s.id = a.student_id
JOIN quizzes  q ON q.id = a.quiz_id
ORDER BY a.score DESC;

-- 2. an aggregate: the leaderboard for quiz 1
SELECT s.name, MAX(a.score) AS best
FROM attempts a JOIN students s ON s.id = a.student_id
WHERE a.quiz_id = 1
GROUP BY s.name ORDER BY best DESC LIMIT 10;

-- 3. JSONB: who answered 'b' to question 1?
SELECT student_id, answers->>0 AS q1 FROM attempts WHERE answers->>0 = 'b';
