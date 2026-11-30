"""Evaluation runner comparing dense-only, sparse-only, and RRF hybrid retrieval."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from ai_engine.retrieval.hybrid_search import HybridSearcher


def _is_relevant(product: dict[str, Any], case: dict[str, Any]) -> bool:
    specs = product.get("specifications", {})
    if case.get("expected_shape") and specs.get("shape") != case["expected_shape"]:
        return False
    if case.get("expected_color") and specs.get("color") != case["expected_color"]:
        return False
    if case.get("expected_material") and specs.get("material") != case["expected_material"]:
        return False
    if case.get("expected_category") and product.get("category") != case["expected_category"]:
        return False
    return not (case.get("expected_max_price") and int(product.get("price", 0)) > int(case["expected_max_price"]))


def evaluate_retrieval(
    hybrid_searcher: HybridSearcher,
    products_by_id: dict[str, dict[str, Any]],
    dataset_path: str | Path | None = None,
) -> dict[str, Any]:
    """Compute Precision@5 and Recall@10 across dense, sparse, and hybrid RRF modes."""
    ds_file = Path(dataset_path) if dataset_path else Path(__file__).parent / "dataset.json"
    cases = json.loads(ds_file.read_text(encoding="utf-8"))
    all_products = list(products_by_id.values())

    report: dict[str, Any] = {}
    for mode in ("dense", "sparse", "hybrid"):
        p5_scores: list[float] = []
        r10_scores: list[float] = []
        for case in cases:
            relevant_ids = {p["id"] for p in all_products if _is_relevant(p, case)}
            if not relevant_ids:
                continue
            hits, _ = hybrid_searcher.search(case["query"], limit=10, mode=mode)
            hit_ids = [h["product_id"] for h in hits]
            top5 = hit_ids[:5]
            top10 = hit_ids[:10]
            p5 = sum(1 for pid in top5 if pid in relevant_ids) / max(1, min(5, len(top5) or 5))
            r10 = sum(1 for pid in top10 if pid in relevant_ids) / len(relevant_ids)
            p5_scores.append(p5)
            r10_scores.append(r10)

        report[mode] = {
            "queries_evaluated": len(p5_scores),
            "precision_at_5": round(sum(p5_scores) / max(1, len(p5_scores)), 4),
            "recall_at_10": round(sum(r10_scores) / max(1, len(r10_scores)), 4),
        }
    return report
