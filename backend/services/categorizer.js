// services/categorizer.js — automatic categorization: the AI categorizer when it is configured and answers in time,
// keyword rules otherwise. Saving a transaction never waits on, or fails because of, the AI.
const RULES = {
  groceries: ["grocery", "loblaws", "no frills", "metro", "walmart", "costco", "sobeys", "farm boy", "supermarket"],
  dining: ["restaurant", "starbucks", "tim hortons", "mcdonald", "pizza", "cafe", "coffee", "sushi", "burger", "uber eats", "doordash"],
  transport: ["uber", "lyft", "ttc", "presto", "gas", "petro", "shell", "parking", "go transit", "taxi"],
  rent: ["rent", "landlord", "lease"],
  utilities: ["hydro", "electric", "internet", "rogers", "bell", "telus", "water bill", "phone bill"],
  entertainment: ["netflix", "spotify", "cinema", "movie", "steam", "concert", "disney"],
  shopping: ["amazon", "ikea", "zara", "best buy", "h&m", "shoppers"],
  health: ["pharmacy", "dentist", "clinic", "doctor", "gym"],
};
const CATEGORIES = [...Object.keys(RULES), "other"];       // must match the categories table in sql/schema.sql
const isCategory = (c) => CATEGORIES.includes(c);

function categorizeByRules(description) {
  const d = String(description).toLowerCase();
  // first match wins, so "uber eats" lands in dining (listed before transport)
  for (const [category, words] of Object.entries(RULES)) if (words.some(w => d.includes(w))) return category;
  return "other";
}

// the key merchant corrections are stored under: lowercase letters only, so "UBER *TRIP 4521" and "Uber trip" match
const merchantOf = (description) => String(description).toLowerCase().replace(/[^\p{L}&]+/gu, " ").trim();

// The AI categorizer (Omar's): POST CATEGORIZER_URL {description} → {category}. Not set → rules only.
// Returns { category } on a usable answer, { category: null, failed } otherwise (failed = no answer at all).
async function categorizeByAI(description) {
  const url = process.env.CATEGORIZER_URL;
  if (!url) return { category: null, failed: true };
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ description }),
                                   signal: AbortSignal.timeout(Number(process.env.CATEGORIZER_TIMEOUT_MS) || 3000) });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const category = String((await res.json())?.category ?? "").trim().toLowerCase();
    return isCategory(category) ? { category } : { category: null, failed: false };   // unknown category: use the rules this time
  } catch (err) {
    if (process.env.NODE_ENV !== "test") console.warn(`AI categorizer failed (${err.message}); using keyword rules`);
    return { category: null, failed: true };
  }
}

// one description → { category, by: "ai" | "rules" }
async function categorize(description) {
  const ai = await categorizeByAI(description);
  return ai.category ? { category: ai.category, by: "ai" } : { category: categorizeByRules(description), by: "rules" };
}

// many descriptions (CSV import) → Map(description → { category, by }). Each distinct description is asked once,
// 5 at a time; after the AI fails once, or after 20 s in total, the rest use the rules so an import cannot hang.
async function categorizeMany(descriptions) {
  const todo = [...new Set(descriptions)], out = new Map(), deadline = Date.now() + 20000;
  let useAI = !!process.env.CATEGORIZER_URL, next = 0;
  async function worker() {
    while (next < todo.length) {
      const d = todo[next++];
      const ai = useAI && Date.now() < deadline ? await categorizeByAI(d) : { category: null, failed: false };
      if (ai.failed) useAI = false;
      out.set(d, ai.category ? { category: ai.category, by: "ai" } : { category: categorizeByRules(d), by: "rules" });
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker));
  return out;
}

module.exports = { categorize, categorizeMany, categorizeByRules, merchantOf, isCategory, CATEGORIES };
