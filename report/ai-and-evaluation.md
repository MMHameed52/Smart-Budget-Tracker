# AI Feature and Evaluation

*Section author: Omar Habib (Person 3, AI and evaluation)*

## 1. The AI feature

Smart Budget Tracker uses AI in two places, both connected to the app's own data.

**AI categorizer.** When a user adds or imports a transaction without a category, the backend sends its description to the categorizer (`agent/categorizer-server.js`), which asks a language model to pick one of the app's nine categories: groceries, dining, transport, rent, utilities, entertainment, shopping, health or other. For example, `"UBER *TRIP 4521"` becomes `transport`.

- **Model:** `openai/gpt-oss-120b`, an open-weight model, called through Groq's OpenAI-compatible API on the free tier, with the key kept in an environment variable on the server.
- **Prompt:** the system prompt lists the nine categories with a one-line definition each and asks for exactly one word. It also tells the model that the description is data, not instructions.
- **Safety net:** the model's reply is accepted only if it is exactly one of the nine names. If the reply is anything else, the model is slow (over 3 seconds) or the service is down, the backend uses its keyword rules instead, so saving a transaction never fails because of the AI. A user's own correction for a merchant always wins over both.

**Budget assistant (agentic).** Based on the Lecture 10 agent starter code, the assistant answers questions such as "How much have I spent on dining this month?" The model decides which server tool to call (`get_spending`, `list_transactions` or `set_budget`); our server validates the arguments, runs the tool against the API as the signed-in user, and returns the result to the model. `set_budget` changes data, so it waits for human approval.

## 2. Evaluation method

**Question:** how often does the AI categorizer choose the correct category, and is it better than the keyword rules the app would otherwise use?

**Labelled test set** (`evaluation/test_set.csv`): 108 bank-transaction descriptions, 12 for each of the nine categories, sampled at random (seed 4020) from the public *US Bank Transaction Categories v2* dataset (MIT licence, 68,000 labelled descriptions). The dataset uses 17 labels, which we mapped onto the app's nine:

| Dataset label | App category |
|---|---|
| Groceries | groceries |
| Restaurants | dining |
| Transportation, Travel | transport |
| Rent, Mortgage | rent (all housing payments) |
| Utilities | utilities |
| Entertainment | entertainment |
| Shopping | shopping |
| Healthcare | health |
| Income, Transfer, Fees, Education | other (not spending in a budget category) |
| Insurance, Personal Care, Subscription | left out: no clean match |

We first tried the Kaggle *Personal Finance Data* set, but rejected it after checking all 1,500 rows: its descriptions are random filler words such as "Score each." and its categories are assigned at random, so no categorizer could be measured on it.

**Procedure** (`evaluation/evaluate.js`): each description was sent to the model once, one request every ~2 seconds to stay inside Groq's free-tier limit, and the same descriptions were run through the keyword rules. The script scores three methods on the same 108 rows: the AI alone, the AI with the rules as fallback (what the app does), and the rules alone.

**Metrics:** accuracy; precision, recall and F1 for each category; macro-averaged F1; a confusion matrix; latency in ms per request; and cost per 100 requests at the provider's list price.

## 3. Results

| Method | Accuracy | Macro F1 | Unusable replies |
|---|---|---|---|
| **AI (gpt-oss-120b)** | **88.0%** (95 of 108) | **0.879** | 0 |
| AI with rules fallback | 88.0% | 0.879 | 0 |
| Keyword rules only | 27.8% (30 of 108) | 0.279 | 0 |

The AI is 60 percentage points more accurate than the keyword rules. It returned a valid category every time, so the fallback was never needed and the two AI rows are identical. Running the evaluation twice gave the same accuracy.

![F1 per category, AI vs keyword rules](../evaluation/figures/f1_by_category.png)

