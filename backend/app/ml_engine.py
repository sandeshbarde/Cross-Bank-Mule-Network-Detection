"""GradientBoostingClassifier ML engine for cross-bank mule detection."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import joblib
import numpy as np
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.metrics import (
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split

from .data_generator import generate_synthetic_data
from .features import compute_account_features
from .scoring import score_all_accounts

FEATURE_COLS = ["rapid_pass", "new_acc", "cross_bank", "n_peers"]
DEFAULT_MODEL_PATH = Path(__file__).resolve().parent.parent / "artifacts" / "mule_gb_model.joblib"


def build_feature_matrix(
    accounts: list[dict[str, Any]],
    features: dict[str, dict[str, Any]],
) -> tuple[np.ndarray, np.ndarray, list[str]]:
    """Build X, y, and ordered account_ids from accounts and computed features."""
    X_rows: list[list[float]] = []
    y_rows: list[int] = []
    acc_ids: list[str] = []

    for acc in accounts:
        aid = acc["id"]
        f = features[aid]
        X_rows.append([float(f[col]) for col in FEATURE_COLS])
        y_rows.append(1 if acc.get("is_mule", False) else 0)
        acc_ids.append(aid)

    return np.asarray(X_rows, dtype=float), np.asarray(y_rows, dtype=int), acc_ids


def compute_metrics(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    y_prob: np.ndarray | None = None,
) -> dict[str, Any]:
    """Compute precision, recall, F1, confusion matrix, FPR, and ROC-AUC."""
    cm = confusion_matrix(y_true, y_pred, labels=[0, 1])
    tn, fp, fn, tp = (int(cm[0, 0]), int(cm[0, 1]), int(cm[1, 0]), int(cm[1, 1]))
    fpr = round(fp / (fp + tn), 4) if (fp + tn) > 0 else 0.0
    roc_auc = None
    if y_prob is not None and len(np.unique(y_true)) > 1:
        roc_auc = round(float(roc_auc_score(y_true, y_prob)), 4)

    return {
        "precision": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, y_pred, zero_division=0)), 4),
        "f1": round(float(f1_score(y_true, y_pred, zero_division=0)), 4),
        "fpr": fpr,
        "roc_auc": roc_auc,
        "confusion_matrix": {"tn": tn, "fp": fp, "fn": fn, "tp": tp},
    }


def train_mule_model(
    accounts: list[dict[str, Any]],
    features: dict[str, dict[str, Any]],
    seed: int = 42,
    test_size: float = 0.25,
    model_path: str | Path | None = None,
) -> dict[str, Any]:
    """Train GradientBoostingClassifier, evaluate on split, and save via joblib."""
    X, y, _ = build_feature_matrix(accounts, features)
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=test_size, random_state=seed, stratify=y
    )

    clf = GradientBoostingClassifier(
        n_estimators=100,
        learning_rate=0.1,
        max_depth=3,
        random_state=seed,
    )
    clf.fit(X_train, y_train)

    y_prob = clf.predict_proba(X_test)[:, 1]
    y_pred = (y_prob >= 0.5).astype(int)
    metrics = compute_metrics(y_test, y_pred, y_prob)

    out_path = Path(model_path) if model_path is not None else DEFAULT_MODEL_PATH
    out_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(clf, out_path)

    return {
        "model_path": str(out_path),
        "feature_names": FEATURE_COLS,
        "feature_importances": {
            col: round(float(imp), 4) for col, imp in zip(FEATURE_COLS, clf.feature_importances_)
        },
        "metrics": metrics,
        "train_size": int(len(y_train)),
        "test_size": int(len(y_test)),
    }


def predict_mule_probabilities(
    accounts: list[dict[str, Any]],
    features: dict[str, dict[str, Any]],
    model_path: str | Path | None = None,
) -> list[dict[str, Any]]:
    """Load saved model and return mule probabilities per account."""
    path = Path(model_path) if model_path is not None else DEFAULT_MODEL_PATH
    clf: GradientBoostingClassifier = joblib.load(path)
    X, _, acc_ids = build_feature_matrix(accounts, features)
    probs = clf.predict_proba(X)[:, 1]
    results = [
        {"account_id": aid, "ml_probability": round(float(p), 4)}
        for aid, p in zip(acc_ids, probs)
    ]
    results.sort(key=lambda r: r["ml_probability"], reverse=True)
    return results


def evaluate_on_seed(
    eval_seed: int,
    model_path: str | Path | None = None,
    threshold: float = 0.50,
) -> dict[str, Any]:
    """Evaluate saved ML model on an independent synthetic dataset seed."""
    ds = generate_synthetic_data(seed=eval_seed)
    feats = compute_account_features(ds.accounts, ds.transactions)
    X, y, _ = build_feature_matrix(ds.accounts, feats)

    path = Path(model_path) if model_path is not None else DEFAULT_MODEL_PATH
    clf: GradientBoostingClassifier = joblib.load(path)
    y_prob = clf.predict_proba(X)[:, 1]
    y_pred = (y_prob >= threshold).astype(int)
    return {
        "seed": eval_seed,
        "metrics": compute_metrics(y, y_pred, y_prob),
    }


def compare_models(
    accounts: list[dict[str, Any]],
    features: dict[str, dict[str, Any]],
    model_path: str | Path | None = None,
    rule_threshold: float = 0.70,
    ml_threshold: float = 0.50,
) -> dict[str, Any]:
    """Compare baseline rules, hub-aware rules, and ML model on the same dataset."""
    y_true = np.asarray([1 if a.get("is_mule", False) else 0 for a in accounts], dtype=int)
    acc_order = [a["id"] for a in accounts]

    baseline_scores = {
        r["account_id"]: r for r in score_all_accounts(features, mode="baseline", threshold=rule_threshold)
    }
    hub_scores = {
        r["account_id"]: r for r in score_all_accounts(features, mode="hub_aware", threshold=rule_threshold)
    }

    b_prob = np.asarray([baseline_scores[aid]["score"] for aid in acc_order])
    b_pred = (b_prob >= rule_threshold).astype(int)

    h_prob = np.asarray([hub_scores[aid]["score"] for aid in acc_order])
    h_pred = (h_prob >= rule_threshold).astype(int)

    comparison: dict[str, Any] = {
        "baseline": compute_metrics(y_true, b_pred, b_prob),
        "hub_aware": compute_metrics(y_true, h_pred, h_prob),
    }

    path = Path(model_path) if model_path is not None else DEFAULT_MODEL_PATH
    if path.exists():
        ml_preds = {
            r["account_id"]: r["ml_probability"]
            for r in predict_mule_probabilities(accounts, features, model_path=path)
        }
        m_prob = np.asarray([ml_preds[aid] for aid in acc_order])
        m_pred = (m_prob >= ml_threshold).astype(int)
        comparison["ml_gradient_boosting"] = compute_metrics(y_true, m_pred, m_prob)

    return comparison
