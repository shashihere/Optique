"""Tests for Unified Pooled Drive cloud media storage integration (images, videos, cutouts, try-on)."""
from __future__ import annotations

import io
from pathlib import Path

import pytest
from PIL import Image

from backend.app.core.cloud_media import CloudDriveClient, extract_media_url


def _make_png_bytes(width: int = 128, height: int = 128) -> bytes:
    img = Image.new("RGB", (width, height), (210, 175, 150))
    for y in range(40, 52):
        for x in range(36, 48):
            img.putpixel((x, y), (40, 30, 25))
        for x in range(80, 92):
            img.putpixel((x, y), (40, 30, 25))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_cloud_client_config_and_url_extraction() -> None:
    placeholder = CloudDriveClient(
        upload_url="https://drive-edge-cache.karan9302451907.workers.dev/api/v1/media/upload",
        api_key="cld_live_test",
        api_secret="sec_live_your_api_secret_here",
    )
    assert placeholder.configured is False

    valid = CloudDriveClient(
        upload_url="https://drive-edge-cache.karan9302451907.workers.dev/api/v1/media/upload",
        api_key="cld_live_test",
        api_secret="sec_live_real_secret_value",
    )
    assert valid.configured is True

    assert extract_media_url({"url": "https://cdn.example.com/a.png"}) == "https://cdn.example.com/a.png"
    assert extract_media_url({"data": {"cdnUrl": "https://cdn.example.com/b.mp4"}}) == "https://cdn.example.com/b.mp4"
    assert extract_media_url({"file": {"public_url": "https://cdn.example.com/c.webp"}}) == "https://cdn.example.com/c.webp"
    assert extract_media_url(
        {
            "url": "http://137.23.42.121.nip.io/api/v1/media/frames/demo.png",
            "secure_url": "https://137.23.42.121.nip.io/api/v1/media/frames/demo.png",
        },
        upload_url="https://drive-edge-cache.karan9302451907.workers.dev/api/v1/media/upload",
    ) == "https://drive-edge-cache.karan9302451907.workers.dev/api/v1/media/frames/demo.png"
    assert extract_media_url({"status": "ok"}) is None


@pytest.mark.asyncio
async def test_media_upload_images_videos_and_tryon_cloud_persistence(app_ctx, tmp_path: Path, monkeypatch) -> None:
    client = app_ctx["client"]
    container = app_ctx["container"]
    storage = container.storage

    # Register test user & log in admin
    reg = await client.post(
        "/api/v1/auth/register",
        json={"name": "Cloud Tester", "email": "cloud@example.com", "password": "StrongPassword123!"},
    )
    assert reg.status_code == 201
    user_headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    admin_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.com", "password": "AdminPass123!"},
    )
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

    # Wire mock CloudDriveClient onto container.storage
    stored_objects: dict[str, bytes] = {}
    recorded_uploads: list[dict[str, str]] = []

    storage.cloud.api_key = "cld_live_test"
    storage.cloud.api_secret = "sec_live_real_secret_value"

    async def fake_upload_bytes(*, data: bytes, filename: str, content_type: str, folder: str = "backend-uploads", tags: str = "automated,sync"):
        url = f"https://drive-edge-cache.karan9302451907.workers.dev/media/{folder}/{filename}"
        stored_objects[url] = data
        recorded_uploads.append({"folder": folder, "tags": tags, "content_type": content_type, "url": url})
        return {"url": url, "raw": {"url": url, "folder": folder}}

    async def fake_fetch_bytes(url: str) -> bytes:
        return stored_objects[url]

    monkeypatch.setattr(storage.cloud, "upload_bytes", fake_upload_bytes)
    monkeypatch.setattr(storage.cloud, "fetch_bytes", fake_fetch_bytes)

    # 1. Generic /media/status + /media/upload for video (MP4) and image (PNG)
    status_res = await client.get("/api/v1/media/status")
    assert status_res.status_code == 200
    assert status_res.json()["cloud_configured"] is True

    mp4_bytes = b"\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom"
    vid_res = await client.post(
        "/api/v1/media/upload",
        headers=user_headers,
        data={"folder": "videos", "tags": "optique,demo"},
        files={"file": ("promo.mp4", mp4_bytes, "video/mp4")},
    )
    assert vid_res.status_code == 200, vid_res.text
    vid_json = vid_res.json()
    assert vid_json["kind"] == "video"
    assert vid_json["cloud_stored"] is True
    assert "/videos/" in vid_json["url"]

    bad_vid = await client.post(
        "/api/v1/media/upload",
        headers=user_headers,
        data={"folder": "videos"},
        files={"file": ("script.exe", b"mz...", "application/octet-stream")},
    )
    assert bad_vid.status_code == 415

    # 2. Try-on selfie + Stage 2 generation store directly to cloud URLs & recover when local file removed
    products = (await client.get("/api/v1/products?page_size=1")).json()["items"]
    product_id = products[0]["id"]
    png = _make_png_bytes()

    up = await client.post(
        "/api/v1/tryon/upload",
        headers=user_headers,
        files={"file": ("selfie.png", png, "image/png")},
    )
    assert up.status_code == 200
    up_json = up.json()
    assert up_json["cloud_url"].startswith("https://drive-edge-cache.")
    assert up_json["preview_url"] == up_json["cloud_url"]

    # Delete local private files to prove ephemeral disk loss falls back cleanly to cloud URL
    for p in Path(storage.root).rglob("*"):
        if p.is_file():
            p.unlink()

    gen = await client.post(
        "/api/v1/tryon/generate",
        headers=user_headers,
        json={"product_id": product_id, "selfie_id": up_json["selfie_id"], "consent_external_ai": True},
    )
    assert gen.status_code == 202
    sess = (await client.get(f"/api/v1/tryon/{gen.json()['session_id']}", headers=user_headers)).json()
    assert sess["status"] == "completed"
    assert sess["generated_image_url"].startswith("https://drive-edge-cache.")
    assert "/tryon-outputs/" in sess["generated_image_url"]

    # 3. Admin frame & cutout sync endpoint mirrors frame SVGs & cutout PNGs cleanly
    public_dir = tmp_path / "public"
    (public_dir / "cutouts").mkdir(parents=True)
    (public_dir / "frames").mkdir(parents=True)
    (public_dir / "cutouts" / f"{product_id}.png").write_bytes(png)
    for svg_name in ("rectangular-black.svg", "round-black.svg"):
        (public_dir / "frames" / svg_name).write_text("<svg xmlns='http://www.w3.org/2000/svg'></svg>")
    monkeypatch.setattr(container, "frontend_public_dir", public_dir)

    sync_cloud = await client.post("/api/v1/admin/products/sync-cloud-media", headers=admin_headers)
    assert sync_cloud.status_code == 200
    assert sync_cloud.json()["total_products"] == 60
    assert any(item["folder"] == "frame-cutouts" for item in recorded_uploads)
    assert any(item["folder"] == "frames" for item in recorded_uploads)
