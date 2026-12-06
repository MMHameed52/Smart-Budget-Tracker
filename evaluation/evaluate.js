// evaluation/evaluate.js — measures the AI categorizer on the labelled test set and writes evaluation/results.json
// (served unchanged by GET /api/evaluation for the app's Evaluation page) and evaluation/predictions.csv (every row, for the report).
//
//   node evaluation/evaluate.js                 AI (needs LLM_BASE_URL, LLM_API_KEY, LLM_MODEL) + keyword-rules baseline
//   node evaluation/evaluate.js --rules-only    keyword rules only, no key needed
//
// Three methods are scored on the same rows:
//   ai              the model's answer alone; an unusable reply counts as wrong (its column in the matrix is "invalid")
//   ai_with_rules   what the app really does: the model's answer, or the keyword rules when the model fails
//   rules           the backend's keyword rules (backend/services/categorizer.js), the baseline to beat
const fs = require("fs");
const path = require("path");
const { categorizeWithLLM, configured, model, CATEGORIES } = require("../agent/categorizer");
const { categorizeByRules } = require("../backend/services/categorizer");

const DIR = __dirname;
const TEST_SET = process.env.TEST_SET || path.join(DIR, "test_set.csv");
const OUT = process.env.EVALUATION_FILE || path.join(DIR, "results.json");
const rulesOnly = process.argv.includes("--rules-only");
const DELAY_MS = Number(process.env.EVAL_DELAY_MS ?? 2100);   // ~28 requests a minute: inside Groq's free-tier limit

// USD per 1M tokens (input, output), from groq.com/pricing; check them there before you report the cost.
// Override with LLM_PRICE_IN_PER_M / LLM_PRICE_OUT_PER_M for any other model.
const PRICES = { "llama-3.3-70b-versatile": [0.59, 0.79], "llama-3.1-8b-instant": [0.05, 0.08] };

// ---- CSV (quoted fields allowed) ----
function parseCSV(text) {
  const rows = []; let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) { if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; } else if (ch === '"') quoted = false; else field += ch; }
    else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(field); if (row.some(f => f !== "")) rows.push(row); row = []; field = ""; }
    else field += ch;
  }
  row.push(field); if (row.some(f => f !== "")) rows.push(row);
  const [header, ...body] = rows; const h = header.map(x => x.trim().toLowerCase());
  return body.map(r => Object.fromEntries(h.map((k, i) => [k, (r[i] ?? "").trim()])));
}
const csvCell = (v) => /[",\n]/.test(String(v ?? "")) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? "");

// ---- metrics ----
const r3 = (x) => Math.round(x * 1000) / 1000;
function score(expected, predicted) {
  const labels = [...CATEGORIES], cols = [...CATEGORIES, "invalid"];
  const matrix = Object.fromEntries(labels.map(a => [a, Object.fromEntries(cols.map(b => [b, 0]))]));
  expected.forEach((e, i) => matrix[e][predicted[i] ?? "invalid"]++);
  const perCategory = {};
  for (const c of labels) {
    const tp = matrix[c][c], fn = cols.reduce((s, b) => s + matrix[c][b], 0) - tp, fp = labels.reduce((s, a) => s + matrix[a][c], 0) - tp;
    const precision = tp + fp ? tp / (tp + fp) : 0, recall = tp + fn ? tp / (tp + fn) : 0;
    perCategory[c] = { precision: r3(precision), recall: r3(recall), f1: r3(precision + recall ? 2 * precision * recall / (precision + recall) : 0), support: tp + fn };
  }
  const present = labels.filter(c => perCategory[c].support > 0), n = expected.length;
  const correct = expected.filter((e, i) => e === predicted[i]).length;
  const avg = (k) => r3(present.reduce((s, c) => s + perCategory[c][k], 0) / present.length);
  return {
    accuracy: r3(correct / n), correct, total: n,
    macro: { precision: avg("precision"), recall: avg("recall"), f1: avg("f1") },
    weightedF1: r3(present.reduce((s, c) => s + perCategory[c].f1 * perCategory[c].support, 0) / n),
    invalid: predicted.filter(p => p == null).length,
    perCategory, confusionMatrix: { rows: "expected", columns: "predicted", labels: cols, matrix },
  };
}
const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor(p / 100 * sorted.length))];

