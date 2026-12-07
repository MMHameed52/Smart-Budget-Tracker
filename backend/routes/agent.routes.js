// routes/agent.routes.js — POST /api/agent {goal, approve?}: the assistant's steps stream back as server-sent events.
// The page reads the stream with fetch (EventSource cannot send the Authorization header), so the token never goes in a URL.
const router = require("express").Router();
const svc = require("../services/agent.service");
const { httpError } = require("../services/errors");

router.post("/", async (req, res) => {
  const goal = typeof req.body?.goal === "string" ? req.body.goal.trim() : "";
  if (!goal || goal.length > 500) throw httpError(400, "goal must be 1 to 500 characters");
  const approve = req.body?.approve === true;               // set_budget changes data: only with explicit approval
  svc.checkReady();
  const release = svc.claim(req.user.id);
  res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "X-Accel-Buffering": "no" });
  res.flushHeaders();
  const emit = (type, data) => { if (!res.writableEnded) res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`); };
  try {
    emit("meta", { brain: svc.mode(), approve });
    const result = await svc.run(req.user.id, goal, { approve, emit });
    emit("done", { audit: result.audit.length, pending: result.pendingApproval ?? null });
  } catch (err) {
    console.error("agent run failed:", err);
    // details stay in the server log; the free LLM tier allows about 8000 tokens a minute, so say when that is the cause
    emit("error", { message: /HTTP 429/.test(err.message)
      ? "the AI is busy (free-tier rate limit); try again in a minute"
      : "the assistant failed; try again" });
  } finally { release(); res.end(); }
});
module.exports = router;
