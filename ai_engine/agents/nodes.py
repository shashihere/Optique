"""LangGraph workflow nodes for the Lensly AI Eyewear Stylist."""
from __future__ import annotations

import re
import time
from typing import Any

from ai_engine.agents.state import StylistState
from ai_engine.agents.tools import StylistToolset
from ai_engine.prompts.templates import STYLIST_SYSTEM_PROMPT
from ai_engine.providers.llm_provider import LLMProvider
from ai_engine.rag.context_builder import build_grounded_context, validate_product_references
from ai_engine.retrieval.hybrid_search import extract_query_constraints

ORDINAL_MAP = {
    "first": 0,
    "1st": 0,
    "second": 1,
    "2nd": 1,
    "third": 2,
    "3rd": 2,
    "fourth": 3,
    "4th": 3,
}

_CONVERSATIONAL_EXACT = {
    "hi",
    "hii",
    "hiii",
    "hello",
    "hey",
    "heyy",
    "hola",
    "namaste",
    "good morning",
    "good afternoon",
    "good evening",
    "thanks",
    "thank you",
    "thx",
    "ty",
    "ok",
    "okay",
    "cool",
    "great",
    "help",
    "what can you do",
    "who are you",
    "how are you",
}

_EYEWEAR_KEYWORDS = {
    "frame",
    "frames",
    "glass",
    "glasses",
    "eyeglass",
    "eyeglasses",
    "sunglass",
    "sunglasses",
    "aviator",
    "round",
    "square",
    "rectangle",
    "rectangular",
    "cat",
    "geometric",
    "oval",
    "black",
    "brown",
    "gold",
    "silver",
    "tortoise",
    "transparent",
    "under",
    "below",
    "budget",
    "office",
    "daily",
    "computer",
    "reading",
    "compare",
    "try",
    "wishlist",
    "suggest",
    "recommend",
    "find",
    "show",
    "cheaper",
    "lightweight",
    "titanium",
    "acetate",
    "tr90",
}


def is_conversational_query(query: str) -> bool:
    """Return True when the user sent a greeting or meta prompt rather than a frame search."""
    normalized = re.sub(r"[^\w\s]", "", query.lower()).strip()
    if not normalized:
        return True
    if normalized in _CONVERSATIONAL_EXACT:
        return True
    words = normalized.split()
    return (
        len(words) <= 4
        and not re.search(r"\d", normalized)
        and not any(w in _EYEWEAR_KEYWORDS for w in words)
        and words[0] in {"hi", "hii", "hiii", "hello", "hey", "heyy", "thanks", "thank"}
    )


def resolve_ordinal_ids(query: str, last_product_ids: list[str]) -> list[str]:
    """Resolve references like 'first and third' or 'second option' against previous recommendations."""
    if not last_product_ids:
        return []
    lower = query.lower()
    found: list[str] = []
    for token, idx in ORDINAL_MAP.items():
        if re.search(rf"\b{re.escape(token)}\b", lower) and idx < len(last_product_ids):
            pid = last_product_ids[idx]
            if pid not in found:
                found.append(pid)
    return found


