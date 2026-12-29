"""Import de movimientos desde los avisos del banco (0038, ver ESPECIFICACION 4).

n8n manda un aviso parseado con campos planos; aca se resuelve todo lo demas:
duplicado, cuenta, reglas y estado. 'pending' solo nace de aca (regla 4).

Orden por item: ya importado (por id del correo o autorizacion) -> regla que
ignora -> cuenta -> rechazo -> duplicado difuso -> reglas y estado.
"""

import re
import uuid
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import Date, and_, cast, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.errors import DomainError
from app.crud import notification as notif
from app.crud.group import membresia
from app.crud.reminder import guardar_ciclo
from app.crud.transaction import _cuenta_accesible
from app.models.account import Account
from app.models.category import Category, CategoryRule
from app.models.reminder import Reminder, ReminderCycle
from app.models.tag import Tag, TransactionTag
from app.models.transaction import Transaction, TransactionSplit
from app.models.user import Group, GroupMember
from app.schemas.importacion import ImportItem, ImportResult
from app.schemas.reminder import ReminderCycleCreate
from app.services.aviso_recordatorios import regla_de
from app.services.repeticion import id_ciclo, ocurrencias

# Direccion de cada evento. Una transferencia recibida llega como `income`.
_KIND = {
    "purchase": "expense",
    "declined": "expense",
    "refund": "income",
    "transfer": "expense",
    "reintegro": "income",
    "debit": "expense",
    "income": "income",
}
# Dias de diferencia para considerar que un movimiento cargado a mano es el mismo.
_VENTANA_DIAS = 2
# Cuanto se mira alrededor del movimiento para ubicar el vencimiento de un
# recordatorio.
_VENTANA_RECORDATORIO = timedelta(days=20)


def _coincide(regla: CategoryRule, texto: str | None) -> bool:
    if not texto:
        return False
    if regla.match_type == "exact":
        return texto.casefold() == regla.pattern.casefold()
    if regla.match_type == "contains":
        return regla.pattern.casefold() in texto.casefold()
    try:
        return re.search(regla.pattern, texto, re.IGNORECASE) is not None
    except re.error:
        return False


async def _regla(session: AsyncSession, owner_id: uuid.UUID, it: ImportItem) -> CategoryRule | None:
    """La primera que coincide, por prioridad (menor numero primero)."""
    campos = {"merchant": it.merchant, "counterparty": it.counterparty, "debit_text": it.debit_text}
    stmt = (
        select(CategoryRule)
        .where(CategoryRule.owner_id == owner_id, CategoryRule.deleted_at.is_(None))
        .order_by(CategoryRule.priority, CategoryRule.created_at, CategoryRule.id)
    )
    for r in (await session.execute(stmt)).scalars():
        if _coincide(r, campos[r.rule_type]):
            return r
    return None


async def _cuenta(session: AsyncSession, owner_id: uuid.UUID, it: ImportItem) -> Account | None:
    """La cuenta por ultimos 4 (credito o debito), CBU o alias, en la moneda del
    aviso. El saldo en otra moneda de una tarjeta hereda sus datos: se busca
    entre las hijas de la que coincide."""
    conds = []
    if it.last4:
        conds += [Account.last4 == it.last4, Account.debit_last4 == it.last4]
    if it.cbu:
        conds.append(Account.cbu == it.cbu)
    if it.alias:
        conds.append(func.lower(Account.alias) == it.alias.lower())
    if not conds:
        return None
    base = (Account.owner_id == owner_id, Account.deleted_at.is_(None), Account.archived.is_(False))
    madres = select(Account.id).where(*base, or_(*conds))
    stmt = (
        select(Account)
        .where(
            *base,
            Account.currency == it.currency,
            or_(Account.id.in_(madres), Account.parent_account_id.in_(madres)),
        )
        .order_by(Account.sort_order, Account.created_at)
        .limit(1)
    )
    return (await session.execute(stmt)).scalar_one_or_none()


