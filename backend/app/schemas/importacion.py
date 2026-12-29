from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

Evento = Literal["purchase", "declined", "refund", "transfer", "reintegro", "debit", "income"]
Texto = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class ImportItem(BaseModel):
    """Un aviso ya parseado por n8n (0038). Campos planos: la API resuelve cuenta,
    categoria y estado."""

    # Id del correo: lo que hace idempotente al import.
    external_id: Texto
    authorization: Texto | None = None
    reference: Texto | None = None
    # Con hora. Sin zona se toma la del servidor (settings.tz).
    occurred_at: datetime
    # Centavos, magnitud positiva (la direccion la da `event`).
    amount: int = Field(gt=0)
    currency: Annotated[str, StringConstraints(to_upper=True, min_length=3, max_length=3)]
    event: Evento
    # De donde salio, con lo que traiga el aviso: ultimos 4 (de credito o de
    # debito), CBU o alias.
    last4: Annotated[str, StringConstraints(pattern=r"^[0-9]{4}$")] | None = None
    cbu: Annotated[str, StringConstraints(pattern=r"^[0-9]{22}$")] | None = None
    alias: Texto | None = None
    # Tal como vino en el aviso.
    merchant: Texto | None = None
    counterparty: Texto | None = None
    debit_text: Texto | None = None
    country: Texto | None = None
    city: Texto | None = None
    installments: int | None = Field(default=None, ge=2, le=99)
    original_amount: int | None = Field(default=None, gt=0)
    original_currency: (
        Annotated[str, StringConstraints(to_upper=True, min_length=3, max_length=3)] | None
    ) = None
    raw_text: str | None = None


Resultado = Literal[
    "auto_accepted", "pending", "linked", "duplicate", "ignored", "declined", "error"
]


class ImportResult(BaseModel):
    external_id: str
    id: str | None = None
    result: Resultado
    reason: str | None = None
    rule_id: str | None = None
