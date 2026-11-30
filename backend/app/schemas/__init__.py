"""Shared schemas and validation schemas for Lensly API."""
from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, EmailStr, Field


# --- Auth & Users ---
class UserPreferences(BaseModel):
    budget_min: int = Field(default=500, ge=0)
    budget_max: int = Field(default=5000, ge=0)
    preferred_shapes: list[str] = Field(default_factory=list)
    preferred_colors: list[str] = Field(default_factory=list)
    usage: list[str] = Field(default_factory=list)
    consent_face_analysis: bool = False
    consent_image_retention: bool = False
    consent_openai_tryon: bool = False


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class RefreshRequest(BaseModel):
    refresh_token: str


class UpdateProfileRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=100)
    preferences: UserPreferences | None = None


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int


class UserPublic(BaseModel):
    id: str
    name: str
    email: EmailStr
    role: Literal["customer", "admin"] = "customer"
    preferences: UserPreferences = Field(default_factory=UserPreferences)
    recently_viewed: list[str] = Field(default_factory=list)
    created_at: datetime


# --- Products ---
class ProductSpecifications(BaseModel):
    shape: str = "rectangular"
    material: str = "acetate"
    color: str = "black"
    frame_type: str = "full_rim"
    frame_size: str = "Medium"
    frame_width_mm: int = 138
    lens_width_mm: int = 50
    bridge_width_mm: int = 18
    temple_length_mm: int = 142


class ProductImages(BaseModel):
    primary: str
    gallery: list[str] = Field(default_factory=list)
    tryon_asset: str = "/frames/rectangular-black.svg"


class ProductCreate(BaseModel):
    external_id: str | None = None
    source: str = "curated"
    source_url: str | None = None
    name: str = Field(min_length=2, max_length=200)
    brand: str = Field(min_length=1, max_length=100)
    category: Literal["eyeglasses", "sunglasses", "computer_glasses", "reading_glasses"] = "eyeglasses"
    price: int = Field(gt=0)
    mrp: int | None = None
    currency: str = "INR"
    rating: float = Field(default=4.5, ge=0.0, le=5.0)
    ratings_count: int = Field(default=0, ge=0)
    description: str = ""
    specifications: ProductSpecifications = Field(default_factory=ProductSpecifications)
    images: ProductImages
    tags: list[str] = Field(default_factory=list)
    stock: int = Field(default=25, ge=0)
    is_active: bool = True
    is_featured: bool = False


class ProductUpdate(BaseModel):
    name: str | None = None
    brand: str | None = None
    category: Literal["eyeglasses", "sunglasses", "computer_glasses", "reading_glasses"] | None = None
    price: int | None = Field(default=None, gt=0)
    mrp: int | None = None
    description: str | None = None
    specifications: ProductSpecifications | None = None
    images: ProductImages | None = None
    tags: list[str] | None = None
    stock: int | None = Field(default=None, ge=0)
    is_active: bool | None = None
    is_featured: bool | None = None


class ProductPublic(BaseModel):
    id: str
    external_id: str | None = None
    source: str = "curated"
    source_url: str | None = None
    name: str
    brand: str
    category: str
    price: int
    mrp: int | None = None
    currency: str = "INR"
    rating: float = 4.5
    ratings_count: int = 0
    description: str
    specifications: ProductSpecifications
    images: ProductImages
    tags: list[str] = Field(default_factory=list)
    stock: int = 0
    is_active: bool = True
    is_featured: bool = False
    embedding_model_version: str | None = None
    indexed_at: datetime | None = None
    created_at: datetime


class ProductListResponse(BaseModel):
    items: list[ProductPublic]
    total: int
    page: int
    page_size: int


class SearchHit(BaseModel):
    product: ProductPublic
    score: float
    explanation: str | None = None
    score_breakdown: dict[str, float] = Field(default_factory=dict)


