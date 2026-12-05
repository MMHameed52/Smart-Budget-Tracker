// test/dashboard.test.js — GET /api/dashboard/summary
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { call, login } = require("./helpers");
const { summary } = require("../services/dashboard.service");

const importCsv = (token, csv) => call("/api/transactions/import", { method: "POST", token, body: csv, contentType: "text/csv" });

test("a past month: totals, statuses, and the forecast equals what was spent", async () => {
  const token = await login();
  await call("/api/budgets", { method: "PUT", token, body: { category: "dining", limit: 100 } });
  await call("/api/budgets", { method: "PUT", token, body: { category: "transport", limit: 50 } });
  await importCsv(token, "date,description,amount\n2026-09-02,Pizza Nova,85\n2026-09-10,TTC,10\n2026-09-20,Netflix,16.49\n");
  const r = await call("/api/dashboard/summary?month=2026-09", { token });
  assert.equal(r.status, 200);
  assert.equal(r.body.total, 111.49);
  assert.equal(r.body.daysInMonth, 30);
  assert.equal(r.body.daysElapsed, 30);
  assert.equal(r.body.forecastTotal, 111.49);
  const dining = r.body.categories.find(c => c.category === "dining");
  assert.deepEqual([dining.spent, dining.percent, dining.status, dining.forecast, dining.forecastOver], [85, 85, "warning", 85, false]);
  assert.equal(r.body.categories.find(c => c.category === "entertainment").status, "no_budget");
  assert.equal(r.body.counts.warning, 1);
});

test("the current month projects the pace to month end and flags budgets it will pass", async () => {
  const token = await login("omar@example.com");
  await call("/api/budgets", { method: "PUT", token, body: { category: "health", limit: 100 } });
  await importCsv(token, "date,description,amount\n2026-06-03,Pharmacy,30\n2026-06-08,Gym day pass,15\n");
  const omar = (await call("/api/auth/me", { token })).body.id;
  // 10 days into a 30-day June with $45 spent: on pace for $135, which passes the $100 budget while status is still ok
  const s = await summary(omar, "2026-06", new Date("2026-06-10T12:00:00Z"));
  assert.equal(s.daysElapsed, 10);
  const health = s.categories.find(c => c.category === "health");
  assert.deepEqual([health.status, health.forecast, health.forecastOver], ["ok", 135, true]);
  assert.deepEqual(s.forecastOver, ["health"]);
});

test("a future month has no forecast; a bad month is a 400; no token is a 401", async () => {
  const token = await login();
  const r = await call("/api/dashboard/summary?month=2099-01", { token });
  assert.equal(r.body.daysElapsed, 0);
  assert.equal(r.body.forecastTotal, null);
  assert.equal((await call("/api/dashboard/summary?month=Dec", { token })).status, 400);
  assert.equal((await call("/api/dashboard/summary")).status, 401);
});
