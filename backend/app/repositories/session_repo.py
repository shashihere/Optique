"""Repository for face analyses, conversations, try-on sessions, and AI logs."""
from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from backend.app.utils.serializers import serialize_doc, to_object_id


class SessionRepository:
    """Data-access layer for AI sessions, analyses, try-on jobs, and logs."""

    def __init__(self, db: Any) -> None:
        self.face_analyses = db["face_analyses"]
        self.conversations = db["conversations"]
        self.tryon_sessions = db["tryon_sessions"]
        self.ai_logs = db["ai_generation_logs"]
        self.uploads = db["selfie_uploads"]

    # --- Uploads ---
    async def save_selfie_upload(
        self,
        user_id: str,
        object_key: str,
        mime: str,
        width: int,
        height: int,
        cloud_url: str | None = None,
    ) -> dict[str, Any]:
        doc = {
            "user_id": user_id,
            "object_key": object_key,
            "cloud_url": cloud_url,
            "mime": mime,
            "width": width,
            "height": height,
            "created_at": datetime.now(UTC),
        }
        res = await self.uploads.insert_one(doc)
        doc["_id"] = res.inserted_id
        return serialize_doc(doc)

    async def get_selfie_upload(self, selfie_id: str) -> dict[str, Any] | None:
        doc = await self.uploads.find_one({"_id": to_object_id(selfie_id)})
        return serialize_doc(doc) if doc else None

    async def delete_selfie_upload(self, selfie_id: str) -> bool:
        res = await self.uploads.delete_one({"_id": to_object_id(selfie_id)})
        return bool(res.deleted_count)

    # --- Face Analyses ---
    async def save_face_analysis(self, payload: dict[str, Any]) -> dict[str, Any]:
        doc = {**payload, "created_at": datetime.now(UTC)}
        res = await self.face_analyses.insert_one(doc)
        doc["_id"] = res.inserted_id
        return serialize_doc(doc)

    async def get_latest_face_analysis(self, user_id: str) -> dict[str, Any] | None:
        cursor = self.face_analyses.find({"user_id": user_id}).sort("created_at", -1).limit(1)
        docs = [serialize_doc(d) async for d in cursor]
        return docs[0] if docs else None

    async def get_face_analysis_by_id(self, analysis_id: str) -> dict[str, Any] | None:
        doc = await self.face_analyses.find_one({"_id": to_object_id(analysis_id)})
        return serialize_doc(doc) if doc else None

    async def update_face_analysis(self, analysis_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        await self.face_analyses.update_one({"_id": to_object_id(analysis_id)}, {"$set": updates})
        return await self.get_face_analysis_by_id(analysis_id)

    async def list_face_analyses(self, user_id: str) -> list[dict[str, Any]]:
        cursor = self.face_analyses.find({"user_id": user_id}).sort("created_at", -1).limit(20)
        return [serialize_doc(d) async for d in cursor]

    async def delete_face_analysis(self, analysis_id: str) -> bool:
        res = await self.face_analyses.delete_one({"_id": to_object_id(analysis_id)})
        return bool(res.deleted_count)

    # --- Conversations ---
    async def get_conversation(self, conversation_id: str) -> dict[str, Any] | None:
        doc = await self.conversations.find_one({"_id": to_object_id(conversation_id)})
        return serialize_doc(doc) if doc else None

    async def create_conversation(self, user_id: str, title: str) -> dict[str, Any]:
        now = datetime.now(UTC)
        doc = {
            "user_id": user_id,
            "title": title[:80],
            "messages": [],
            "extracted_preferences": {},
            "created_at": now,
            "updated_at": now,
        }
        res = await self.conversations.insert_one(doc)
        doc["_id"] = res.inserted_id
        return serialize_doc(doc)

    async def append_conversation_messages(
        self,
        conversation_id: str,
        new_messages: list[dict[str, Any]],
        extracted_preferences: dict[str, Any] | None = None,
    ) -> dict[str, Any] | None:
        conv = await self.get_conversation(conversation_id)
        if not conv:
            return None
        messages = (conv.get("messages", []) + new_messages)[-24:]
        updates: dict[str, Any] = {
            "messages": messages,
            "updated_at": datetime.now(UTC),
        }
        if extracted_preferences is not None:
            merged_prefs = {**conv.get("extracted_preferences", {}), **extracted_preferences}
            updates["extracted_preferences"] = merged_prefs
        await self.conversations.update_one({"_id": to_object_id(conversation_id)}, {"$set": updates})
        return await self.get_conversation(conversation_id)

    async def list_conversations(self, user_id: str) -> list[dict[str, Any]]:
        cursor = self.conversations.find({"user_id": user_id}).sort("updated_at", -1).limit(30)
        return [serialize_doc(d) async for d in cursor]

    async def delete_conversation(self, conversation_id: str) -> bool:
        res = await self.conversations.delete_one({"_id": to_object_id(conversation_id)})
        return bool(res.deleted_count)

    # --- Try-On Sessions ---
    async def create_tryon_session(self, payload: dict[str, Any]) -> dict[str, Any]:
        now = datetime.now(UTC)
        doc = {**payload, "created_at": now, "updated_at": now}
        res = await self.tryon_sessions.insert_one(doc)
        doc["_id"] = res.inserted_id
        return serialize_doc(doc)

    async def get_tryon_session(self, session_id: str) -> dict[str, Any] | None:
        doc = await self.tryon_sessions.find_one({"_id": to_object_id(session_id)})
        return serialize_doc(doc) if doc else None

    async def update_tryon_session(self, session_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        updates["updated_at"] = datetime.now(UTC)
        await self.tryon_sessions.update_one({"_id": to_object_id(session_id)}, {"$set": updates})
        return await self.get_tryon_session(session_id)

    async def list_tryon_sessions(self, user_id: str) -> list[dict[str, Any]]:
        cursor = self.tryon_sessions.find({"user_id": user_id}).sort("created_at", -1).limit(30)
        return [serialize_doc(d) async for d in cursor]

    async def delete_tryon_session(self, session_id: str) -> bool:
        res = await self.tryon_sessions.delete_one({"_id": to_object_id(session_id)})
        return bool(res.deleted_count)

    # --- AI Generation Logs ---
    async def log_ai_event(
        self,
        *,
        feature: str,
        user_id: str | None,
        model: str,
        status: str,
        latency_ms: float,
        estimated_cost_usd: float = 0.0,
        request_id: str | None = None,
        error: str | None = None,
    ) -> dict[str, Any]:
        doc = {
            "feature": feature,
            "user_id": user_id,
            "model": model,
            "status": status,
            "latency_ms": round(latency_ms, 2),
            "estimated_cost_usd": round(estimated_cost_usd, 5),
            "request_id": request_id,
            "error": error[:300] if error else None,
            "created_at": datetime.now(UTC),
        }
        res = await self.ai_logs.insert_one(doc)
        doc["_id"] = res.inserted_id
        return serialize_doc(doc)

    async def list_ai_logs(self, limit: int = 100) -> list[dict[str, Any]]:
        cursor = self.ai_logs.find({}).sort("created_at", -1).limit(limit)
        return [serialize_doc(d) async for d in cursor]
