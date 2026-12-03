// backend/server.js — routes → services → repositories → database
// Run: npm run api        or, with no database at all:  npm run api:memory
const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const app = express();
const PORT = process.env.PORT || 3000;
const WEB_ORIGIN = process.env.WEB_ORIGIN || "http://localhost:5173";    // the page is a different origin, so CORS is ON
app.use(morgan("dev"));
app.use(cors({ origin: WEB_ORIGIN }));
app.use(express.json());
app.use("/api/users", require("./routes/users.routes"));
app.use("/api/transactions", require("./routes/transactions.routes"));
app.use("/api/budgets", require("./routes/budgets.routes"));
app.use((req, res) => res.status(404).json({ error: "Resource not found" }));
app.use((err, req, res, next) => {                       // Express 5 catches async throws
  res.status(err.status ?? 500).json({ error: err.status ? err.message : "server error" });
  if (!err.status) console.error(err);
});
app.listen(PORT, () => console.log(`Smart Budget Tracker API on http://localhost:${PORT}  (repo: ${process.env.REPO === "memory" ? "in-memory" : "PostgreSQL via PGlite"}, CORS: ${WEB_ORIGIN})`));
