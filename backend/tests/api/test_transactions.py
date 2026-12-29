"""API de transacciones (Inc 6): los 3 tipos y su validacion de dominio."""

import uuid
from decimal import Decimal
from types import SimpleNamespace

from sqlalchemy import text

OCCURRED = "2026-08-30T12:00:00-03:00"


async def _account(api: SimpleNamespace, currency: str = "ARS") -> str:
    resp = await api.client.post(
        "/api/v1/accounts",
        json={"id": str(uuid.uuid4()), "name": "Cuenta", "type": "cash", "currency": currency},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()["id"]


async def _category(api: SimpleNamespace, kind: str = "expense") -> str:
    resp = await api.client.post(
        "/api/v1/categories",
        json={"id": str(uuid.uuid4()), "name": f"Cat {kind}", "kind": kind},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()["id"]


def _tx(**over) -> dict:
    base = {
        "id": str(uuid.uuid4()),
        "kind": "expense",
        "occurred_at": OCCURRED,
        "amount": 230272,
        "currency": "ARS",
    }
    base.update(over)
    return base


# --- El dueño lo pone la sesion ----------------------------------------------


async def test_owner_id_del_cliente_se_ignora(api: SimpleNamespace) -> None:
    """El cliente manda `owner_id` para que su fila local se vea como va a quedar
    (sin el, un gasto cargado sin conexion no era "mio" y rompia el balance del
    grupo). El dueño real lo pone la sesion: el del cuerpo se ignora."""
    acc = await _account(api)
    cat = await _category(api, "expense")
    ajeno = str(uuid.uuid4())
    resp = await api.client.post(
        "/api/v1/transactions", json=_tx(account_id=acc, category_id=cat, owner_id=ajeno)
    )
    assert resp.status_code == 201, resp.text
    fila = await api.fila("transactions", resp.json()["id"])
    assert str(fila["owner_id"]) == str(api.owner_id)


async def test_owner_id_de_cuenta_se_ignora(api: SimpleNamespace) -> None:
    resp = await api.client.post(
        "/api/v1/accounts",
        json={
            "id": str(uuid.uuid4()),
            "name": "Caja",
            "type": "cash",
            "currency": "ARS",
            "owner_id": str(uuid.uuid4()),
        },
    )
    assert resp.status_code == 201, resp.text
    fila = await api.fila("accounts", resp.json()["id"])
    assert str(fila["owner_id"]) == str(api.owner_id)


# --- Alta valida de los tres tipos ------------------------------------------


async def test_create_expense(api: SimpleNamespace) -> None:
    acc = await _account(api)
    cat = await _category(api, "expense")
    resp = await api.client.post(
        "/api/v1/transactions", json=_tx(account_id=acc, category_id=cat, payee="SUBE")
    )
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["status"] == "confirmed"
    assert body["source"] == "manual"
    assert body["amount"] == 230272
    assert body["payee"] == "SUBE"


async def test_create_income(api: SimpleNamespace) -> None:
    acc = await _account(api)
    cat = await _category(api, "income")
    resp = await api.client.post(
        "/api/v1/transactions",
        json=_tx(kind="income", account_id=acc, category_id=cat),
    )
    assert resp.status_code == 201, resp.text
    assert resp.json()["kind"] == "income"


async def test_create_transfer(api: SimpleNamespace) -> None:
    origin = await _account(api)
    dest = await _account(api)
    resp = await api.client.post(
        "/api/v1/transactions",
        json=_tx(kind="transfer", account_id=origin, transfer_account_id=dest),
    )
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["transfer_account_id"] == dest
    assert body["category_id"] is None


# --- Reglas de dominio ------------------------------------------------------


async def test_expense_requires_category(api: SimpleNamespace) -> None:
    acc = await _account(api)
    resp = await api.client.post("/api/v1/transactions", json=_tx(account_id=acc))
    assert resp.status_code == 422
    assert "categoria" in resp.json()["detail"].lower()


async def test_expense_rejects_income_category(api: SimpleNamespace) -> None:
    acc = await _account(api)
    cat = await _category(api, "income")
    resp = await api.client.post("/api/v1/transactions", json=_tx(account_id=acc, category_id=cat))
    assert resp.status_code == 422
    assert "tipo expense" in resp.json()["detail"]


async def test_transfer_needs_destination(api: SimpleNamespace) -> None:
    origin = await _account(api)
    resp = await api.client.post(
        "/api/v1/transactions", json=_tx(kind="transfer", account_id=origin)
    )
    assert resp.status_code == 422
    assert "destino" in resp.json()["detail"]


async def test_transfer_accounts_must_differ(api: SimpleNamespace) -> None:
    acc = await _account(api)
    resp = await api.client.post(
        "/api/v1/transactions",
        json=_tx(kind="transfer", account_id=acc, transfer_account_id=acc),
    )
    assert resp.status_code == 422
    assert "distintas" in resp.json()["detail"]


async def test_transfer_rejects_category(api: SimpleNamespace) -> None:
    origin = await _account(api)
    dest = await _account(api)
    cat = await _category(api, "expense")
    resp = await api.client.post(
        "/api/v1/transactions",
        json=_tx(kind="transfer", account_id=origin, transfer_account_id=dest, category_id=cat),
    )
    assert resp.status_code == 422
    assert "transferencia no lleva categoria" in resp.json()["detail"]


async def test_negative_amount_rejected(api: SimpleNamespace) -> None:
    acc = await _account(api)
    cat = await _category(api)
    resp = await api.client.post(
        "/api/v1/transactions", json=_tx(account_id=acc, category_id=cat, amount=-1)
    )
    assert resp.status_code == 422  # lo corta Pydantic (ge=0)


async def test_account_must_exist(api: SimpleNamespace) -> None:
    cat = await _category(api)
    resp = await api.client.post(
        "/api/v1/transactions", json=_tx(account_id=str(uuid.uuid4()), category_id=cat)
    )
    assert resp.status_code == 422
    assert "cuenta no existe" in resp.json()["detail"].lower()


async def test_manual_cannot_force_pending(api: SimpleNamespace) -> None:
    # `status` no se acepta del payload: lo pone el servidor (regla 4).
    acc = await _account(api)
    cat = await _category(api)
    resp = await api.client.post(
        "/api/v1/transactions",
        json=_tx(account_id=acc, category_id=cat, status="pending"),
    )
    assert resp.status_code == 201
    assert resp.json()["status"] == "confirmed"
    assert resp.json()["source"] == "manual"


async def test_el_cliente_no_puede_hacerse_pasar_por_la_ingesta(api: SimpleNamespace) -> None:
    # 'email_import' es de la ingesta automatica y es el unico origen que puede
    # dejar un movimiento en 'pending'. Se rechaza de entrada, no se ignora en
    # silencio: si el cliente lo manda es un error que hay que ver.
    acc = await _account(api)
    cat = await _category(api)
    resp = await api.client.post(
        "/api/v1/transactions",
        json=_tx(account_id=acc, category_id=cat, source="email_import"),
    )
    assert resp.status_code == 422


async def test_el_cliente_marca_lo_que_genero_una_recurrente(api: SimpleNamespace) -> None:
    # Las recurrentes las genera el dispositivo (ESPECIFICACION 3.7), asi que
    # tiene que poder decir de donde salio el movimiento. Sigue siendo confirmed.
    acc = await _account(api)
    cat = await _category(api)
    resp = await api.client.post(
        "/api/v1/transactions",
        json=_tx(account_id=acc, category_id=cat, source="recurring"),
    )
    assert resp.status_code == 201
    assert resp.json()["source"] == "recurring"
    assert resp.json()["status"] == "confirmed"


async def test_big_amount_keeps_precision(api: SimpleNamespace) -> None:
    big = 9_000_000_000_000_000
    acc = await _account(api)
    cat = await _category(api)
    resp = await api.client.post(
        "/api/v1/transactions", json=_tx(account_id=acc, category_id=cat, amount=big)
    )
    assert resp.status_code == 201
    assert resp.json()["amount"] == big


# --- Aislamiento, edicion, borrado ------------------------------------------


async def test_other_users_transaction_is_404(api: SimpleNamespace) -> None:
    other_user = uuid.uuid4()
    other_acc = uuid.uuid4()
    other_cat = uuid.uuid4()
    other_tx = uuid.uuid4()
    await api.session.execute(
        text(
            "INSERT INTO users (id, username, password_hash, display_name) "
            "VALUES (:id, :u, 'x', 'Otro')"
        ),
        {"id": other_user, "u": f"{other_user}@test.local"},
    )
    await api.session.execute(
        text(
            "INSERT INTO accounts (id, owner_id, name, type, currency) "
            "VALUES (:id, :owner, 'Ajena', 'cash', 'ARS')"
        ),
        {"id": other_acc, "owner": other_user},
    )
    await api.session.execute(
        text(
            "INSERT INTO categories (id, owner_id, name, kind) "
            "VALUES (:id, :owner, 'Sueldo', 'income')"
        ),
        {"id": other_cat, "owner": other_user},
    )
    await api.session.execute(
        text(
            "INSERT INTO transactions "
            "(id, owner_id, kind, status, occurred_at, amount, currency, source, "
            " account_id, category_id) "
            "VALUES (:id, :owner, 'income', 'confirmed', now(), 100, 'ARS', 'manual', "
            " :acc, :cat)"
        ),
        {"id": other_tx, "owner": other_user, "acc": other_acc, "cat": other_cat},
    )
    await api.session.flush()
    assert (
        await api.client.patch(f"/api/v1/transactions/{other_tx}", json={"amount": 1})
    ).status_code == 404


async def test_update_amount_and_payee(api: SimpleNamespace) -> None:
    acc = await _account(api)
    cat = await _category(api)
    created = (
        await api.client.post("/api/v1/transactions", json=_tx(account_id=acc, category_id=cat))
    ).json()
    resp = await api.client.patch(
        f"/api/v1/transactions/{created['id']}", json={"amount": 500, "payee": "Kiosco"}
    )
    assert resp.status_code == 200
    assert resp.json()["amount"] == 500
    assert resp.json()["payee"] == "Kiosco"


async def test_update_to_income_category_rejected(api: SimpleNamespace) -> None:
    acc = await _account(api)
    exp = await _category(api, "expense")
    inc = await _category(api, "income")
    created = (
        await api.client.post("/api/v1/transactions", json=_tx(account_id=acc, category_id=exp))
    ).json()
    resp = await api.client.patch(
        f"/api/v1/transactions/{created['id']}", json={"category_id": inc}
    )
    assert resp.status_code == 422


async def test_soft_delete_hides(api: SimpleNamespace) -> None:
    acc = await _account(api)
    cat = await _category(api)
    created = (
        await api.client.post("/api/v1/transactions", json=_tx(account_id=acc, category_id=cat))
    ).json()
    assert (await api.client.delete(f"/api/v1/transactions/{created['id']}")).status_code == 204
    # Borrado logico: la fila queda con deleted_at y la API no la deja modificar.
    # Borrarla otra vez no es un error (1.7.0).
    assert (await api.fila("transactions", created["id"]))["deleted_at"] is not None
    r = await api.client.patch(f"/api/v1/transactions/{created['id']}", json={"amount": 1})
    assert r.status_code == 404
    assert (await api.client.delete(f"/api/v1/transactions/{created['id']}")).status_code == 204


async def test_compra_en_dolares_con_cuenta_en_pesos_deduce_la_cotizacion(api) -> None:
    cta = await _account(api, "ARS")
    cat = await _category(api, "expense")
    # 15,80 USD que el banco debito como 27.412,60 pesos.
    resp = await api.client.post(
        "/api/v1/transactions",
        json={
            "id": str(uuid.uuid4()),
            "kind": "expense",
            "occurred_at": "2026-09-08T12:00:00Z",
            "amount": 1580,
            "currency": "USD",
            "account_id": cta,
            "category_id": cat,
            "amount_account": 2741260,
        },
    )
    assert resp.status_code == 201, resp.text
    tx = resp.json()
    assert tx["amount_account"] == 2741260
    assert Decimal(tx["exchange_rate"]) == Decimal("1734.9746835443")


async def test_con_la_cotizacion_deduce_el_monto_debitado(api) -> None:
    cta = await _account(api, "ARS")
    cat = await _category(api, "expense")
    resp = await api.client.post(
        "/api/v1/transactions",
        json={
            "id": str(uuid.uuid4()),
            "kind": "expense",
            "occurred_at": "2026-09-08T12:00:00Z",
            "amount": 1580,
            "currency": "USD",
            "account_id": cta,
            "category_id": cat,
            "exchange_rate": "1735.10",
        },
    )
    assert resp.status_code == 201, resp.text
    assert resp.json()["amount_account"] == 2741458


async def test_si_vienen_los_dos_manda_el_monto_debitado(api) -> None:
    cta = await _account(api, "ARS")
    cat = await _category(api, "expense")
    resp = await api.client.post(
        "/api/v1/transactions",
        json={
            "id": str(uuid.uuid4()),
            "kind": "expense",
            "occurred_at": "2026-09-08T12:00:00Z",
            "amount": 1580,
            "currency": "USD",
            "account_id": cta,
            "category_id": cat,
            "amount_account": 2741260,
            "exchange_rate": "1735.10",
        },
    )
    assert resp.status_code == 201, resp.text
    # La cotizacion se recalcula desde el monto, no se guarda la que mandaron.
    assert Decimal(resp.json()["exchange_rate"]) == Decimal("1734.9746835443")


async def test_sin_datos_de_conversion_el_movimiento_es_valido(api) -> None:
    """Una compra en USD esta completa: falta un dato del banco, no del
    movimiento. No se marca 'pending' (regla 4)."""
    cta = await _account(api, "ARS")
    cat = await _category(api, "expense")
    resp = await api.client.post(
        "/api/v1/transactions",
        json={
            "id": str(uuid.uuid4()),
            "kind": "expense",
            "occurred_at": "2026-09-08T12:00:00Z",
            "amount": 1580,
            "currency": "USD",
            "account_id": cta,
            "category_id": cat,
        },
    )
    assert resp.status_code == 201, resp.text
    tx = resp.json()
    assert tx["amount_account"] is None
    assert tx["exchange_rate"] is None
    assert tx["status"] == "confirmed"


async def test_misma_moneda_no_guarda_conversion(api) -> None:
    cta = await _account(api, "ARS")
    cat = await _category(api, "expense")
    resp = await api.client.post(
        "/api/v1/transactions",
        json={
            "id": str(uuid.uuid4()),
            "kind": "expense",
            "occurred_at": "2026-09-08T12:00:00Z",
            "amount": 100000,
            "currency": "ARS",
            "account_id": cta,
            "category_id": cat,
            "amount_account": 100000,
            "exchange_rate": "1",
        },
    )
    assert resp.status_code == 201, resp.text
    assert resp.json()["amount_account"] is None
    assert resp.json()["exchange_rate"] is None


async def test_al_editar_el_monto_se_conserva_lo_debitado(api) -> None:
    cta = await _account(api, "ARS")
    cat = await _category(api, "expense")
    creada = (
        await api.client.post(
            "/api/v1/transactions",
            json={
                "id": str(uuid.uuid4()),
                "kind": "expense",
                "occurred_at": "2026-09-08T12:00:00Z",
                "amount": 1580,
                "currency": "USD",
                "account_id": cta,
                "category_id": cat,
                "amount_account": 2741260,
            },
        )
    ).json()

    # Corregir el monto en dolares: lo que salio de la cuenta no cambia (es el
    # dato del banco), la cotizacion se recalcula.
    resp = await api.client.patch(f"/api/v1/transactions/{creada['id']}", json={"amount": 1600})
    assert resp.status_code == 200, resp.text
    tx = resp.json()
    assert tx["amount_account"] == 2741260
    assert Decimal(tx["exchange_rate"]) == Decimal("1713.2875")


async def test_al_editar_lo_debitado_se_recalcula_la_cotizacion(api) -> None:
    cta = await _account(api, "ARS")
    cat = await _category(api, "expense")
    creada = (
        await api.client.post(
            "/api/v1/transactions",
            json={
                "id": str(uuid.uuid4()),
                "kind": "expense",
                "occurred_at": "2026-09-08T12:00:00Z",
                "amount": 1580,
                "currency": "USD",
                "account_id": cta,
                "category_id": cat,
                "amount_account": 2741260,
            },
        )
    ).json()

    resp = await api.client.patch(
        f"/api/v1/transactions/{creada['id']}", json={"amount_account": 2800000}
    )
    assert resp.status_code == 200, resp.text
    assert resp.json()["amount_account"] == 2800000
    assert Decimal(resp.json()["exchange_rate"]) == Decimal("1772.1518987342")


async def test_cambiar_a_una_cuenta_de_la_misma_moneda_borra_la_conversion(api) -> None:
    ars = await _account(api, "ARS")
    usd = await _account(api, "USD")
    cat = await _category(api, "expense")
    creada = (
        await api.client.post(
            "/api/v1/transactions",
            json={
                "id": str(uuid.uuid4()),
                "kind": "expense",
                "occurred_at": "2026-09-08T12:00:00Z",
                "amount": 1580,
                "currency": "USD",
                "account_id": ars,
                "category_id": cat,
                "amount_account": 2741260,
            },
        )
    ).json()

    # Si el gasto en USD pasa a debitarse de la cuenta en USD, ya no hay
    # conversion que registrar.
    resp = await api.client.patch(f"/api/v1/transactions/{creada['id']}", json={"account_id": usd})
    assert resp.status_code == 200, resp.text
    assert resp.json()["amount_account"] is None
    assert resp.json()["exchange_rate"] is None


# --- Compartir con un grupo (fase 3b.2) --------------------------------------


async def _grupo(api: SimpleNamespace, nombre: str = "Casa") -> str:
    gid = str(uuid.uuid4())
    resp = await api.client.post(
        "/api/v1/groups", json={"id": gid, "name": nombre, "base_currency": "ARS"}
    )
    assert resp.status_code == 201, resp.text
    return gid


async def _category_grupo(api: SimpleNamespace, gid: str, kind: str = "expense") -> str:
    """Una categoria DEL GRUPO: un gasto compartido tiene que usar una (0014)."""
    resp = await api.client.post(
        "/api/v1/categories",
        json={"id": str(uuid.uuid4()), "name": "Super", "kind": kind, "group_id": gid},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()["id"]


async def test_compartir_con_grupo_propio(api: SimpleNamespace) -> None:
    acc = await _account(api)
    gid = await _grupo(api)
    cat = await _category_grupo(api, gid)
    resp = await api.client.post(
        "/api/v1/transactions",
        json=_tx(account_id=acc, category_id=cat, visibility="shared", group_id=gid),
    )
    assert resp.status_code == 201, resp.text
    fila = await api.fila("transactions", resp.json()["id"])
    assert fila["visibility"] == "shared"
    assert str(fila["group_id"]) == gid


async def test_compartir_con_categoria_personal_se_rechaza(api: SimpleNamespace) -> None:
    # Un gasto compartido usa una categoria del grupo, no una personal (0014).
    acc = await _account(api)
    gid = await _grupo(api)
    cat = await _category(api)  # personal
    resp = await api.client.post(
        "/api/v1/transactions",
        json=_tx(account_id=acc, category_id=cat, visibility="shared", group_id=gid),
    )
    assert resp.status_code == 422
    assert "categoria del grupo" in resp.json()["detail"]


async def test_compartir_sin_grupo_se_rechaza(api: SimpleNamespace) -> None:
    acc = await _account(api)
    cat = await _category(api)
    resp = await api.client.post(
        "/api/v1/transactions",
        json=_tx(account_id=acc, category_id=cat, visibility="shared"),
    )
    assert resp.status_code == 422


async def test_no_se_comparte_a_grupo_ajeno(api: SimpleNamespace) -> None:
    import uuid as _uuid

    acc = await _account(api)
    cat = await _category(api)
    resp = await api.client.post(
        "/api/v1/transactions",
        json=_tx(account_id=acc, category_id=cat, visibility="shared", group_id=str(_uuid.uuid4())),
    )
    assert resp.status_code == 422


async def test_privado_fuerza_group_id_null(api: SimpleNamespace) -> None:
    acc = await _account(api)
    cat = await _category(api)
    gid = await _grupo(api)
    resp = await api.client.post(
        "/api/v1/transactions",
        json=_tx(account_id=acc, category_id=cat, visibility="private", group_id=gid),
    )
    assert resp.status_code == 201
    fila = await api.fila("transactions", resp.json()["id"])
    assert fila["group_id"] is None


async def test_dejar_de_compartir_al_editar(api: SimpleNamespace) -> None:
    acc = await _account(api)
    gid = await _grupo(api)
    cat = await _category_grupo(api, gid)
    creada = (
        await api.client.post(
            "/api/v1/transactions",
            json=_tx(account_id=acc, category_id=cat, visibility="shared", group_id=gid),
        )
    ).json()
    resp = await api.client.patch(
        f"/api/v1/transactions/{creada['id']}", json={"visibility": "private"}
    )
    assert resp.status_code == 200
    fila = await api.fila("transactions", creada["id"])
    assert fila["visibility"] == "private"
    assert fila["group_id"] is None


async def test_update_inbox_dismissed_at(api: SimpleNamespace) -> None:
    acc = await _account(api)
    cat = await _category(api)
    created = (
        await api.client.post("/api/v1/transactions", json=_tx(account_id=acc, category_id=cat))
    ).json()
    resp = await api.client.patch(
        f"/api/v1/transactions/{created['id']}",
        json={"inbox_dismissed_at": "2026-12-29T12:00:00Z"},
    )
    assert resp.status_code == 200
    assert resp.json()["inbox_dismissed_at"] is not None
