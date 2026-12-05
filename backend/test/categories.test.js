// test/categories.test.js — the fixed category list and merchant corrections
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { call, login } = require("./helpers");
const { CATEGORIES, merchantOf } = require("../services/categorizer");

test("the categories table matches the list in categorizer.js", { skip: process.env.REPO === "memory" }, async () => {
  const { db, ready } = require("../db/client");
  await ready;
  assert.deepEqual((await db.query("SELECT name FROM categories ORDER BY name")).rows.map(r => r.name), [...CATEGORIES].sort());
});

test("unknown categories are a 400 for transactions and budgets, and a row error on import", async () => {
  const token = await login();
  assert.deepEqual((await call("/api/categories", { token })).body, CATEGORIES);
  assert.match((await call("/api/transactions", { method: "POST", token, body: { description: "x", amount: 1, category: "coffee" } })).body.error, /one of: groceries/);
  assert.equal((await call("/api/budgets", { method: "PUT", token, body: { category: "coffee", limit: 50 } })).status, 400);
  const r = await call("/api/transactions/import", { method: "POST", token, contentType: "text/csv", body: "date,description,amount,category\n2026-08-01,x,1,coffee\n" });
  assert.deepEqual([r.body.imported, r.body.errors[0].row], [0, 2]);
});

test("merchantOf ignores case, digits and punctuation", () => {
  assert.equal(merchantOf("UBER *TRIP 4521"), "uber trip");
  assert.equal(merchantOf("  Uber trip "), "uber trip");
  assert.equal(merchantOf("Café Landwer #12"), "café landwer");
});

test("changing a category is remembered for that merchant, for that user only", async () => {
  const maria = await login(), omar = await login("omar@example.com");
  const first = (await call("/api/transactions", { method: "POST", token: maria, body: { description: "UBER *TRIP 4521", amount: 18 } })).body;
  assert.deepEqual([first.transaction.category, first.categorizedBy], ["transport", "rules"]);
  // say it was actually a food delivery
  assert.equal((await call(`/api/transactions/${first.transaction.id}`, { method: "PATCH", token: maria, body: { category: "dining" } })).status, 200);

  const next = (await call("/api/transactions", { method: "POST", token: maria, body: { description: "Uber Trip 9910", amount: 22 } })).body;
  assert.deepEqual([next.transaction.category, next.categorizedBy], ["dining", "correction"]);
  const imported = await call("/api/transactions/import", { method: "POST", token: maria, contentType: "text/csv", body: "date,description,amount\n2026-08-03,UBER TRIP,9\n" });
  assert.equal(imported.body.imported, 1);
  assert.equal((await call("/api/transactions?month=2026-08", { token: maria })).body[0].category, "dining");

  const other = (await call("/api/transactions", { method: "POST", token: omar, body: { description: "Uber trip", amount: 15 } })).body;
  assert.equal(other.transaction.category, "transport");
  // choosing a category by hand is not a correction
  assert.equal((await call("/api/transactions", { method: "POST", token: maria, body: { description: "Uber trip", amount: 5, category: "other" } })).body.categorizedBy, null);
});