def _hora(it: ImportItem) -> datetime:
    if it.occurred_at.tzinfo is None:
        return it.occurred_at.replace(tzinfo=ZoneInfo(settings.tz))
    return it.occurred_at


def _dia(momento: datetime) -> date:
    return momento.astimezone(ZoneInfo(settings.tz)).date()


async def _ya_importado(
    session: AsyncSession, owner_id: uuid.UUID, it: ImportItem
) -> Transaction | None:
    """Mismo id de correo, o misma autorizacion con el mismo monto. Cuenta tambien
    lo borrado: quien lo borro no lo quiere de vuelta."""
    mismo = Transaction.external_id == it.external_id
    if it.authorization:
        mismo = or_(
            mismo,
            and_(
                Transaction.raw_payload["authorization"].astext == it.authorization,
                Transaction.amount == it.amount,
            ),
        )
    stmt = select(Transaction).where(Transaction.owner_id == owner_id, mismo).limit(1)
    return (await session.execute(stmt)).scalar_one_or_none()


async def _candidatos(
    session: AsyncSession, owner_id: uuid.UUID, cuenta: Account, it: ImportItem, kind: str
) -> list[Transaction]:
    """Movimientos de la misma cuenta, monto y sentido a `_VENTANA_DIAS` o menos,
    que todavia no vienen de un import."""
    dia = _dia(_hora(it))
    local = cast(func.timezone(settings.tz, Transaction.occurred_at), Date)
    # Un gasto del aviso puede estar cargado a mano como transferencia.
    kinds = [kind, "transfer"] if kind == "expense" else [kind]
    stmt = select(Transaction).where(
        Transaction.owner_id == owner_id,
        Transaction.deleted_at.is_(None),
        Transaction.external_id.is_(None),
        Transaction.status != "rejected",
        Transaction.paid_for_id.is_(None),
        Transaction.account_id == cuenta.id,
        Transaction.amount == it.amount,
        Transaction.currency == it.currency,
        Transaction.kind.in_(kinds),
        local.between(dia - timedelta(days=_VENTANA_DIAS), dia + timedelta(days=_VENTANA_DIAS)),
    )
    return list((await session.execute(stmt)).scalars().all())


async def _categoria_ok(
    session: AsyncSession, owner_id: uuid.UUID, category_id: uuid.UUID, kind: str, grupo
) -> bool:
    """La categoria sigue viva, es del tipo del movimiento y del ambito justo
    (la del grupo si va al grupo, personal si no)."""
    cat = await session.get(Category, category_id)
    if cat is None or cat.deleted_at is not None or cat.kind != kind:
        return False
    return cat.group_id == grupo if grupo else cat.owner_id == owner_id


