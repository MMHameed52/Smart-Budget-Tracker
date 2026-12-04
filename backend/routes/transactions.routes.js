// routes/transactions.routes.js — the owner always comes from the token (req.user), never from the request body or query
const router = require("express").Router();
const svc = require("../services/transactions.service");
router.get("/", async (req, res) => res.json(await svc.list({ ...req.query, userId: req.user.id })));
router.post("/", async (req, res) => res.status(201).json(await svc.add({ ...req.body, userId: req.user.id })));
router.patch("/:id", async (req, res) => res.json(await svc.update(req.params.id, req.user.id, req.body)));
router.delete("/:id", async (req, res) => { await svc.remove(req.params.id, req.user.id); res.status(204).end(); });
module.exports = router;