class SearchResponse(BaseModel):
    query: str
    results: list[SearchHit]
    extracted_filters: dict[str, Any] = Field(default_factory=dict)


# --- Face Analysis ---
class FaceMeasurements(BaseModel):
    face_length_ratio: float
    forehead_width_ratio: float
    cheekbone_width_ratio: float
    jaw_width_ratio: float
    eye_distance_ratio: float
    eye_line_angle_deg: float = 0.0
    nose_bridge_x: float = 0.5
    nose_bridge_y: float = 0.45
    left_eye_x: float = 0.38
    left_eye_y: float = 0.42
    right_eye_x: float = 0.62
    right_eye_y: float = 0.42


class FaceAnalysisRequest(BaseModel):
    selfie_id: str | None = None
    save_result: bool = False
    consent_granted: bool = False


class FaceAnalysisCorrectionRequest(BaseModel):
    face_shape: Literal["oval", "round", "square", "heart", "diamond", "oblong"]


class FaceAnalysisPublic(BaseModel):
    id: str | None = None
    user_id: str
    face_shape: str
    confidence: float
    suggested_shapes: list[str]
    measurements: FaceMeasurements
    styling_notes: str
    disclaimer: str = "Approximate styling heuristic, not a calibrated anatomical measurement."
    detector_backend: str = "mediapipe"
    saved: bool = False
    created_at: datetime


# --- AI Stylist ---
class StylistChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    conversation_id: str | None = None


class StylistRecommendRequest(BaseModel):
    query: str = ""
    budget_max: int | None = None
    shape: str | None = None
    color: str | None = None
    category: str | None = None
    limit: int = Field(default=6, ge=1, le=20)


class StylistChatResponse(BaseModel):
    conversation_id: str
    intent: str
    reply: str
    products: list[SearchHit] = Field(default_factory=list)
    extracted_preferences: dict[str, Any] = Field(default_factory=dict)
    tool_trace: list[str] = Field(default_factory=list)
    suggested_action: dict[str, Any] | None = None
    model_used: str = ""


class ConversationSummary(BaseModel):
    id: str
    title: str
    message_count: int
    updated_at: datetime


class ConversationDetail(BaseModel):
    id: str
    user_id: str
    title: str
    messages: list[dict[str, Any]]
    created_at: datetime
    updated_at: datetime


# --- Virtual Try-On ---
class TryOnPreviewRequest(BaseModel):
    selfie_id: str
    product_id: str
    scale: float = Field(default=1.0, ge=0.5, le=2.0)
    offset_x: float = Field(default=0.0, ge=-0.4, le=0.4)
    offset_y: float = Field(default=0.0, ge=-0.4, le=0.4)
    rotation_deg: float = Field(default=0.0, ge=-30.0, le=30.0)


class TryOnGenerateRequest(BaseModel):
    product_id: str
    selfie_id: str
    consent_external_ai: bool = False


class TryOnSessionPublic(BaseModel):
    id: str
    user_id: str
    product_id: str
    selfie_id: str
    status: Literal["queued", "processing", "completed", "failed"]
    original_image_url: str
    generated_image_url: str | None = None
    model: str
    error: str | None = None
    disclaimer: str = "Visual styling preview generated by AI; not a guaranteed physical fit simulation."
    created_at: datetime
    updated_at: datetime


# --- Comparison, Feedback & Admin ---
class CompareRequest(BaseModel):
    product_ids: list[str] = Field(min_length=2, max_length=4)


class FeedbackRequest(BaseModel):
    product_id: str
    type: Literal["recommendation", "tryon", "product"] = "recommendation"
    rating: int = Field(ge=1, le=5)
    action: Literal["liked", "disliked", "saved", "purchased"] = "liked"


class LenskartSyncRequest(BaseModel):
    queries: list[str] = Field(default_factory=lambda: ["eyeglasses", "sunglasses"])
    use_live_api: bool = True
    limit_per_query: int = Field(default=15, ge=1, le=50)
