// test/helpers.js — start the app on a free port and call it like a client would
const { before, after } = require("node:test");
const { app } = require("../app");

let server, base;
before(() => new Promise(r => { server = app.listen(0, () => { base = `http://localhost:${server.address().port}`; r(); }); }));
after(() => server.close());

async function call(path, { method = "GET", body, token, contentType } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = contentType ?? "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(base + path, { method, headers, body: body === undefined || typeof body === "string" ? body : JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => null) };
}
const login = async (email = "maria@example.com", password = "password123") => (await call("/api/auth/login", { method: "POST", body: { email, password } })).body.token;
module.exports = { call, login };
