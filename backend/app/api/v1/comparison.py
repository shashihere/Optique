"""Side-by-side frame comparison and AI summary endpoint."""
from __future__ import annotations

import json
import time
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, status

from ai_engine.prompts.templates import COMPARISON_SYSTEM_PROMPT
from backend.app.core.dependencies import get_optional_user
from backend.app.schemas import CompareRequest
from backend.app.services.container import ServiceContainer

router = APIRouter(prefix="/compare", tags=["comparison"])


def _container(request: Request) -> ServiceContainer:
    return request.app.state.container


async def build_comparison_payload(
    product_ids: list[str],
    container: ServiceContainer,
    user_id: str | None = None,
) -> dict[str, Any]:
    products = await container.product_repo.get_by_ids(product_ids, active_only=True)
    if len(products) < 2:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="At least two valid active products are required")

    cheapest = min(products, key=lambda p: int(p["price"]))
    highest_rated = max(products, key=lambda p: float(p.get("rating", 0.0)))
    widest = max(products, key=lambda p: int(p.get("specifications", {}).get("frame_width_mm", 138)))
    narrowest = min(products, key=lambda p: int(p.get("specifications", {}).get("frame_width_mm", 138)))

    highlights = [
        f"Most affordable: {cheapest['name']} at ₹{cheapest['price']:,}.",
        f"Highest customer rating: {highest_rated['name']} ({highest_rated.get('rating', 4.5)}★).",
        f"Width range: {narrowest['specifications'].get('frame_width_mm')} mm ({narrowest['name']}) to {widest['specifications'].get('frame_width_mm')} mm ({widest['name']}).",
    ]

    start = time.perf_counter()
    compact = [
        {
            "id": p["id"],
            "name": p["name"],
            "brand": p["brand"],
            "price": p["price"],
            "category": p["category"],
            "rating": p.get("rating"),
            "specifications": p.get("specifications"),
            "tags": p.get("tags"),
        }
        for p in products
    ]
    llm_resp = await container.llm_provider.generate(
        [
            {"role": "system", "content": COMPARISON_SYSTEM_PROMPT},
            {"role": "user", "content": f"Compare these eyewear frames:\n{json.dumps(compact)}"},
        ],
        temperature=0.2,
    )
    summary = llm_resp.content or " ".join(highlights)
    await container.session_repo.log_ai_event(
        feature="comparison",
        user_id=user_id,
        model=llm_resp.model_used,
        status="degraded" if llm_resp.error else "completed",
        latency_ms=(time.perf_counter() - start) * 1000,
        error=llm_resp.error,
    )

    return {
        "products": products,
        "highlights": highlights,
        "ai_summary": summary,
    }


@router.post("")
async def compare_frames(
    body: CompareRequest,
    current_user: dict[str, Any] | None = Depends(get_optional_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    return await build_comparison_payload(
        body.product_ids,
        container,
        user_id=current_user["id"] if current_user else None,
    )
