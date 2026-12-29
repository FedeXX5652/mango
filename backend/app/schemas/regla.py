import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, field_validator

RuleType = Literal["merchant", "counterparty", "debit_text"]
MatchType = Literal["exact", "contains", "regex"]
SetKind = Literal["expense", "income", "transfer"]


def _patron(v: str | None) -> str | None:
    if v is None:
        return v
    limpio = v.strip()
    if not limpio:
        raise ValueError("El patron no puede estar vacio")
    return limpio


class RuleBase(BaseModel):
    rule_type: RuleType = "merchant"
    match_type: MatchType = "contains"
    pattern: str
    priority: int = 100
    # Acciones, todas opcionales (0038).
    category_id: uuid.UUID | None = None
    payee: str | None = None
    group_id: uuid.UUID | None = None
    set_kind: SetKind | None = None
    transfer_account_id: uuid.UUID | None = None
    tag_ids: list[uuid.UUID] | None = None
    reminder_id: uuid.UUID | None = None
    ignore: bool = False

    _patron = field_validator("pattern")(_patron)


class RuleCreate(RuleBase):
    # El id lo genera el cliente (decision 5.1).
    id: uuid.UUID
    # 'learned' = la creo "Recordar para la proxima".
    source: Literal["user", "learned"] = "user"


class RuleUpdate(BaseModel):
    rule_type: RuleType | None = None
    match_type: MatchType | None = None
    pattern: str | None = None
    priority: int | None = None
    category_id: uuid.UUID | None = None
    payee: str | None = None
    group_id: uuid.UUID | None = None
    set_kind: SetKind | None = None
    transfer_account_id: uuid.UUID | None = None
    tag_ids: list[uuid.UUID] | None = None
    reminder_id: uuid.UUID | None = None
    ignore: bool | None = None

    _patron = field_validator("pattern")(_patron)


class RuleRead(RuleBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    source: str
    created_at: datetime
    updated_at: datetime
