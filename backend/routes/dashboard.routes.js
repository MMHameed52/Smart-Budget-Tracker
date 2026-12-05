// routes/dashboard.routes.js — the user comes from the token (req.user)
const router = require("express").Router();
const svc = require("../services/dashboard.service");
router.get("/summary", async (req, res) => res.json(await svc.summary(req.user.id, req.query.month)));
module.exports = router;
