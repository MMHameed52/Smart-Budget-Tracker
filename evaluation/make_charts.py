# evaluation/make_charts.py — draws the two evaluation figures from results.json for the report and slides.
# Run: python evaluation/make_charts.py   (needs: pip install matplotlib numpy)
import json, os
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt, numpy as np
from matplotlib.colors import LinearSegmentedColormap

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "figures"); os.makedirs(OUT, exist_ok=True)
r = json.load(open(os.path.join(HERE, "results.json"), encoding="utf-8"))
AI, RULES, TXT, TXT2, GRID = "#257de0", "#f47230", "#191919", "#666666", "#e5e5e5"
plt.rcParams.update({"font.size": 10, "axes.edgecolor": GRID, "axes.labelcolor": TXT2, "xtick.color": TXT2, "ytick.color": TXT})
s, n = r["summary"], r["testSet"]["size"]

# 1. F1 per category: AI vs keyword rules, sorted by the AI's score
ai, ru = r["methods"]["ai"]["perCategory"], r["methods"]["rules"]["perCategory"]
cats = sorted(ai, key=lambda c: ai[c]["f1"]); y = np.arange(len(cats)); h = 0.36
fig, ax = plt.subplots(figsize=(7.5, 5.2), dpi=200)
ax.barh(y + h / 2 + 0.02, [ai[c]["f1"] for c in cats], h, color=AI, label=f'AI ({r["model"]["name"]})')
ax.barh(y - h / 2 - 0.02, [ru[c]["f1"] for c in cats], h, color=RULES, label="Keyword rules (baseline)")
for i, c in enumerate(cats):
    ax.text(ai[c]["f1"] + 0.01, i + h / 2 + 0.02, f'{ai[c]["f1"]:.2f}', va="center", fontsize=8, color=TXT)
    if ru[c]["f1"] == 0: ax.text(0.01, i - h / 2 - 0.02, "0.00", va="center", fontsize=8, color=TXT2)   # a zero bar is invisible: say so
ax.set_yticks(y, cats); ax.set_xlim(0, 1.08); ax.set_xlabel("F1 score (0 to 1, higher is better)")
ax.xaxis.grid(True, color=GRID, lw=0.8); ax.set_axisbelow(True); ax.tick_params(left=False)
for side in ["top", "right", "left"]: ax.spines[side].set_visible(False)
fig.suptitle(f'AI categorizer: {s["ai"]["accuracy"]*100:.0f}% accuracy vs {s["rules"]["accuracy"]*100:.0f}% for keyword rules', x=0.02, ha="left", fontsize=12, fontweight="bold", color=TXT)
ax.set_title(f"F1 per category on {n} labelled bank transactions", loc="left", fontsize=9, color=TXT2, pad=28)
ax.legend(loc="lower left", bbox_to_anchor=(0, 1.0), ncol=2, frameon=False, fontsize=9, borderaxespad=0.3, handlelength=1.2)
fig.tight_layout(); fig.savefig(os.path.join(OUT, "f1_by_category.png"), facecolor="white")

# 2. Confusion matrix of the AI (rows = correct label, columns = AI's answer)
cm = r["methods"]["ai"]["confusionMatrix"]
labs = [l for l in cm["labels"] if l != "invalid" or any(cm["matrix"][a]["invalid"] for a in cm["matrix"])]
M = np.array([[cm["matrix"][a][b] for b in labs] for a in cm["matrix"]])
rows = list(cm["matrix"])
fig, ax = plt.subplots(figsize=(7.2, 6.2), dpi=200)
ax.imshow(M, cmap=LinearSegmentedColormap.from_list("blue", ["#ffffff", "#cfe2f8", "#257de0", "#0b3d78"]), vmin=0, vmax=max(M.max(), 1), aspect="auto")
for i in range(M.shape[0]):
    for j in range(M.shape[1]):
        if M[i, j]: ax.text(j, i, M[i, j], ha="center", va="center", fontsize=9, color="white" if M[i, j] >= M.max() / 2 else TXT, fontweight="bold" if rows[i] == labs[j] else "normal")
ax.set_xticks(range(len(labs)), labs, rotation=40, ha="right"); ax.set_yticks(range(len(rows)), rows)
ax.set_xlabel("Predicted by the AI"); ax.set_ylabel("Correct label")
ax.set_xticks(np.arange(-.5, len(labs)), minor=True); ax.set_yticks(np.arange(-.5, len(rows)), minor=True)
ax.grid(which="minor", color="white", lw=2); ax.tick_params(which="both", length=0)
for sp in ax.spines.values(): sp.set_visible(False)
correct = r["methods"]["ai"]["correct"]
fig.suptitle("AI categorizer confusion matrix", x=0.02, ha="left", fontsize=12, fontweight="bold", color=TXT)
ax.set_title(f"Diagonal = correct ({correct} of {n}); everything else is a mistake", loc="left", fontsize=9, color=TXT2, pad=8)
fig.tight_layout(); fig.savefig(os.path.join(OUT, "confusion_matrix.png"), facecolor="white")
print("wrote evaluation/figures/f1_by_category.png and evaluation/figures/confusion_matrix.png")
