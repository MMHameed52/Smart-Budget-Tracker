# Evaluation of the AI categorizer

Measures how well the AI categorizer (`agent/categorizer.js`) assigns one of the app's 9 categories to a bank-transaction description, against the backend's keyword rules as a baseline.

## Test set: `test_set.csv`
- **108 labelled transactions**, 12 per category: groceries, dining, transport, rent, utilities, entertainment, shopping, health, other.
- **Source:** [US Bank Transaction Categories v2](https://huggingface.co/datasets/DoDataThings/us-bank-transaction-categories-v2) (MIT licence, 68,000 synthetic US bank descriptions with 17 labels). Rows were sampled at random (seed 4020), with duplicates removed.
- **Label mapping** (`source_category` keeps the original label):

| Dataset label | App category |
|---|---|
| Groceries | groceries |
| Restaurants | dining |
| Transportation, Travel | transport |
| Rent, Mortgage | rent |
| Utilities | utilities |
| Entertainment | entertainment |
| Shopping | shopping |
| Healthcare | health |
| Income, Transfer, Fees, Education | other |
| Insurance, Personal Care, Subscription | left out: no clean match in the app's categories |

- The Kaggle "Personal Finance Data" set was checked first and rejected: its descriptions are random filler words ("Score each.") with random categories, so no categorizer can learn from them.

## Run it
Needs Node 22+ and `npm install`. The key stays in your terminal session, never in a file in the repo.

**macOS / Linux / Git Bash**
```bash
export LLM_BASE_URL=https://api.groq.com/openai/v1 LLM_API_KEY=gsk_... LLM_MODEL=openai/gpt-oss-120b
node evaluation/evaluate.js
```
**Windows PowerShell**
```powershell
$env:LLM_BASE_URL="https://api.groq.com/openai/v1"; $env:LLM_API_KEY="gsk_..."; $env:LLM_MODEL="openai/gpt-oss-120b"
node evaluation/evaluate.js
```
It sends one request about every 2 seconds (Groq's free-tier limit), so 108 rows take about 4 minutes. `node evaluation/evaluate.js --rules-only` runs the baseline alone, with no key.

## Output
- `results.json`: served unchanged by `GET /api/evaluation` for the app's Evaluation page.
  - `summary`: accuracy, macro-F1, weighted-F1 and unusable replies for each method
  - `methods.<name>.perCategory`: precision, recall, F1 and support per category
  - `methods.<name>.confusionMatrix`: rows = expected, columns = predicted (plus `invalid` for unusable model replies)
  - `latency`: mean, p50, p95 and max ms per model request
  - `cost`: average tokens and USD per 100 requests at the model's list price (Groq's free tier charges nothing)
  - `mistakes`: up to 15 rows the AI got wrong, for the report's "wrong answer" example
- `predictions.csv`: every row with each method's answer.

Methods: `ai` (the model alone; an unusable reply counts as wrong), `ai_with_rules` (what the app does: the model, or the rules when the model fails), `rules` (keyword rules only).

## Use it in the app
```bash
node agent/categorizer-server.js                                       # same 3 LLM_ variables set; listens on 127.0.0.1:4100 only
CATEGORIZER_URL=http://127.0.0.1:4100/api/categorize npm run api       # new transactions without a category now say categorizedBy "ai"
```
