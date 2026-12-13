"""HTTP client for uploading images, frame cutouts, and videos to Unified Pooled Drive."""
from __future__ import annotations

import logging
from typing import Any
from urllib.parse import urlparse, urlunparse

import httpx

logger = logging.getLogger(__name__)

_URL_KEYS = (
    "url",
    "publicUrl",
    "public_url",
    "cdnUrl",
    "cdn_url",
    "edgeUrl",
    "edge_url",
    "fileUrl",
    "file_url",
    "downloadUrl",
    "download_url",
    "secure_url",
)
_NESTED_KEYS = ("data", "file", "asset", "media", "result")


def normalize_edge_url(raw_url: str, upload_url: str | None = None) -> str:
    """Route HTTP or nip.io media URLs through the HTTPS Worker edge cache origin when available."""
    if not upload_url:
        return raw_url
    parsed_raw = urlparse(raw_url)
    parsed_worker = urlparse(upload_url)
    if (
        parsed_worker.scheme == "https"
        and parsed_worker.netloc
        and parsed_raw.path.startswith("/api/v1/media/")
        and (parsed_raw.scheme == "http" or parsed_raw.netloc.endswith(".nip.io"))
    ):
        return urlunparse((
            parsed_worker.scheme,
            parsed_worker.netloc,
            parsed_raw.path,
            parsed_raw.params,
            parsed_raw.query,
            parsed_raw.fragment,
        ))
    return raw_url


def extract_media_url(payload: Any, *, upload_url: str | None = None) -> str | None:
    """Extract a public/edge URL from common cloud storage JSON response payloads."""
    if not isinstance(payload, dict):
        return None

    for key in _URL_KEYS:
        val = payload.get(key)
        if isinstance(val, str) and val.strip().startswith(("http://", "https://", "/")):
            return normalize_edge_url(val.strip(), upload_url=upload_url)

    for container_key in _NESTED_KEYS:
        nested = payload.get(container_key)
        if isinstance(nested, dict):
            found = extract_media_url(nested, upload_url=upload_url)
            if found:
                return found
    return None


class CloudDriveClient:
    """Client for drive-edge-cache.workers.dev unified pooled media uploads."""

    def __init__(
        self,
        *,
        upload_url: str,
        api_key: str,
        api_secret: str,
        timeout_seconds: float = 30.0,
    ) -> None:
        self.upload_url = upload_url.strip()
        self.api_key = api_key.strip()
        self.api_secret = api_secret.strip()
        self.timeout_seconds = timeout_seconds

    @property
    def configured(self) -> bool:
        return bool(
            self.upload_url
            and self.api_key
            and self.api_secret
            and "your_api_secret_here" not in self.api_secret
        )

    def _headers(self) -> dict[str, str]:
        return {
            "X-API-Key": self.api_key,
            "X-API-Secret": self.api_secret,
        }

    async def upload_bytes(
        self,
        *,
        data: bytes,
        filename: str,
        content_type: str,
        folder: str = "backend-uploads",
        tags: str = "automated,sync",
    ) -> dict[str, Any]:
        """Upload raw image or video bytes to Unified Pooled Drive asynchronously."""
        if not self.configured:
            raise RuntimeError("Cloud storage credentials are not configured")

        files = {"file": (filename, data, content_type)}
        form_data = {"folder": folder, "tags": tags}
        async with httpx.AsyncClient(timeout=self.timeout_seconds, follow_redirects=True) as client:
            resp = await client.post(
                self.upload_url,
                headers=self._headers(),
                files=files,
                data=form_data,
            )
            resp.raise_for_status()
            payload = resp.json()

        url = extract_media_url(payload, upload_url=self.upload_url)
        if not url:
            logger.warning("Cloud storage upload returned no recognized URL field: %s", list(payload.keys()) if isinstance(payload, dict) else type(payload))
            raise ValueError("Cloud storage response did not include an accessible media URL")

        return {"url": url, "raw": payload}

    def upload_bytes_sync(
        self,
        *,
        data: bytes,
        filename: str,
        content_type: str,
        folder: str = "backend-uploads",
        tags: str = "automated,sync",
    ) -> dict[str, Any]:
        """Synchronous upload helper for CLI media sync scripts."""
        if not self.configured:
            raise RuntimeError("Cloud storage credentials are not configured")

        files = {"file": (filename, data, content_type)}
        form_data = {"folder": folder, "tags": tags}
        with httpx.Client(timeout=self.timeout_seconds, follow_redirects=True) as client:
            resp = client.post(
                self.upload_url,
                headers=self._headers(),
                files=files,
                data=form_data,
            )
            resp.raise_for_status()
            payload = resp.json()

        url = extract_media_url(payload, upload_url=self.upload_url)
        if not url:
            raise ValueError("Cloud storage response did not include an accessible media URL")

        return {"url": url, "raw": payload}

    async def fetch_bytes(self, url: str) -> bytes:
        """Download bytes from a stored remote media URL."""
        async with httpx.AsyncClient(timeout=self.timeout_seconds, follow_redirects=True) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            return resp.content
