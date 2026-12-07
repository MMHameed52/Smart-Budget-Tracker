// services/agent.service.js — runs Omar's budget assistant (agent/) inside the API, as the logged-in user.
// The model, the loop, the tool definitions and the approval gate are agent/'s; only each tool's run() is
// replaced by a direct service call for this user, so nobody acts as the demo account and nothing goes over HTTP.
const path = require("path");
const budgets = require("./budgets.service");
const transactions = require("./transactions.service");
const { httpError } = require("./errors");
const AGENT_DIR = path.join(__dirname, "..", "..", "agent");
const MAX_RUNS_PER_HOUR = 30;

let agent = null;                                   // loaded on first use, so the API starts even without agent/
function load() {
  if (!agent) agent = { loop: require(path.join(AGENT_DIR, "agent")), tools: require(path.join(AGENT_DIR, "tools")), model: require(path.join(AGENT_DIR, "model")) };
  return agent;
}

// what each tool does for this user (the tool definitions the model sees stay agent/'s)
function toolsFor(userId) {
  const runs = {
    get_spending: ({ month }) => budgets.status(userId, month),
    list_transactions: ({ category, month, limit }) => transactions.list({ userId, category, month, limit }),
    set_budget: ({ category, limit }) => budgets.set({ userId, category, limit }),
  };
  // the model does not know today's date: without it, it guesses a month (2023-11) or sends month: null, which
  // Groq rejects before the tool runs. Each description says what "this month" is and to leave month out for it.
  const thisMonth = new Date().toISOString().slice(0, 7);
  const dated = (def) => "month" in (def.parameters?.properties ?? {})
    ? `${def.description} Today is ${new Date().toISOString().slice(0, 10)}. For the current month (${thisMonth}) leave month out; never send null or an empty string.`
    : def.description;
  return load().tools.tools.map(def => ({ ...def, description: dated(def), run: async (args) => {
    if (!runs[def.name]) return { error: `tool ${def.name} is not available in the API` };
    // models often send "" for an optional argument (month: ""): treat it as not given, so it means the default
    const given = Object.fromEntries(Object.entries(args ?? {}).filter(([, v]) => v !== ""));
    try { return await runs[def.name](given); }
    catch (err) { if (!err.status) console.error("agent tool failed:", err); return { error: err.status ? err.message : "server error" }; }   // errors are observations
  } }));
}

// one run at a time per user, and at most MAX_RUNS_PER_HOUR, so open registration cannot use up the LLM quota
const running = new Set(), started = new Map();
function claim(userId) {
  if (running.has(userId)) throw httpError(429, "the assistant is already working on a request for you");
  const hourAgo = Date.now() - 3600e3, recent = (started.get(userId) ?? []).filter(t => t > hourAgo);
  if (recent.length >= MAX_RUNS_PER_HOUR) throw httpError(429, `at most ${MAX_RUNS_PER_HOUR} assistant requests per hour`);
  recent.push(Date.now()); started.set(userId, recent); running.add(userId);
  return () => running.delete(userId);
}

module.exports = {
  // 501 until agent/agent.js accepts a per-user tool set; without it the loop would act as the demo account
  checkReady: () => { if (!load().loop.acceptsTools) throw httpError(501, "the assistant cannot run as you yet: agent/agent.js needs the tools option"); },
  claim,
  mode: () => load().model.mode(),
  run: (userId, goal, { approve, emit }) => load().loop.runAgent(goal, { approve, emit, tools: toolsFor(userId) }),
};
