// test/evaluation.test.js — GET /api/evaluation
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { call, login } = require("./helpers");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eval-"));
process.env.EVALUATION_FILE = path.join(dir, "results.json");
after(() => fs.rmSync(dir, { recursive: true }));

test("404 with a clear message before results.json exists; 401 without a token", async () => {
  const r = await call("/api/evaluation", { token: await login() });
  assert.equal(r.status, 404);
  assert.match(r.body.error, /results\.json/);
  assert.equal((await call("/api/evaluation")).status, 401);
});

test("returns results.json exactly as it is on disk", async () => {
  const text = '{"accuracy": 0.91, "n": 200, "perCategory": {"dining": {"precision": 0.9}}}';
  fs.writeFileSync(process.env.EVALUATION_FILE, text);
  const r = await call("/api/evaluation", { token: await login() });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, JSON.parse(text));
});

test("a file that is not JSON is a 500 that says so", async () => {
  fs.writeFileSync(process.env.EVALUATION_FILE, "accuracy: 0.9");
  const r = await call("/api/evaluation", { token: await login() });
  assert.equal(r.status, 500);
  assert.match(r.body.error, /not valid JSON/);
});
