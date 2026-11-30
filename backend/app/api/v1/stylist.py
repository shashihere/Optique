"""AI Stylist conversation, recommendation, and comparison endpoints."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, status

from backend.app.api.v1.comparison import build_comparison_payload
from backend.app.core.dependencies import get_current_user, get_optional_user
from backend.app.schemas import (
    CompareRequest,
    ConversationDetail,
    ConversationSummary,
    StylistChatRequest,
    StylistChatResponse,
    StylistRecommendRequest,
)
from backend.app.services.container import ServiceContainer

router = APIRouter(prefix="/stylist", tags=["stylist"])


def _container(request: Request) -> ServiceContainer:
    return request.app.state.container


@router.post("/chat", response_model=StylistChatResponse)
async def chat_with_stylist(
    body: StylistChatRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    user_id = current_user["id"]
    conv: dict[str, Any] | None = None
    if body.conversation_id:
        conv = await container.session_repo.get_conversation(body.conversation_id)
        if not conv or conv.get("user_id") != user_id:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")
    else:
        conv = await container.session_repo.create_conversation(user_id=user_id, title=body.message)

    history = conv.get("messages", [])
    last_product_ids: list[str] = []
    for msg in reversed(history):
        if msg.get("role") == "assistant" and msg.get("product_ids"):
            last_product_ids = list(msg["product_ids"])
            break

    initial_state = {
        "user_id": user_id,
        "conversation_id": conv["id"],
        "messages": history,
        "user_query": body.message,
        "preferences": conv.get("extracted_preferences", {}),
        "last_product_ids": last_product_ids,
        "tool_trace": [],
    }

    result = await container.stylist_graph.ainvoke(initial_state)
    retrieved = result.get("retrieved_products", [])
    product_ids = [entry["product"]["id"] for entry in retrieved if entry.get("product")]

    await container.session_repo.append_conversation_messages(
        conv["id"],
        [
            {"role": "user", "content": body.message},
            {"role": "assistant", "content": result.get("response", ""), "product_ids": product_ids},
        ],
        extracted_preferences=result.get("preferences", {}),
    )

    return {
        "conversation_id": conv["id"],
        "intent": result.get("intent", "search"),
        "reply": result.get("response", ""),
        "products": retrieved,
        "extracted_preferences": result.get("extracted_filters", {}),
        "tool_trace": result.get("tool_trace", []),
        "suggested_action": result.get("suggested_action"),
        "model_used": result.get("model_used", ""),
    }


@router.get("/conversations", response_model=list[ConversationSummary])
async def list_conversations(
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> list[dict[str, Any]]:
    convs = await container.session_repo.list_conversations(current_user["id"])
    return [
        {
            "id": c["id"],
            "title": c.get("title", "Stylist Chat"),
            "message_count": len(c.get("messages", [])),
            "updated_at": c["updated_at"],
        }
        for c in convs
    ]


@router.get("/conversations/{conversation_id}", response_model=ConversationDetail)
async def get_conversation(
    conversation_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    conv = await container.session_repo.get_conversation(conversation_id)
    if not conv or conv.get("user_id") != current_user["id"]:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")
    return conv


@router.delete("/conversations/{conversation_id}")
async def delete_conversation(
    conversation_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, bool]:
    conv = await container.session_repo.get_conversation(conversation_id)
    if not conv or conv.get("user_id") != current_user["id"]:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")
    deleted = await container.session_repo.delete_conversation(conversation_id)
    return {"deleted": deleted}


@router.post("/recommend")
async def get_recommendations(
    body: StylistRecommendRequest,
    current_user: dict[str, Any] | None = Depends(get_optional_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    explicit: dict[str, Any] = {}
    if body.budget_max is not None:
        explicit["price_max"] = body.budget_max
    if body.shape:
        explicit["shape"] = body.shape
    if body.color:
        explicit["color"] = body.color
    if body.category:
        explicit["category"] = body.category

    prefs = current_user.get("preferences") if current_user else None
    face_analysis = (
        await container.session_repo.get_latest_face_analysis(current_user["id"])
        if current_user
        else None
    )
    ranked, extracted = await container.recommendation_engine.recommend(
        query=body.query,
        preferences=prefs,
        face_analysis=face_analysis,
        explicit_filters=explicit or None,
        limit=body.limit,
    )
    return {"results": ranked, "extracted_filters": extracted, "face_shape": face_analysis.get("face_shape") if face_analysis else None}


@router.post("/compare")
async def stylist_compare(
    body: CompareRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    return await build_comparison_payload(body.product_ids, container, user_id=current_user["id"])
