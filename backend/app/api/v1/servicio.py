"""Tokens de servicio (para que n8n importe) y la ruta de import (0038).

Los tokens se manejan con la sesion normal; el import solo acepta un token de
servicio y solo desde la red local."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user_id, get_service_user_id, solo_red_privada
from app.crud import importacion, servicio
from app.db import get_session
from app.schemas.importacion import ImportItem, ImportResult
from app.schemas.servicio import ServiceTokenCreate, ServiceTokenCreated, ServiceTokenRead

router = APIRouter(tags=["ingesta"])


@router.post(
    "/service-tokens", response_model=ServiceTokenCreated, status_code=status.HTTP_201_CREATED
)
async def create_token(
    data: ServiceTokenCreate,
    session: AsyncSession = Depends(get_session),
    owner_id: uuid.UUID = Depends(get_current_user_id),
) -> ServiceTokenCreated:
    fila, token = await servicio.create_token(session, owner_id, data.id, data.name)
    return ServiceTokenCreated(**ServiceTokenRead.model_validate(fila).model_dump(), token=token)


@router.get("/service-tokens", response_model=list[ServiceTokenRead])
async def list_tokens(
    session: AsyncSession = Depends(get_session),
    owner_id: uuid.UUID = Depends(get_current_user_id),
) -> list[ServiceTokenRead]:
    return await servicio.list_tokens(session, owner_id)


@router.delete("/service-tokens/{token_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_token(
    token_id: uuid.UUID,
    session: AsyncSession = Depends(get_session),
    owner_id: uuid.UUID = Depends(get_current_user_id),
) -> None:
    fila = await servicio.get_token(session, owner_id, token_id, incluso_borrado=True)
    if fila is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Token no encontrado")
    if fila.deleted_at is None:  # idempotente
        await servicio.revoke_token(session, fila)


@router.post(
    "/transactions/import",
    response_model=list[ImportResult],
    dependencies=[Depends(solo_red_privada)],
)
async def import_transactions(
    data: ImportItem | list[ImportItem],
    session: AsyncSession = Depends(get_session),
    owner_id: uuid.UUID = Depends(get_service_user_id),
) -> list[ImportResult]:
    items = data if isinstance(data, list) else [data]
    return await importacion.importar(session, owner_id, items)
