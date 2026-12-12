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


def test_frame_cutout_transparency_and_front_scoring():
    import io

    from PIL import Image, ImageDraw

    from ai_engine.virtual_tryon.frame_cutout import (
        extract_transparent_frame_png,
        score_front_candidate,
    )

    # Draw a symmetrical dark eyeglass front view on solid white background
    front = Image.new("RGB", (320, 200), (255, 255, 255))
    d = ImageDraw.Draw(front)
    d.rectangle([25, 70, 145, 135], outline=(20, 20, 20), width=10)
    d.rectangle([175, 70, 295, 135], outline=(20, 20, 20), width=10)
    d.rectangle([145, 86, 175, 96], fill=(20, 20, 20))
    f_buf = io.BytesIO()
    front.save(f_buf, format="PNG")

    # Draw an asymmetrical angled shot
    side = Image.new("RGB", (320, 200), (255, 255, 255))
    ds = ImageDraw.Draw(side)
    ds.polygon([(20, 75), (220, 65), (220, 140), (20, 130)], outline=(20, 20, 20), width=10)
    s_buf = io.BytesIO()
    side.save(s_buf, format="PNG")

    front_score, front_aspect, front_sym = score_front_candidate(f_buf.getvalue())
    side_score, _, _ = score_front_candidate(s_buf.getvalue())
    assert front_aspect > 2.0
    assert front_sym < 0.05
    assert front_score < side_score

    cutout_bytes = extract_transparent_frame_png(f_buf.getvalue())
    with Image.open(io.BytesIO(cutout_bytes)) as cut:
        assert cut.mode == "RGBA"
        # Inside left clear lens center should be transparent/sheen (< 40 alpha)
        cw, ch = cut.size
        assert cut.getpixel((cw // 4, ch // 2))[3] < 40
        # Top frame rim pixel should remain opaque (> 200 alpha)
        assert cut.getpixel((cw // 4, 4))[3] > 200


def test_landmarker_skin_localization_chest_up_portrait():
    import io

    from PIL import Image, ImageDraw

    from ai_engine.face_analysis.landmarker import FaceLandmarkerService
    from ai_engine.face_analysis.tryon_overlay import compute_tryon_alignment

    # Simulate a 300x360 chest-up suit portrait: dark suit bottom, small centered skin head
    img = Image.new("RGB", (300, 360), (225, 225, 225))
    d = ImageDraw.Draw(img)
    d.rectangle([30, 230, 270, 360], fill=(25, 35, 65))  # wide navy suit shoulders
    d.ellipse([105, 85, 195, 205], fill=(210, 165, 135))  # skin face (width 90 = 0.30 of image)
    d.ellipse([122, 128, 136, 138], fill=(30, 25, 22))  # left eye
    d.ellipse([164, 128, 178, 138], fill=(30, 25, 22))  # right eye
    buf = io.BytesIO()
    img.save(buf, format="PNG")

    lm = FaceLandmarkerService()
    measurements, _ = lm.analyze_image(buf.getvalue())
    align = compute_tryon_alignment(measurements)
    # Eyes sit around y = 133/360 = 0.369, and frame matches ~0.30 head width (not 0.65 suit shoulders)
    assert 0.28 <= align["eye_y"] <= 0.44
    assert 0.24 <= align["frame_width_ratio"] <= 0.42


@pytest.mark.asyncio
async def test_frame_cutout_falls_back_to_urllib_on_httpx_403(monkeypatch):
    import io

    from PIL import Image, ImageDraw

    import ai_engine.virtual_tryon.frame_cutout as fc

    fc._CUTOUT_CACHE.clear()

    img = Image.new("RGB", (320, 140), (255, 255, 255))
    d = ImageDraw.Draw(img)
    d.rectangle([20, 35, 140, 105], outline=(25, 25, 25), width=8)
    d.rectangle([180, 35, 300, 105], outline=(25, 25, 25), width=8)
    d.rectangle([140, 50, 180, 62], fill=(25, 25, 25))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    png_sample = buf.getvalue()

    class _FakeResp:
        status_code = 403
        headers = {"content-type": "text/html"}
        content = b"Forbidden" * 40

    async def _fake_get(self, url):
        return _FakeResp()

    seen_urls: list[str] = []

    def _fake_urllib(url: str, timeout: float):
        seen_urls.append(url)
        return png_sample

    monkeypatch.setattr(fc.httpx.AsyncClient, "get", _fake_get)
    monkeypatch.setattr(fc, "_fetch_via_urllib", _fake_urllib)

    product = {
        "id": "jj_e70292_test",
        "images": {
            "primary": "https://static5.lenskart.com/item_002_angle.png",
            "gallery": [
                "https://static5.lenskart.com/item_003_back.png",
                "https://static5.lenskart.com/item_001_front.png",
            ],
            "tryon_asset": "/frames/square-tortoise.svg",
        },
    }
    resolved = await fc.resolve_product_frame_cutout(product)
    assert resolved is not None
    data, media_type = resolved
    assert media_type == "image/png"
    assert len(data) > 256
    assert seen_urls == ["https://static5.lenskart.com/item_001_front.png"]


@pytest.mark.asyncio
async def test_frame_cutout_prefers_pregenerated_local_cutout(tmp_path):
    import ai_engine.virtual_tryon.frame_cutout as fc

    fc._CUTOUT_CACHE.clear()
    cutouts_dir = tmp_path / "cutouts"
    cutouts_dir.mkdir(parents=True)
    expected = b"\x89PNG\r\n\x1a\nLOCAL_CUTOUT_BYTES"
    (cutouts_dir / "prod_local_1.png").write_bytes(expected)

    resolved = await fc.resolve_product_frame_cutout(
        {"id": "prod_local_1", "images": {"primary": "https://invalid.example.com/a.jpg", "gallery": []}},
        frontend_public_dir=tmp_path,
    )
    assert resolved == (expected, "image/png")


@pytest.mark.asyncio
async def test_openai_image_provider_falls_back_from_missing_model_to_gpt_image_2(monkeypatch):
    import base64
    import io
    from types import SimpleNamespace

    import openai
    from PIL import Image

    from ai_engine.providers.image_provider import OpenAIImageProvider

    face_buf = io.BytesIO()
    Image.new("RGB", (64, 64), (200, 170, 140)).save(face_buf, format="PNG")
    frame_buf = io.BytesIO()
    Image.new("RGBA", (64, 24), (20, 20, 20, 255)).save(frame_buf, format="PNG")
    out_buf = io.BytesIO()
    Image.new("RGB", (64, 64), (200, 170, 140)).save(out_buf, format="PNG")
    out_b64 = base64.b64encode(out_buf.getvalue()).decode()

    calls = []

    class _FakeImages:
        async def edit(self, *, model, image, prompt, quality):
            calls.append((model, len(image) if isinstance(image, list) else 1))
            if model == "gpt-image-1":
                raise RuntimeError("Error code: 400 - The model 'gpt-image-1' does not exist.")
            return SimpleNamespace(data=[SimpleNamespace(b64_json=out_b64, url=None)], _request_id="req_123")

    class _FakeClient:
        def __init__(self, **kwargs):
            self.images = _FakeImages()

    monkeypatch.setattr(openai, "AsyncOpenAI", _FakeClient)

    provider = OpenAIImageProvider(api_key="sk-test", model="gpt-image-1", quality="medium")
    res = await provider.edit_image(face_buf.getvalue(), frame_buf.getvalue(), "Place frame on face")
    assert res.model_used == "gpt-image-2"
    assert res.fallback_used is False
    assert calls == [("gpt-image-1", 2), ("gpt-image-2", 2)]




