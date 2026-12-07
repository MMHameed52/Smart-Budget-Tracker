// repositories/index.js — picks the data layer: PostgreSQL (default) or in-memory (REPO=memory)
module.exports = process.env.REPO === "memory" ? require("./memory") : {
  users: require("./users.repo.pg"),
  budgets: require("./budgets.repo.pg"),
  transactions: require("./transactions.repo.pg"),
  corrections: require("./corrections.repo.pg"),
  health: require("./health.repo.pg"),
};
