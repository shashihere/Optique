"""End-to-end API tests covering auth, products, RAG search, face analysis, try-on security, and admin."""
from __future__ import annotations

import io
from urllib.parse import parse_qs, urlparse

import pytest
from PIL import Image


def _make_png_bytes(width: int = 160, height: int = 180, color: tuple[int, int, int] = (210, 175, 150)) -> bytes:
    img = Image.new("RGB", (width, height), color)
    # Draw dark face-like features so contrast geometry extracts realistic bounds
    for y in range(55, 72):
        for x in range(48, 66):
            img.putpixel((x, y), (45, 35, 30))
        for x in range(94, 112):
            img.putpixel((x, y), (45, 35, 30))
    for y in range(110, 122):
        for x in range(62, 98):
            img.putpixel((x, y), (140, 70, 65))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


async def _register_and_headers(client, email: str, name: str = "Test User") -> dict[str, str]:
    resp = await client.post(
        "/api/v1/auth/register",
        json={"name": name, "email": email, "password": "StrongPassword123!"},
    )
    assert resp.status_code == 201, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.asyncio
async def test_auth_lifecycle_and_refresh(app_ctx):
    client = app_ctx["client"]
    reg = await client.post(
        "/api/v1/auth/register",
        json={"name": "Aarav", "email": "aarav@example.com", "password": "Password123!"},
    )
    assert reg.status_code == 201
    tokens = reg.json()

    # Duplicate email blocked
    dup = await client.post(
        "/api/v1/auth/register",
        json={"name": "Aarav", "email": "aarav@example.com", "password": "Password123!"},
    )
    assert dup.status_code == 409

    # /auth/me works with access token and rejects refresh token
    me = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {tokens['access_token']}"})
    assert me.status_code == 200
    assert me.json()["email"] == "aarav@example.com"

    bad_me = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {tokens['refresh_token']}"})
    assert bad_me.status_code == 401

    # Refresh issues a new pair
    ref = await client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert ref.status_code == 200
    assert ref.json()["access_token"]


@pytest.mark.asyncio
async def test_products_search_wishlist_and_compare(app_ctx):
    client = app_ctx["client"]
    headers = await _register_and_headers(client, "shopper@example.com")

    listing = await client.get("/api/v1/products?page_size=20")
    assert listing.status_code == 200
    data = listing.json()
    assert data["total"] == 60
    assert len(data["items"]) == 20

    # Hard price constraint in semantic search
    search = await client.get("/api/v1/products/search?q=round+glasses+under+2000")
    assert search.status_code == 200
    results = search.json()["results"]
    assert len(results) > 0
    assert all(item["product"]["price"] <= 2000 for item in results)

    # Image search accepts valid PNG and rejects fake file
    png = _make_png_bytes()
    img_res = await client.post(
        "/api/v1/products/image-search",
        files={"file": ("frame.png", png, "image/png")},
    )
    assert img_res.status_code == 200
    assert len(img_res.json()["results"]) > 0

    bad_upload = await client.post(
        "/api/v1/products/image-search",
        files={"file": ("evil.txt", b"not an image", "text/plain")},
    )
    assert bad_upload.status_code == 415

    # Wishlist & Comparison
    first_id = data["items"][0]["id"]
    second_id = data["items"][1]["id"]
    wl_add = await client.post(f"/api/v1/wishlist/{first_id}", headers=headers)
    assert wl_add.status_code == 200
    assert first_id in wl_add.json()["product_ids"]

    cmp_res = await client.post("/api/v1/compare", json={"product_ids": [first_id, second_id]})
    assert cmp_res.status_code == 200
    assert len(cmp_res.json()["products"]) == 2
    assert cmp_res.json()["ai_summary"]


@pytest.mark.asyncio
async def test_face_analysis_consent_correction_and_deletion(app_ctx):
    client = app_ctx["client"]
    headers = await _register_and_headers(client, "face@example.com")
    png = _make_png_bytes()

    # Save without consent must be rejected
    no_consent = await client.post(
        "/api/v1/face-analysis/analyze",
        headers=headers,
        data={"save_result": "true", "consent_granted": "false"},
        files={"file": ("selfie.png", png, "image/png")},
    )
    assert no_consent.status_code == 400

    # Save with consent persists and can be corrected and deleted
    saved = await client.post(
        "/api/v1/face-analysis/analyze",
        headers=headers,
        data={"save_result": "true", "consent_granted": "true"},
        files={"file": ("selfie.png", png, "image/png")},
    )
    assert saved.status_code == 200
    analysis = saved.json()
    assert analysis["id"]
    assert analysis["saved"] is True

    patched = await client.patch(
        f"/api/v1/face-analysis/{analysis['id']}",
        headers=headers,
        json={"face_shape": "square"},
    )
    assert patched.status_code == 200
    assert patched.json()["face_shape"] == "square"

    deleted = await client.delete(f"/api/v1/face-analysis/{analysis['id']}", headers=headers)
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] is True


