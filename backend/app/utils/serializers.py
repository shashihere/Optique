"""Serialization helpers for MongoDB documents and ObjectIds."""
from __future__ import annotations

from typing import Any

from bson import ObjectId


def to_object_id(value: str) -> Any:
    """Convert hex string to ObjectId when valid, else return string key."""
    return ObjectId(value) if ObjectId.is_valid(value) else value


def serialize_doc(doc: dict[str, Any]) -> dict[str, Any]:
    """Convert MongoDB _id to string id cleanly without mutating caller dict."""
    out: dict[str, Any] = {}
    for key, val in doc.items():
        if key == "_id":
            out["id"] = str(val)
        elif isinstance(val, ObjectId):
            out[key] = str(val)
        elif isinstance(val, list):
            out[key] = [str(x) if isinstance(x, ObjectId) else x for x in val]
        else:
            out[key] = val
    return out
