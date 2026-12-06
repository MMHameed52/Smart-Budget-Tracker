// test/health.test.js — GET /api/health needs no login and reports the database; GET / is the web page
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { call } = require("./helpers");

test("GET /api/health answers 200 without a token and names the database", async () => {
  const r = await call("/api/health");
  assert.equal(r.status, 200);
  assert.deepEqual(Object.keys(r.body), ["name", "status", "database"]);
  assert.equal(r.body.status, "ok");
  assert.equal(r.body.database, process.env.REPO === "memory" ? "in-memory" : "PGlite in memory");
});

test("GET / serves the web page from frontend/web, but never its dev server's source", async () => {
  const { app } = require("../app");
  const server = app.listen(0);
  await new Promise(r => server.once("listening", r));
  try {
    const base = `http://localhost:${server.address().port}`;
    const page = await fetch(base + "/");
    assert.equal(page.status, 200);
    assert.match(page.headers.get("content-type"), /text\/html/);
    for (const p of ["/server.js", "/SERVER.JS", "/%73erver.js", "/../package.json", "/..%2fpackage.json"]) assert.equal((await fetch(base + p)).status, 404, p);
  } finally { server.close(); }
});

test("other unknown paths are still 404, and the API routes still need a token", async () => {
  assert.equal((await call("/nope")).status, 404);
  assert.equal((await call("/api/transactions")).status, 401);
});
