"""Virtual Try-On upload, Stage 1 Canvas preview metadata, Stage 2 async OpenAI generation, and private signed asset delivery."""
from __future__ import annotations

from typing import Any

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
    status,
)

from ai_engine.face_analysis.tryon_overlay import compute_tryon_alignment
from ai_engine.virtual_tryon.frame_cutout import resolve_product_frame_cutout
from ai_engine.virtual_tryon.pipeline import run_tryon_generation_job
from backend.app.core.dependencies import get_current_user, get_optional_user
from backend.app.core.rate_limit import rate_limiter
from backend.app.core.security import verify_storage_signature
from backend.app.schemas import TryOnGenerateRequest, TryOnPreviewRequest, TryOnSessionPublic
from backend.app.services.container import ServiceContainer

router = APIRouter(prefix="/tryon", tags=["tryon"])


def _container(request: Request) -> ServiceContainer:
    return request.app.state.container


def _hydrate_session_urls(session: dict[str, Any], container: ServiceContainer) -> dict[str, Any]:
    owner = session["user_id"]
    orig_key = session.get("original_object_key", "")
    gen_key = session.get("generated_object_key")
    orig_cloud = session.get("original_cloud_url")
    gen_cloud = session.get("generated_cloud_url")
    return {
        **session,
        "original_image_url": container.storage.resolve_asset_url(owner, orig_key, orig_cloud)
        if (orig_key or orig_cloud)
        else "",
        "generated_image_url": container.storage.resolve_asset_url(owner, gen_key, gen_cloud)
        if (gen_key or gen_cloud)
        else None,
    }