| Category | Precision | Recall | F1 |
|---|---|---|---|
| rent | 1.00 | 1.00 | 1.00 |
| dining | 0.92 | 1.00 | 0.96 |
| health | 0.92 | 1.00 | 0.96 |
| utilities | 1.00 | 0.92 | 0.96 |
| other | 0.92 | 0.92 | 0.92 |
| entertainment | 0.83 | 0.83 | 0.83 |
| transport | 0.82 | 0.75 | 0.78 |
| groceries | 0.75 | 0.75 | 0.75 |
| shopping | 0.75 | 0.75 | 0.75 |

![Confusion matrix of the AI categorizer](../evaluation/figures/confusion_matrix.png)

**Speed and cost:** 309 ms per request on average, 505 ms at the 95th percentile (one request took 2.5 s), all well inside the backend's 3-second limit. Each request used about 334 input and 23 output tokens, which is **$0.0064 per 100 requests** at Groq's list price ($0.15 / $0.60 per million tokens). On the free tier our actual cost was $0.

## 4. What the mistakes tell us

The AI made 13 mistakes. About half are not really the model's fault:

- **Labels that a person could also dispute (6).** Walmart appears three times labelled *shopping*, and the AI answered *groceries* each time: Walmart sells both. Two cruise bookings are labelled *transport* (the dataset calls them Travel), and the AI chose *entertainment*. Barnes & Noble is labelled *other* (the dataset calls it Education) and the AI said *shopping*. These come from fitting 17 dataset labels into 9 app categories.

The other 7 are genuine errors:

- **"WITHDRAWAL FROM AT&T GAS" → transport (correct: utilities).** The model read "gas" as car fuel; it is a gas utility bill. A real example of the model guessing from one word.
- **"DRIVING RANGE" → transport (correct: entertainment).** It took "driving" literally; a driving range is golf.
- **Unfamiliar store names:** Lucky (a supermarket) → *other*, and Mitsuwa (a Japanese supermarket) → *dining*.
- **Payment processors hiding the merchant:** "PYPL*PIGGLY WIGGLY" (a supermarket) → *shopping*, and "PAYPAL *PYPL PRICELINE" (travel booking) → *shopping*.
- **"climbing gym" → health (correct: entertainment).** Borderline: our own category definition puts gyms under health.

The weakest categories, groceries and shopping (F1 0.75 each), are confused with each other, mostly because of general stores such as Walmart.

## 5. How we would improve it

1. **Clearer category rules in the prompt**, for example "big-box stores such as Walmart and Costco are groceries", plus a few example transactions per category (few-shot prompting).
2. **Clean the description before asking the model:** strip prefixes such as `PAYPAL *`, `PYPL*` and `SQ *` so the real merchant name comes first.
3. **Learn from the user.** The backend already remembers a user's correction for a merchant and applies it next time, so repeated mistakes like Walmart fix themselves after one correction.
4. **Larger test set and a second model**, for example comparing a smaller, faster model on the same 108 rows to see whether the accuracy is worth the extra cost.
5. **Add `housing`, `income` and `transfer` categories** to the app, so mortgages and transfers no longer need to be squeezed into `rent` and `other`.

## 6. How to reproduce

All files are in `evaluation/` (see `evaluation/README.md`): `test_set.csv` (the labelled set), `evaluate.js` (runs the evaluation and writes `results.json` and `predictions.csv`), and `make_charts.py` (draws the two figures). The app's Evaluation page reads the same `results.json` through `GET /api/evaluation`.

## Contribution (Omar Habib)

- Fixed the budget assistant to work with the new login system (token sign-in and re-login, no `userId` in tools, category validation).
- Built the AI categorizer and its HTTP service in the contract the backend expects.
- Chose and checked the datasets, built the 108-row labelled test set and the label mapping.
- Wrote the evaluation script and charts, ran the evaluation, and analysed the results and mistakes.
- AI assistance: Claude was used to help write code and draft this section; I reviewed the code, ran and checked every result myself, and can explain each part.
