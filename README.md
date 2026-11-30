# Lensly — Multimodal AI Eyewear Stylist & Virtual Try-On

Lensly is an independent eyewear discovery, AI styling, face-shape analysis, and generative virtual try-on platform.

## Architecture

- **`frontend/`**: React 19 + TypeScript + Vite + Tailwind CSS + Lucide icons (`#FFF8F0` warm cream, `#F28B50` terracotta, `#FBE2D0` peach editorial palette).
- **`backend/`**: FastAPI REST API (`/api/v1`), JWT (Argon2/bcrypt), MongoDB repositories, Qdrant vector integration, rate limiting, EXIF stripping, and private signed asset delivery.
- **`ai_engine/`**:
  - `providers/`: `LLMProvider` (`OpenRouterProvider` with primary + fallback `:free` model handling) and `ImageProvider` (`OpenAIImageProvider` for GPT Image edits + local composite preview fallback).
  - `ingestion/`: `ApiShLenskartClient` integrating `https://api.api.sh/lenskart/v1/search` and `/lenskart/v1/product` (`x-api-key`) with a curated 60-product fallback catalog.
  - `embeddings/` & `retrieval/` & `rag/`: BGE dense + sparse BM25/Qdrant hybrid retrieval with Reciprocal Rank Fusion (RRF), OpenCLIP visual similarity search, multi-signal business reranking, and grounded explanations.
  - `agents/`: LangGraph `StylistState` workflow with 8 tools (`search_products`, `get_product_details`, `get_user_preferences`, `get_face_analysis`, `compare_products`, `add_to_wishlist`, `get_similar_products`, `start_virtual_tryon`).
  - `face_analysis/` & `virtual_tryon/`: MediaPipe/OpenCV/geometric facial proportion heuristic analysis, Stage 1 Canvas overlay coordinates, and Stage 2 async OpenAI try-on pipeline.
  - `evaluation/`: Ground-truth query dataset and Precision@5 / Recall@10 evaluator comparing dense, sparse, and hybrid RRF retrieval.
- **`scripts/`**: CLI utilities (`seed_products.py`, `generate_embeddings.py`, `reindex_products.py`, `create_admin.py`).

## Quick Start

1. Copy `.env.example` to `.env` and set your keys (`SECRET_KEY`, `APISH_API_KEY`, `OPENROUTER_API_KEY`, `OPENAI_API_KEY` — optional for offline/fallback development).
2. Start MongoDB + Qdrant + Backend + Frontend with Docker Compose:
   ```bash
   docker compose up --build
   ```
3. Or run locally with `uv` (Python 3.12) and `npm`:
   ```bash
   uv sync --python 3.12 --extra dev
   uv run uvicorn backend.app.main:app --reload --port 8000
   ```
   ```bash
   cd frontend && npm install && npm run dev
   ```
4. Seed/sync products via `api.sh` Lenskart API or curated catalog:
   ```bash
   uv run python scripts/seed_products.py
   uv run python scripts/create_admin.py --email admin@lensly.dev --password ChangeMe123!
   ```
5. Run verification suites:
   ```bash
   uv run pytest -q
   cd frontend && npm run typecheck && npm test && npm run build
   ```
