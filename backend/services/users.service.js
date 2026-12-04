// services/users.service.js — business rules; knows nothing about HTTP or SQL (register/login live in auth.service.js)
const repo = require("../repositories").users;
const { httpError } = require("./errors");
module.exports = {
  get: async (id) => (await repo.findById(id)) ?? (() => { throw httpError(404, "user not found"); })(),
};
