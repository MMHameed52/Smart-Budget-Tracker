// routes/health.routes.js — GET / and GET /api/health: 200 when the API and its database answer, 503 when the database does not
const router = require("express").Router();
const svc = require("../services/health.service");
router.get(["/", "/api/health"], async (req, res) => { const { ok, body } = await svc.check(); res.status(ok ? 200 : 503).json(body); });
module.exports = router;
