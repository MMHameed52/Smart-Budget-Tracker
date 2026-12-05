// services/evaluation.service.js — the categorizer's evaluation results (Omar's results.json), returned unchanged
// File: EVALUATION_FILE, default evaluation/results.json at the project root. Read on every request, so a new file shows up without a restart.
const fs = require("fs/promises");
const path = require("path");
const { httpError } = require("./errors");
const file = () => process.env.EVALUATION_FILE || path.join(__dirname, "..", "..", "evaluation", "results.json");

module.exports = {
  results: async () => {
    let text;
    try { text = await fs.readFile(file(), "utf8"); }
    catch (err) { if (err.code === "ENOENT") throw httpError(404, "no evaluation results yet: add evaluation/results.json"); throw err; }
    try { JSON.parse(text); } catch { throw httpError(500, "results.json is not valid JSON"); }
    return text;
  },
};
