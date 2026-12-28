"""Rutas de bolsillos de topes. CRUD plano; el calculo vive en el cliente."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user_id
from app.crud import budget_bucket as crud
from app.db import get_session
from app.schemas.budget import BudgetBucketCreate, BudgetBucketRead, BudgetBucketUpdate

router = APIRouter(prefix="/budget-buckets", tags=["budget-buckets"])

_NOT_FOUND = "Bolsillo no encontrado"


@router.post("", response_model=BudgetBucketRead, status_code=status.HTTP_201_CREATED)
async def create_bucket(
    data: BudgetBucketCreate,
    session: AsyncSession = Depends(get_session),
    owner_id: uuid.UUID = Depends(get_current_user_id),
) -> BudgetBucketRead:
    return await crud.create_bucket(session, owner_id, data)


@router.patch("/{bucket_id}", response_model=BudgetBucketRead)
async def update_bucket(
    bucket_id: uuid.UUID,
    data: BudgetBucketUpdate,
    session: AsyncSession = Depends(get_session),
    owner_id: uuid.UUID = Depends(get_current_user_id),
) -> BudgetBucketRead:
    bucket = await crud.get_bucket(session, owner_id, bucket_id)
    if bucket is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND)
    return await crud.update_bucket(session, bucket, data)


@router.delete("/{bucket_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_bucket(
    bucket_id: uuid.UUID,
    session: AsyncSession = Depends(get_session),
    owner_id: uuid.UUID = Depends(get_current_user_id),
) -> None:
    bucket = await crud.get_bucket(session, owner_id, bucket_id, incluso_borrado=True)
    if bucket is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND)
    # Idempotente (1.7.0): lo ya borrado da 204, no un 404 que iria a "Rechazados".
    if bucket.deleted_at is not None:
        return
    await crud.soft_delete_bucket(session, bucket)
