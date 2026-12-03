// 02-layers/server.js — routes → services → repositories → database
// Run: node server.js        or, with no database at all:  REPO=memory node server.js
const express = require("express");
const morgan = require("morgan");
const app = express();
app.use(morgan("dev"));
app.use(express.json());
app.use("/api/students", require("./routes/students.routes"));
app.use((err, req, res, next) => {                       // Express 5 catches async throws
  res.status(err.status ?? 500).json({ error: err.status ? err.message : "server error" });
  if (!err.status) console.error(err);
});
app.listen(3000, () => console.log(`students API on http://localhost:3000  (repo: ${process.env.REPO === "memory" ? "in-memory" : "PostgreSQL via PGlite"})`));
