// routes/budgets.routes.js
const router = require("express").Router();
const svc = require("../services/budgets.service");
router.get("/", async (req, res) => res.json(await svc.list(req.query.userId)));
router.put("/", async (req, res) => res.json(await svc.set(req.body)));      // create or update the budget for a category
module.exports = router;
