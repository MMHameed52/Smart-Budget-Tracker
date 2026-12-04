// test/auth.test.js — run: npm test   (REPO=memory npm test runs the same checks on the in-memory store)
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { app } = require("../app");

let server, base;
before(() => new Promise(r => { server = app.listen(0, () => { base = `http://localhost:${server.address().port}`; r(); }); }));
after(() => server.close());

async function call(path, { method = "GET", body, token } = {}) {
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => null) };
}
const login = async (email = "maria@example.com", password = "password123") => (await call("/api/auth/login", { method: "POST", body: { email, password } })).body.token;

test("register returns a token that works, and never returns the password hash", async () => {
  const r = await call("/api/auth/register", { method: "POST", body: { name: "Test User", email: "Test@Example.com", password: "longenough" } });
  assert.equal(r.status, 201);
  assert.equal(r.body.user.email, "test@example.com");
  assert.equal(JSON.stringify(r.body).includes("scrypt"), false);
  const me = await call("/api/auth/me", { token: r.body.token });
  assert.equal(me.status, 200);
  assert.deepEqual(me.body, r.body.user);
});

test("register rejects a short password (400) and a duplicate email (409)", async () => {
  assert.equal((await call("/api/auth/register", { method: "POST", body: { name: "A", email: "a@example.com", password: "short" } })).status, 400);
  assert.equal((await call("/api/auth/register", { method: "POST", body: { name: "A", email: "maria@example.com", password: "longenough" } })).status, 409);
});

test("login: right password gives a token, wrong password or unknown email gives the same 401", async () => {
  assert.ok(await login());
  const wrong = await call("/api/auth/login", { method: "POST", body: { email: "maria@example.com", password: "nope-nope" } });
  const unknown = await call("/api/auth/login", { method: "POST", body: { email: "nobody@example.com", password: "nope-nope" } });
  assert.equal(wrong.status, 401);
  assert.deepEqual(unknown, wrong);
});

test("protected routes answer 401 without a token, or with a forged or tampered one", async () => {
  for (const path of ["/api/transactions", "/api/budgets", "/api/users/1/spending", "/api/auth/me"]) assert.equal((await call(path)).status, 401, path);
  const token = await login();
  const [h, , s] = token.split(".");
  const forged = `${h}.${Buffer.from(JSON.stringify({ sub: 2, iat: 0, exp: 9e9 })).toString("base64url")}.${s}`;
  assert.equal((await call("/api/transactions", { token: forged })).status, 401);
  assert.equal((await call("/api/transactions", { token: "garbage" })).status, 401);
});

test("the user comes from the token: a userId sent by the client is ignored", async () => {
  const maria = await login(), omar = await login("omar@example.com");
  const txs = (await call("/api/transactions?userId=2", { token: maria })).body;
  assert.ok(txs.length > 0 && txs.every(t => t.userId === 1));
  const added = await call("/api/transactions", { method: "POST", token: maria, body: { userId: 2, description: "Starbucks", amount: 5 } });
  assert.equal(added.status, 201);
  assert.equal(added.body.transaction.userId, 1);
  // someone else's transaction and someone else's spending are 404s
  assert.equal((await call(`/api/transactions/${added.body.transaction.id}`, { method: "DELETE", token: omar })).status, 404);
  assert.equal((await call("/api/users/1/spending", { token: omar })).status, 404);
  assert.equal((await call("/api/users/2/spending", { token: omar })).status, 200);
});

test("creating a transaction past 80% of a budget returns a warning; a bad amount is a 400", async () => {
  const token = await login();
  const r = await call("/api/transactions", { method: "POST", token, body: { description: "Pizza Nova", amount: 10, category: "dining" } });
  assert.equal(r.status, 201);
  assert.match(r.body.warning, /dining/);
  assert.equal((await call("/api/transactions", { method: "POST", token, body: { description: "x", amount: -1 } })).status, 400);
});
