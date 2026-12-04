// routes/transactions.routes.js
const router = require("express").Router();
const svc = require("../services/transactions.service");
router.get("/", async (req, res) => res.json(await svc.list(req.query)));
router.post("/", async (req, res) => res.status(201).json(await svc.add(req.body)));
// until login exists the owner comes from userId; once auth is in, it will come from the token
router.patch("/:id", async (req, res) => res.json(await svc.update(req.params.id, req.body?.userId, req.body)));
router.delete("/:id", async (req, res) => { await svc.remove(req.params.id, req.query.userId); res.status(204).end(); });
module.exports = router;
