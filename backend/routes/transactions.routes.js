// routes/transactions.routes.js
const router = require("express").Router();
const svc = require("../services/transactions.service");
router.get("/", async (req, res) => res.json(await svc.list(req.query)));
router.post("/", async (req, res) => res.status(201).json(await svc.add(req.body)));
module.exports = router;
