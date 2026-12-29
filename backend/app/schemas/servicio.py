import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class ServiceTokenCreate(BaseModel):
    # El id lo genera el cliente (decision 5.1); el token lo genera el servidor.
    id: uuid.UUID
    name: str = Field(min_length=1, max_length=60)


class ServiceTokenRead(BaseModel):
    """Sin secreto: solo para listar."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    last_used_at: datetime | None
    created_at: datetime


class ServiceTokenCreated(ServiceTokenRead):
    # El token en claro: se devuelve una sola vez, al crearlo.
    token: str
