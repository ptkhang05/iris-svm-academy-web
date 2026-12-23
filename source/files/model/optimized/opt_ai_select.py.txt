"""Model selection for the optimized design, evaluated as the hardware computes it.

For each candidate model (features x C) and each word length W (Q4.(W-4), weights and inputs
rounded half up, biases on the product scale), the fixed-point classifier is scored on the
held-out part of 200 random stratified 120/30 splits (same splits for every candidate, so the
comparison is paired). A few non-linear models give an estimate of how much accuracy a linear
classifier leaves on the table (the "ceiling" of this data set).

The chosen model is retrained on the project split (split_indices.json, the same 120/30 used by
the standard design) and written to results/model/optimized/opt_model.json for model/optimized/gen_opt_data.py.

Run with the week2 environment from the project root:
  reference\\week2\\.venv\\Scripts\\python.exe -I model\\optimized\\opt_ai_select.py
Output: results/model/optimized/opt_ai_select.json, results/model/optimized/opt_model.json
"""
import json
import math
import sys
from pathlib import Path

sys.dont_write_bytecode = True
import numpy as np
from sklearn.discriminant_analysis import LinearDiscriminantAnalysis, QuadraticDiscriminantAnalysis
from sklearn.model_selection import GridSearchCV, StratifiedShuffleSplit
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.svm import SVC, LinearSVC

ROOT = Path(__file__).resolve().parents[2]   # project root (this file is in model/optimized/)
ML = json.loads((ROOT / "results" / "model" / "standard" / "ml_report_data.json").read_text())
X = np.array(ML["features"])
Y = np.array(ML["labels"])
TEST = np.array(ML["test_idx"])
TRAIN = np.array([i for i in range(150) if i not in set(ML["test_idx"])])
CANDIDATES = {                     # name -> (model kind, feature columns, C)
    "std: OvR SVM 4f C=1": ("svm", [0, 1, 2, 3], 1.0),
    "OvR SVM 4f C=10": ("svm", [0, 1, 2, 3], 10.0),
    "OvR SVM petal C=10": ("svm", [2, 3], 10.0),
    "LDA 4f": ("lda", [0, 1, 2, 3], None),
    "LDA petal": ("lda", [2, 3], None),
    "LDA petal+sepal width": ("lda", [1, 2, 3], None),
    "softmax LogReg 4f C=100": ("logreg", [0, 1, 2, 3], 100.0),
}
BASE = "std: OvR SVM 4f C=1"
CHOSEN = "LDA 4f"
WIDTHS = (4, 5, 6, 7, 8, 10, 12, 16)


def q(v, f, w):
    r = math.floor(v * 2.0 ** f + 0.5)
    return max(-(1 << (w - 1)), min((1 << (w - 1)) - 1, r))


def argmax_low(s):
    best = 0
    for k in range(1, len(s)):
        if s[k] > s[best]:
            best = k
    return best


def fit_model(kind, cols, C, idx):
    """Linear scores W @ x + b in raw feature units (cm) for any of the candidate kinds."""
    if kind == "svm":
        return fit_folded(C, cols, idx)
    if kind == "lda":
        m = LinearDiscriminantAnalysis().fit(X[idx][:, cols], Y[idx])
        return m.coef_, m.intercept_
    sc = StandardScaler().fit(X[idx][:, cols])
    m = LogisticRegression(C=C, max_iter=20000).fit(sc.transform(X[idx][:, cols]), Y[idx])
    return m.coef_ / sc.scale_, m.intercept_ - (m.coef_ * sc.mean_ / sc.scale_).sum(1)


def fit_folded(C, cols, idx):
    sc = StandardScaler().fit(X[idx][:, cols])
    m = LinearSVC(C=C, dual="auto", max_iter=20000, random_state=42).fit(sc.transform(X[idx][:, cols]), Y[idx])
    W = m.coef_ / sc.scale_
    b = m.intercept_ - (m.coef_ * sc.mean_ / sc.scale_).sum(1)
    return W, b


def weight_frac(W, width, fixed):
    """Fraction bits of the weights. fixed: Q4.(W-4) as in the standard design. Otherwise the
    largest number of fraction bits whose range still holds every weight (a power-of-two scale
    of all scores, which does not change the argmax)."""
    if fixed:
        return width - 4
    m = float(np.abs(W).max())
    f = width - 1
    while f > -16 and m * 2.0 ** f > (1 << (width - 1)) - 1:
        f -= 1
    return f


def predict_fixed(W, b, cols, rows, width, fixed=False):
    if width is None:
        return np.array([argmax_low(list(W @ x + b)) for x in X[rows][:, cols]])
    frac, acc = width - 4, 2 * width + 4
    fw = weight_frac(W, width, fixed)
    Wq = [[q(w, fw, width) for w in r] for r in W]
    Bq = [q(v, frac + fw, acc) for v in b]
    out = []
    for x in X[rows][:, cols]:
        xq = [q(v, frac, width) for v in x]
        out.append(argmax_low([sum(a * c for a, c in zip(xq, Wq[k])) + Bq[k] for k in range(3)]))
    return np.array(out)


