// services/csv.js — a small RFC 4180 parser: commas, "quoted, fields", "" inside quotes, CRLF or LF line ends
// Returns one array of strings per record; blank lines come back as [""] so record numbers match line numbers.
const { httpError } = require("./errors");
function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false, i = 0;
  text = text.replace(/^﻿/, "");                       // Excel puts a byte-order mark at the start
  while (i < text.length) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') { field += c; i++; }
      else if (text[i + 1] === '"') { field += '"'; i += 2; }  // "" is an escaped quote
      else { quoted = false; i++; }
    } else if (c === '"' && field === "") { quoted = true; i++; }
    else if (c === ",") { row.push(field); field = ""; i++; }
    else if (c === "\n" || c === "\r") {
      row.push(field); rows.push(row); row = []; field = "";
      i += c === "\r" && text[i + 1] === "\n" ? 2 : 1;
    } else { field += c; i++; }
  }
  if (quoted) throw httpError(400, "CSV has a quote that is never closed");
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows;
}
module.exports = { parseCsv };
