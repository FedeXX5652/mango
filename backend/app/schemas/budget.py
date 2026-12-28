import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.account import Currency


def _uno_solo(m):
    # Categoria (sobre) o etiqueta (solo mide): exactamente una.
    if (m.category_id is None) == (m.tag_id is None):
        raise ValueError("Elegi una categoria o una etiqueta, no ambas ni ninguna")
    return m


class BudgetCreate(BaseModel):
    # Asignacion de un mes a un sobre (categoria). El id lo genera el cliente.
    id: uuid.UUID
    category_id: uuid.UUID | None = None
    tag_id: uuid.UUID | None = None
    # Primer dia del mes.
    period_start: date
    amount: int = Field(ge=0)
    currency: Currency
    # Ambito (fase 3b.3, ver 0015/0014). Si viene, es un presupuesto DEL GRUPO:
    # sobre una categoria del grupo, lo ven todos los miembros. Sin group_id es
    # personal. El CRUD valida la membresia y el ambito de la categoria.
    group_id: uuid.UUID | None = None

    _valida = model_validator(mode="after")(_uno_solo)


class BudgetUpdate(BaseModel):
    amount: int | None = Field(default=None, ge=0)


class BudgetRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    category_id: uuid.UUID | None
    tag_id: uuid.UUID | None
    group_id: uuid.UUID | None
    period_start: date
    amount: int
    currency: str
    created_at: datetime
    updated_at: datetime


class BudgetRuleCreate(BaseModel):
    # Asignacion recurrente a un sobre (ver 3.6 / 0004). El id lo genera el cliente.
    id: uuid.UUID
    category_id: uuid.UUID | None = None
    tag_id: uuid.UUID | None = None
    amount: int = Field(ge=0)
    currency: Currency
    active: bool = True

    _valida = model_validator(mode="after")(_uno_solo)


class BudgetRuleUpdate(BaseModel):
    amount: int | None = Field(default=None, ge=0)
    active: bool | None = None


class BudgetRuleRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    category_id: uuid.UUID | None
    tag_id: uuid.UUID | None
    amount: int
    currency: str
    active: bool
    created_at: datetime
    updated_at: datetime
