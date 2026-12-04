// backend/server.js — starts the API. Run: npm run api        or, with no database at all:  npm run api:memory
const { app, WEB_ORIGIN } = require("./app");
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Smart Budget Tracker API on http://localhost:${PORT}  (repo: ${process.env.REPO === "memory" ? "in-memory" : "PostgreSQL via PGlite"}, CORS: ${WEB_ORIGIN})`));
