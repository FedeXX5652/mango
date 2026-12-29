"""Reglas de la ingesta (0038): una tabla, `category_rules`. Dicen que mira un
aviso (campo, tipo de coincidencia, patron) y que hacer (acciones opcionales).

La validacion va aca (DomainError, 422) y no solo en los CHECK: un error de la
base llega al cliente como 409, que el conector toma por "ya aplicado".
"""

import re
import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import DomainError
from app.crud._borrado import vivo
from app.crud.category import _accesible as categoria_accesible
from app.crud.category import es_categoria_de_grupo
from app.crud.group import membresia
from app.crud.reminder import get_reminder
from app.crud.tag import get_tag
from app.crud.transaction import _cuenta_accesible
from app.models.category import CategoryRule
from app.schemas.regla import RuleCreate, RuleUpdate

_ACCIONES = ("category_id", "payee", "group_id", "set_kind", "tag_ids", "reminder_id")


async def _validar(session: AsyncSession, user_id: uuid.UUID, r: CategoryRule) -> None:
    if r.match_type == "regex":
        try:
            re.compile(r.pattern)
        except re.error as exc:
            raise DomainError("El patron no es una expresion regular valida") from exc
    if not (r.ignore or any(getattr(r, a) for a in _ACCIONES)):
        raise DomainError("La regla no hace nada: elegí al menos una acción")

    if r.group_id is not None and await membresia(session, r.group_id, user_id) is None:
        raise DomainError("El grupo no existe")
    if r.category_id is not None:
        cat = await categoria_accesible(session, user_id, r.category_id)
        if cat is None:
            raise DomainError("La categoria no existe")
        if r.set_kind in ("expense", "income") and cat.kind != r.set_kind:
            raise DomainError(f"La categoria debe ser de tipo {r.set_kind}")
        if r.group_id is not None and not await es_categoria_de_grupo(
            session, r.category_id, r.group_id
        ):
            raise DomainError("Un movimiento del grupo usa una categoria del grupo")
        if r.group_id is None and cat.group_id is not None:
            raise DomainError("Una categoria del grupo necesita el grupo en la regla")

    if r.set_kind == "transfer":
        if r.transfer_account_id is None:
            raise DomainError("Una transferencia necesita la cuenta de destino")
        if r.category_id is not None or r.group_id is not None:
            raise DomainError("Una transferencia no lleva categoria ni grupo")
        if await _cuenta_accesible(session, user_id, r.transfer_account_id) is None:
            raise DomainError("La cuenta de destino no existe")
    elif r.transfer_account_id is not None:
        raise DomainError("Solo una transferencia lleva cuenta de destino")

    if r.reminder_id is not None and await get_reminder(session, user_id, r.reminder_id) is None:
        raise DomainError("El recordatorio no existe")
    for tag_id in r.tag_ids or []:
        tag = await get_tag(session, user_id, uuid.UUID(str(tag_id)))
        if tag is None:
            raise DomainError("La etiqueta no existe")
        if tag.group_id != r.group_id:
            raise DomainError("Las etiquetas son del grupo de la regla, o tuyas si no lleva grupo")


def _json(values: dict) -> dict:
    # tag_ids se guarda como lista de textos (JSON).
    if values.get("tag_ids") is not None:
        values["tag_ids"] = [str(t) for t in values["tag_ids"]]
    return values


async def create_rule(session: AsyncSession, user_id: uuid.UUID, data: RuleCreate) -> CategoryRule:
    rule = CategoryRule(owner_id=user_id, **_json(data.model_dump()))
    await _validar(session, user_id, rule)
    session.add(rule)
    await session.commit()
    await session.refresh(rule)
    return rule


async def get_rule(
    session: AsyncSession,
    user_id: uuid.UUID,
    rule_id: uuid.UUID,
    *,
    incluso_borrado: bool = False,
) -> CategoryRule | None:
    stmt = select(CategoryRule).where(
        CategoryRule.id == rule_id,
        CategoryRule.owner_id == user_id,
        vivo(CategoryRule, incluso_borrado),
    )
    return (await session.execute(stmt)).scalar_one_or_none()


async def update_rule(
    session: AsyncSession, user_id: uuid.UUID, rule: CategoryRule, data: RuleUpdate
) -> CategoryRule:
    for campo, valor in _json(data.model_dump(exclude_unset=True)).items():
        setattr(rule, campo, valor)
    # Sin autoflush: un CHECK de la base saltaria como 409 antes que este 422.
    with session.no_autoflush:
        await _validar(session, user_id, rule)
    await session.commit()
    await session.refresh(rule)
    return rule


async def soft_delete_rule(session: AsyncSession, rule: CategoryRule) -> None:
    rule.deleted_at = func.now()
    await session.commit()
