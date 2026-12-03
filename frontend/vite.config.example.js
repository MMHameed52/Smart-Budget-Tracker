// Fix #2 for CORS during development: let the Vite dev server forward /api to Express (server → server, no CORS rules)
// Copy into a real Vite project as vite.config.js; then the page can call fetch("/api/orders") — same origin.
import { defineConfig } from "vite";
export default defineConfig({
  server: { proxy: { "/api": "http://localhost:3000" } },
});