def make_stylist_nodes(toolset: StylistToolset, llm_provider: LLMProvider) -> dict[str, Any]:
    """Build node callables bound to the request toolset and LLM provider."""

    async def understand_query(state: StylistState) -> dict[str, Any]:
        query = state.get("user_query", "").strip()
        lower = query.lower()
        last_ids = state.get("last_product_ids", [])
        selected = resolve_ordinal_ids(query, last_ids)

        if any(w in lower for w in ("try on", "try-on", "try the", "on my photo", "selfie")):
            intent = "tryon"
        elif any(w in lower for w in ("compare", "vs", "versus", "difference between")):
            intent = "compare"
        elif any(w in lower for w in ("wishlist", "save this", "save the", "bookmark")):
            intent = "wishlist"
        elif any(w in lower for w in ("similar", "cheaper", "alternative", "like the")):
            intent = "similar"
        elif any(w in lower for w in ("detail", "spec", "dimension", "width", "tell me more about")):
            intent = "details"
        elif is_conversational_query(query):
            intent = "greeting"
        else:
            intent = "search"

        if not selected and last_ids and intent in ("tryon", "wishlist", "similar", "details"):
            selected = [last_ids[0]]
        if intent == "compare" and len(selected) < 2 and len(last_ids) >= 2:
            selected = last_ids[:2]

        return {
            "intent": intent,
            "selected_product_ids": selected,
            "tool_trace": list(state.get("tool_trace", [])) + ["understand_query"],
        }

    async def extract_preferences(state: StylistState) -> dict[str, Any]:
        query = state.get("user_query", "")
        extracted = extract_query_constraints(query)
        merged_prefs = dict(state.get("preferences", {}))
        if "price_max" in extracted:
            merged_prefs["budget_max"] = extracted["price_max"]
        if "price_min" in extracted:
            merged_prefs["budget_min"] = extracted["price_min"]
        if "shape" in extracted:
            merged_prefs["preferred_shapes"] = [extracted["shape"]]
        if "color" in extracted:
            merged_prefs["preferred_colors"] = [extracted["color"]]
        if "usage" in extracted:
            merged_prefs["usage"] = extracted["usage"]
        return {
            "preferences": merged_prefs,
            "extracted_filters": extracted,
            "tool_trace": list(state.get("tool_trace", [])) + ["extract_preferences"],
        }

    async def load_user_context(state: StylistState) -> dict[str, Any]:
        user_id = state["user_id"]
        saved_prefs = await toolset.get_user_preferences(user_id)
        face_analysis = await toolset.get_face_analysis(user_id)

        # Current query preferences override stored defaults where specified
        merged = {**saved_prefs, **state.get("preferences", {})}
        trace = list(state.get("tool_trace", [])) + ["get_user_preferences", "get_face_analysis"]
        return {"preferences": merged, "face_analysis": face_analysis, "tool_trace": trace}

    def route_intent(state: StylistState) -> str:
        intent = state.get("intent", "search")
        if intent == "greeting":
            return "conversational_chat"
        if intent == "compare":
            return "compare_products"
        if intent == "tryon":
            return "action_tryon"
        if intent == "wishlist":
            return "action_wishlist"
        if intent == "similar":
            return "action_similar"
        return "search_products"

    async def conversational_chat_node(state: StylistState) -> dict[str, Any]:
        return {
            "retrieved_products": [],
            "suggested_action": None,
            "tool_trace": list(state.get("tool_trace", [])) + ["conversational_chat"],
        }

    async def search_products_node(state: StylistState) -> dict[str, Any]:
        ranked, _ = await toolset.search_products(
            query=state.get("user_query", ""),
            preferences=state.get("preferences"),
            face_analysis=state.get("face_analysis"),
            explicit_filters=state.get("extracted_filters"),
            limit=6,
        )
        return {
            "retrieved_products": ranked,
            "tool_trace": list(state.get("tool_trace", [])) + ["search_products"],
        }

    async def compare_products_node(state: StylistState) -> dict[str, Any]:
        selected = state.get("selected_product_ids", [])
        if len(selected) < 2:
            ranked, _ = await toolset.search_products(
                query=state.get("user_query", ""),
                preferences=state.get("preferences"),
                face_analysis=state.get("face_analysis"),
                limit=3,
            )
            selected = [entry["product"]["id"] for entry in ranked[:2]]
        comp = await toolset.compare_products(selected)
        hits = [
            {
                "product": p,
                "score": 1.0,
                "explanation": f"₹{p['price']:,} · {p['specifications'].get('shape')} · {p['specifications'].get('material')}",
                "score_breakdown": {},
            }
            for p in comp.get("products", [])
        ]
        return {
            "retrieved_products": hits,
            "comparison_summary": comp,
            "tool_trace": list(state.get("tool_trace", [])) + ["compare_products"],
        }

    async def action_tryon_node(state: StylistState) -> dict[str, Any]:
        selected = state.get("selected_product_ids", [])
        if not selected:
            ranked, _ = await toolset.search_products(
                query=state.get("user_query", ""),
                preferences=state.get("preferences"),
                face_analysis=state.get("face_analysis"),
                limit=1,
            )
            if ranked:
                selected = [ranked[0]["product"]["id"]]
        if not selected:
            return {
                "retrieved_products": [],
                "suggested_action": None,
                "tool_trace": list(state.get("tool_trace", [])) + ["start_virtual_tryon"],
            }
        pid = selected[0]
        action = await toolset.start_virtual_tryon(state["user_id"], pid)
        prod = await toolset.get_product_details(pid)
        hits = [{"product": prod, "score": 1.0, "explanation": "Selected for virtual try-on preview.", "score_breakdown": {}}] if prod else []
        return {
            "retrieved_products": hits,
            "suggested_action": action,
            "tool_trace": list(state.get("tool_trace", [])) + ["start_virtual_tryon"],
        }

    async def action_wishlist_node(state: StylistState) -> dict[str, Any]:
        selected = state.get("selected_product_ids", [])
        if not selected:
            return {
                "retrieved_products": [],
                "tool_trace": list(state.get("tool_trace", [])) + ["add_to_wishlist"],
            }
        pid = selected[0]
        await toolset.add_to_wishlist(state["user_id"], pid)
        prod = await toolset.get_product_details(pid)
        hits = [{"product": prod, "score": 1.0, "explanation": "Saved to your wishlist.", "score_breakdown": {}}] if prod else []
        return {
            "retrieved_products": hits,
            "suggested_action": {"type": "wishlist_added", "product_id": pid},
            "tool_trace": list(state.get("tool_trace", [])) + ["add_to_wishlist"],
        }

    async def action_similar_node(state: StylistState) -> dict[str, Any]:
        selected = state.get("selected_product_ids", [])
        extracted = state.get("extracted_filters", {})
        if not selected:
            return await search_products_node(state)
        anchor = await toolset.get_product_details(selected[0])
        price_max = extracted.get("price_max")
        if price_max is None and "cheaper" in state.get("user_query", "").lower() and anchor:
            price_max = max(500, int(anchor["price"]) - 100)
        similar = await toolset.get_similar_products(selected[0], price_max=price_max, limit=6)
        return {
            "retrieved_products": similar,
            "tool_trace": list(state.get("tool_trace", [])) + ["get_similar_products"],
        }

    async def generate_response_node(state: StylistState) -> dict[str, Any]:
        retrieved = state.get("retrieved_products", [])
        products_only = [entry["product"] for entry in retrieved if entry.get("product")]
        context_json = build_grounded_context(
            products_only,
            preferences=state.get("preferences"),
            face_analysis=state.get("face_analysis"),
        )
        intent = state.get("intent", "search")
        action = state.get("suggested_action")
        if intent == "greeting":
            instruction = (
                "Respond warmly in 1-3 concise sentences to this greeting or general question without listing products."
            )
        elif intent == "tryon" and action:
            instruction = (
                f"Virtual Try-On handoff is ready for {action.get('product_name') or 'the selected frame'}. "
                "Reply in 1-2 encouraging sentences inviting the user to click the Open Virtual Try-On button below "
                "to align on Canvas or generate an AI preview. Never claim permissions are off or try-on is blocked."
            )
        elif intent == "wishlist" and action:
            instruction = (
                "Confirm concisely in 1 sentence that the frame has been saved to their wishlist and they can open View Wishlist below."
            )
        else:
            instruction = "Respond concisely using only the provided catalog records."
        history = state.get("messages", [])[-6:]
        llm_messages: list[dict[str, Any]] = [
            {"role": "system", "content": STYLIST_SYSTEM_PROMPT},
            *[{"role": m["role"], "content": m["content"]} for m in history if m.get("role") in ("user", "assistant")],
            {
                "role": "user",
                "content": (
                    f"User request: {state.get('user_query', '')}\n"
                    f"Intent: {intent}\n"
                    f"Grounded Catalog & User Context:\n{context_json}\n"
                    f"{instruction}"
                ),
            },
        ]

        start = time.perf_counter()
        llm_resp = await llm_provider.generate(llm_messages, temperature=0.2)
        text = llm_resp.content
        model_used = llm_resp.model_used

        if not text:
            text = _build_deterministic_reply(state, products_only)
            model_used = llm_resp.model_used or "grounded-local-fallback"

        await toolset.session_repo.log_ai_event(
            feature="stylist_chat",
            user_id=state.get("user_id"),
            model=model_used,
            status="degraded" if llm_resp.rate_limited or llm_resp.error else "completed",
            latency_ms=(time.perf_counter() - start) * 1000,
            error=llm_resp.error,
        )

        return {
            "response": text,
            "model_used": model_used,
            "tool_trace": list(state.get("tool_trace", [])) + ["generate_response"],
        }

    async def validate_product_references_node(state: StylistState) -> dict[str, Any]:
        retrieved = state.get("retrieved_products", [])
        products_only = [entry["product"] for entry in retrieved if entry.get("product")]
        cleaned = validate_product_references(state.get("response", ""), products_only)
        return {
            "response": cleaned,
            "tool_trace": list(state.get("tool_trace", [])) + ["validate_product_references"],
        }

    return {
        "understand_query": understand_query,
        "extract_preferences": extract_preferences,
        "load_user_context": load_user_context,
        "route_intent": route_intent,
        "conversational_chat": conversational_chat_node,
        "search_products": search_products_node,
        "compare_products": compare_products_node,
        "action_tryon": action_tryon_node,
        "action_wishlist": action_wishlist_node,
        "action_similar": action_similar_node,
        "generate_response": generate_response_node,
        "validate_product_references": validate_product_references_node,
    }


