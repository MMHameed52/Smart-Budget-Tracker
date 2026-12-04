// routes/auth.routes.js — register and login are public; /me needs a token
const router = require("express").Router();
const auth = require("../services/auth.service");
const users = require("../services/users.service");
const requireAuth = require("../middleware/auth");
router.post("/register", async (req, res) => res.status(201).json(await auth.register(req.body)));
router.post("/login", async (req, res) => res.json(await auth.login(req.body)));
router.get("/me", requireAuth, async (req, res) => res.json(await users.get(req.user.id)));
module.exports = router;
