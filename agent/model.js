// agent/model.js — the agent's brain, behind ONE function: complete(messages, toolSpecs) → { content, tool_calls }
// Real model: any OpenAI-compatible chat endpoint (Groq, OpenRouter, Ollama, xAI, OpenAI, Mistral…) via 3 env vars:
//   LLM_BASE_URL=https://api.groq.com/openai/v1  LLM_API_KEY=gsk_…  LLM_MODEL=openai/gpt-oss-120b
// No env vars → a SCRIPTED brain that plans the same way for the demo goal, so the loop runs with zero keys.
async function complete(messages, toolSpecs) {
  if (process.env.LLM_BASE_URL) return realModel(messages, toolSpecs);
  return scriptedModel(messages);
}

// Some providers (Groq) check each tool call against the tool's schema and answer 400 "tool call validation failed"
// instead of returning the call. That is the model's mistake, not an outage, so it goes back to the model as feedback
// and the model gets up to 2 more tries; after that the agent stops with an honest answer rather than crashing.
const MAX_TOOL_RETRIES = 2;
async function realModel(messages, toolSpecs) {
  const convo = [...messages];                               // retries add feedback here, never to the caller's list
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(process.env.LLM_BASE_URL.replace(/\/$/, "") + "/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + process.env.LLM_API_KEY },   // key lives on the SERVER
      body: JSON.stringify({ model: process.env.LLM_MODEL, messages: convo, tools: toolSpecs, tool_choice: "auto", temperature: 0 }),
    });
    let problem;
    if (!res.ok) {
      const text = await res.text();
      const err = (() => { try { return JSON.parse(text).error ?? {}; } catch { return {}; } })();
      if (res.status !== 400 || !(err.code === "tool_use_failed" || /tool call validation failed/i.test(err.message ?? "")))
        throw new Error("LLM HTTP " + res.status + ": " + text.slice(0, 200));       // a real failure: wrong key, limit, outage
      problem = err.message || "tool call validation failed";
    } else {
      const msg = (await res.json()).choices[0].message;
      try {
        return { content: msg.content, tool_calls: (msg.tool_calls ?? []).map(c => ({ id: c.id, name: c.function.name, args: JSON.parse(c.function.arguments || "{}") })) };
      } catch { problem = "the tool call's arguments were not valid JSON"; }
    }
    if (attempt === MAX_TOOL_RETRIES) return { content: `I could not complete that: my tool call was rejected (${problem.slice(0, 150)}).`, tool_calls: [] };
    convo.push({ role: "user", content: `Your last tool call was rejected: ${problem.slice(0, 300)}. Call the tool again with arguments that match its schema exactly, and leave out optional arguments you do not need.` });
  }
}

// A stand-in brain: decides the next step from what has been observed so far (exactly what a real model does, minus the language)
const CATS = ["groceries", "dining", "transport", "rent", "utilities", "entertainment", "shopping", "health"];
function scriptedModel(messages) {
  const goal = messages.find(m => m.role === "user")?.content ?? "";
  const category = CATS.find(c => goal.toLowerCase().includes(c)) ?? (/\bfood\b/i.test(goal) ? "dining" : undefined);
  const limit = Number((goal.match(/\$?\s?(\d+(?:\.\d+)?)/) || [])[1]);
  const results = messages.filter(m => m.role === "tool").map(m => ({ name: m.name, data: JSON.parse(m.content) }));
  const got = (n) => results.find(r => r.name === n)?.data;
  const call = (name, args) => ({ content: null, tool_calls: [{ id: "call_" + (results.length + 1), name, args }] });
  const say = (content) => ({ content, tool_calls: [] });
  const failed = results.find(r => r.data?.error);
  if (failed) return say(`I could not finish: ${failed.data.error}`);

  if (/\b(set|change|raise|lower|update)\b.*\bbudget\b/i.test(goal) && category && limit) {
    if (!got("set_budget")) return call("set_budget", { category, limit });
    return say(`Your ${category} budget is now $${got("set_budget").limit} per month.`);
  }
  if (/\b(list|show|recent|latest|transactions)\b/i.test(goal)) {
    if (!got("list_transactions")) return call("list_transactions", { ...(category && { category }), limit: 5 });
    const t = got("list_transactions");
    return say(t.length ? `Latest ${t.length}: ` + t.map(x => `${x.description} $${x.amount} (${x.category})`).join("; ") + "." : "No transactions found.");
  }
  if (!got("get_spending")) return call("get_spending", {});
  const cats = got("get_spending").categories.filter(c => !category || c.category === category);
  if (!cats.length) return say("No spending recorded for that yet.");
  return say(cats.map(c => `${c.category}: $${c.spent}` + (c.limit == null ? " (no budget)" : ` of $${c.limit} (${c.percent}%, ${c.status})`)).join("; ") + ".");
}
module.exports = { complete, mode: () => process.env.LLM_BASE_URL ? `real (${process.env.LLM_MODEL})` : "scripted (no API key)" };
