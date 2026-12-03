// routes/students.routes.js — HTTP only: parse the request, call the service, send the response
const router = require("express").Router();
const svc = require("../services/students.service");
router.get("/", async (req, res) => res.json(await svc.list()));
router.get("/:id", async (req, res) => res.json(await svc.get(req.params.id)));
router.get("/:id/report", async (req, res) => res.json(await svc.report(req.params.id)));
router.post("/", async (req, res) => res.status(201).json(await svc.register(req.body)));
module.exports = router;   // notice: no SQL, no prisma, no db import anywhere in this file
