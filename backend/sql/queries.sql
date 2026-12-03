-- queries.sql — read it like English
-- 1. a JOIN rebuilds the relationship at query time
SELECT u.name, t.description, t.amount, t.category
FROM transactions t JOIN users u ON u.id = t.user_id
ORDER BY t.spent_on DESC, t.id DESC;

-- 2. an aggregate: spending vs. budget per category this month (the budget-warning query)
SELECT b.category, b.monthly_limit, COALESCE(SUM(t.amount), 0) AS spent,
       ROUND(COALESCE(SUM(t.amount), 0) / b.monthly_limit * 100) AS percent_used
FROM budgets b
LEFT JOIN transactions t ON t.user_id = b.user_id AND t.category = b.category
                        AND to_char(t.spent_on, 'YYYY-MM') = to_char(current_date, 'YYYY-MM')
WHERE b.user_id = 1
GROUP BY b.category, b.monthly_limit ORDER BY percent_used DESC;

-- 3. who is over budget right now?
SELECT b.user_id, b.category FROM budgets b
JOIN transactions t ON t.user_id = b.user_id AND t.category = b.category
GROUP BY b.user_id, b.category, b.monthly_limit HAVING SUM(t.amount) > b.monthly_limit;
