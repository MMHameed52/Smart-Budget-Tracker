// middleware/auth.js — every protected route: read "Authorization: Bearer <token>", set req.user, or answer 401
const { verifyToken } = require("../services/auth.service");
module.exports = function requireAuth(req, res, next) {
  const [scheme, token] = (req.get("authorization") ?? "").split(" ");
  const id = scheme === "Bearer" && token ? verifyToken(token) : null;
  if (!id) return res.status(401).json({ error: "login required" });
  req.user = { id };
  next();
};
