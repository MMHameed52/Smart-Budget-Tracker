// test/health.test.js — GET / and GET /api/health need no login and report the database
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { call } = require("./helpers");

test("GET / and GET /api/health answer 200 without a token and name the database", async () => {
  for (const path of ["/", "/api/health"]) {
    const r = await call(path);
    assert.equal(r.status, 200, path);
    assert.deepEqual(Object.keys(r.body), ["name", "status", "database"]);
    assert.equal(r.body.status, "ok");
    assert.equal(r.body.database, process.env.REPO === "memory" ? "in-memory" : "PGlite in memory");
  }
});

test("other unknown paths are still 404, and the API routes still need a token", async () => {
  assert.equal((await call("/nope")).status, 404);
  assert.equal((await call("/api/transactions")).status, 401);
});
