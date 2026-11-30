"""AI engine unit & integration tests: api.sh normalization, hybrid RRF, OpenRouter fallback, LangGraph stylist, and evals."""
from __future__ import annotations

import httpx
import pytest

from ai_engine.evaluation.eval_runner import evaluate_retrieval
from ai_engine.ingestion.lenskart_apish import ApiShLenskartClient, normalize_apish_product
from ai_engine.providers.llm_provider import OpenRouterProvider
from ai_engine.rag.context_builder import validate_product_references
from ai_engine.retrieval.hybrid_search import extract_query_constraints, reciprocal_rank_fusion


def test_apish_lenskart_normalization_matches_openapi_schema():
    raw_search_item = {
        "id": "151055",
        "brand": "Vincent Chase",
        "model": "VC S14459",
        "name": "Tortoise Square Full Rim Sunglasses",
        "title": "Vincent Chase Athleisure",
        "type": "Sunglasses",
        "url": "https://www.lenskart.com/vincent-chase-vc-s14459-c2-sunglasses.html",
        "price": 900,
        "mrp": 1500,
        "currency": "INR",
        "rating": 4.85,
        "ratings_count": 5756,
        "frame_type": "full_rim",
        "frame_size": "Wide",
        "frame_width": "142 mm",
        "frame_color": "Tortoise",
        "in_stock": True,
        "image": "https://static5.lenskart.com/example.jpg",
        "images": ["https://static5.lenskart.com/example.jpg"],
    }
    norm = normalize_apish_product(raw_search_item)
    assert norm["external_id"] == "lenskart_151055"
    assert norm["source"] == "api.sh:lenskart"
    assert norm["category"] == "sunglasses"
    assert norm["specifications"]["shape"] == "square"
    assert norm["specifications"]["color"] == "tortoise"
    assert norm["specifications"]["frame_width_mm"] == 142
    assert norm["price"] == 900


def test_apish_lenskart_parses_frame_dimensions_and_rectangle_color():
    raw_detail_item = {
        "id": "207671",
        "brand": "Lenskart Hustlr",
        "name": "Dark Night Full Rim Lenskart Hustlr Eyeglasses",
        "type": "Eyeglasses",
        "price": 1200,
        "frame_color": "Dark Night",
        "specifications": [
            {
                "group": "general",
                "items": [
                    {"name": "Frame Width", "value": "139 mm"},
                    {"name": "Frame Dimensions", "value": "50-20-150"},
                    {"name": "Frame Material", "value": "TR90"},
                ],
            },
            {
                "group": "technical",
                "items": [
                    {"name": "Frame Shape", "value": "Rectangle"},
                ],
            },
        ],
    }
    norm = normalize_apish_product(raw_detail_item)
    assert norm["specifications"]["shape"] == "rectangular"
    assert norm["specifications"]["color"] == "black"
    assert norm["specifications"]["material"] == "tr90"
    assert norm["specifications"]["frame_width_mm"] == 139
    assert norm["specifications"]["lens_width_mm"] == 50
    assert norm["specifications"]["bridge_width_mm"] == 20
    assert norm["specifications"]["temple_length_mm"] == 150


@pytest.mark.asyncio
async def test_apish_client_uses_x_api_key_and_parses_response(monkeypatch):
    seen_headers = {}
    seen_url = ""

    class MockAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, url, params=None, headers=None):
            nonlocal seen_headers, seen_url
            seen_url = url
            seen_headers = headers or {}
            return httpx.Response(
                200,
                json={
                    "products": [
                        {
                            "id": "209536",
                            "brand": "Vincent Chase",
                            "name": "Geometric Full Rim Sunglasses",
                            "type": "Sunglasses",
                            "price": 900,
                            "frame_width": "142 mm",
                            "frame_color": "Black",
                            "in_stock": True,
                        }
                    ]
                },
                request=httpx.Request("GET", url),
            )

    monkeypatch.setattr(httpx, "AsyncClient", MockAsyncClient)
    client = ApiShLenskartClient(api_key="ash_live_test_key", base_url="https://api.api.sh")
    items = await client.fetch_catalog(queries=["sunglasses"], limit_per_query=5)
    assert seen_url == "https://api.api.sh/lenskart/v1/search"
    assert seen_headers["x-api-key"] == "ash_live_test_key"
    assert len(items) == 1
    assert items[0]["external_id"] == "lenskart_209536"


def test_query_constraint_extraction_and_rrf():
    constraints = extract_query_constraints("I want lightweight black rectangular glasses for office under ₹2000")
    assert constraints["price_max"] == 2000
    assert constraints["shape"] == "rectangular"
    assert constraints["color"] == "black"
    assert "office" in constraints["usage"]

    fused = reciprocal_rank_fusion(
        [{"product_id": "a"}, {"product_id": "b"}, {"product_id": "c"}],
        [{"product_id": "b"}, {"product_id": "a"}],
    )
    assert fused[0]["product_id"] in ("a", "b")
    assert fused[-1]["product_id"] == "c"


