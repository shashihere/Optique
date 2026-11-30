"""Sparse keyword retrieval using Qdrant sparse vectors and BM25 fallback."""
from __future__ import annotations

import re
from typing import Any

from qdrant_client import QdrantClient
from rank_bm25 import BM25Okapi

from ai_engine.ingestion.indexing import text_to_sparse_vector
from ai_engine.retrieval.dense_search import build_qdrant_filter

TOKEN_RE = re.compile(r"[a-z0-9]+")


class SparseSearcher:
    """Executes sparse keyword retrieval via Qdrant sparse vectors + BM25 scoring."""

    def __init__(self, qdrant: QdrantClient, text_collection: str = "eyewear_text") -> None:
        self.qdrant = qdrant
        self.text_collection = text_collection

    def search_qdrant_sparse(
        self,
        query: str,
        filters: dict[str, Any] | None = None,
        limit: int = 20,
    ) -> list[dict[str, Any]]:
        sparse_vec = text_to_sparse_vector(query)
        if not sparse_vec.indices:
            return []
        q_filter = build_qdrant_filter(filters)
        resp = self.qdrant.query_points(
            collection_name=self.text_collection,
            query=sparse_vec,
            using="sparse",
            query_filter=q_filter,
            limit=limit,
            with_payload=True,
        )
        return [
            {
                "product_id": str(pt.payload["product_id"]),
                "score": float(pt.score),
                "payload": pt.payload or {},
            }
            for pt in resp.points
            if pt.payload and pt.payload.get("product_id")
        ]

    @staticmethod
    def search_bm25(query: str, products: list[dict[str, Any]], limit: int = 20) -> list[dict[str, Any]]:
        if not products or not query.strip():
            return []
        corpus_tokens = []
        for p in products:
            specs = p.get("specifications", {})
            doc_str = (
                f"{p.get('name', '')} {p.get('brand', '')} {p.get('category', '')} "
                f"{specs.get('shape', '')} {specs.get('material', '')} {specs.get('color', '')} "
                f"{' '.join(p.get('tags', []))} {p.get('description', '')}"
            )
            corpus_tokens.append(TOKEN_RE.findall(doc_str.lower()))

        bm25 = BM25Okapi(corpus_tokens)
        q_tokens = TOKEN_RE.findall(query.lower())
        scores = bm25.get_scores(q_tokens)
        ranked = sorted(
            zip(products, scores),
            key=lambda item: float(item[1]),
            reverse=True,
        )
        return [
            {"product_id": str(p["id"]), "score": float(s), "product": p}
            for p, s in ranked[:limit]
            if float(s) > 0
        ]
