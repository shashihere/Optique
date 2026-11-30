"""Create or promote an admin user in MongoDB."""
from __future__ import annotations

import argparse
import asyncio
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.app.core.config import get_settings
from backend.app.core.database import DatabaseManager
from backend.app.core.security import hash_password
from backend.app.repositories.user_repo import UserRepository


async def main(name: str, email: str, password: str) -> None:
    settings = get_settings()
    db_manager = DatabaseManager(settings)
    await db_manager.connect()
    try:
        repo = UserRepository(db_manager.db)
        existing = await repo.get_by_email(email)
        if existing:
            await repo.update_profile(existing["id"], {"role": "admin", "password_hash": hash_password(password)})
            print(f"Updated existing user {email} to admin.")
        else:
            await repo.create_user(name=name, email=email, password_hash=hash_password(password), role="admin")
            print(f"Created admin user {email}.")
    finally:
        await db_manager.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Create an admin account for Lensly.")
    parser.add_argument("--name", default="Lensly Admin")
    parser.add_argument("--email", required=True)
    parser.add_argument("--password", required=True)
    args = parser.parse_args()
    asyncio.run(main(args.name, args.email, args.password))