async function main() {
  if (!fs.existsSync(TEST_SET)) throw new Error(`test set not found: ${TEST_SET}`);
  const rows = parseCSV(fs.readFileSync(TEST_SET, "utf8"));
  const bad = rows.filter(r => !r.description || !CATEGORIES.includes(r.category));
  if (bad.length) throw new Error(`${bad.length} test rows have no description or a category outside: ${CATEGORIES.join(", ")} (first: ${JSON.stringify(bad[0])})`);
  if (!rulesOnly && !configured()) throw new Error("set LLM_BASE_URL, LLM_API_KEY and LLM_MODEL, or run with --rules-only");
  console.log(`${rows.length} labelled transactions from ${path.relative(process.cwd(), TEST_SET)}; ${rulesOnly ? "rules only" : "model " + model()}\n`);

  const out = [];
  for (const [i, r] of rows.entries()) {
    const rules = categorizeByRules(r.description);
    let ai = null, raw = "", ms = null, usage = null, error = null;
    if (!rulesOnly) {
      try { ({ category: ai, raw, ms, usage } = await categorizeWithLLM(r.description, { timeoutMs: 15000, retryOn429: true })); }
      catch (err) { error = err.message; }
      if (i < rows.length - 1) await new Promise(res => setTimeout(res, DELAY_MS));
    }
    out.push({ ...r, rules, ai, raw, ms, usage, error });
    const mark = rulesOnly ? (rules === r.category ? "✓" : "✗") : (ai === r.category ? "✓" : "✗");
    console.log(`${String(i + 1).padStart(3)} ${mark} ${r.description.slice(0, 40).padEnd(40)} expected ${r.category.padEnd(13)} ${rulesOnly ? "rules " + rules : `ai ${ai ?? "invalid(" + (error ?? JSON.stringify(raw)) + ")"}  ${ms ?? "-"}ms`}`);
  }

  const expected = out.map(o => o.category);
  const methods = { rules: score(expected, out.map(o => o.rules)) };
  let latency = null, cost = null;
  if (!rulesOnly) {
    methods.ai = score(expected, out.map(o => o.ai));
    methods.ai_with_rules = score(expected, out.map(o => o.ai ?? o.rules));
    const times = out.map(o => o.ms).filter(x => x != null).sort((a, b) => a - b);
    latency = times.length ? { requests: times.length, meanMs: Math.round(times.reduce((s, x) => s + x, 0) / times.length),
      p50Ms: pct(times, 50), p95Ms: pct(times, 95), maxMs: times.at(-1), note: "time for one model request, measured from this computer" } : null;
    const used = out.filter(o => o.usage);
    const tin = used.reduce((s, o) => s + (o.usage.prompt_tokens || 0), 0), tout = used.reduce((s, o) => s + (o.usage.completion_tokens || 0), 0);
    const [pin, pout] = process.env.LLM_PRICE_IN_PER_M ? [Number(process.env.LLM_PRICE_IN_PER_M), Number(process.env.LLM_PRICE_OUT_PER_M || 0)] : (PRICES[process.env.LLM_MODEL] ?? [null, null]);
    cost = used.length ? { requests: used.length, avgInputTokens: Math.round(tin / used.length), avgOutputTokens: Math.round(tout / used.length),
      priceUsdPer1M: pin == null ? null : { input: pin, output: pout },
      usdPer100Requests: pin == null ? null : Math.round((tin * pin + tout * pout) / 1e6 / used.length * 100 * 1e6) / 1e6,
      note: pin == null ? "no price known for this model: set LLM_PRICE_IN_PER_M and LLM_PRICE_OUT_PER_M" : "list price; Groq's free tier charges nothing within its limits" } : null;
  }

  const counts = Object.fromEntries(CATEGORIES.map(c => [c, expected.filter(e => e === c).length]));
  const main = rulesOnly ? "rules" : "ai";
  const results = {
    generatedAt: new Date().toISOString(),
    feature: "AI categorizer: bank-transaction description → one of 9 budget categories",
    model: rulesOnly ? null : { name: model(), provider: new URL(process.env.LLM_BASE_URL).host },
    testSet: { file: "evaluation/test_set.csv", size: rows.length, perCategory: counts },
    summary: Object.fromEntries(Object.entries(methods).map(([k, m]) => [k, { accuracy: m.accuracy, macroF1: m.macro.f1, weightedF1: m.weightedF1, invalid: m.invalid }])),
    methods, latency, cost,
    mistakes: out.filter(o => (rulesOnly ? o.rules : o.ai) !== o.category).slice(0, 15)
      .map(o => ({ description: o.description, expected: o.category, ai: rulesOnly ? undefined : (o.ai ?? "invalid"), aiReply: rulesOnly || o.ai ? undefined : (o.error ?? o.raw), rules: o.rules })),
  };
  fs.writeFileSync(OUT, JSON.stringify(results, null, 2) + "\n");
  const pred = ["description,expected,rules" + (rulesOnly ? "" : ",ai,ai_with_rules,ms,ai_reply")]
    .concat(out.map(o => [o.description, o.category, o.rules, ...(rulesOnly ? [] : [o.ai ?? "invalid", o.ai ?? o.rules, o.ms ?? "", o.error ?? o.raw])].map(csvCell).join(",")));
  fs.writeFileSync(path.join(DIR, "predictions.csv"), pred.join("\n") + "\n");

  console.log("\n            accuracy  macro-F1  invalid");
  for (const [k, s] of Object.entries(results.summary)) console.log(`${k.padEnd(14)}${String(s.accuracy).padStart(8)}${String(s.macroF1).padStart(10)}${String(s.invalid).padStart(9)}`);
  if (latency) console.log(`\nlatency: mean ${latency.meanMs} ms, p95 ${latency.p95Ms} ms`);
  if (cost) console.log(`cost: ${cost.usdPer100Requests == null ? "unknown price" : "$" + cost.usdPer100Requests} per 100 requests (${cost.avgInputTokens} in / ${cost.avgOutputTokens} out tokens each)`);
  console.log(`\nwrote ${path.relative(process.cwd(), OUT)} and evaluation/predictions.csv (${main} mistakes: ${methods[main].total - methods[main].correct})`);
}
main().catch(err => { console.error("evaluation failed:", err.message); process.exit(1); });
