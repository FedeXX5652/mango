"""Tokens de servicio (0038): del usuario, revocables. Se guarda el hash sha256,
nunca el token. Son 256 bits al azar, asi que un hash rapido alcanza (no hace
falta Argon2) y se busca por el hash: no hay comparacion de texto en claro."""

import hashlib
import secrets
import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.crud._borrado import vivo
from app.models.servicio import ServiceToken

PREFIJO = "mgo_"


def hash_de(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


async def create_token(
    session: AsyncSession, owner_id: uuid.UUID, token_id: uuid.UUID, name: str
) -> tuple[ServiceToken, str]:
    token = PREFIJO + secrets.token_urlsafe(32)
    fila = ServiceToken(id=token_id, owner_id=owner_id, name=name, token_hash=hash_de(token))
    session.add(fila)
    await session.commit()
    await session.refresh(fila)
    return fila, token


async def list_tokens(session: AsyncSession, owner_id: uuid.UUID) -> list[ServiceToken]:
    stmt = (
        select(ServiceToken)
        .where(ServiceToken.owner_id == owner_id, ServiceToken.deleted_at.is_(None))
        .order_by(ServiceToken.created_at)
    )
    return list((await session.execute(stmt)).scalars().all())


async def get_token(
    session: AsyncSession,
    owner_id: uuid.UUID,
    token_id: uuid.UUID,
    *,
    incluso_borrado: bool = False,
) -> ServiceToken | None:
    stmt = select(ServiceToken).where(
        ServiceToken.id == token_id,
        ServiceToken.owner_id == owner_id,
        vivo(ServiceToken, incluso_borrado),
    )
    return (await session.execute(stmt)).scalar_one_or_none()


async def revoke_token(session: AsyncSession, token: ServiceToken) -> None:
    token.deleted_at = func.now()
    await session.commit()


async def usuario_del_token(session: AsyncSession, token: str) -> uuid.UUID | None:
    """El dueno del token si esta vigente; anota el uso."""
    fila = (
        await session.execute(
            select(ServiceToken).where(
                ServiceToken.token_hash == hash_de(token), ServiceToken.deleted_at.is_(None)
            )
        )
    ).scalar_one_or_none()
    if fila is None:
        return None
    fila.last_used_at = func.now()
    await session.commit()
    return fila.owner_id
