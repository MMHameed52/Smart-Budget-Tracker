// agent/categorizer-server.js — the AI categorizer as an HTTP service, in the contract the backend expects:
//   POST /api/categorize  {"description": "UBER *TRIP 4521"}  →  200 {"category": "transport"}
// Run: LLM_BASE_URL=… LLM_API_KEY=… LLM_MODEL=… node agent/categorizer-server.js
// Then start the API with CATEGORIZER_URL=http://localhost:4100/api/categorize npm run api
// Any error answer (400, 502, 503, or a timeout) makes the backend use its keyword rules, so saving never fails because of the AI.
const express = require("express");
const { categorizeWithLLM, configured, model } = require("./categorizer");
const app = express();
app.use(express.json({ limit: "10kb" }));

let served = 0, failed = 0, totalMs = 0;
app.get("/api/categorize/health", (req, res) =>
  res.json({ configured: configured(), model: model(), served, failed, avgMs: served ? Math.round(totalMs / served) : null }));

app.post("/api/categorize", async (req, res) => {
  const description = req.body?.description;
  if (typeof description !== "string" || !description.trim()) return res.status(400).json({ error: "description must be a non-empty string" });
  if (!configured()) return res.status(503).json({ error: "AI categorizer not configured: set LLM_BASE_URL, LLM_API_KEY and LLM_MODEL" });
  try {
    const r = await categorizeWithLLM(description, { timeoutMs: Number(process.env.CATEGORIZER_LLM_TIMEOUT_MS) || 2500 });
    served++; totalMs += r.ms;
    console.log(`${r.ms}ms  ${description.length}-character description → ${r.category ?? "unusable reply"}`);   // no transaction text in the logs
    if (!r.category) { failed++; return res.status(502).json({ error: "model reply was not a category", reply: r.raw }); }
    res.json({ category: r.category });
  } catch (err) {
    failed++;
    console.warn("categorizer error:", err.message);
    res.status(502).json({ error: "AI categorizer failed: " + (err.name === "TimeoutError" ? "timed out" : err.message) });
  }
});

const PORT = process.env.CATEGORIZER_PORT || 4100;           // the API owns :3000, the agent :4000
const HOST = process.env.CATEGORIZER_HOST || "127.0.0.1";    // only the API on the same machine may call it
app.listen(PORT, HOST, () => console.log(`AI categorizer on http://${HOST}:${PORT}/api/categorize — model: ${model()}${configured() ? "" : " (LLM not configured: every request answers 503)"}`));
