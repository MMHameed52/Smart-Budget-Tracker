// agent/tools.js — the agent's hands. Each tool = a JSON-Schema description (what the model sees) + a function (what YOUR code runs)
// The tools call the Smart Budget Tracker API (backend/), so the agent sees exactly what the web app sees.
// The API needs a login token, so the agent signs in as one account (AGENT_EMAIL / AGENT_PASSWORD, default: the Maria demo
// account) and the server takes the user from that token. That is why no tool has a userId argument.
const API = process.env.BUDGET_API_URL || "http://localhost:3000";
const EMAIL = process.env.AGENT_EMAIL || "maria@example.com";
const PASSWORD = process.env.AGENT_PASSWORD || "password123";
// the fixed list from GET /api/categories; any other category is a 400 from the API
const CATEGORIES = ["groceries", "dining", "transport", "rent", "utilities", "entertainment", "shopping", "health", "other"];
const sent = [];                                             // audit of budget changes made through the agent

let session = null;                                          // { token, user } from POST /api/auth/login

async function call(path, { method = "GET", body, token } = {}) {
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = "Bearer " + token;
  const res = await fetch(API + path, { method, headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(5000) });
  return { status: res.status, data: await res.json().catch(() => null) };
}

async function login() {
  const { status, data } = await call("/api/auth/login", { method: "POST", body: { email: EMAIL, password: PASSWORD } });
  if (status !== 200) throw new Error(`agent login as ${EMAIL} failed: ${data?.error ?? "HTTP " + status}`);
  session = data;
  return session;
}

// every tool goes through api(): it logs in on first use and once more after a 401 (expired token or API restart)
async function api(path, options = {}) {
  try {
    if (!session) await login();
    let r = await call(path, { ...options, token: session.token });
    if (r.status === 401) { await login(); r = await call(path, { ...options, token: session.token }); }
    return r.status >= 200 && r.status < 300 ? r.data : { error: r.data?.error ?? "HTTP " + r.status };   // errors are observations, not crashes
  } catch (err) { return { error: err.name === "TimeoutError" || err.cause ? `budget API unreachable at ${API} (${err.message})` : err.message }; }
}
const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined)).toString();
const userId = async () => (session ?? await login()).user.id;

// An optional argument may also be null: models such as gpt-oss send null for "not given", and Groq rejects a tool call
// that does not match the schema before our code sees it. agent.js drops null and "" arguments, so null means the default.
const optional = (spec) => ({ ...spec, type: [spec.type, "null"], ...(spec.enum && { enum: [...spec.enum, null] }) });

const tools = [
  { name: "get_spending", sideEffect: false,
    description: "The user's spending vs. budget per category in a month (default: this month). Each category has spent, limit, remaining, percent and status ok|warning|over|no_budget.",
    parameters: { type: "object", properties: { month: optional({ type: "string", description: "YYYY-MM; leave out for this month" }) }, required: [] },
    run: async ({ month }) => { try { return await api(`/api/users/${await userId()}/spending?${qs({ month })}`); } catch (err) { return { error: err.message }; } } },
  { name: "list_transactions", sideEffect: false,
    description: "The user's recent transactions, newest first. Optionally filter by category and month.",
    parameters: { type: "object", properties: { category: optional({ type: "string", enum: CATEGORIES }), month: optional({ type: "string", description: "YYYY-MM" }), limit: optional({ type: "integer" }) }, required: [] },
    run: ({ category, month, limit }) => api(`/api/transactions?${qs({ category, month, limit })}`) },
  { name: "set_budget", sideEffect: true,
    description: "Create or change the user's monthly budget for a category. Changes saved data: needs human approval.",
    parameters: { type: "object", properties: { category: { type: "string", enum: CATEGORIES }, limit: { type: "number" } }, required: ["category", "limit"] },
    run: async ({ category, limit }) => { const r = await api("/api/budgets", { method: "PUT", body: { category, limit } }); if (!r.error) sent.push(r); return r; } },
];
// what the model is shown (OpenAI-compatible "function" tools) — never the run() code
const toolSpecs = tools.map(t => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } }));
// null or "" for an argument means "not given": drop it, so the tool uses its default (agent.js does this before validate and run)
const cleanArgs = (args) => Object.fromEntries(Object.entries(args ?? {}).filter(([, v]) => v !== null && v !== ""));
// a minimal argument validator: required keys present, of the declared type and in the enum if there is one (never trust model output blindly)
function validate(tool, args) {
  for (const k of tool.parameters.required) if (!(k in args)) return `missing argument "${k}"`;
  for (const [k, v] of Object.entries(args)) { const spec = tool.parameters.properties[k]; if (!spec) return `unknown argument "${k}"`;
    const type = [spec.type].flat().find(t => t !== "null");                      // ["string", "null"] → "string" (null was already dropped)
    if (type === "integer" ? !Number.isInteger(v) : typeof v !== type) return `argument "${k}" must be ${type}`;
    if (spec.enum && !spec.enum.includes(v)) return `argument "${k}" must be one of: ${spec.enum.filter(e => e !== null).join(", ")}`; }
  return null;
}
module.exports = { tools, toolSpecs, validate, cleanArgs, sent, CATEGORIES };
