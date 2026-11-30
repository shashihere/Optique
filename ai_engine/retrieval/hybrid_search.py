"""Hybrid retrieval combining BGE dense search and sparse search via Reciprocal Rank Fusion (RRF)."""
from __future__ import annotations

import re
from typing import Any

from ai_engine.embeddings.text_embeddings import TextEmbedder
from ai_engine.retrieval.dense_search import DenseSearcher
from ai_engine.retrieval.sparse_search import SparseSearcher

PRICE_UNDER_RE = re.compile(r"(?:under|below|less than|max|within|upto|up to)\s*[₹rs.\s]*(\d{3,6})", re.IGNORECASE)
PRICE_ABOVE_RE = re.compile(r"(?:above|over|more than|min)\s*[₹rs.\s]*(\d{3,6})", re.IGNORECASE)
CURRENCY_RE = re.compile(r"[₹]\s*(\d{3,6})")


def extract_query_constraints(query: str) -> dict[str, Any]:
    """Extract structured constraints (budget, shape, color, material, category, usage) from natural language."""
    lower = query.lower()
    constraints: dict[str, Any] = {}

    if (m := PRICE_UNDER_RE.search(lower)) or (m := CURRENCY_RE.search(lower)):
        constraints["price_max"] = int(m.group(1))
    if m := PRICE_ABOVE_RE.search(lower):
        constraints["price_min"] = int(m.group(1))

    for shape in ("round", "rectangular", "square", "aviator", "cat-eye", "clubmaster", "wayfarer", "geometric", "oval"):
        if shape in lower or (shape == "cat-eye" and "cat eye" in lower):
            constraints["shape"] = shape
            break

    for color in ("black", "tortoise", "brown", "gold", "silver", "rose", "navy", "green", "transparent"):
        if color in lower:
            constraints["color"] = color
            break

    for material in ("acetate", "titanium", "tr90", "metal", "stainless_steel"):
        if material.replace("_", " ") in lower or material in lower:
            constraints["material"] = material
            break

    if "sunglass" in lower:
        constraints["category"] = "sunglasses"
    elif "computer" in lower or "blue light" in lower or "screen" in lower:
        constraints["category"] = "computer_glasses"
    elif "reading" in lower:
        constraints["category"] = "reading_glasses"
    elif "eyeglass" in lower or "glasses" in lower or "frame" in lower:
        # keep broad unless explicitly sunglasses/computer/reading
        pass

    usage = []
    for kw in ("office", "daily", "casual", "computer", "reading", "outdoor", "driving", "lightweight"):
        if kw in lower:
            usage.append(kw)
    if usage:
        constraints["usage"] = usage

    return constraints


def reciprocal_rank_fusion(
    *ranked_lists: list[dict[str, Any]],
    k: int = 60,
) -> list[dict[str, Any]]:
    """Fuse multiple ranked candidate lists using RRF: sum(1 / (k + rank))."""
    scores: dict[str, float] = {}
    payloads: dict[str, dict[str, Any]] = {}
    ranks_by_channel: dict[str, dict[str, int]] = {}

    for channel_idx, hits in enumerate(ranked_lists):
        channel_key = f"ch_{channel_idx}"
        for rank, hit in enumerate(hits, start=1):
            pid = str(hit["product_id"])
            scores[pid] = scores.get(pid, 0.0) + 1.0 / (k + rank)
            if pid not in payloads:
                payloads[pid] = hit.get("payload", {})
            ranks_by_channel.setdefault(pid, {})[channel_key] = rank

    fused = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
    return [
        {
            "product_id": pid,
            "rrf_score": round(score, 6),
            "payload": payloads.get(pid, {}),
            "channel_ranks": ranks_by_channel.get(pid, {}),
        }
        for pid, score in fused
    ]


class HybridSearcher:
    """Runs dense + sparse search on Qdrant and fuses via Reciprocal Rank Fusion."""

    def __init__(
        self,
        text_embedder: TextEmbedder,
        dense_searcher: DenseSearcher,
        sparse_searcher: SparseSearcher,
    ) -> None:
        self.text_embedder = text_embedder
        self.dense_searcher = dense_searcher
        self.sparse_searcher = sparse_searcher

    def search(
        self,
        query: str,
        *,
        filters: dict[str, Any] | None = None,
        limit: int = 12,
        mode: str = "hybrid",
    ) -> tuple[list[dict[str, Any]], dict[str, Any]]:
        extracted = extract_query_constraints(query)
        merged_filters = {**extracted, **(filters or {})}
        query_vec = self.text_embedder.embed_query(query)

        dense_hits = self.dense_searcher.search_text(query_vec, filters=merged_filters, limit=max(20, limit * 2))
        sparse_hits = self.sparse_searcher.search_qdrant_sparse(query, filters=merged_filters, limit=max(20, limit * 2))

        if mode == "dense":
            results = [{"product_id": h["product_id"], "rrf_score": h["score"], "payload": h["payload"]} for h in dense_hits[:limit]]
        elif mode == "sparse":
            results = [{"product_id": h["product_id"], "rrf_score": h["score"], "payload": h["payload"]} for h in sparse_hits[:limit]]
        else:
            results = reciprocal_rank_fusion(dense_hits, sparse_hits)[:limit]

        # Graceful relaxation if strict attribute filter yields zero results (keep hard price/category constraints)
        if not results and any(k in merged_filters for k in ("shape", "color", "material")):
            relaxed = {k: v for k, v in merged_filters.items() if k in ("price_min", "price_max", "category")}
            dense_hits = self.dense_searcher.search_text(query_vec, filters=relaxed, limit=max(20, limit * 2))
            sparse_hits = self.sparse_searcher.search_qdrant_sparse(query, filters=relaxed, limit=max(20, limit * 2))
            results = reciprocal_rank_fusion(dense_hits, sparse_hits)[:limit]

        return results, merged_filters
