"""Product catalog, hybrid text search, visual image search, and similar frame endpoints."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status

from backend.app.core.dependencies import get_optional_user
from backend.app.core.rate_limit import rate_limiter
from backend.app.schemas import ProductListResponse, ProductPublic, SearchResponse
from backend.app.services.container import ServiceContainer

router = APIRouter(prefix="/products", tags=["products"])


def _container(request: Request) -> ServiceContainer:
    return request.app.state.container


@router.get("", response_model=ProductListResponse)
async def list_products(
    q: str | None = None,
    category: str | None = None,
    shape: str | None = None,
    material: str | None = None,
    color: str | None = None,
    brand: str | None = None,
    price_min: int | None = Query(default=None, ge=0),
    price_max: int | None = Query(default=None, ge=0),
    sort: str = "featured",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=24, ge=1, le=100),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    items, total = await container.product_repo.list_products(
        q=q,
        category=category,
        shape=shape,
        material=material,
        color=color,
        brand=brand,
        price_min=price_min,
        price_max=price_max,
        active_only=True,
        sort=sort,
        page=page,
        page_size=page_size,
    )
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@router.get("/featured", response_model=list[ProductPublic])
async def get_featured_products(
    limit: int = Query(default=8, ge=1, le=24),
    container: ServiceContainer = Depends(_container),
) -> list[dict[str, Any]]:
    items, _ = await container.product_repo.list_products(
        active_only=True,
        featured_only=True,
        sort="rating",
        page_size=limit,
    )
    if not items:
        items, _ = await container.product_repo.list_products(active_only=True, sort="rating", page_size=limit)
    return items


@router.get("/search", response_model=SearchResponse)
async def search_products(
    q: str = Query(..., min_length=1),
    category: str | None = None,
    shape: str | None = None,
    color: str | None = None,
    price_max: int | None = Query(default=None, ge=0),
    limit: int = Query(default=12, ge=1, le=30),
    current_user: dict[str, Any] | None = Depends(get_optional_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    explicit: dict[str, Any] = {}
    if category:
        explicit["category"] = category
    if shape:
        explicit["shape"] = shape
    if color:
        explicit["color"] = color
    if price_max is not None:
        explicit["price_max"] = price_max

    prefs = current_user.get("preferences") if current_user else None
    face_analysis = (
        await container.session_repo.get_latest_face_analysis(current_user["id"])
        if current_user
        else None
    )
    ranked, extracted = await container.recommendation_engine.recommend(
        query=q,
        preferences=prefs,
        face_analysis=face_analysis,
        explicit_filters=explicit or None,
        limit=limit,
    )
    return {"query": q, "results": ranked, "extracted_filters": extracted}


@router.post("/image-search", response_model=SearchResponse)
async def image_search_products(
    request: Request,
    file: UploadFile = File(...),
    category: str | None = None,
    limit: int = Query(default=8, ge=1, le=20),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(f"img_search:{client_ip}", limit=container.settings.rate_limit_upload_per_min)

    raw_bytes = await file.read()
    clean_bytes, _, _, _, _ = container.storage.validate_and_strip_image(raw_bytes, file.content_type)
    img_vec = container.image_embedder.embed_image_bytes(clean_bytes)
    filters = {"category": category} if category else None
    hits = container.dense_searcher.search_image(img_vec, filters=filters, limit=limit)
    products = await container.product_repo.get_by_ids([h["product_id"] for h in hits], active_only=True)
    by_id = {p["id"]: p for p in products}
    results = []
    for h in hits:
        prod = by_id.get(h["product_id"])
        if prod:
            results.append(
                {
                    "product": prod,
                    "score": round(float(h["score"]), 4),
                    "explanation": f"Visually similar {prod['specifications'].get('color')} {prod['specifications'].get('shape')} silhouette.",
                    "score_breakdown": {"visual_similarity": round(float(h["score"]), 4)},
                }
            )
    return {"query": "visual_image_search", "results": results, "extracted_filters": filters or {}}


@router.get("/{product_id}/similar")
async def get_similar_products(
    product_id: str,
    limit: int = Query(default=6, ge=1, le=12),
    container: ServiceContainer = Depends(_container),
) -> list[dict[str, Any]]:
    anchor = await container.product_repo.get_by_id(product_id)
    if not anchor or not anchor.get("is_active", True):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")
    specs = anchor.get("specifications", {})
    query = f"{specs.get('color', '')} {specs.get('material', '')} {specs.get('shape', '')} {anchor.get('category', '')}"
    ranked, _ = await container.recommendation_engine.recommend(
        query=query,
        explicit_filters={"category": anchor.get("category")},
        limit=limit + 2,
    )
    return [entry for entry in ranked if entry["product"]["id"] != anchor["id"]][:limit]


@router.get("/{product_id}", response_model=ProductPublic)
async def get_product_detail(
    product_id: str,
    current_user: dict[str, Any] | None = Depends(get_optional_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    product = await container.product_repo.get_by_id(product_id)
    if not product or not product.get("is_active", True):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")
    if current_user:
        await container.user_repo.record_recently_viewed(current_user["id"], product["id"])
    return product
