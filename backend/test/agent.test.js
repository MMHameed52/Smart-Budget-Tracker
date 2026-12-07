// test/agent.test.js — POST /api/agent runs the assistant as the logged-in user and streams its steps
// agent/agent.js is replaced by a stand-in with the same interface, so these tests check the API's side only:
// the per-user tools, the approval gate, 501 before agent.js accepts tools, limits and validation.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const agentPath = require.resolve(path.join(__dirname, "..", "..", "agent", "agent"));
const stub = {
  acceptsTools: true,
  // like agent.js: call get_spending, then set_budget behind the approval gate if the goal asks for it
  async runAgent(goal, { approve = false, emit = () => {}, tools }) {
    const audit = [];
    const spending = tools.find(t => t.name === "get_spending");
    emit("action", { step: 1, name: "get_spending", args: {} });
    const seen = await spending.run({});
    emit("observation", { step: 1, name: "get_spending", result: seen });
    audit.push(seen);
    const m = goal.match(/set (\w+) to (\d+)/);
    if (m) {
      const set = tools.find(t => t.name === "set_budget");
      if (set.sideEffect && !approve) { emit("needs_approval", { step: 2, name: "set_budget" }); return { audit, pendingApproval: { name: "set_budget" } }; }
      const r = await set.run({ category: m[1], limit: Number(m[2]) });
      emit("observation", { step: 2, name: "set_budget", result: r });
      audit.push(r);
    }
    emit("answer", { step: 3, text: "done" });
    return { answer: "done", audit };
  },
};
require.cache[agentPath] = { id: agentPath, filename: agentPath, loaded: true, exports: stub };

const { call, login } = require("./helpers");

// POST /api/agent and parse the event stream into [{event, data}]
async function ask(token, body) {
  const r = await call("/api/agent", { method: "POST", token, body });
  return r;
}
const { app } = require("../app");
async function stream(token, body) {
  const server = app.listen(0);
  await new Promise(r => server.once("listening", r));
  try {
    const res = await fetch(`http://localhost:${server.address().port}/api/agent`, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    const text = await res.text();
    return { status: res.status, type: res.headers.get("content-type"), events: text.split("\n\n").filter(Boolean).map(block => {
      const [e, d] = block.split("\n"); return { event: e.slice(7), data: JSON.parse(d.slice(6)) }; }) };
  } finally { server.close(); }
}

test("the assistant's tools act as the logged-in user, not the demo account", async () => {
  const omar = await login("omar@example.com");
  const me = (await call("/api/auth/me", { token: omar })).body;
  const r = await stream(omar, { goal: "how is my spending?" });
  assert.equal(r.status, 200);
  assert.match(r.type, /text\/event-stream/);
  assert.deepEqual(r.events.map(e => e.event), ["meta", "action", "observation", "answer", "done"]);
  assert.equal(r.events[2].data.result.userId, me.id);
});

test("set_budget needs approve: true, and then changes only the caller's budget", async () => {
  const omar = await login("omar@example.com"), maria = await login();
  const before = (await call("/api/budgets", { token: maria })).body;
  const blocked = await stream(omar, { goal: "set shopping to 77" });
  assert.ok(blocked.events.some(e => e.event === "needs_approval"));
  assert.equal((await call("/api/budgets", { token: omar })).body.some(b => b.category === "shopping"), false);

  const done = await stream(omar, { goal: "set shopping to 77", approve: true });
  assert.equal(done.events.find(e => e.event === "observation" && e.data.name === "set_budget").data.result.limit, 77);
  assert.ok((await call("/api/budgets", { token: omar })).body.some(b => b.category === "shopping" && b.limit === 77));
  assert.deepEqual((await call("/api/budgets", { token: maria })).body, before);
});

test("tool errors come back as observations; the tool definitions are agent/'s", async () => {
  const token = await login();
  const r = await stream(token, { goal: "set crypto to 50", approve: true });
  assert.match(r.events.find(e => e.data.name === "set_budget" && e.event === "observation").data.result.error, /category must be one of/);
  const { tools } = require("../../agent/tools");
  assert.deepEqual(tools.map(t => t.name), ["get_spending", "list_transactions", "set_budget"]);
});

test("an empty-string argument means the default, not an error", async () => {
  const original = stub.runAgent;
  stub.runAgent = async (goal, { emit, tools }) => {
    const r = await tools.find(t => t.name === "get_spending").run({ month: "" });
    emit("observation", { result: r });
    return { audit: [r] };
  };
  try {
    const r = await stream(await login(), { goal: "how am I doing?" });
    const result = r.events.find(e => e.event === "observation").data.result;
    assert.equal(result.error, undefined);
    assert.match(result.month, /^\d{4}-\d{2}$/);
  } finally { stub.runAgent = original; }
});

test("a model rate limit says to try again in a minute; other failures stay generic", async () => {
  const original = stub.runAgent, token = await login();
  try {
    stub.runAgent = async () => { throw new Error('LLM HTTP 429: {"error":{"message":"Rate limit reached"}}'); };
    assert.match((await stream(token, { goal: "hi" })).events.find(e => e.event === "error").data.message, /busy.*try again in a minute/);
    stub.runAgent = async () => { throw new Error("LLM HTTP 400: secret details"); };
    assert.equal((await stream(token, { goal: "hi" })).events.find(e => e.event === "error").data.message, "the assistant failed; try again");
  } finally { stub.runAgent = original; }
});

test("401 without a token, 400 for a missing or long goal, 501 until agent.js accepts tools", async () => {
  const token = await login();
  assert.equal((await ask(null, { goal: "hi" })).status, 401);
  assert.equal((await ask(token, {})).status, 400);
  assert.equal((await ask(token, { goal: "x".repeat(501) })).status, 400);
  stub.acceptsTools = false;
  try {
    const r = await ask(token, { goal: "hi" });
    assert.equal(r.status, 501);
    assert.match(r.body.error, /tools option/);
  } finally { stub.acceptsTools = true; }
});

test("one request at a time per user", async () => {
  const token = await login("omar@example.com");
  let release;
  const original = stub.runAgent;
  stub.runAgent = () => new Promise(r => { release = () => r({ audit: [] }); });
  try {
    const first = stream(token, { goal: "slow" });
    await new Promise(r => setTimeout(r, 100));
    assert.equal((await ask(token, { goal: "again" })).status, 429);
    release();
    assert.equal((await first).status, 200);
  } finally { stub.runAgent = original; }
});
