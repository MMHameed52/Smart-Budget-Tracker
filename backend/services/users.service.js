// services/users.service.js — business rules; knows nothing about HTTP or SQL
const repo = require("../repositories").users;
const { httpError } = require("./errors");
const service = {
  list: () => repo.findAll(),
  get: async (id) => (await repo.findById(id)) ?? (() => { throw httpError(404, "user not found"); })(),
  register: async (data = {}) => {
    if (!data.name || !data.email?.includes("@")) throw httpError(400, "name and a valid email are required");
    try { return await repo.create({ name: data.name.trim(), email: data.email.toLowerCase() }); }
    catch (err) { if (err.code === "23505") throw httpError(409, "email already registered"); throw err; }
  },
};
module.exports = service;