@router.post("/upload")
async def upload_tryon_selfie(
    request: Request,
    file: UploadFile = File(...),
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    rate_limiter.check(f"tryon_upload:{current_user['id']}", limit=container.settings.rate_limit_upload_per_min)
    raw = await file.read()
    clean_bytes, mime, ext, width, height = container.storage.validate_and_strip_image(raw, file.content_type)
    object_key, cloud_url = await container.storage.save_private_media(
        current_user["id"],
        "selfie",
        clean_bytes,
        ext,
        mime,
        folder="tryon-selfies",
        tags="optique,tryon,selfie",
    )
    upload = await container.session_repo.save_selfie_upload(
        user_id=current_user["id"],
        object_key=object_key,
        mime=mime,
        width=width,
        height=height,
        cloud_url=cloud_url,
    )
    measurements, backend_name = container.landmarker.analyze_image(clean_bytes)
    alignment = compute_tryon_alignment(measurements)
    return {
        "selfie_id": upload["id"],
        "width": width,
        "height": height,
        "cloud_url": cloud_url,
        "preview_url": container.storage.resolve_asset_url(current_user["id"], object_key, cloud_url),
        "measurements": measurements,
        "alignment": alignment,
        "detector_backend": backend_name,
    }


@router.post("/preview")
async def create_local_preview_metadata(
    body: TryOnPreviewRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    upload = await container.session_repo.get_selfie_upload(body.selfie_id)
    if not upload or upload.get("user_id") != current_user["id"]:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selfie upload not found")
    product = await container.product_repo.get_by_id(body.product_id)
    if not product or not product.get("is_active", True):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")

    # Reuse cached latest face analysis measurements when available
    latest = await container.session_repo.get_latest_face_analysis(current_user["id"])
    measurements = latest.get("measurements") if latest else None
    if not measurements:
        face_bytes = await container.storage.read_media_bytes(
            current_user["id"],
            upload["object_key"],
            fallback_url=upload.get("cloud_url"),
        )
        measurements, _ = container.landmarker.analyze_image(face_bytes)

    alignment = compute_tryon_alignment(
        measurements,
        scale=body.scale,
        offset_x=body.offset_x,
        offset_y=body.offset_y,
        rotation_deg=body.rotation_deg,
    )
    return {
        "selfie_id": body.selfie_id,
        "product_id": product["id"],
        "tryon_asset": (product.get("images") or {}).get("tryon_asset"),
        "alignment": alignment,
    }


@router.post("/generate", status_code=status.HTTP_202_ACCEPTED)
async def generate_tryon(
    body: TryOnGenerateRequest,
    background_tasks: BackgroundTasks,
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    rate_limiter.check(f"tryon_gen:{current_user['id']}", limit=container.settings.rate_limit_tryon_per_min)
    user_id = current_user["id"]

    has_saved_consent = bool(current_user.get("preferences", {}).get("consent_openai_tryon"))
    if not body.consent_external_ai and not has_saved_consent:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit user consent is required before sending your photo for AI try-on generation.",
        )

    upload = await container.session_repo.get_selfie_upload(body.selfie_id)
    if not upload or upload.get("user_id") != user_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selfie upload not found")
    product = await container.product_repo.get_by_id(body.product_id)
    if not product or not product.get("is_active", True):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")

    configured_model = (
        container.settings.openai_image_model
        if container.settings.openai_api_key
        else "local-composite-fallback"
    )
    session = await container.session_repo.create_tryon_session(
        {
            "user_id": user_id,
            "product_id": product["id"],
            "selfie_id": body.selfie_id,
            "original_object_key": upload["object_key"],
            "original_cloud_url": upload.get("cloud_url"),
            "generated_object_key": None,
            "generated_cloud_url": None,
            "status": "queued",
            "model": configured_model,
            "error": None,
        }
    )

    background_tasks.add_task(
        run_tryon_generation_job,
        session_id=session["id"],
        user_id=user_id,
        product=product,
        selfie_object_key=upload["object_key"],
        selfie_cloud_url=upload.get("cloud_url"),
        image_provider=container.image_provider,
        storage=container.storage,
        session_repo=container.session_repo,
        landmarker=container.landmarker,
        frontend_public_dir=container.frontend_public_dir,
    )

    return {
        "session_id": session["id"],
        "status": "queued",
        "message": "Your try-on image is being generated.",
    }


@router.get("/history", response_model=list[TryOnSessionPublic])
async def get_tryon_history(
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> list[dict[str, Any]]:
    sessions = await container.session_repo.list_tryon_sessions(current_user["id"])
    return [_hydrate_session_urls(s, container) for s in sessions]


@router.get("/assets/{owner_id}/{object_key}")
async def get_private_tryon_asset(
    owner_id: str,
    object_key: str,
    exp: int | None = Query(default=None),
    sig: str | None = Query(default=None),
    current_user: dict[str, Any] | None = Depends(get_optional_user),
    container: ServiceContainer = Depends(_container),
) -> Response:
    authorized = False
    if exp is not None and sig is not None:
        authorized = verify_storage_signature(owner_id, object_key, exp, sig, container.settings)
    elif current_user and current_user["id"] == owner_id:
        authorized = True

    if not authorized:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Unauthorized or expired private asset link")

    data = container.storage.read_private_bytes(owner_id, object_key)
    media_type = "image/png" if object_key.endswith(".png") else ("image/webp" if object_key.endswith(".webp") else "image/jpeg")
    return Response(content=data, media_type=media_type, headers={"Cache-Control": "private, max-age=300"})


@router.get("/frame-cutout/{product_id}")
async def get_product_frame_cutout(
    product_id: str,
    container: ServiceContainer = Depends(_container),
) -> Response:
    product = await container.product_repo.get_by_id(product_id)
    if not product or not product.get("is_active", True):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")

    resolved = await resolve_product_frame_cutout(
        product,
        frontend_public_dir=container.frontend_public_dir,
    )
    if resolved is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Frame cutout unavailable")

    data, media_type = resolved
    cache_control = "public, max-age=86400" if media_type == "image/png" else "no-store"
    return Response(
        content=data,
        media_type=media_type,
        headers={"Cache-Control": cache_control},
    )


@router.get("/{session_id}", response_model=TryOnSessionPublic)
async def get_tryon_session(
    session_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    session = await container.session_repo.get_tryon_session(session_id)
    if not session or session.get("user_id") != current_user["id"]:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Try-on session not found")
    return _hydrate_session_urls(session, container)


@router.delete("/{session_id}")
async def delete_tryon_session(
    session_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, bool]:
    session = await container.session_repo.get_tryon_session(session_id)
    if not session or session.get("user_id") != current_user["id"]:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Try-on session not found")
    user_id = current_user["id"]
    if session.get("generated_object_key"):
        container.storage.delete_private_object(user_id, session["generated_object_key"])
    if session.get("original_object_key"):
        container.storage.delete_private_object(user_id, session["original_object_key"])
    if session.get("selfie_id"):
        await container.session_repo.delete_selfie_upload(session["selfie_id"])
    deleted = await container.session_repo.delete_tryon_session(session_id)
    return {"deleted": deleted}
