// agent/tools.js — the agent's hands. Each tool = a JSON-Schema description (what the model sees) + a function (what YOUR code runs)
// The tools call the Smart Budget Tracker API (backend/), so the agent sees exactly what the web app sees.
const API = process.env.BUDGET_API_URL || "http://localhost:3000";
const sent = [];                                             // audit of budget changes made through the agent

async function api(path, { method = "GET", body } = {}) {
  try {
    const res = await fetch(API + path, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body && JSON.stringify(body), signal: AbortSignal.timeout(5000) });
    const data = await res.json().catch(() => null);
    return res.ok ? data : { error: data?.error ?? "HTTP " + res.status };      // errors are observations, not crashes
  } catch (err) { return { error: `budget API unreachable at ${API} (${err.message})` }; }
}
const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined)).toString();

const tools = [
  { name: "get_spending", sideEffect: false,
    description: "Spending vs. budget per category for a user in a month (default: this month). Each category has spent, limit, remaining, percent and status ok|warning|over|no_budget.",
    parameters: { type: "object", properties: { userId: { type: "integer" }, month: { type: "string", description: "YYYY-MM" } }, required: ["userId"] },
    run: ({ userId, month }) => api(`/api/users/${userId}/spending?${qs({ month })}`) },
  { name: "list_transactions", sideEffect: false,
    description: "Recent transactions for a user, newest first. Optionally filter by category.",
    parameters: { type: "object", properties: { userId: { type: "integer" }, category: { type: "string" }, limit: { type: "integer" } }, required: ["userId"] },
    run: ({ userId, category, limit }) => api(`/api/transactions?${qs({ userId, category, limit })}`) },
  { name: "set_budget", sideEffect: true,
    description: "Create or change a user's monthly budget for a category. Changes saved data: needs human approval.",
    parameters: { type: "object", properties: { userId: { type: "integer" }, category: { type: "string" }, limit: { type: "number" } }, required: ["userId", "category", "limit"] },
    run: async ({ userId, category, limit }) => { const r = await api("/api/budgets", { method: "PUT", body: { userId, category, limit } }); if (!r.error) sent.push(r); return r; } },
];
// what the model is shown (OpenAI-compatible "function" tools) — never the run() code
const toolSpecs = tools.map(t => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } }));
// a minimal argument validator: required keys present and of the declared type (never trust model output blindly)
function validate(tool, args) {
  for (const k of tool.parameters.required) if (!(k in args)) return `missing argument "${k}"`;
  for (const [k, v] of Object.entries(args)) { const want = tool.parameters.properties[k]?.type; if (!want) return `unknown argument "${k}"`;
    if (want === "integer" ? !Number.isInteger(v) : typeof v !== want) return `argument "${k}" must be ${want}`; }
  return null;
}
module.exports = { tools, toolSpecs, validate, sent };