@pytest.mark.asyncio
async def test_openrouter_rate_limit_fallback_and_degraded_mode(monkeypatch):
    calls = []

    class MockAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url, headers=None, json=None):
            calls.append(json["model"])
            if json["model"] == "primary-free":
                return httpx.Response(429, json={"error": "rate limit"}, request=httpx.Request("POST", url))
            return httpx.Response(
                200,
                json={"model": "fallback-free", "choices": [{"message": {"content": "Grounded recommendation"}}]},
                request=httpx.Request("POST", url),
            )

    monkeypatch.setattr(httpx, "AsyncClient", MockAsyncClient)
    provider = OpenRouterProvider(
        api_key="or-test",
        primary_model="primary-free",
        fallback_model="fallback-free",
    )
    resp = await provider.generate([{"role": "user", "content": "Hello"}])
    assert calls == ["primary-free", "fallback-free"]
    assert resp.fallback_used is True
    assert resp.content == "Grounded recommendation"


@pytest.mark.asyncio
async def test_openrouter_fallback_on_empty_content(monkeypatch):
    calls: list[str] = []

    class MockEmptyPrimaryClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url, headers=None, json=None):
            calls.append(json["model"])
            if json["model"] == "primary-free":
                return httpx.Response(
                    200,
                    json={"model": "primary-free", "choices": [{"message": {"content": ""}}]},
                    request=httpx.Request("POST", url),
                )
            return httpx.Response(
                200,
                json={"model": "fallback-free", "choices": [{"message": {"content": "Fallback reply"}}]},
                request=httpx.Request("POST", url),
            )

    monkeypatch.setattr(httpx, "AsyncClient", MockEmptyPrimaryClient)
    provider = OpenRouterProvider(
        api_key="or-test",
        primary_model="primary-free",
        fallback_model="fallback-free",
    )
    resp = await provider.generate([{"role": "user", "content": "Hi"}])
    assert calls == ["primary-free", "fallback-free"]
    assert resp.fallback_used is True
    assert resp.content == "Fallback reply"


@pytest.mark.asyncio
async def test_langgraph_stylist_multiturn_and_eval_runner(app_ctx):
    client = app_ctx["client"]
    container = app_ctx["container"]

    reg = await client.post(
        "/api/v1/auth/register",
        json={"name": "Stylist User", "email": "stylist@example.com", "password": "Password123!"},
    )
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    # Greeting turn: should not trigger bogus catalog dump
    t0 = await client.post(
        "/api/v1/stylist/chat",
        headers=headers,
        json={"message": "hii"},
    )
    assert t0.status_code == 200
    d0 = t0.json()
    assert d0["intent"] == "greeting"
    assert d0["products"] == []
    assert "conversational_chat" in d0["tool_trace"]

    # Turn 1: Search
    t1 = await client.post(
        "/api/v1/stylist/chat",
        headers=headers,
        json={"message": "I need rectangular glasses for office use under ₹2500"},
    )
    assert t1.status_code == 200
    d1 = t1.json()
    assert d1["intent"] == "search"
    assert len(d1["products"]) > 0
    assert all(p["product"]["price"] <= 2500 for p in d1["products"])

    # Turn 2: Compare ordinal references
    t2 = await client.post(
        "/api/v1/stylist/chat",
        headers=headers,
        json={"message": "Compare the first and second", "conversation_id": d1["conversation_id"]},
    )
    assert t2.status_code == 200
    assert t2.json()["intent"] == "compare"
    assert "compare_products" in t2.json()["tool_trace"]

    # Turn 3: Try-on handoff
    t3 = await client.post(
        "/api/v1/stylist/chat",
        headers=headers,
        json={"message": "Try the first one on my photo", "conversation_id": d1["conversation_id"]},
    )
    assert t3.status_code == 200
    assert t3.json()["intent"] == "tryon"
    assert t3.json()["suggested_action"]["type"] == "open_virtual_tryon"

    # Reference validator strips unknown ObjectIds
    cleaned = validate_product_references(
        "Check 507f1f77bcf86cd799439011 or valid item.",
        [d1["products"][0]["product"]],
    )
    assert "507f1f77bcf86cd799439011" not in cleaned

    # Retrieval evaluation suite
    active = await container.product_repo.list_all_active()
    by_id = {p["id"]: p for p in active}
    report = evaluate_retrieval(container.hybrid_searcher, by_id)
    assert report["hybrid"]["queries_evaluated"] >= 10
    assert report["hybrid"]["precision_at_5"] > 0.5
