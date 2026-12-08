# Smart Budget Tracker

A web app that **tracks expenses, categorizes them automatically and warns you before you go over budget.**

**Live site:** https://d2voxszrinef9.cloudfront.net · demo login `maria@example.com` / `password123`

## What it does
- **Track expenses:** add them by hand or import a bank CSV; rows already saved are skipped.
- **Auto-categorize:** your past corrections first, then an AI model, then keyword rules, so saving never fails because of the AI.
- **Budget warnings:** a monthly budget per category warns at 80% and 100%, with a month-end forecast on the dashboard.
- **Budget assistant:** answers questions about your spending; it acts only as you and asks before it changes a budget.
- **Measured AI:** 88% accuracy against 28% for keyword rules on 108 labelled transactions (see `evaluation/`).

## Architecture
Browser → Amazon CloudFront (HTTPS) → EC2: Express API (serves the web page and `/api`) and the AI categorizer → Amazon RDS PostgreSQL. The categorizer and the assistant use the Groq model `openai/gpt-oss-120b`.

| Folder | Role |
|--------|------|
| `backend/` | Express API in layers: `routes → services → repositories → db`. Only repositories run SQL. |
| `frontend/web/` | The web app (plain HTML, CSS and JavaScript), served by the API. |
| `agent/` | The AI categorizer service and the budget assistant. |
| `evaluation/` | Labelled test set, evaluation script and results. |
| `report/` | Report sections. |

## API
Every route except health, register and login needs `Authorization: Bearer <token>`.

| Route | What it does |
|-------|--------------|
| `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` | Accounts and login tokens |
| `GET`, `POST /api/transactions`; `PATCH`, `DELETE /api/transactions/:id` | List, add, edit and delete expenses; a category is assigned if none is given |
| `POST /api/transactions/import` | Import a CSV (`date, description, amount, category?`) |
| `GET`, `PUT /api/budgets` | List budgets; set a category's monthly limit |
| `GET /api/dashboard/summary?month=YYYY-MM` | Totals, budget status and the month-end forecast |
| `GET /api/categories` | The 9 fixed categories |
| `GET /api/evaluation` | The AI evaluation results |
| `POST /api/agent` | Ask the budget assistant; its steps stream back as server-sent events |
| `GET /api/health` | API and database status |

## Run it locally
Requires **Node.js 22+**.

```bash
npm install
npm run api     # app and API on http://localhost:3000 (in-memory PostgreSQL, no setup)
npm test        # automated tests
```

Every setting, including a real PostgreSQL database and the AI model, is listed in `.env.example`. Without AI settings, expenses are categorized by keyword rules.

## Credits
Starter code adapted from ITEC Lectures 08 and 10 demo kits.
