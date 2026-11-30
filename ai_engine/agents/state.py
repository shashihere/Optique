"""LangGraph StylistState definition."""
from __future__ import annotations

from typing import Any, TypedDict


class StylistState(TypedDict, total=False):
    user_id: str
    conversation_id: str
    messages: list[dict[str, Any]]
    user_query: str
    intent: str
    preferences: dict[str, Any]
    extracted_filters: dict[str, Any]
    face_analysis: dict[str, Any] | None
    retrieved_products: list[dict[str, Any]]
    selected_product_ids: list[str]
    last_product_ids: list[str]
    tool_trace: list[str]
    suggested_action: dict[str, Any] | None
    comparison_summary: dict[str, Any] | None
    model_used: str
    response: str
