"""Admin endpoints: product CRUD, bulk import, api.sh Lenskart sync, reindexing, analytics, and AI logs."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status

from ai_engine.ingestion.lenskart_apish import build_standardized_description
from ai_engine.ingestion.product_loader import validate_and_normalize_product
from backend.app.core.dependencies import require_admin
from backend.app.schemas import (
    LenskartSyncRequest,
    ProductCreate,
    ProductListResponse,
    ProductPublic,
    ProductUpdate,
)
from backend.app.services.container import ServiceContainer

router = APIRouter(prefix="/admin", tags=["admin"])


def _container(request: Request) -> ServiceContainer:
    return request.app.state.container


@router.get("/products", response_model=ProductListResponse)
async def admin_list_products(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    _: dict[str, Any] = Depends(require_admin),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    items, total = await container.product_repo.list_products(
        active_only=False,
        sort="newest",
        page=page,
        page_size=page_size,
    )
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@router.post("/products", response_model=ProductPublic, status_code=status.HTTP_201_CREATED)
async def admin_create_product(
    body: ProductCreate,
    _: dict[str, Any] = Depends(require_admin),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    payload = body.model_dump()
    if not payload.get("description"):
        payload["description"] = build_standardized_description(payload)
    if container.storage.cloud_configured:
        payload = await container.storage.mirror_product_images(
            payload,
            frontend_public_dir=container.frontend_public_dir,
        )
    created = await container.product_repo.create(payload)
    info = container.indexer.index_products([created])
    updated = await container.product_repo.update(
        created["id"],
        {"embedding_model_version": info["embedding_model_version"], "indexed_at": info["indexed_at"]},
    )
    return updated or created


@router.put("/products/{product_id}", response_model=ProductPublic)
async def admin_update_product(
    product_id: str,
    body: ProductUpdate,
    _: dict[str, Any] = Depends(require_admin),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    updates = body.model_dump(exclude_none=True)
    updated = await container.product_repo.update(product_id, updates)
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")
    info = container.indexer.index_products([updated])
    refreshed = await container.product_repo.update(
        updated["id"],
        {"embedding_model_version": info["embedding_model_version"], "indexed_at": info["indexed_at"]},
    )
    return refreshed or updated


@router.delete("/products/{product_id}")
async def admin_delete_product(
    product_id: str,
    _: dict[str, Any] = Depends(require_admin),
    container: ServiceContainer = Depends(_container),
) -> dict[str, bool]:
    deleted = await container.product_repo.delete(product_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")
    return {"deleted": True}


@router.post("/products/import")
async def admin_bulk_import(
    items: list[dict[str, Any]],
    _: dict[str, Any] = Depends(require_admin),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    normalized = [validate_and_normalize_product(raw) for raw in items]
    saved = [await container.product_repo.upsert_by_external_id(p) for p in normalized]
    info = container.indexer.index_products(saved)
    for prod in saved:
        await container.product_repo.update(
            prod["id"],
            {"embedding_model_version": info["embedding_model_version"], "indexed_at": info["indexed_at"]},
        )
    return {"imported": len(saved), "indexed": info["indexed"]}


@router.post("/products/sync-lenskart")
async def admin_sync_lenskart(
    body: LenskartSyncRequest,
    _: dict[str, Any] = Depends(require_admin),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    if body.use_live_api and container.lenskart_client.configured:
        items = await container.lenskart_client.fetch_catalog(
            queries=body.queries,
            limit_per_query=body.limit_per_query,
            enrich_details=True,
        )
        if items and all(item.get("source") == "api.sh:lenskart" for item in items):
            await container.product_repo.delete_by_source("curated:lenskart_schema")
            container.indexer.reset_collections()
    else:
        from ai_engine.ingestion.lenskart_apish import generate_curated_lenskart_catalog

        items = generate_curated_lenskart_catalog()

    saved = [await container.product_repo.upsert_by_external_id(item) for item in items]
    if container.storage.cloud_configured:
        mirrored = []
        for prod in saved:
            updated_prod = await container.storage.mirror_product_images(
                prod,
                frontend_public_dir=container.frontend_public_dir,
            )
            persisted = await container.product_repo.update(prod["id"], {"images": updated_prod["images"]})
            mirrored.append(persisted or updated_prod)
        saved = mirrored
    if body.use_live_api and container.lenskart_client.configured:
        active = await container.product_repo.list_all_active()
        info = container.indexer.index_products(active)
    else:
        info = container.indexer.index_products(saved)
    for prod in saved:
        await container.product_repo.update(
            prod["id"],
            {"embedding_model_version": info["embedding_model_version"], "indexed_at": info["indexed_at"]},
        )
    return {
        "synced": len(saved),
        "live_apish_used": bool(body.use_live_api and container.lenskart_client.configured),
        "indexed": info["indexed"],
    }


@router.post("/products/sync-cloud-media")
async def admin_sync_cloud_media(
    _: dict[str, Any] = Depends(require_admin),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    """Mirror all active catalog product frame images & cutouts into Unified Pooled Drive."""
    if not container.storage.cloud_configured:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cloud storage credentials (CLOUD_STORAGE_API_KEY / CLOUD_STORAGE_API_SECRET) are not configured.",
        )
    active = await container.product_repo.list_all_active()
    updated_count = 0
    for prod in active:
        mirrored = await container.storage.mirror_product_images(
            prod,
            frontend_public_dir=container.frontend_public_dir,
        )
        if mirrored.get("images") != prod.get("images"):
            await container.product_repo.update(prod["id"], {"images": mirrored["images"]})
            updated_count += 1
    return {"total_products": len(active), "mirrored_products": updated_count}


@router.post("/products/reindex")
async def admin_reindex_products(
    _: dict[str, Any] = Depends(require_admin),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    active = await container.product_repo.list_all_active()
    info = container.indexer.index_products(active)
    for prod in active:
        await container.product_repo.update(
            prod["id"],
            {"embedding_model_version": info["embedding_model_version"], "indexed_at": info["indexed_at"]},
        )
    return info


@router.get("/analytics")
async def admin_analytics(
    _: dict[str, Any] = Depends(require_admin),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    db = container.db_manager.db
    products_count = await db["products"].count_documents({})
    active_products = await db["products"].count_documents({"is_active": True})
    users_count = await db["users"].count_documents({})
    conversations_count = await db["conversations"].count_documents({})
    analyses_count = await db["face_analyses"].count_documents({})
    tryon_count = await db["tryon_sessions"].count_documents({})
    logs = await container.session_repo.list_ai_logs(limit=200)

    total_cost = round(sum(float(log.get("estimated_cost_usd", 0.0)) for log in logs), 4)
    avg_latency = round(
        sum(float(log.get("latency_ms", 0.0)) for log in logs) / max(1, len(logs)),
        2,
    )
    failures = sum(1 for log in logs if log.get("status") == "failed")

    return {
        "products_total": products_count,
        "products_active": active_products,
        "users_total": users_count,
        "conversations_total": conversations_count,
        "face_analyses_total": analyses_count,
        "tryon_sessions_total": tryon_count,
        "ai_requests_recent": len(logs),
        "ai_failures_recent": failures,
        "ai_avg_latency_ms": avg_latency,
        "ai_estimated_cost_usd": total_cost,
        "embedding_backends": {
            "text": container.text_embedder.backend,
            "image": container.image_embedder.backend,
        },
    }


@router.get("/ai-logs")
async def admin_ai_logs(
    limit: int = Query(default=100, ge=1, le=500),
    _: dict[str, Any] = Depends(require_admin),
    container: ServiceContainer = Depends(_container),
) -> list[dict[str, Any]]:
    return await container.session_repo.list_ai_logs(limit=limit)
