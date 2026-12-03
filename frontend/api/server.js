// 01-frontend-integration/api/server.js — the backend on :3000. Start WITHOUT CORS first, then with CORS=on.
// Run: node api/server.js          (no CORS → the browser blocks the page on :5173)
//      CORS=on node api/server.js  (cors middleware → it works)
const express = require("express");
const cors = require("cors");
const app = express();

app.use((req, res, next) => { console.log(req.method.padEnd(7), req.url, req.headers.origin ? "  origin: " + req.headers.origin : ""); next(); });
if (process.env.CORS === "on") {
  app.use(cors({ origin: "http://localhost:5173", credentials: true }));   // the guest list: exactly one origin
  console.log("CORS: allowing http://localhost:5173");
} else console.log("CORS: OFF (watch the browser console)");
app.use(express.json());

const restaurants = [{ id: 1, name: "Keele Street Pizza", open: true }, { id: 2, name: "Bento Box YU", open: false }];
let nextId = 918;
app.get("/api/restaurants", (req, res) => res.json(restaurants));
app.post("/api/orders", (req, res) => {
  const { restaurantId, items } = req.body ?? {};
  if (!items?.length) return res.status(400).json({ error: "Cart is empty" });
  if (!restaurants.find(r => r.id === restaurantId)) return res.status(404).json({ error: "Unknown restaurant" });
  res.status(201).json({ orderId: nextId++, status: "confirmed", etaMinutes: 35 });
});
app.use((req, res) => res.status(404).json({ error: "Resource not found" }));
app.listen(3000, () => console.log("API on http://localhost:3000"));
