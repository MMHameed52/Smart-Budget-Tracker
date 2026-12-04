// services/auth.service.js — register, login, password hashing (scrypt) and signed tokens (JWT, HS256). No extra dependency.
const crypto = require("crypto");
const { promisify } = require("util");
const repo = require("../repositories").users;
const { httpError } = require("./errors");
const scrypt = promisify(crypto.scrypt);

const TOKEN_TTL_SECONDS = 7 * 24 * 3600;
const SECRET = process.env.AUTH_SECRET || (() => {
  if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET must be set in production");
  console.warn("AUTH_SECRET not set: using a random secret, so tokens stop working when the server restarts");
  return crypto.randomBytes(32).toString("hex");
})();

// ---- passwords: stored as "scrypt$<salt>$<hash>", never in plain text ----
async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  return `scrypt$${salt.toString("base64")}$${(await scrypt(password, salt, 64)).toString("base64")}`;
}
async function verifyPassword(password, stored) {
  const [scheme, salt, hash] = String(stored).split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const actual = await scrypt(password, Buffer.from(salt, "base64"), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}
// checked when nobody has that email, so a wrong email takes as long as a wrong password
const DUMMY_HASH = "scrypt$AAAAAAAAAAAAAAAAAAAAAA==$" + Buffer.alloc(64).toString("base64");

// ---- tokens: header.payload.signature, signed with AUTH_SECRET ----
const b64url = (x) => Buffer.from(typeof x === "string" ? x : JSON.stringify(x)).toString("base64url");
const sign = (data) => crypto.createHmac("sha256", SECRET).update(data).digest("base64url");
const HEADER = b64url({ alg: "HS256", typ: "JWT" });

function issueToken(userId) {
  const now = Math.floor(Date.now() / 1000);
  const body = `${HEADER}.${b64url({ sub: userId, iat: now, exp: now + TOKEN_TTL_SECONDS })}`;
  return `${body}.${sign(body)}`;
}
// returns the user id, or null if the token is malformed, forged or expired
function verifyToken(token) {
  const [header, payload, signature] = String(token).split(".");
  if (header !== HEADER || !payload || !signature) return null;
  const expected = Buffer.from(sign(`${header}.${payload}`)), actual = Buffer.from(signature);
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  try {
    const { sub, exp } = JSON.parse(Buffer.from(payload, "base64url").toString());
    return Number.isInteger(sub) && exp > Date.now() / 1000 ? sub : null;
  } catch { return null; }
}

const publicUser = ({ id, name, email }) => ({ id, name, email });

module.exports = {
  verifyToken,
  register: async (data = {}) => {
    const name = typeof data.name === "string" ? data.name.trim() : "";
    const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
    if (!name || !/^[^\s@]+@[^\s@]+$/.test(email)) throw httpError(400, "name and a valid email are required");
    if (typeof data.password !== "string" || data.password.length < 8) throw httpError(400, "password must be at least 8 characters");
    try {
      const user = await repo.create({ name, email, passwordHash: await hashPassword(data.password) });
      return { token: issueToken(user.id), user: publicUser(user) };
    } catch (err) { if (err.code === "23505") throw httpError(409, "email already registered"); throw err; }
  },
  login: async (data = {}) => {
    const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
    const password = typeof data.password === "string" ? data.password : "";
    const user = email ? await repo.findByEmail(email) : null;
    const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) throw httpError(401, "invalid email or password");          // same message either way
    return { token: issueToken(user.id), user: publicUser(user) };
  },
};
