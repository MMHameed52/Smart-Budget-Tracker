// backend/app.js — the Express app (routes → services → repositories → database), without listening, so tests can start it
const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const requireAuth = require("./middleware/auth");
const WEB_ORIGIN = process.env.WEB_ORIGIN || "http://localhost:5173";    // the page is a different origin, so CORS is ON
const app = express();
if (process.env.NODE_ENV !== "test") app.use(morgan("dev"));
app.use(cors({ origin: WEB_ORIGIN }));
app.use(express.json());
app.use(require("./routes/health.routes"));                             // public: GET / and GET /api/health
app.use("/api/auth", require("./routes/auth.routes"));                  // public: register, login
app.use("/api/users", requireAuth, require("./routes/users.routes"));   // everything else needs a token
app.use("/api/transactions", requireAuth, require("./routes/transactions.routes"));
app.use("/api/budgets", requireAuth, require("./routes/budgets.routes"));
app.use("/api/dashboard", requireAuth, require("./routes/dashboard.routes"));
app.use("/api/categories", requireAuth, require("./routes/categories.routes"));
app.use("/api/evaluation", requireAuth, require("./routes/evaluation.routes"));
app.use("/api/agent", requireAuth, require("./routes/agent.routes"));
app.use((req, res) => res.status(404).json({ error: "Resource not found" }));
app.use((err, req, res, next) => {                       // Express 5 catches async throws
  res.status(err.status ?? 500).json({ error: err.status ? err.message : "server error" });
  if (!err.status) console.error(err);
});
module.exports = { app, WEB_ORIGIN };
