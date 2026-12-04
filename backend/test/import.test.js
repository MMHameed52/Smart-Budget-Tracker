// test/import.test.js — POST /api/transactions/import
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { call, login } = require("./helpers");
const { parseCsv } = require("../services/csv");

const upload = (token, csv) => call("/api/transactions/import", { method: "POST", token, body: csv, contentType: "text/csv" });

test("parseCsv handles quotes, escaped quotes, commas inside quotes and CRLF", () => {
  assert.deepEqual(parseCsv('a,b\r\n"x, y","say ""hi"""\r\n\r\nlast,'), [["a", "b"], ["x, y", 'say "hi"'], [""], ["last", ""]]);
  assert.throws(() => parseCsv('a\n"open'), /never closed/);
});

test("imports good rows, auto-categorizes them, and reports bad rows by spreadsheet row number", async () => {
  const token = await login("omar@example.com");
  await call("/api/budgets", { method: "PUT", token, body: { category: "groceries", limit: 300 } });
  const csv = [
    "Date,Description,Amount,Category",
    "2026-11-03,Netflix,16.49,",
    '2026-11-04,"Costco, bulk run","$1,204.10",',
    "2026-11-05,Gym day pass,12,health",
    "",
    "2026-11-06,,5,",                  // row 6: no description
    "11/07/2026,Bus,3.30,",            // row 7: wrong date format
    "2026-11-08,Refund,-20,",          // row 8: negative
  ].join("\n");
  const r = await upload(token, csv);
  assert.equal(r.status, 200);
  assert.equal(r.body.imported, 3);
  assert.equal(r.body.skipped, 0);
  assert.deepEqual(r.body.errors.map(e => e.row), [6, 7, 8]);

  const txs = (await call("/api/transactions?month=2026-11", { token })).body;
  assert.deepEqual(txs.map(t => [t.description, t.amount, t.category, t.source]), [
    ["Gym day pass", 12, "health", "csv"],
    ["Costco, bulk run", 1204.1, "groceries", "csv"],
    ["Netflix", 16.49, "entertainment", "csv"],
  ]);
  assert.ok(r.body.warnings.some(w => w.startsWith("2026-11: Over budget: groceries")));
});

test("re-importing the same file adds nothing; identical rows in one file are both kept", async () => {
  const token = await login();
  const csv = "date,description,amount\n2026-10-01,Starbucks,5.25\n2026-10-01,Starbucks,5.25\n2026-10-02,TTC,3.30\n";
  assert.equal((await upload(token, csv)).body.imported, 3);
  const again = await upload(token, csv.replace(/Starbucks/g, "STARBUCKS"));   // case does not matter
  assert.equal(again.body.imported, 0);
  assert.equal(again.body.skipped, 3);
  assert.equal((await call("/api/transactions?month=2026-10", { token })).body.length, 3);
});

test("a missing column, an empty body or no token is rejected", async () => {
  const token = await login();
  assert.match((await upload(token, "date,amount\n2026-10-01,5\n")).body.error, /missing: description/);
  assert.equal((await upload(token, "   ")).status, 400);
  assert.equal((await call("/api/transactions/import", { method: "POST", token, body: { rows: [] } })).status, 400);
  assert.equal((await upload(null, "date,description,amount\n")).status, 401);
});

test("a file over 1 MB is refused with 413", async () => {
  const token = await login();
  assert.equal((await upload(token, "date,description,amount\n" + "2026-10-01,x,1\n".repeat(80000))).status, 413);
});
