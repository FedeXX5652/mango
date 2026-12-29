"""Reglas de la ingesta (0038). Rutas finas: validan en el CRUD (422), 404 si es
de otro."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user_id
from app.core.errors import DomainError
from app.crud import regla as crud
from app.db import get_session
from app.schemas.regla import RuleCreate, RuleRead, RuleUpdate

router = APIRouter(prefix="/rules", tags=["rules"])

_NOT_FOUND = HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Regla no encontrada")


def _422(exc: DomainError) -> HTTPException:
    return HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc))


@router.post("", response_model=RuleRead, status_code=status.HTTP_201_CREATED)
async def create_rule(
    data: RuleCreate,
    session: AsyncSession = Depends(get_session),
    owner_id: uuid.UUID = Depends(get_current_user_id),
) -> RuleRead:
    try:
        return await crud.create_rule(session, owner_id, data)
    except DomainError as exc:
        raise _422(exc) from exc


@router.patch("/{rule_id}", response_model=RuleRead)
async def update_rule(
    rule_id: uuid.UUID,
    data: RuleUpdate,
    session: AsyncSession = Depends(get_session),
    owner_id: uuid.UUID = Depends(get_current_user_id),
) -> RuleRead:
    rule = await crud.get_rule(session, owner_id, rule_id)
    if rule is None:
        raise _NOT_FOUND
    try:
        return await crud.update_rule(session, owner_id, rule, data)
    except DomainError as exc:
        raise _422(exc) from exc


@router.delete("/{rule_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_rule(
    rule_id: uuid.UUID,
    session: AsyncSession = Depends(get_session),
    owner_id: uuid.UUID = Depends(get_current_user_id),
) -> None:
    rule = await crud.get_rule(session, owner_id, rule_id, incluso_borrado=True)
    if rule is None:
        raise _NOT_FOUND
    if rule.deleted_at is None:  # idempotente
        await crud.soft_delete_rule(session, rule)
