// agent/model.js — the agent's brain, behind ONE function: complete(messages, toolSpecs) → { content, tool_calls }
// Real model: any OpenAI-compatible chat endpoint (Groq, OpenRouter, Ollama, xAI, OpenAI, Mistral…) via 3 env vars:
//   LLM_BASE_URL=https://api.groq.com/openai/v1  LLM_API_KEY=gsk_…  LLM_MODEL=llama-3.3-70b-versatile
// No env vars → a SCRIPTED brain that plans the same way for the demo goal, so the loop runs with zero keys.
async function complete(messages, toolSpecs) {
  if (process.env.LLM_BASE_URL) return realModel(messages, toolSpecs);
  return scriptedModel(messages);
}

async function realModel(messages, toolSpecs) {
  const res = await fetch(process.env.LLM_BASE_URL.replace(/\/$/, "") + "/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + process.env.LLM_API_KEY },   // key lives on the SERVER
    body: JSON.stringify({ model: process.env.LLM_MODEL, messages, tools: toolSpecs, tool_choice: "auto", temperature: 0 }),
  });
  if (!res.ok) throw new Error("LLM HTTP " + res.status + ": " + (await res.text()).slice(0, 200));
  const msg = (await res.json()).choices[0].message;
  return { content: msg.content, tool_calls: (msg.tool_calls ?? []).map(c => ({ id: c.id, name: c.function.name, args: JSON.parse(c.function.arguments || "{}") })) };
}

// A stand-in brain: decides the next step from what has been observed so far (exactly what a real model does, minus the language)
const CATS = ["groceries", "dining", "transport", "rent", "utilities", "entertainment", "shopping", "health"];
function scriptedModel(messages) {
  const goal = messages.find(m => m.role === "user")?.content ?? "";
  const userId = Number((goal.match(/user\s*(?:id\s*)?(\d+)/i) || [])[1] ?? 1);
  const category = CATS.find(c => goal.toLowerCase().includes(c)) ?? (/\bfood\b/i.test(goal) ? "dining" : undefined);
  const limit = Number((goal.match(/\$?\s?(\d+(?:\.\d+)?)/) || [])[1]);
  const results = messages.filter(m => m.role === "tool").map(m => ({ name: m.name, data: JSON.parse(m.content) }));
  const got = (n) => results.find(r => r.name === n)?.data;
  const call = (name, args) => ({ content: null, tool_calls: [{ id: "call_" + (results.length + 1), name, args }] });
  const say = (content) => ({ content, tool_calls: [] });
  const failed = results.find(r => r.data?.error);
  if (failed) return say(`I could not finish: ${failed.data.error}`);

  if (/\b(set|change|raise|lower|update)\b.*\bbudget\b/i.test(goal) && category && limit) {
    if (!got("set_budget")) return call("set_budget", { userId, category, limit });
    return say(`Your ${category} budget is now $${got("set_budget").limit} per month.`);
  }
  if (/\b(list|show|recent|latest|transactions)\b/i.test(goal)) {
    if (!got("list_transactions")) return call("list_transactions", { userId, ...(category && { category }), limit: 5 });
    const t = got("list_transactions");
    return say(t.length ? `Latest ${t.length}: ` + t.map(x => `${x.description} $${x.amount} (${x.category})`).join("; ") + "." : "No transactions found.");
  }
  if (!got("get_spending")) return call("get_spending", { userId });
  const cats = got("get_spending").categories.filter(c => !category || c.category === category);
  if (!cats.length) return say("No spending recorded for that yet.");
  return say(cats.map(c => `${c.category}: $${c.spent}` + (c.limit == null ? " (no budget)" : ` of $${c.limit} (${c.percent}%, ${c.status})`)).join("; ") + ".");
}
module.exports = { complete, mode: () => process.env.LLM_BASE_URL ? `real (${process.env.LLM_MODEL})` : "scripted (no API key)" };
