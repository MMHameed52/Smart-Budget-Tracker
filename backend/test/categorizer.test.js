// test/categorizer.test.js — the AI categorizer is used when it answers well, and the keyword rules take over when it does not
const { test, before, after, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { call, login } = require("./helpers");

// a stand-in for Omar's categorizer: answers depend on the description
let ai, calls = 0;
before(() => new Promise(r => {
  ai = http.createServer((req, res) => {
    let body = ""; req.on("data", c => body += c); req.on("end", () => {
      calls++;
      const { description } = JSON.parse(body);
      if (/slow/i.test(description)) return setTimeout(() => res.end(JSON.stringify({ category: "shopping" })), 500);
      if (/broken/i.test(description)) { res.statusCode = 500; return res.end("{}"); }
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ category: /weird/i.test(description) ? "Crypto" : "Shopping" }));
    });
  }).listen(0, () => { process.env.CATEGORIZER_URL = `http://localhost:${ai.address().port}/api/categorize`; process.env.CATEGORIZER_TIMEOUT_MS = "200"; r(); });
}));
after(() => { delete process.env.CATEGORIZER_URL; ai.close(); });
afterEach(() => { calls = 0; });

const add = async (description) => (await call("/api/transactions", { method: "POST", token: await login(), body: { description, amount: 3 } })).body;

test("a valid AI answer is used, in lowercase", async () => {
  const r = await add("Starbucks");                         // the rules would say dining
  assert.deepEqual([r.transaction.category, r.categorizedBy], ["shopping", "ai"]);
});

test("an unknown category, an HTTP error or a timeout falls back to the rules", async () => {
  for (const d of ["Weird Starbucks", "Broken Starbucks", "Slow Starbucks"]) {
    const r = await add(d);
    assert.equal(r.transaction.category, "dining", d);
    assert.equal(r.categorizedBy, "rules", d);
  }
});

test("import asks the AI once per distinct description, and stops asking after it fails", async () => {
  const token = await login();
  const ok = await call("/api/transactions/import", { method: "POST", token, contentType: "text/csv",
    body: "date,description,amount\n2026-07-01,Netflix,1\n2026-07-02,Netflix,1\n2026-07-03,Starbucks,2\n" });
  assert.equal(ok.body.imported, 3);
  assert.equal(calls, 2);
  assert.ok((await call("/api/transactions?month=2026-07", { token })).body.every(t => t.category === "shopping"));

  calls = 0;
  const rows = ["Broken 1", ...Array.from({ length: 20 }, (_, i) => `Starbucks ${i}`)].map((d, i) => `2026-06-${String(i + 1).padStart(2, "0")},${d},1`);
  const r = await call("/api/transactions/import", { method: "POST", token, contentType: "text/csv", body: "date,description,amount\n" + rows.join("\n") });
  assert.equal(r.body.imported, 21);
  assert.ok(calls <= 5, `AI was called ${calls} times after failing`);   // at most the 5 requests already in flight
});
