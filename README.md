# Smart Budget Tracker

A web app that **tracks expenses, categorizes them automatically and warns users before they go over budget.**

## What it does
- **Track expenses** – record transactions and review them by date, category or amount.
- **Auto-categorize** – new transactions are assigned a category (groceries, rent, transport, …) without manual work.
- **Budget warnings** – set a budget per category; get alerted *before* you exceed it, not after.
- **Budget assistant** – an AI agent that answers questions such as "How much did I spend on food this month?" using budget tools (`get_spending`, `list_transactions`, `set_budget`).

## Architecture
| Folder | Role |
|--------|------|
| `backend/` | Express API in layers: `routes → services → repositories → db`. Only repositories touch the database; `REPO=memory` swaps PostgreSQL for an in-memory store. CORS is on for the web page. |
| `backend/services/` | Business rules: validation, automatic categorization (`categorizer.js`) and the budget warning (at 80% of a budget, and again when over). |
| `backend/sql/` | PostgreSQL schema for `users`, `budgets` and `transactions`, sample queries and a runnable demo. |
| `frontend/web/` | Browser UI: add expenses, set budgets, see spending vs. budget. Every call goes through one `request()` helper. |
| `agent/` | LLM agent loop (`agent.js`) with budget tools in `tools.js` (`get_spending`, `list_transactions`, `set_budget`) and a model adapter in `model.js`. `set_budget` changes data, so it needs human approval. |

### API
Every route except register and login needs `Authorization: Bearer <token>`; without a valid token the answer is `401`. The user always comes from the token, so a `userId` sent by the client is ignored, and other users' data is a `404`.

| Method & path | What it does |
|---------------|--------------|
| `POST /api/auth/register` | Create an account `{name, email, password}` (password 8+ characters): `201 {token, user}`, `409` if the email is taken |
| `POST /api/auth/login` | `{email, password}`: `200 {token, user}`, or `401` for a wrong email or password. Tokens last 7 days |
| `GET /api/auth/me` | The logged-in user `{id, name, email}` |
| `GET /api/users/:id/spending?month=YYYY-MM` | Your spent vs. limit per category, with status `ok`, `warning`, `over` or `no_budget` (`:id` must be your own) |
| `GET /api/transactions?category=&month=&from=&to=&limit=` | List transactions, newest first; `from`/`to` are inclusive `YYYY-MM-DD` dates |
| `POST /api/transactions` | Add a transaction `{description, amount, category?, date?}`; category is auto-assigned if omitted; the response includes a `warning` when the budget is near or exceeded |
| `PATCH /api/transactions/:id` | Change `description`, `amount`, `category` or `date`; returns the transaction and a fresh `warning`. 404 if it is not yours |
| `DELETE /api/transactions/:id` | Delete a transaction: 204, or 404 if it does not exist or is not yours |
| `GET /api/budgets`, `PUT /api/budgets` | List your budgets; create or update `{category, limit}` |

## Getting started
Requires **Node.js 22+**.

```bash
npm install
npm run api           # API on :3000 (PostgreSQL via PGlite, no install needed)
npm run web           # web app on http://localhost:5173 (needs the API running)
npm run agent         # budget assistant on http://localhost:4000 (needs the API running)
npm run agent:cli -- "Set my transport budget to 200" --approve
npm run api:memory    # the same API with an in-memory store instead of a database
npm run sql:demo      # run schema.sql and a few queries on their own
npm test              # API tests (REPO=memory npm test for the in-memory store)
```
Demo accounts: `maria@example.com` and `omar@example.com`, both with the password `password123`.

Environment variables: `AUTH_SECRET` (signs login tokens; required when `NODE_ENV=production`, otherwise a random one is made at startup), `PORT` (API, default 3000), `WEB_ORIGIN` (allowed CORS origin, default `http://localhost:5173`), `BUDGET_API_URL` (where the agent finds the API, default `http://localhost:3000`).

### Use a real model for the agent (free options)
Without these variables the agent uses a scripted stand-in, so it runs with no key.
```bash
# Groq
LLM_BASE_URL=https://api.groq.com/openai/v1 LLM_API_KEY=gsk_... LLM_MODEL=llama-3.3-70b-versatile npm run agent
# OpenRouter
LLM_BASE_URL=https://openrouter.ai/api/v1 LLM_API_KEY=sk-or-... LLM_MODEL=meta-llama/llama-3.3-70b-instruct:free npm run agent
# Ollama (local)
LLM_BASE_URL=http://localhost:11434/v1 LLM_API_KEY=ollama LLM_MODEL=llama3.1 npm run agent
```
Keep keys in a `.env` file (git-ignored); never commit them.

## Credits
Starter code adapted from ITEC Lectures 08 and 10 demo kits.
