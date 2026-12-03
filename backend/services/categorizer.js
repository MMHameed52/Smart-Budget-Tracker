// services/categorizer.js — automatic categorization: keyword rules on the description (swap for an ML/LLM call later)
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
const CATEGORIES = [...Object.keys(RULES), "other"];
function categorize(description) {
  const d = String(description).toLowerCase();
  // first match wins, so "uber eats" lands in dining (listed before transport)
  for (const [category, words] of Object.entries(RULES)) if (words.some(w => d.includes(w))) return category;
  return "other";
}
module.exports = { categorize, CATEGORIES };
