"""BGE text embedding service with deterministic offline fallback."""
from __future__ import annotations

import hashlib
import logging
import math
import re
from collections.abc import Iterable

import numpy as np

logger = logging.getLogger(__name__)
TOKEN_RE = re.compile(r"[a-z0-9]+")


class TextEmbedder:
    """Produces L2-normalized dense embeddings for eyewear queries and catalog text."""

    def __init__(self, model_name: str = "BAAI/bge-small-en-v1.5", mode: str = "auto", dim: int = 384) -> None:
        self.model_name = model_name
        self.mode = mode
        self.dim = dim
        self._model = None
        self.backend = "hash"

        if mode in ("auto", "local"):
            try:
                from sentence_transformers import SentenceTransformer  # type: ignore

                self._model = SentenceTransformer(model_name, local_files_only=(mode == "auto"))
                test_vec = self._model.encode(["test"], normalize_embeddings=True)
                self.dim = int(test_vec.shape[1])
                self.backend = "sentence-transformers"
            except Exception as exc:
                if mode == "local":
                    logger.warning("Falling back from sentence-transformers (%s): %s", model_name, exc)
                self._model = None
                self.backend = "hash"

    def _hash_embed(self, text: str) -> list[float]:
        vec = np.zeros(self.dim, dtype=np.float32)
        cleaned = text.lower().strip()
        tokens = TOKEN_RE.findall(cleaned)
        features = list(tokens)
        for i in range(len(tokens) - 1):
            features.append(f"{tokens[i]}_{tokens[i + 1]}")
        for tok in tokens:
            if len(tok) >= 4:
                for j in range(len(tok) - 2):
                    features.append(tok[j : j + 3])

        for feat in features:
            digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
            bucket = int.from_bytes(digest[:4], "little") % self.dim
            sign = 1.0 if (digest[4] & 1) == 0 else -1.0
            weight = 1.5 if "_" not in feat and len(feat) > 3 else 0.7
            vec[bucket] += sign * weight

        norm = float(np.linalg.norm(vec))
        if norm > 0:
            vec /= norm
        else:
            vec[0] = 1.0
        return [round(float(x), 6) for x in vec.tolist()]

    def embed_query(self, text: str) -> list[float]:
        return self.embed_documents([text])[0]

    def embed_documents(self, texts: Iterable[str]) -> list[list[float]]:
        items = list(texts)
        if not items:
            return []
        if self._model is not None:
            vectors = self._model.encode(items, normalize_embeddings=True)
            return [[float(x) for x in row] for row in vectors]
        return [self._hash_embed(t) for t in items]


def cosine_similarity(vec_a: list[float], vec_b: list[float]) -> float:
    """Compute cosine similarity between two equal-length vectors."""
    if not vec_a or not vec_b or len(vec_a) != len(vec_b):
        return 0.0
    dot = sum(a * b for a, b in zip(vec_a, vec_b))
    na = math.sqrt(sum(a * a for a in vec_a))
    nb = math.sqrt(sum(b * b for b in vec_b))
    return dot / (na * nb) if na > 0 and nb > 0 else 0.0
