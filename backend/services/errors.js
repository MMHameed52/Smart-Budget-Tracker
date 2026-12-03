// services/errors.js — one helper so every business-rule failure carries an HTTP status
module.exports = { httpError: (status, message) => Object.assign(new Error(message), { status }) };
