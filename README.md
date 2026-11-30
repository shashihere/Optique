# Optique — From Conversation to Curation

**Optique** is a full-stack multimodal eyewear discovery, AI styling, facial proportion analysis, and virtual try-on platform.

---

## Key Features

- **Catalogue & Multimodal Search (`/shop`)**: Filter eyewear by category, silhouette shape, frame material, color family, budget, and rating; search using natural language (hybrid dense + sparse RRF retrieval) or upload a reference frame image for visual similarity matching.
- **AI Eyewear Stylist (`/stylist`)**: Multi-turn LangGraph conversational advisor grounded strictly in the catalog database, featuring collapsible conversation sessions, follow-up quick prompts, direct try-on/wishlist actions, and a live Matched Frames tray with millimeter dimensions.
- **Face Shape Studio (`/face-analysis`)**: Portrait upload with automatic EXIF stripping, facial landmark proportion heuristics, opt-in retention, manual shape override, and silhouette recommendations.
- **Two-Stage Virtual Try-On (`/try-on`)**:
  - *Stage 1 (Local Canvas)*: Interactive scale, horizontal/vertical offset, and tilt alignment at zero API cost.
  - *Stage 2 (Generative AI)*: Opt-in photorealistic portrait preview via OpenAI Image API (`gpt-image-1`) with local composite fallback.
- **Side-by-Side Comparison (`/compare`)**: Compare up to 4 frames across frame width, lens/bridge/temple dimensions, material, rating, and AI trade-off highlights.
- **Admin Console (`/admin`)**: Trigger live `api.sh` Lenskart catalog syncs, re-index Qdrant vectors, manage active frames, and monitor AI inference latency, errors, and estimated spend.

---

## Architecture

| Layer | Stack & Highlights |
| --- | --- |
| **Frontend (`frontend/`)** | React 19, TypeScript, Vite, Tailwind CSS v4, Lucide icons (`#FAF8F6` porcelain stone, `#1F1E1C` obsidian, `#F3EFE9` fitting tray, `#C98E63` cognac accent; Plus Jakarta Sans + JetBrains Mono) |
| **Backend (`backend/`)** | FastAPI REST API (`/api/v1`), JWT auth (Argon2/bcrypt), MongoDB repositories (`motor`), local/Qdrant vector search, rate limiting, EXIF stripping, and private signed asset delivery |
| **AI Engine (`ai_engine/`)** | LangGraph stylist workflow (8 tools), `OpenRouterProvider` (`nvidia/nemotron-3.5-lightning:free` + `openrouter/free` fallback), `OpenAIImageProvider`, BGE dense + BM25/Qdrant sparse hybrid RRF search, OpenCLIP visual embeddings, and `ApiShLenskartClient` |
| **Scripts (`scripts/`)** | `seed_products.py`, `create_admin.py`, `generate_embeddings.py`, `reindex_products.py` |

---

## Project Structure

```text
Optique/
├── ai_engine/
│   ├── agents/          # LangGraph stylist graph, nodes, state & tools
│   ├── embeddings/      # BGE text & OpenCLIP image embedders (with hash fallback)
│   ├── evaluation/      # Ground-truth dataset & Precision@5 / Recall@10 runner
│   ├── face_analysis/   # Landmark proportions, shape classifier & overlay alignment
│   ├── ingestion/       # api.sh Lenskart client, product loader & Qdrant indexer
│   ├── prompts/         # System prompt templates
│   ├── providers/       # OpenRouter LLM & OpenAI Image providers
│   ├── rag/             # Grounded context builder & recommendation ranker
│   ├── retrieval/       # Dense, sparse BM25, hybrid RRF & reranker
│   └── virtual_tryon/   # Two-stage try-on pipeline
├── backend/             # FastAPI app, schemas, repositories, auth & rate limiting
├── frontend/            # React + TypeScript + Vite SPA
├── scripts/             # CLI seeding, reindexing & admin utilities
├── tests/               # Pytest unit & end-to-end API tests
└── docker-compose.yml   # MongoDB, Qdrant, Backend & Frontend stack
```

