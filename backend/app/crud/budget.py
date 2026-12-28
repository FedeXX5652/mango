"""Asignaciones a sobres (presupuesto por sobres, ver 3.6 / 0004).

Una fila = la asignacion de un mes a un sobre (categoria). El calculo de saldo,
arrastre y "por asignar" vive en el cliente (SQLite local); aca solo se guarda
el dato con su validacion de dominio.
"""

import uuid

from sqlalchemy import false, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import DomainError
from app.crud._borrado import vivo
from app.crud.budget_bucket import validar_bolsillo, validar_percent
from app.crud.group import membresia
from app.models.budget import Budget
from app.models.category import Category
from app.models.tag import Tag
from app.models.user import GroupMember
from app.schemas.budget import BudgetCreate, BudgetUpdate


def _mis_grupos(owner_id: uuid.UUID):
    return select(GroupMember.group_id).where(
        GroupMember.user_id == owner_id, GroupMember.deleted_at.is_(None)
    )


async def _category_kind_personal(
    session: AsyncSession, owner_id: uuid.UUID, category_id: uuid.UUID
) -> str | None:
    # Un tope personal tambien puede medir una categoria de un grupo mio: mide lo
    # que salio de MIS cuentas (el cliente lo calcula).
    stmt = select(Category.kind).where(
        Category.id == category_id,
        or_(Category.owner_id == owner_id, Category.group_id.in_(_mis_grupos(owner_id))),
        Category.deleted_at.is_(None),
    )
    return (await session.execute(stmt)).scalar_one_or_none()


async def _category_kind_de_grupo(
    session: AsyncSession, group_id: uuid.UUID, category_id: uuid.UUID
) -> str | None:
    stmt = select(Category.kind).where(
        Category.id == category_id,
        Category.group_id == group_id,
        Category.deleted_at.is_(None),
    )
    return (await session.execute(stmt)).scalar_one_or_none()


async def etiqueta_existe(
    session: AsyncSession,
    owner_id: uuid.UUID,
    group_id: uuid.UUID | None,
    tag_id: uuid.UUID,
    *,
    con_grupos: bool = False,
) -> bool:
    """La etiqueta es del mismo ambito que el tope: personal mia, o del grupo. Con
    `con_grupos`, un tope personal tambien puede medir una etiqueta de un grupo mio
    (las reglas automaticas no)."""
    ambito = (
        Tag.group_id == group_id
        if group_id is not None
        else (
            (Tag.group_id.is_(None) & (Tag.owner_id == owner_id))
            | (Tag.group_id.in_(_mis_grupos(owner_id)) if con_grupos else false())
        )
    )
    stmt = select(Tag.id).where(Tag.id == tag_id, ambito, Tag.deleted_at.is_(None))
    return (await session.execute(stmt)).scalar_one_or_none() is not None


async def get_budget(
    session: AsyncSession,
    owner_id: uuid.UUID,
    budget_id: uuid.UUID,
    *,
    incluso_borrado: bool = False,
) -> Budget | None:
    """El presupuesto si el usuario lo puede tocar: personal suyo, o de un grupo
    del que es miembro (ver 0015)."""
    budget = (
        await session.execute(
            select(Budget).where(Budget.id == budget_id, vivo(Budget, incluso_borrado))
        )
    ).scalar_one_or_none()
    if budget is None:
        return None
    if budget.owner_id == owner_id:
        return budget
    if budget.group_id is not None and await membresia(session, budget.group_id, owner_id):
        return budget
    return None


async def create_budget(session: AsyncSession, owner_id: uuid.UUID, data: BudgetCreate) -> Budget:
    # Ambito: de grupo (miembro, categoria del grupo) o personal.
    if data.group_id is not None:
        if await membresia(session, data.group_id, owner_id) is None:
            raise DomainError("El grupo no existe")
        dueno: uuid.UUID | None = None
        grupo: uuid.UUID | None = data.group_id
    else:
        dueno = owner_id
        grupo = None
    validar_percent(data.percent, data.bucket_id)
    if data.bucket_id is not None:
        if grupo is not None:
            raise DomainError("Los bolsillos son solo del presupuesto personal")
        await validar_bolsillo(session, owner_id, data.bucket_id)
    if data.tag_id is not None:
        if not await etiqueta_existe(session, owner_id, grupo, data.tag_id, con_grupos=True):
            raise DomainError("La etiqueta no existe")
    else:
        if grupo is not None:
            kind = await _category_kind_de_grupo(session, grupo, data.category_id)
        else:
            kind = await _category_kind_personal(session, owner_id, data.category_id)
        if kind is None:
            raise DomainError("La categoria no existe")
        if kind != "expense":
            raise DomainError("Solo se asigna a sobres de gasto")

    dup = (
        await session.execute(
            select(Budget.id).where(
                Budget.owner_id.is_(dueno) if dueno is None else Budget.owner_id == dueno,
                Budget.group_id.is_(grupo) if grupo is None else Budget.group_id == grupo,
                Budget.category_id.is_not_distinct_from(data.category_id),
                Budget.tag_id.is_not_distinct_from(data.tag_id),
                # La moneda es parte de la identidad del sobre (ver 0005).
                Budget.currency == data.currency,
                Budget.period_start == data.period_start,
                Budget.deleted_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    if dup is not None:
        raise DomainError("Ya hay una asignacion para ese sobre, moneda y mes")

    campos = data.model_dump(exclude={"group_id"})
    budget = Budget(owner_id=dueno, group_id=grupo, **campos)
    session.add(budget)
    await session.commit()
    await session.refresh(budget)
    return budget


async def update_budget(
    session: AsyncSession, owner_id: uuid.UUID, budget: Budget, data: BudgetUpdate
) -> Budget:
    campos = data.model_dump(exclude_unset=True)
    validar_percent(
        campos.get("percent", budget.percent), campos.get("bucket_id", budget.bucket_id)
    )
    if data.bucket_id is not None:
        if budget.group_id is not None:
            raise DomainError("Los bolsillos son solo del presupuesto personal")
        await validar_bolsillo(session, owner_id, data.bucket_id)
    for field, value in campos.items():
        setattr(budget, field, value)
    await session.commit()
    await session.refresh(budget)
    return budget


async def soft_delete_budget(session: AsyncSession, budget: Budget) -> None:
    budget.deleted_at = func.now()
    await session.commit()
