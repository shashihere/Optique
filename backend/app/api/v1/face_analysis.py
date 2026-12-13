"""Face analysis upload, MediaPipe/OpenCV analysis, correction, history, and deletion."""
from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status

from ai_engine.face_analysis.classifier import classify_face_shape
from backend.app.core.dependencies import get_current_user
from backend.app.core.rate_limit import rate_limiter
from backend.app.schemas import FaceAnalysisCorrectionRequest, FaceAnalysisPublic
from backend.app.services.container import ServiceContainer

router = APIRouter(prefix="/face-analysis", tags=["face-analysis"])


def _container(request: Request) -> ServiceContainer:
    return request.app.state.container


@router.post("/upload")
async def upload_face_selfie(
    request: Request,
    file: UploadFile = File(...),
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    rate_limiter.check(f"upload:{current_user['id']}", limit=container.settings.rate_limit_upload_per_min)
    raw = await file.read()
    clean_bytes, mime, ext, width, height = container.storage.validate_and_strip_image(raw, file.content_type)
    object_key, cloud_url = await container.storage.save_private_media(
        current_user["id"],
        "selfie",
        clean_bytes,
        ext,
        mime,
        folder="face-analysis",
        tags="optique,face-analysis",
    )
    upload_doc = await container.session_repo.save_selfie_upload(
        user_id=current_user["id"],
        object_key=object_key,
        mime=mime,
        width=width,
        height=height,
        cloud_url=cloud_url,
    )
    return {
        "selfie_id": upload_doc["id"],
        "width": width,
        "height": height,
        "cloud_url": cloud_url,
        "preview_url": container.storage.resolve_asset_url(current_user["id"], object_key, cloud_url),
    }


@router.post("/analyze", response_model=FaceAnalysisPublic)
async def analyze_face(
    request: Request,
    selfie_id: str | None = Form(default=None),
    save_result: bool = Form(default=False),
    consent_granted: bool = Form(default=False),
    file: UploadFile | None = File(default=None),
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    rate_limiter.check(f"analyze:{current_user['id']}", limit=container.settings.rate_limit_upload_per_min)
    user_id = current_user["id"]

    if file is not None:
        raw = await file.read()
        image_bytes, _, _, _, _ = container.storage.validate_and_strip_image(raw, file.content_type)
    elif selfie_id:
        upload = await container.session_repo.get_selfie_upload(selfie_id)
        if not upload or upload.get("user_id") != user_id:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selfie upload not found")
        image_bytes = await container.storage.read_media_bytes(
            user_id,
            upload["object_key"],
            fallback_url=upload.get("cloud_url"),
        )
    else:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Provide either a selfie file or selfie_id")

    measurements, backend_name = container.landmarker.analyze_image(image_bytes)
    classification = classify_face_shape(measurements)

    record = {
        "user_id": user_id,
        "selfie_id": selfie_id,
        "face_shape": classification["face_shape"],
        "confidence": classification["confidence"],
        "suggested_shapes": classification["suggested_shapes"],
        "measurements": measurements,
        "styling_notes": classification["styling_notes"],
        "disclaimer": "Approximate styling heuristic, not a calibrated anatomical measurement.",
        "detector_backend": backend_name,
        "saved": bool(save_result and consent_granted),
    }

    if save_result:
        if not consent_granted and not current_user.get("preferences", {}).get("consent_face_analysis"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Explicit consent is required before saving face analysis results.",
            )
        saved = await container.session_repo.save_face_analysis(record)
        return saved

    return {**record, "id": None, "created_at": datetime.now(UTC)}


@router.get("/history", response_model=list[FaceAnalysisPublic])
async def get_face_history(
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> list[dict[str, Any]]:
    return await container.session_repo.list_face_analyses(current_user["id"])


@router.patch("/{analysis_id}", response_model=FaceAnalysisPublic)
async def correct_face_shape(
    analysis_id: str,
    body: FaceAnalysisCorrectionRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    existing = await container.session_repo.get_face_analysis_by_id(analysis_id)
    if not existing or existing.get("user_id") != current_user["id"]:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Face analysis not found")
    from ai_engine.face_analysis.classifier import STYLING_NOTES
    from ai_engine.retrieval.reranker import FACE_SHAPE_RECOMMENDATIONS

    updated = await container.session_repo.update_face_analysis(
        analysis_id,
        {
            "face_shape": body.face_shape,
            "suggested_shapes": FACE_SHAPE_RECOMMENDATIONS[body.face_shape],
            "styling_notes": STYLING_NOTES[body.face_shape],
            "confidence": 1.0,
        },
    )
    assert updated is not None
    return updated


@router.delete("/{analysis_id}")
async def delete_face_analysis(
    analysis_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, bool]:
    existing = await container.session_repo.get_face_analysis_by_id(analysis_id)
    if not existing or existing.get("user_id") != current_user["id"]:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Face analysis not found")
    deleted = await container.session_repo.delete_face_analysis(analysis_id)
    return {"deleted": deleted}
