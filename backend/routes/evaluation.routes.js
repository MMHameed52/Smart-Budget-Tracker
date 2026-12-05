// routes/evaluation.routes.js — GET /api/evaluation sends results.json exactly as it is on disk
const router = require("express").Router();
const svc = require("../services/evaluation.service");
router.get("/", async (req, res) => res.type("json").send(await svc.results()));
module.exports = router;
