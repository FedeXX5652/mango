"""Asignaciones recurrentes a sobres (ver 3.6 / 0004).

Una regla dice "asigna este monto a este sobre todos los meses". `apply_due`
crea la fila de `budgets` del mes para cada regla activa que todavia
no tenga una: nunca pisa una asignacion hecha a mano. Reemplaza al viejo
`default_budget`. Se dispara desde `/recurring/run`.
"""

import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import DomainError
from app.crud._borrado import vivo
from app.crud.budget import etiqueta_existe
from app.crud.budget_bucket import validar_bolsillo, validar_percent
from app.models.budget import BudgetRule
from app.models.category import Category
from app.schemas.budget import BudgetRuleCreate, BudgetRuleUpdate


async def _category_kind(
    session: AsyncSession, owner_id: uuid.UUID, category_id: uuid.UUID
) -> str | None:
    stmt = select(Category.kind).where(
        Category.id == category_id,
        Category.owner_id == owner_id,
        Category.deleted_at.is_(None),
    )
    return (await session.execute(stmt)).scalar_one_or_none()


async def get_rule(
    session: AsyncSession, owner_id: uuid.UUID, rule_id: uuid.UUID, *, incluso_borrado: bool = False
) -> BudgetRule | None:
    stmt = select(BudgetRule).where(
        BudgetRule.id == rule_id,
        BudgetRule.owner_id == owner_id,
        vivo(BudgetRule, incluso_borrado),
    )
    return (await session.execute(stmt)).scalar_one_or_none()


async def create_rule(
    session: AsyncSession, owner_id: uuid.UUID, data: BudgetRuleCreate
) -> BudgetRule:
    validar_percent(data.percent, data.bucket_id)
    if data.bucket_id is not None:
        await validar_bolsillo(session, owner_id, data.bucket_id)
    if data.tag_id is not None:
        if not await etiqueta_existe(session, owner_id, None, data.tag_id):
            raise DomainError("La etiqueta no existe")
    else:
        kind = await _category_kind(session, owner_id, data.category_id)
        if kind is None:
            raise DomainError("La categoria no existe")
        if kind != "expense":
            raise DomainError("Solo se asigna a sobres de gasto")

    dup = (
        await session.execute(
            select(BudgetRule.id).where(
                BudgetRule.owner_id == owner_id,
                BudgetRule.group_id.is_(None),
                BudgetRule.category_id.is_not_distinct_from(data.category_id),
                BudgetRule.tag_id.is_not_distinct_from(data.tag_id),
                # Un sobre por moneda: la recurrente en pesos y la en dolares
                # son dos reglas distintas (ver 0005).
                BudgetRule.currency == data.currency,
                BudgetRule.deleted_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    if dup is not None:
        raise DomainError("Ya hay una asignacion recurrente para ese sobre y moneda")

    rule = BudgetRule(owner_id=owner_id, **data.model_dump())
    session.add(rule)
    await session.commit()
    await session.refresh(rule)
    return rule


async def update_rule(
    session: AsyncSession, owner_id: uuid.UUID, rule: BudgetRule, data: BudgetRuleUpdate
) -> BudgetRule:
    campos = data.model_dump(exclude_unset=True)
    validar_percent(campos.get("percent", rule.percent), campos.get("bucket_id", rule.bucket_id))
    if data.bucket_id is not None:
        await validar_bolsillo(session, owner_id, data.bucket_id)
    for field, value in campos.items():
        setattr(rule, field, value)
    await session.commit()
    await session.refresh(rule)
    return rule


async def soft_delete_rule(session: AsyncSession, rule: BudgetRule) -> None:
    rule.deleted_at = func.now()
    await session.commit()
