// routes/users.routes.js — HTTP only: parse the request, call the service, send the response
const router = require("express").Router();
const users = require("../services/users.service");
const budgets = require("../services/budgets.service");
router.get("/", async (req, res) => res.json(await users.list()));
router.post("/", async (req, res) => res.status(201).json(await users.register(req.body)));
router.get("/:id", async (req, res) => res.json(await users.get(req.params.id)));
router.get("/:id/spending", async (req, res) => res.json(await budgets.status(req.params.id, req.query.month)));
module.exports = router;
