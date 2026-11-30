"""Compiled LangGraph state machine for the Lensly AI Stylist."""
from __future__ import annotations

from typing import Any

from langgraph.graph import END, START, StateGraph

from ai_engine.agents.nodes import make_stylist_nodes
from ai_engine.agents.state import StylistState
from ai_engine.agents.tools import StylistToolset
from ai_engine.providers.llm_provider import LLMProvider


def build_stylist_graph(toolset: StylistToolset, llm_provider: LLMProvider) -> Any:
    """Compile the multi-node, tool-using LangGraph stylist workflow."""
    nodes = make_stylist_nodes(toolset, llm_provider)

    builder = StateGraph(StylistState)
    builder.add_node("understand_query", nodes["understand_query"])
    builder.add_node("extract_preferences", nodes["extract_preferences"])
    builder.add_node("load_user_context", nodes["load_user_context"])
    builder.add_node("conversational_chat", nodes["conversational_chat"])
    builder.add_node("search_products", nodes["search_products"])
    builder.add_node("compare_products", nodes["compare_products"])
    builder.add_node("action_tryon", nodes["action_tryon"])
    builder.add_node("action_wishlist", nodes["action_wishlist"])
    builder.add_node("action_similar", nodes["action_similar"])
    builder.add_node("generate_response", nodes["generate_response"])
    builder.add_node("validate_product_references", nodes["validate_product_references"])

    builder.add_edge(START, "understand_query")
    builder.add_edge("understand_query", "extract_preferences")
    builder.add_edge("extract_preferences", "load_user_context")

    builder.add_conditional_edges(
        "load_user_context",
        nodes["route_intent"],
        {
            "conversational_chat": "conversational_chat",
            "search_products": "search_products",
            "compare_products": "compare_products",
            "action_tryon": "action_tryon",
            "action_wishlist": "action_wishlist",
            "action_similar": "action_similar",
        },
    )

    for branch in ("conversational_chat", "search_products", "compare_products", "action_tryon", "action_wishlist", "action_similar"):
        builder.add_edge(branch, "generate_response")

    builder.add_edge("generate_response", "validate_product_references")
    builder.add_edge("validate_product_references", END)

    return builder.compile()