async def _repartir(session: AsyncSession, tx: Transaction) -> None:
    """El reparto por defecto del grupo, como el alta del cliente (splitsDelGrupo):
    partes por miembro, el resto del redondeo a los de mayor resto. Sin reparto o
    con partes todas iguales, no se escribe nada (igual entre todos)."""
    grupo = await session.get(Group, tx.group_id)
    if grupo is None or not grupo.default_split:
        return
    ids = sorted(
        str(u)
        for u in (
            await session.execute(
                select(GroupMember.user_id).where(
                    GroupMember.group_id == tx.group_id, GroupMember.deleted_at.is_(None)
                )
            )
        ).scalars()
    )
    pesos = [int(grupo.default_split.get(i, 0)) for i in ids]
    suma = sum(pesos)
    if suma <= 0 or all(p > 0 and p == pesos[0] for p in pesos):
        return
    base = [tx.amount * p // suma for p in pesos]
    restos = [tx.amount * p % suma for p in pesos]
    orden = sorted(range(len(ids)), key=lambda i: (-restos[i], i))
    sobran = tx.amount - sum(base)
    for i in orden:
        if sobran == 0:
            break
        if pesos[i] > 0:
            base[i] += 1
            sobran -= 1
    for uid, monto in zip(ids, base, strict=True):
        if monto > 0:
            session.add(
                TransactionSplit(
                    id=uuid.uuid5(tx.id, f"split:{uid}"),
                    transaction_id=tx.id,
                    user_id=uuid.UUID(uid),
                    amount=monto,
                )
            )


async def _etiquetar(
    session: AsyncSession, owner_id: uuid.UUID, tx: Transaction, tag_ids: list[str]
) -> None:
    for t in tag_ids:
        tag = await session.get(Tag, uuid.UUID(t))
        # Mismo espacio que el movimiento: del grupo, o personales.
        if tag and tag.deleted_at is None and tag.group_id == tx.group_id:
            session.add(
                TransactionTag(
                    id=uuid.uuid4(), owner_id=owner_id, transaction_id=tx.id, tag_id=tag.id
                )
            )


async def _marcar_recordatorio(
    session: AsyncSession, owner_id: uuid.UUID, reminder_id: uuid.UUID, tx: Transaction
) -> None:
    """Marca pagado el vencimiento sin responder que mas cerca cae del movimiento."""
    r = await session.get(Reminder, reminder_id)
    if r is None or r.deleted_at is not None:
        return
    dia = _dia(tx.occurred_at)
    ocs = ocurrencias(regla_de(r), dia - _VENTANA_RECORDATORIO, dia + _VENTANA_RECORDATORIO)
    respondidos = set(
        (
            await session.execute(
                select(ReminderCycle.id).where(
                    ReminderCycle.reminder_id == r.id,
                    ReminderCycle.status != "pending",
                    ReminderCycle.deleted_at.is_(None),
                )
            )
        ).scalars()
    )
    libres = [o for o in ocs if id_ciclo(r.id, o.nominal) not in respondidos]
    if not libres:
        return
    o = min(libres, key=lambda o: abs((o.vence - dia).days))
    await guardar_ciclo(
        session,
        owner_id,
        ReminderCycleCreate(
            id=id_ciclo(r.id, o.nominal),
            reminder_id=r.id,
            nominal_date=o.nominal,
            status="paid",
            transaction_id=tx.id,
        ),
    )


async def importar_item(session: AsyncSession, owner_id: uuid.UUID, it: ImportItem) -> ImportResult:
    res = ImportResult(external_id=it.external_id, result="pending")
    previo = await _ya_importado(session, owner_id, it)
    if previo is not None:
        res.id, res.result = str(previo.id), "duplicate"
        return res

    regla = await _regla(session, owner_id, it)
    if regla is not None and regla.ignore:
        res.result, res.rule_id = "ignored", str(regla.id)
        return res

    cuenta = await _cuenta(session, owner_id, it)
    kind = _KIND[it.event]
    payload = it.model_dump(mode="json")
    momento = _hora(it)
    payee = (regla.payee if regla else None) or it.merchant or it.counterparty or it.debit_text

    razon: str | None = None
    if it.event != "declined":
        if cuenta is None:
            razon = "no_account_for_currency"
        else:
            cands = await _candidatos(session, owner_id, cuenta, it, kind)
            if len(cands) == 1:
                # El importado completa lo que faltaba; el movimiento sigue siendo
                # el que cargo la persona.
                tx = cands[0]
                tx.external_id, tx.raw_payload, tx.occurred_at = it.external_id, payload, momento
                tx.payee = tx.payee or payee
                await session.commit()
                res.id, res.result = str(tx.id), "linked"
                return res
            if cands:
                razon = "possible_duplicate"
                payload["candidatos"] = [str(c.id) for c in cands]

    # Que hace la regla. Con la cuenta resuelta puede cambiar el tipo; el resto
    # (grupo, etiquetas, recordatorio) solo si el movimiento queda aceptado.
    destino = None
    if regla and regla.set_kind and cuenta is not None:
        if regla.set_kind != "transfer":
            kind = regla.set_kind
        elif regla.transfer_account_id != cuenta.id and await _cuenta_accesible(
            session, owner_id, regla.transfer_account_id
        ):
            kind, destino = "transfer", regla.transfer_account_id
    grupo = None
    if regla and regla.group_id and kind != "transfer":
        if await membresia(session, regla.group_id, owner_id) is not None:
            grupo = regla.group_id
    categoria = None
    if regla and regla.category_id and kind != "transfer":
        if await _categoria_ok(session, owner_id, regla.category_id, kind, grupo):
            categoria = regla.category_id

    declinado = it.event == "declined"
    if not declinado and razon is None and kind != "transfer" and categoria is None:
        razon = "no_category"
    aceptado = not declinado and razon is None
    if not aceptado:
        grupo = None

    cuotas = (
        it.installments if cuenta and cuenta.type == "credit_card" and kind == "expense" else None
    )
    tx = Transaction(
        id=uuid.uuid4(),
        owner_id=owner_id,
        kind=kind,
        status="rejected" if declinado else "confirmed" if aceptado else "pending",
        visibility="shared" if grupo else "private",
        group_id=grupo,
        occurred_at=momento,
        account_id=cuenta.id if cuenta else None,
        transfer_account_id=destino,
        category_id=categoria if aceptado else None,
        amount=it.amount,
        currency=it.currency,
        payee=payee,
        source="email_import",
        external_id=it.external_id,
        raw_payload=payload,
        pending_reason=razon,
        installments=cuotas,
        applied_rule_id=regla.id if aceptado and regla else None,
    )
    # Pendiente con una regla que puso categoria: queda sugerida, no aplicada.
    if razon is not None and categoria is not None:
        tx.suggested_category_id, tx.suggestion_source = categoria, "rule"
    session.add(tx)
    await session.flush()
    if aceptado and regla:
        if grupo:
            await _repartir(session, tx)
        await _etiquetar(session, owner_id, tx, regla.tag_ids or [])
    await session.commit()
    if aceptado and regla and regla.reminder_id:
        await _marcar_recordatorio(session, owner_id, regla.reminder_id, tx)

    res.id = str(tx.id)
    res.reason = razon
    if declinado:
        res.result = "declined"
    elif aceptado:
        res.result, res.rule_id = "auto_accepted", str(regla.id) if regla else None
    return res


async def _avisar(session: AsyncSession, owner_id: uuid.UUID, salida: list[ImportResult]) -> None:
    """UN push por tanda con lo que entro (0038). Un rechazo no es un movimiento
    nuevo, ni lo ya importado: avisa lo aceptado solo y lo pendiente."""
    solos = sum(r.result == "auto_accepted" for r in salida)
    revisar = sum(r.result == "pending" and r.id is not None for r in salida)
    if solos + revisar == 0:
        return
    n = solos + revisar
    await notif.crear(
        session,
        user_id=owner_id,
        tipo="ingesta",
        title=f"Entraron {n} movimiento{'' if n == 1 else 's'}",
        body=f"({solos} aceptado{'' if solos == 1 else 's'} solo{'' if solos == 1 else 's'}, "
        f"{revisar} para revisar)",
        link="/bandeja",
    )
    await session.commit()


async def importar(
    session: AsyncSession, owner_id: uuid.UUID, items: list[ImportItem]
) -> list[ImportResult]:
    """Un item que falla no frena a los demas: vuelve como `error`."""
    salida = []
    for it in items:
        try:
            salida.append(await importar_item(session, owner_id, it))
        except (DomainError, IntegrityError) as exc:
            await session.rollback()
            salida.append(ImportResult(external_id=it.external_id, result="error", reason=str(exc)))
    await _avisar(session, owner_id, salida)
    return salida