def main():
    sss = list(StratifiedShuffleSplit(n_splits=200, test_size=30, random_state=11).split(X, Y))
    res = {name: {str(w): [] for w in (None,) + WIDTHS} for name in CANDIDATES}
    for tr, te in sss:
        for name, (kind, cols, C) in CANDIDATES.items():
            W, b = fit_model(kind, cols, C, tr)
            for w in (None,) + WIDTHS:
                res[name][str(w)].append(float((predict_fixed(W, b, cols, te, w, name == BASE) == Y[te]).mean()))
    base = np.array(res[BASE]["16"])
    table = {}
    for name in CANDIDATES:
        table[name] = {}
        for w in (None,) + WIDTHS:
            a = np.array(res[name][str(w)])
            d = a - base
            se = d.std(ddof=1) / math.sqrt(len(d))
            table[name][str(w)] = dict(mean=float(a.mean()), std=float(a.std()), diff=float(d.mean()),
                                       ci95=[float(d.mean() - 1.96 * se), float(d.mean() + 1.96 * se)],
                                       better=int((d > 0).sum()), worse=int((d < 0).sum()))
        print("%-22s " % name + " ".join("W%s %.4f" % (w if w else "fl", table[name][str(w)]["mean"])
                                         for w in (None,) + WIDTHS), flush=True)
    for name in CANDIDATES:
        t = table[name]["8"]
        print("  %-24s W8 vs std(W16): %+.4f  CI [%+.4f, %+.4f]  better/worse %d/%d" % (
            name, t["diff"], t["ci95"][0], t["ci95"][1], t["better"], t["worse"]))

    # Ceiling: non-linear and other classifiers, all four features, same splits.
    others = {
        "LDA": lambda: LinearDiscriminantAnalysis(),
        "QDA": lambda: QuadraticDiscriminantAnalysis(),
        "kNN (k=5)": lambda: make_pipeline(StandardScaler(), KNeighborsClassifier(5)),
        "RBF SVM (C, gamma by inner 5-fold CV)": lambda: GridSearchCV(
            make_pipeline(StandardScaler(), SVC()), {"svc__C": [0.1, 1, 10, 100], "svc__gamma": ["scale", 0.1, 1]}, cv=5),
    }
    ceiling = {}
    for name, mk in others.items():
        acc = [float((mk().fit(X[tr], Y[tr]).predict(X[te]) == Y[te]).mean()) for tr, te in sss]
        ceiling[name] = dict(mean=float(np.mean(acc)), std=float(np.std(acc)))
        print("ceiling %-40s %.4f +- %.4f" % (name, ceiling[name]["mean"], ceiling[name]["std"]), flush=True)
    # Samples that no model gets right in leave-one-out (irreducible for these features).
    hard = []
    for i in range(150):
        tr = np.array([j for j in range(150) if j != i])
        wrong = 0
        for mk in (lambda: make_pipeline(StandardScaler(), SVC(C=10)), lambda: LinearDiscriminantAnalysis(),
                   lambda: make_pipeline(StandardScaler(), KNeighborsClassifier(5))):
            wrong += int(mk().fit(X[tr], Y[tr]).predict(X[i:i + 1])[0] != Y[i])
        if wrong == 3:
            hard.append(i)
    print("LOO: samples misclassified by RBF SVM, LDA and kNN alike:", hard)

    # Chosen model on the project split
    kind, cols, C = CANDIDATES[CHOSEN]
    W, b = fit_model(kind, cols, C, TRAIN)
    proj = {}
    for name, (kk, cc, CC) in CANDIDATES.items():
        Wc, bc = fit_model(kk, cc, CC, TRAIN)
        proj[name] = {}
        for w in (None,) + WIDTHS:
            p = predict_fixed(Wc, bc, cc, np.arange(150), w, name == BASE)
            proj[name][str(w)] = dict(test=int((p[TEST] == Y[TEST]).sum()), train=int((p[TRAIN] == Y[TRAIN]).sum()),
                                      all=int((p == Y).sum()), wrong=[int(i) for i in np.where(p != Y)[0]])
        print("project split %-22s float %s | W8 %s | W16 %s" % (name, proj[name]["None"]["all"], proj[name]["8"],
                                                                 proj[name]["16"]["all"]))
    out = dict(splits=200, candidates={k: dict(kind=v[0], cols=v[1], C=v[2]) for k, v in CANDIDATES.items()},
               table=table, ceiling=ceiling, loo_hard=hard, project_split=proj, chosen=CHOSEN)
    (ROOT / "results" / "model" / "optimized" / "opt_ai_select.json").write_text(json.dumps(out, indent=1))
    (ROOT / "results" / "model" / "optimized" / "opt_model.json").write_text(json.dumps(dict(
        name=CHOSEN, kind=kind, cols=cols, C=C, W=W.tolist(), b=b.tolist(),
        train_idx=TRAIN.tolist(), test_idx=TEST.tolist()), indent=1))


if __name__ == "__main__":
    main()
