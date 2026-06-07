#!/usr/bin/env python3
"""
Emergency script to reset admin password directly in the database.
Use this if admin@pravaltech.com is locked out and cannot use SSO.

Usage:
    python reset_admin_password.py <email> <new_password>

Example:
    python reset_admin_password.py admin@pravaltech.com Welcome@123
"""

import asyncio
import sys
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker
from sqlalchemy import select

# Import models and security utilities
from app.models.employee import Employee
from app.core.security import get_password_hash


async def reset_password(email: str, new_password: str):
    """Reset password for a user by email."""
    
    # Create async engine for SQLite
    engine = create_async_engine("sqlite+aiosqlite:///./backend.db", echo=False)
    
    async_session = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    
    async with async_session() as session:
        try:
            # Find employee by email
            result = await session.execute(
                select(Employee).where(Employee.email == email.lower().strip())
            )
            employee = result.scalar_one_or_none()
            
            if not employee:
                print(f"❌ Employee with email '{email}' not found in database.")
                await engine.dispose()
                return False
            
            # Hash and update password
            hashed_password = get_password_hash(new_password)
            employee.hashed_password = hashed_password
            
            await session.commit()
            
            print(f"✅ Password reset successfully for {employee.full_name} ({email})")
            print(f"   New password: {new_password}")
            print(f"   You can now login with this password.")
            
            await engine.dispose()
            return True
            
        except Exception as e:
            print(f"❌ Error: {str(e)}")
            await engine.dispose()
            return False


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print("Usage: python reset_admin_password.py <email> <new_password>")
        print("Example: python reset_admin_password.py admin@pravaltech.com Welcome@123")
        sys.exit(1)
    
    email = sys.argv[1]
    new_password = sys.argv[2]
    
    if len(new_password) < 6:
        print("❌ Password must be at least 6 characters long.")
        sys.exit(1)
    
    print(f"Resetting password for: {email}")
    print(f"New password: {new_password}")
    print()
    
    success = asyncio.run(reset_password(email, new_password))
    sys.exit(0 if success else 1)
