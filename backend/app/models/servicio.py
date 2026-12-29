import uuid
from datetime import datetime

from sqlalchemy import TIMESTAMP, ForeignKey, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.models._base import IdMixin, TimestampMixin


class ServiceToken(Base, IdMixin, TimestampMixin):
    """Token de servicio de un usuario (0038), para que n8n importe movimientos.
    Se guarda solo el hash (sha256): el token en claro se muestra una vez. No se
    sincroniza."""

    __tablename__ = "service_tokens"

    owner_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    token_hash: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    last_used_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True))
