// backend/server.js — starts the API once the database is ready. Run: npm run api        or, with no database at all:  npm run api:memory
const { app, WEB_ORIGIN } = require("./app");
const PORT = process.env.PORT || 3000;
const store = process.env.REPO === "memory" ? { ready: Promise.resolve(), kind: "in-memory" } : require("./db/client");
store.ready
  .then(() => app.listen(PORT, () => console.log(`Smart Budget Tracker API on http://localhost:${PORT}  (data: ${store.kind}, CORS: ${WEB_ORIGIN})`)))
  .catch((err) => { console.error("database setup failed:", err.message); process.exit(1); });
