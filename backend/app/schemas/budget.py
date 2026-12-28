import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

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
    # Bolsillo (solo personal, ver BudgetBucket).
    bucket_id: uuid.UUID | None = None
    # % de la meta del bolsillo en puntos basicos (requiere bucket_id).
    percent: int | None = Field(default=None, ge=0, le=10000)

    _valida = model_validator(mode="after")(_uno_solo)


class BudgetUpdate(BaseModel):
    amount: int | None = Field(default=None, ge=0)
    # Se manda null para sacarlo del bolsillo (exclude_unset distingue el caso).
    bucket_id: uuid.UUID | None = None
    percent: int | None = Field(default=None, ge=0, le=10000)


class BudgetRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    category_id: uuid.UUID | None
    tag_id: uuid.UUID | None
    bucket_id: uuid.UUID | None
    percent: int | None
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
    bucket_id: uuid.UUID | None = None
    # % de la meta del bolsillo en puntos basicos (requiere bucket_id).
    percent: int | None = Field(default=None, ge=0, le=10000)

    _valida = model_validator(mode="after")(_uno_solo)


class BudgetRuleUpdate(BaseModel):
    amount: int | None = Field(default=None, ge=0)
    active: bool | None = None
    bucket_id: uuid.UUID | None = None
    percent: int | None = Field(default=None, ge=0, le=10000)


class BudgetRuleRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    category_id: uuid.UUID | None
    tag_id: uuid.UUID | None
    bucket_id: uuid.UUID | None
    percent: int | None
    amount: int
    currency: str
    active: bool
    created_at: datetime
    updated_at: datetime


def _nombre_no_vacio(v: str | None) -> str | None:
    if v is not None and not v.strip():
        raise ValueError("El nombre no puede estar vacio")
    return v.strip() if v is not None else v


class BudgetBucketCreate(BaseModel):
    id: uuid.UUID
    name: str
    # Puntos basicos: 5000 = 50%.
    percent: int = Field(ge=0, le=10000)
    sort_order: int = 0
    savings: bool = False

    _nombre = field_validator("name")(_nombre_no_vacio)


class BudgetBucketUpdate(BaseModel):
    name: str | None = None
    percent: int | None = Field(default=None, ge=0, le=10000)
    sort_order: int | None = None
    savings: bool | None = None

    _nombre = field_validator("name")(_nombre_no_vacio)


class BudgetBucketRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    percent: int
    sort_order: int
    savings: bool
    created_at: datetime
    updated_at: datetime