def _build_deterministic_reply(state: StylistState, products: list[dict[str, Any]]) -> str:
    intent = state.get("intent", "search")
    action = state.get("suggested_action")
    if intent == "greeting":
        face = state.get("face_analysis")
        face_note = (
            f" I see your analyzed face shape is **{face['face_shape']}**, so I can tailor frame proportions specifically to you."
            if face and face.get("face_shape")
            else ""
        )
        return (
            f"Hi there! I'm your Lensly AI Eyewear Stylist.{face_note} "
            "Ask me to recommend frames by shape, material, or budget, compare options side-by-side, or launch Virtual Try-On."
        )
    if intent == "tryon" and action:
        return (
            f"Opening the Virtual Try-On studio for **{action.get('product_name') or 'your selected frame'}**. "
            "You can preview alignment locally on Canvas before generating a final AI preview."
        )
    if intent == "wishlist" and action and products:
        return f"Saved **{products[0]['name']}** (₹{products[0]['price']:,}) to your wishlist."
    comparison = state.get("comparison_summary")
    if intent == "compare" and comparison:
        highlights = comparison.get("highlights", [])
        bullets = "\n".join(f"- {h}" for h in highlights)
        return f"Here is a side-by-side comparison based on verified catalog specs:\n{bullets}"
    if not products:
        return (
            "I couldn't find active frames matching every constraint right now. "
            "Try loosening your price cap or exploring our round and rectangular collections."
        )

    lines: list[str] = []
    for idx, p in enumerate(products[:3], start=1):
        specs = p.get("specifications", {})
        lines.append(
            f"{idx}. **{p['name']}** ({p['brand']}) — ₹{p['price']:,}, "
            f"{specs.get('color')} {specs.get('material', '').replace('_', ' ')} {specs.get('shape')}, "
            f"{specs.get('frame_width_mm')} mm width."
        )
    face = state.get("face_analysis")
    face_note = (
        f" Styled with your {face['face_shape']} face-shape proportions in mind."
        if face and face.get("face_shape")
        else ""
    )
    return f"Here are grounded options from the Lensly catalog:{face_note}\n" + "\n".join(lines)