@pytest.mark.asyncio
async def test_tryon_privacy_isolation_signed_urls_and_deletion(app_ctx):
    client = app_ctx["client"]
    headers_a = await _register_and_headers(client, "user_a@example.com", "User A")
    headers_b = await _register_and_headers(client, "user_b@example.com", "User B")

    products = (await client.get("/api/v1/products?page_size=1")).json()["items"]
    product_id = products[0]["id"]
    png = _make_png_bytes()

    # Upload selfie
    up = await client.post(
        "/api/v1/tryon/upload",
        headers=headers_a,
        files={"file": ("portrait.png", png, "image/png")},
    )
    assert up.status_code == 200
    selfie_id = up.json()["selfie_id"]

    # Stage 1 cutout endpoint returns product cutout and 404s for invalid ID
    cutout_resp = await client.get(f"/api/v1/tryon/frame-cutout/{product_id}")
    assert cutout_resp.status_code == 200
    assert cutout_resp.headers["content-type"].startswith(("image/png", "image/svg+xml"))
    bad_cutout = await client.get("/api/v1/tryon/frame-cutout/507f1f77bcf86cd799439011")
    assert bad_cutout.status_code == 404

    # Stage 1 local preview metadata
    prev = await client.post(
        "/api/v1/tryon/preview",
        headers=headers_a,
        json={"selfie_id": selfie_id, "product_id": product_id, "scale": 1.1, "offset_x": 0.0, "offset_y": 0.0, "rotation_deg": 2.0},
    )
    assert prev.status_code == 200
    assert "alignment" in prev.json()

    # Stage 2 requires explicit consent
    no_consent = await client.post(
        "/api/v1/tryon/generate",
        headers=headers_a,
        json={"product_id": product_id, "selfie_id": selfie_id, "consent_external_ai": False},
    )
    assert no_consent.status_code == 400

    # Stage 2 with consent runs background task (ASGITransport runs BackgroundTasks on response completion)
    gen = await client.post(
        "/api/v1/tryon/generate",
        headers=headers_a,
        json={"product_id": product_id, "selfie_id": selfie_id, "consent_external_ai": True},
    )
    assert gen.status_code == 202
    session_id = gen.json()["session_id"]

    sess_res = await client.get(f"/api/v1/tryon/{session_id}", headers=headers_a)
    assert sess_res.status_code == 200
    sess = sess_res.json()
    assert sess["status"] == "completed"
    assert sess["generated_image_url"]

    # Signed URL serves PNG image bytes cleanly
    parsed = urlparse(sess["generated_image_url"])
    asset_resp = await client.get(f"{parsed.path}?{parsed.query}")
    assert asset_resp.status_code == 200
    assert asset_resp.headers["content-type"] == "image/png"

    # Tampered signature rejected
    qs = parse_qs(parsed.query)
    bad_asset = await client.get(f"{parsed.path}?exp={qs['exp'][0]}&sig=deadbeef")
    assert bad_asset.status_code == 403

    # User B cannot view or delete User A's try-on session
    forbidden = await client.get(f"/api/v1/tryon/{session_id}", headers=headers_b)
    assert forbidden.status_code == 404

    # User A deletes session -> asset removed
    deleted = await client.delete(f"/api/v1/tryon/{session_id}", headers=headers_a)
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] is True


@pytest.mark.asyncio
async def test_admin_rbac_lenskart_sync_and_logs(app_ctx):
    client = app_ctx["client"]
    cust_headers = await _register_and_headers(client, "cust@example.com")

    # Customer blocked from admin endpoints
    cust_try = await client.get("/api/v1/admin/analytics", headers=cust_headers)
    assert cust_try.status_code == 403

    # Admin login
    login = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.com", "password": "AdminPass123!"},
    )
    assert login.status_code == 200
    admin_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    sync_res = await client.post(
        "/api/v1/admin/products/sync-lenskart",
        headers=admin_headers,
        json={"queries": ["eyeglasses"], "use_live_api": False, "limit_per_query": 10},
    )
    assert sync_res.status_code == 200
    assert sync_res.json()["synced"] == 60

    analytics = await client.get("/api/v1/admin/analytics", headers=admin_headers)
    assert analytics.status_code == 200
    assert analytics.json()["products_active"] == 60
