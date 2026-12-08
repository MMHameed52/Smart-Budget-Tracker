# Smart Budget Tracker

A web app that **tracks expenses, categorizes them automatically and warns users before they go over budget.**

**Live site:** https://d2voxszrinef9.cloudfront.net (AWS CloudFront in front of EC2 in us-east-2). The API serves the web page (`frontend/web`) and the API from the same address, so the page calls `/api/...` with no CORS setup; `/api/health` shows `{"status":"ok", "database": …}`, and every other `/api/...` route except login needs a token (see [API](#api)).

## What it does
- **Track expenses** – record transactions and review them by date, category or amount.
- **Auto-categorize** – new transactions are assigned a category (groceries, rent, transport, …) without manual work.
- **Budget warnings** – set a budget per category; get alerted *before* you exceed it, not after.
- **Budget assistant** – an AI agent that answers questions such as "How much did I spend on food this month?" using budget tools (`get_spending`, `list_transactions`, `set_budget`).

## Architecture
| Folder | Role |
|--------|------|
| `backend/` | Express API in layers: `routes → services → repositories → db`. Only repositories touch the database; `REPO=memory` swaps PostgreSQL for an in-memory store. CORS is on for the web page. |
| `backend/services/` | Business rules: validation, automatic categorization (`categorizer.js`: the user's past corrections first, then the AI categorizer, falling back to keyword rules) and the budget warning (at 80% of a budget, and again when over). |
| `backend/sql/` | `schema.sql` (creates missing tables, never drops), `seed.sql` (demo data, loaded only into an empty database), sample queries and a runnable demo. |
| `frontend/web/` | Browser UI: add expenses, set budgets, see spending vs. budget. Every call goes through one `request()` helper. |
| `agent/` | LLM agent loop (`agent.js`) with budget tools in `tools.js` (`get_spending`, `list_transactions`, `set_budget`) and a model adapter in `model.js`. `set_budget` changes data, so it needs human approval. |

### API
All routes except register and login need `Authorization: Bearer <token>` (401 without it).

| Method & path | What it does |
|---------------|--------------|
| `GET /` | The web page from `frontend/web` (its `server.js`, Person 2's dev server, is never served) |
| `GET /api/health` | No login: `{name, status, database}`; 200 when the API and its database answer, 503 when the database does not |
| `POST /api/auth/register` | `{name, email, password}` → `{token, user}` |
| `POST /api/auth/login` | `{email, password}` → `{token, user}` |
| `GET /api/auth/me` | The logged-in user |
| `GET /api/users/:id/spending?month=YYYY-MM` | Spent vs. limit per category, with status `ok`, `warning`, `over` or `no_budget` |
| `GET /api/dashboard/summary?month=YYYY-MM` | Month total, per-category `{spent, limit, percent, status, forecast, forecastOver}`, and the month-end forecast (spent ÷ days elapsed × days in month) |
| `GET /api/transactions?category=&month=&from=&to=&limit=` | List transactions, newest first; `from`/`to` are inclusive `YYYY-MM-DD` dates |
| `POST /api/transactions` | Add a transaction `{description, amount, category?, date?}`; category is auto-assigned if omitted; the response includes a `warning` when the budget is near or exceeded |
| `POST /api/transactions/import` | CSV body (`text/csv`, max 1 MB) with columns `date, description, amount, category?` → `{imported, skipped, errors, warnings}`; rows already saved are skipped |
| `PATCH /api/transactions/:id` | Change `description`, `amount`, `category` or `date`; returns the transaction and a fresh `warning`. 404 if it is not yours |
| `DELETE /api/transactions/:id` | Delete a transaction: 204, or 404 if it does not exist or is not yours |
| `GET /api/budgets`, `PUT /api/budgets` | List budgets; create or update `{category, limit}` |
| `GET /api/categories` | The fixed category list; other categories are a 400 |
| `GET /api/evaluation` | The categorizer's `evaluation/results.json`, unchanged; 404 until it exists |
| `POST /api/agent` | `{goal, approve?}` → the budget assistant's steps as server-sent events (read with `fetch`, token in the header); it acts as the logged-in user, `set_budget` runs only with `approve: true`; one run at a time, 30 per hour. On the live site it uses the same Groq model as the categorizer (`LLM_*` settings) |

## Getting started
Requires **Node.js 22+**.

```bash
npm install
npm run api           # API on :3000 (PGlite in memory, no install needed; set DATABASE_URL for a real PostgreSQL)
npm run web           # web app on http://localhost:5173 (needs the API running)
npm run agent         # budget assistant on http://localhost:4000 (needs the API running)
npm run agent:cli -- "Set my transport budget to 200" --approve
npm run api:memory    # the same API with an in-memory store instead of a database
npm run sql:demo      # run schema.sql and a few queries on their own
npm test              # API tests
```
Demo login: `maria@example.com` / `password123`.

Environment variables: `AUTH_SECRET` (signs login tokens; required in production), `DATABASE_URL` (PostgreSQL, e.g. RDS; data then survives restarts), `DATABASE_CA_FILE` (RDS certificate bundle for an encrypted connection), `CATEGORIZER_URL` (the AI categorizer, `POST {description}` → `{category}`; keyword rules when unset or failing), `CATEGORIZER_TIMEOUT_MS` (default 3000), `EVALUATION_FILE` (default `evaluation/results.json`), `PORT` (API, default 3000), `WEB_ORIGIN` (allowed CORS origin when the page runs elsewhere, such as Vite in development; default `http://localhost:5173`), `BUDGET_API_URL` (where the agent finds the API, default `http://localhost:3000`). All of them are listed in `.env.example`.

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

## Deploy on AWS
The live API runs on one EC2 instance with an RDS PostgreSQL database, both in `us-east-2` on the AWS Free plan (usage comes out of the plan's credits).

| Piece | Setup |
|-------|-------|
| CloudFront `E1SMXLATB0EKQB` | `https://d2voxszrinef9.cloudfront.net`: HTTPS (HTTP redirects), no caching, all methods, headers and query strings passed to the origin, managed security-headers policy; origin is the EC2 public DNS on port 3000 over HTTP |
| EC2 `smart-budget-tracker` | `t4g.small`, Ubuntu 24.04, Node 22, Elastic IP `3.131.105.42` (`eipalloc-0d02458c3ddc460fe`) so the address survives a stop/start; security group `smart-budget-tracker-web` allows SSH from the owner's IP and port 3000 from anywhere (CloudFront's origin, and the plain-HTTP address `http://3.131.105.42:3000`) |
| RDS `smart-budget-tracker` | PostgreSQL 18, `db.t4g.micro`, 20 GB, single-AZ, encrypted, not public; security group `smart-budget-tracker-db` allows 5432 only from the EC2 security group |
| API service | `systemd` unit `smart-budget-tracker` runs `node backend/server.js` as user `budget` from `/opt/smart-budget-tracker` |
| AI categorizer | `systemd` unit `smart-budget-categorizer` runs `node agent/categorizer-server.js` on port 4100 (not open to the internet), model `openai/gpt-oss-120b` on Groq; the API reaches it through `CATEGORIZER_URL` and falls back to keyword rules if it fails |
| Secrets | `/etc/smart-budget-tracker.env` (root only): `NODE_ENV=production`, `AUTH_SECRET`, `DATABASE_URL` (app user `budget_app`), `DATABASE_CA_FILE=/etc/ssl/certs/rds-global-bundle.pem`, `CATEGORIZER_URL`; `/etc/smart-budget-categorizer.env` (root only): `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`. The RDS admin password lives in Secrets Manager |

Update the live API after pushing to `main`:
```bash
ssh -i ~/.ssh/smart-budget-tracker.pem ubuntu@3.131.105.42
cd /opt/smart-budget-tracker && git pull && npm ci --omit=dev && sudo systemctl restart smart-budget-tracker smart-budget-categorizer
sudo journalctl -u smart-budget-tracker -f     # logs (or -u smart-budget-categorizer)
```
Tables are created on first start (`schema.sql` never drops anything); `seed.sql` adds the demo accounts only to an empty database.

### Teardown (after the presentation)
1. CloudFront: disable `E1SMXLATB0EKQB`, wait until it shows Deployed, then delete it.
2. Stop and disable `smart-budget-categorizer`, and delete the Groq API key at console.groq.com.
3. RDS: turn off deletion protection, then delete `smart-budget-tracker` with **no final snapshot** and automated backups deleted.
4. EC2: terminate `smart-budget-tracker` (its disk is deleted with it), then release the Elastic IP `3.131.105.42` (it is charged while it is not attached).
5. Delete the security groups `smart-budget-tracker-db` and `smart-budget-tracker-web`, the DB subnet group `smart-budget-tracker`, and the key pair `smart-budget-tracker`.
6. Delete the budget `smart-budget-tracker-credit-use` last.

## Credits
Starter code adapted from ITEC Lectures 08 and 10 demo kits.
