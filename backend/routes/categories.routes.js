// routes/categories.routes.js — the fixed category list, for dropdowns
const router = require("express").Router();
const { CATEGORIES } = require("../services/categorizer");
router.get("/", (req, res) => res.json(CATEGORIES));
module.exports = router;
