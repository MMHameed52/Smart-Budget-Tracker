// routes/users.routes.js — HTTP only: parse the request, call the service, send the response
// Accounts are created with POST /api/auth/register. You can only see yourself: any other id is a 404.
const router = require("express").Router();
const users = require("../services/users.service");
const budgets = require("../services/budgets.service");
const { httpError } = require("../services/errors");
router.param("id", (req, res, next, id) => next(Number(id) === req.user.id ? undefined : httpError(404, "user not found")));
router.get("/:id", async (req, res) => res.json(await users.get(req.user.id)));
router.get("/:id/spending", async (req, res) => res.json(await budgets.status(req.user.id, req.query.month)));
module.exports = router;
