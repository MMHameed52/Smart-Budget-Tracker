// 01-frontend-integration/web/server.js — serves the page on :5173 (stands in for the Vite dev server)
// Run: node web/server.js → open http://localhost:5173
const express = require("express");
const path = require("path");
express().use(express.static(path.join(__dirname))).listen(5173, () => console.log("page on http://localhost:5173  (a different origin from :3000)"));
