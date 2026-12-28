"""Bolsillos de topes personales (ver models.budget.BudgetBucket). CRUD plano:
el calculo (meta = porcentaje del ingreso) vive en el cliente."""

import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import DomainError
from app.crud._borrado import vivo
from app.models.budget import BudgetBucket
from app.schemas.budget import BudgetBucketCreate, BudgetBucketUpdate


async def get_bucket(
    session: AsyncSession,
    owner_id: uuid.UUID,
    bucket_id: uuid.UUID,
    *,
    incluso_borrado: bool = False,
) -> BudgetBucket | None:
    stmt = select(BudgetBucket).where(
        BudgetBucket.id == bucket_id,
        BudgetBucket.owner_id == owner_id,
        vivo(BudgetBucket, incluso_borrado),
    )
    return (await session.execute(stmt)).scalar_one_or_none()


async def validar_bolsillo(
    session: AsyncSession, owner_id: uuid.UUID, bucket_id: uuid.UUID
) -> None:
    """El bolsillo al que se asigna un tope: tiene que ser mio y estar vivo."""
    if await get_bucket(session, owner_id, bucket_id) is None:
        raise DomainError("El bolsillo no existe")


def validar_percent(percent: int | None, bucket_id: uuid.UUID | None) -> None:
    """Un tope en % es un % de la meta de su bolsillo: sin bolsillo no tiene base."""
    if percent is not None and bucket_id is None:
        raise DomainError("Un tope en porcentaje necesita bolsillo")


async def create_bucket(
    session: AsyncSession, owner_id: uuid.UUID, data: BudgetBucketCreate
) -> BudgetBucket:
    bucket = BudgetBucket(owner_id=owner_id, **data.model_dump())
    session.add(bucket)
    await session.commit()
    await session.refresh(bucket)
    return bucket


async def update_bucket(
    session: AsyncSession, bucket: BudgetBucket, data: BudgetBucketUpdate
) -> BudgetBucket:
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(bucket, field, value)
    await session.commit()
    await session.refresh(bucket)
    return bucket


async def soft_delete_bucket(session: AsyncSession, bucket: BudgetBucket) -> None:
    bucket.deleted_at = func.now()
    await session.commit()