---

## Quick Start

### 1. Environment Configuration

Copy `.env.example` to `.env` and configure your keys:

```bash
cp .env.example .env
```

| Variable | Purpose | Notes |
| --- | --- | --- |
| `SECRET_KEY` | JWT signing secret | Change from default in production |
| `MONGODB_URI` | MongoDB connection string | Defaults to `mongodb://localhost:27017` |
| `QDRANT_URL` / `QDRANT_LOCAL_PATH` | Vector store target | Falls back to embedded `.data/qdrant` if server unavailable |
| `APISH_API_KEY` | `api.sh` Lenskart catalog key | Live sync; falls back to curated offline catalog when absent |
| `OPENROUTER_API_KEY` | OpenRouter chat completions | Powers `OpenRouterProvider` (`OPENROUTER_MODEL` + fallback) |
| `OPENAI_API_KEY` | OpenAI image generation | Enables Stage 2 `gpt-image-1` try-on previews |

### 2. Run with Docker Compose

```bash
docker compose up --build
```

- Frontend: `http://localhost:5173`
- Backend API & Docs: `http://localhost:8000/docs`

### 3. Run Locally (Development)

**Backend (`uv` + Python 3.12):**

```bash
uv sync --python 3.12 --extra dev
uv run uvicorn backend.app.main:app --reload --port 8000
```

**Frontend (`npm`):**

```bash
cd frontend
npm install
npm run dev
```

*(Note: If ports `8000`/`5173` are in use, set `VITE_PROXY_TARGET=http://localhost:8001` and run Vite on another port such as `5180`.)*

---

## Catalog Seeding & Admin Setup

Seed live Lenskart frames via `api.sh` (replacing any offline curated dummy items, resetting Qdrant collections, and saving a reusable snapshot to `.data/lenskart_catalog.json`):

```bash
uv run python scripts/seed_products.py --replace-curated --pages 2 --limit 20
```

Other seeding modes:

```bash
# Restore directly from a saved JSON snapshot (0 external API calls)
uv run python scripts/seed_products.py --replace-curated --from-file .data/lenskart_catalog.json

# Offline curated 60-frame fallback catalog
uv run python scripts/seed_products.py --offline
```

Create an administrator account:

```bash
uv run python scripts/create_admin.py --email admin@optique.dev --password ChangeMe123!
```

---

## Migrating Localhost Storage to OCI

Local persistent state lives outside Git in `.data/` (embedded Qdrant + catalog snapshots), `./storage/` (uploaded portraits & try-on outputs), and MongoDB (`lensly`).

1. **Export MongoDB on localhost**:
   ```bash
   mongodump --uri="mongodb://localhost:27017/lensly" --out=.data/mongo_dump
   ```
2. **Transfer `.data/`, `storage/`, and `.env` to your OCI instance**:
   ```bash
   rsync -avz .data storage .env <oci-user>@<oci-host>:~/Optique/
   ```
3. **Restore on OCI (Docker Compose)**:
   ```bash
   docker compose up -d mongodb qdrant
   docker cp .data/mongo_dump/lensly lensly-mongodb:/tmp/lensly_dump
   docker exec lensly-mongodb mongorestore --db lensly /tmp/lensly_dump
   docker compose up -d backend frontend
   docker exec lensly-backend python scripts/seed_products.py --from-file .data/lenskart_catalog.json --save-json ""
   ```

---

## Verification & Tests

**Backend & AI Engine:**

```bash
uv run ruff check backend ai_engine scripts tests
uv run mypy backend ai_engine --ignore-missing-imports
uv run pytest -v
```

**Frontend:**

```bash
cd frontend
npm run typecheck
npm test
npm run build
```

---

## Disclaimer

Optique is an independent eyewear discovery and styling project and is not an official Lenskart product. Facial proportion metrics and generative try-on outputs are styling aids rather than calibrated optometric measurements.
