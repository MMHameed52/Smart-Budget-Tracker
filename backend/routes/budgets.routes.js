// routes/budgets.routes.js — the owner always comes from the token (req.user)
const router = require("express").Router();
const svc = require("../services/budgets.service");
router.get("/", async (req, res) => res.json(await svc.list(req.user.id)));
router.put("/", async (req, res) => res.json(await svc.set({ ...req.body, userId: req.user.id })));      // create or update the budget for a category
module.exports = router;
