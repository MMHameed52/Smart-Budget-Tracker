// services/health.service.js — is the API up, and can it reach its database? (no login needed, no user data)
const repo = require("../repositories").health;
module.exports = {
  check: async () => {
    try { return { ok: true, body: { name: "Smart Budget Tracker API", status: "ok", database: await repo.ping() } }; }
    catch (err) {
      console.error("health check: database unreachable:", err.message);
      return { ok: false, body: { name: "Smart Budget Tracker API", status: "error", database: "unreachable" } };
    }
  },
};
