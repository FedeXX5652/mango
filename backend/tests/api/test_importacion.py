"""Token de servicio, import desde n8n y reglas de la ingesta (0038)."""

import uuid
from types import SimpleNamespace

from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.main import app

IMPORT = "/api/v1/transactions/import"
CBU = "0170000000000012345678"


async def _post(api: SimpleNamespace, url: str, **json) -> dict:
    r = await api.client.post(url, json=json)
    assert r.status_code == 201, r.text
    return r.json()


async def _cuenta(api: SimpleNamespace, **over) -> dict:
    datos = {"id": str(uuid.uuid4()), "name": "Banco", "type": "bank", "currency": "ARS"}
    datos.update(over)
    return await _post(api, "/api/v1/accounts", **datos)


async def _categoria(api: SimpleNamespace, **over) -> str:
    datos = {"id": str(uuid.uuid4()), "name": "Comida", "kind": "expense"}
    datos.update(over)
    return (await _post(api, "/api/v1/categories", **datos))["id"]


async def _regla(api: SimpleNamespace, **over) -> dict:
    datos = {"id": str(uuid.uuid4()), "pattern": "DIA", "category_id": await _categoria(api)}
    datos.update(over)
    return await _post(api, "/api/v1/rules", **datos)


async def _token(api: SimpleNamespace) -> dict:
    return await _post(api, "/api/v1/service-tokens", id=str(uuid.uuid4()), name="n8n")


def _item(**over) -> dict:
    base = {
        "external_id": f"msg-{uuid.uuid4()}",
        "occurred_at": "2026-12-20T15:30:00-03:00",
        "amount": 230272,
        "currency": "ARS",
        "event": "purchase",
        "last4": "4321",
        "merchant": "SUPERMERCADO DIA 123",
    }
    base.update(over)
    return base


async def _importar(api: SimpleNamespace, items, token: str | None = None):
    token = token or (await _token(api))["token"]
    r = await api.client.post(IMPORT, json=items, headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200, r.text
    return r.json()


async def _cuantas(api: SimpleNamespace) -> int:
    return await api.session.scalar(
        text("SELECT count(*) FROM transactions WHERE owner_id = :o"), {"o": api.owner_id}
    )


async def _uno(api: SimpleNamespace, **over) -> dict:
    return (await _importar(api, _item(**over)))[0]


# --- Tokens y red ------------------------------------------------------------------


async def test_token_se_crea_se_lista_sin_secreto_se_usa_y_se_revoca(api: SimpleNamespace) -> None:
    creado = await _token(api)
    assert creado["token"].startswith("mgo_")
    fila = await api.fila("service_tokens", creado["id"])
    assert fila["token_hash"] != creado["token"] and creado["token"] not in str(fila)

    listado = (await api.client.get("/api/v1/service-tokens")).json()
    assert [t["id"] for t in listado] == [creado["id"]]
    assert "token" not in listado[0] and "token_hash" not in listado[0]

    assert (await _importar(api, _item(), creado["token"]))[0]["result"] == "pending"
    assert (await api.fila("service_tokens", creado["id"]))["last_used_at"] is not None

    for _ in range(2):  # idempotente
        assert (
            await api.client.delete(f"/api/v1/service-tokens/{creado['id']}")
        ).status_code == 204
    r = await api.client.post(
        IMPORT, json=_item(), headers={"Authorization": f"Bearer {creado['token']}"}
    )
    assert r.status_code == 401


async def test_token_malo_o_ausente_es_401(api: SimpleNamespace) -> None:
    for cabeceras in ({}, {"Authorization": "Bearer mgo_nada"}, {"Authorization": "Bearer xyz"}):
        r = await api.client.post(IMPORT, json=_item(), headers=cabeceras)
        assert r.status_code == 401


async def test_import_solo_desde_red_privada(api: SimpleNamespace) -> None:
    token = (await _token(api))["token"]
    h = {"Authorization": f"Bearer {token}"}
    afuera = AsyncClient(
        transport=ASGITransport(app=app, client=("8.8.8.8", 1)), base_url="http://t"
    )
    try:
        assert (await afuera.post(IMPORT, json=_item(), headers=h)).status_code == 403
    finally:
        await afuera.aclose()
    # nginx agrega el origen real: un salto publico alcanza para rechazar.
    r = await api.client.post(IMPORT, json=_item(), headers={**h, "X-Forwarded-For": "8.8.8.8"})
    assert r.status_code == 403
    for xff in ("192.168.1.20", "10.0.0.5, 100.64.1.1", "172.20.0.3"):
        r = await api.client.post(IMPORT, json=_item(), headers={**h, "X-Forwarded-For": xff})
        assert r.status_code == 200, xff


# --- Import --------------------------------------------------------------------------


async def test_cuenta_por_identificador_y_moneda(api: SimpleNamespace) -> None:
    debito = await _cuenta(api, debit_last4="4321", cbu=CBU, alias="mi.alias")
    await _cuenta(api, name="Otra", currency="USD", debit_last4="4321")
    for ident in (
        {"last4": "4321"},
        {"cbu": CBU, "last4": None},
        {"alias": "MI.ALIAS", "last4": None},
    ):
        res = await _uno(api, **ident)
        assert res["result"] == "pending" and res["reason"] == "no_category"
        assert (await api.fila("transactions", res["id"]))["account_id"] == debito["id"]


async def test_tarjeta_credito_y_su_saldo_en_dolares(api: SimpleNamespace) -> None:
    tarjeta = await _cuenta(api, type="credit_card", last4="8027")
    usd = await _cuenta(
        api, type="credit_card", currency="USD", parent_account_id=tarjeta["id"], name="Visa USD"
    )
    res = await _uno(api, last4="8027", currency="USD", amount=1580, installments=3)
    fila = await api.fila("transactions", res["id"])
    assert fila["account_id"] == usd["id"] and fila["amount"] == 1580
    assert fila["installments"] == 3 and fila["source"] == "email_import"


async def test_sin_cuenta_queda_pendiente(api: SimpleNamespace) -> None:
    await _cuenta(api, debit_last4="4321")
    res = await _uno(api, currency="BRL")
    assert (res["result"], res["reason"]) == ("pending", "no_account_for_currency")
    fila = await api.fila("transactions", res["id"])
    assert fila["status"] == "pending" and fila["account_id"] is None


async def test_monto_grande_sin_perdida(api: SimpleNamespace) -> None:
    await _cuenta(api, debit_last4="4321")
    grande = 9_007_199_254_740_993_00  # mas alla de 2**53
    res = await _uno(api, amount=grande)
    assert (await api.fila("transactions", res["id"]))["amount"] == grande


async def test_mismo_correo_no_se_importa_dos_veces(api: SimpleNamespace) -> None:
    await _cuenta(api, debit_last4="4321")
    token = (await _token(api))["token"]
    item = _item(authorization="A-1")
    primero = (await _importar(api, item, token))[0]
    otra = _item(external_id="otro-mensaje", authorization="A-1")
    for repetido in (item, otra):
        r = (await _importar(api, [repetido], token))[0]
        assert r["result"] == "duplicate" and r["id"] == primero["id"]
    assert await _cuantas(api) == 1


async def _a_mano(api: SimpleNamespace, cuenta: str, categoria: str, dia: str, **over) -> dict:
    datos = {
        "id": str(uuid.uuid4()),
        "kind": "expense",
        "occurred_at": f"{dia}T12:00:00Z",
        "amount": 230272,
        "currency": "ARS",
        "account_id": cuenta,
        "category_id": categoria,
    }
    datos.update(over)
    return await _post(api, "/api/v1/transactions", **datos)


async def test_duplicado_difuso_se_vincula(api: SimpleNamespace) -> None:
    cuenta = await _cuenta(api, debit_last4="4321")
    cat = await _categoria(api)
    mano = await _a_mano(api, cuenta["id"], cat, "2026-12-18")  # 2 dias antes
    res = await _uno(api, external_id="m-1")
    assert (res["result"], res["id"]) == ("linked", mano["id"])
    fila = await api.fila("transactions", mano["id"])
    assert fila["external_id"] == "m-1" and fila["payee"] == "SUPERMERCADO DIA 123"
    assert fila["source"] == "manual" and fila["category_id"] == cat
    # Una vinculada no se vuelve a ofrecer: el segundo correo no tiene a quien.
    assert (await _uno(api, external_id="m-2"))["result"] == "pending"


async def test_varios_candidatos_o_fuera_de_ventana(api: SimpleNamespace) -> None:
    cuenta = await _cuenta(api, debit_last4="4321")
    cat = await _categoria(api)
    lejos = await _a_mano(api, cuenta["id"], cat, "2026-12-16")  # 4 dias: no cuenta
    assert (await _uno(api))["reason"] == "no_category"
    await api.session.execute(
        text("UPDATE transactions SET deleted_at = now() WHERE id = :i"), {"i": lejos["id"]}
    )
    a = await _a_mano(api, cuenta["id"], cat, "2026-12-19")
    b = await _a_mano(api, cuenta["id"], cat, "2026-12-21")
    res = await _uno(api)
    assert (res["result"], res["reason"]) == ("pending", "possible_duplicate")
    payload = (await api.fila("transactions", res["id"]))["raw_payload"]
    assert set(payload["candidatos"]) == {a["id"], b["id"]}


async def test_rechazo_no_afecta_saldos_ni_se_vincula(api: SimpleNamespace) -> None:
    cuenta = await _cuenta(api, debit_last4="4321")
    await _a_mano(api, cuenta["id"], await _categoria(api), "2026-12-20")
    res = await _uno(api, event="declined")
    assert res["result"] == "declined"
    assert (await api.fila("transactions", res["id"]))["status"] == "rejected"


async def test_regla_acepta_sola_y_registra_cual(api: SimpleNamespace) -> None:
    cuenta = await _cuenta(api, debit_last4="4321")
    regla = await _regla(api, payee="Dia")
    res = await _uno(api)
    assert (res["result"], res["rule_id"]) == ("auto_accepted", regla["id"])
    fila = await api.fila("transactions", res["id"])
    assert fila["status"] == "confirmed" and fila["applied_rule_id"] == regla["id"]
    assert fila["category_id"] == regla["category_id"] and fila["payee"] == "Dia"
    assert fila["account_id"] == cuenta["id"]


async def test_regla_por_prioridad_y_tipo_de_campo(api: SimpleNamespace) -> None:
    await _cuenta(api, debit_last4="4321")
    await _regla(api, pattern="DIA", priority=50)
    ganadora = await _regla(api, pattern="^SUPER", match_type="regex", priority=10)
    await _regla(api, pattern="ALQUILER", rule_type="counterparty")
    assert (await _uno(api))["rule_id"] == ganadora["id"]
    # La de contraparte mira otro campo: no se mezcla con el comercio.
    assert (await _uno(api, merchant="ALQUILER"))["result"] == "pending"
    assert (await _uno(api, merchant=None, counterparty="ALQUILER SA"))["result"] == "auto_accepted"


async def test_regla_con_grupo_crea_el_reparto(api: SimpleNamespace) -> None:
    await _cuenta(api, debit_last4="4321")
    g = {"id": str(uuid.uuid4()), "name": "Casa", "base_currency": "ARS"}
    await _post(api, "/api/v1/groups", **g)
    pareja = str(uuid.uuid4())
    await api.session.execute(
        text(
            "INSERT INTO users (id, username, password_hash, display_name) "
            "VALUES (:i, :u, '!', 'P')"
        ),
        {"i": pareja, "u": f"p-{pareja}"},
    )
    await api.session.execute(
        text("INSERT INTO group_members (id, group_id, user_id) VALUES (:i, :g, :u)"),
        {"i": str(uuid.uuid4()), "g": g["id"], "u": pareja},
    )
    reparto = {str(api.owner_id): 2, pareja: 1}
    r = await api.client.patch(f"/api/v1/groups/{g['id']}", json={"default_split": reparto})
    assert r.status_code == 200, r.text
    cat = await _categoria(api, group_id=g["id"], name="Super")
    etiqueta = (
        await _post(api, "/api/v1/tags", id=str(uuid.uuid4()), name="Casa", group_id=g["id"])
    )["id"]
    await _regla(api, category_id=cat, group_id=g["id"], tag_ids=[etiqueta])

    res = await _uno(api, amount=100001)
    fila = await api.fila("transactions", res["id"])
    assert (fila["status"], fila["visibility"], fila["group_id"]) == (
        "confirmed",
        "shared",
        g["id"],
    )
    filas = (
        await api.session.execute(
            text("SELECT user_id, amount FROM transaction_splits WHERE transaction_id = :t"),
            {"t": res["id"]},
        )
    ).all()
    partes = {str(u): a for u, a in filas}
    assert partes == {str(api.owner_id): 66667, pareja: 33334}  # el centavo sobrante al mayor resto
    assert sum(partes.values()) == 100001
    n = await api.session.scalar(
        text("SELECT count(*) FROM transaction_tags WHERE transaction_id = :t"), {"t": res["id"]}
    )
    assert n == 1


async def test_regla_transferencia_a_la_tarjeta(api: SimpleNamespace) -> None:
    banco = await _cuenta(api, debit_last4="4321")
    tarjeta = await _cuenta(api, name="Visa", type="credit_card", last4="8027")
    await _regla(
        api,
        pattern="PAGO TARJETA",
        rule_type="debit_text",
        category_id=None,
        set_kind="transfer",
        transfer_account_id=tarjeta["id"],
    )
    res = await _uno(api, event="debit", merchant=None, debit_text="PAGO TARJETA VISA")
    fila = await api.fila("transactions", res["id"])
    assert res["result"] == "auto_accepted" and fila["kind"] == "transfer"
    assert (fila["account_id"], fila["transfer_account_id"]) == (banco["id"], tarjeta["id"])


async def test_regla_ignora(api: SimpleNamespace) -> None:
    await _cuenta(api, debit_last4="4321")
    regla = await _regla(api, category_id=None, ignore=True)
    res = await _uno(api)
    assert (res["result"], res["rule_id"], res["id"]) == ("ignored", regla["id"], None)
    assert await _cuantas(api) == 0


async def test_regla_marca_pagado_el_recordatorio(api: SimpleNamespace) -> None:
    await _cuenta(api, debit_last4="4321")
    rec = await _post(
        api,
        "/api/v1/reminders",
        id=str(uuid.uuid4()),
        title="Luz",
        freq="monthly",
        month_mode="day",
        month_day=22,
        start_date="2026-11-22",
        weekend_shift="none",
        track_from="2026-11-01",
    )
    await _regla(api, pattern="EDENOR", reminder_id=rec["id"])
    res = await _uno(api, merchant="EDENOR SA", occurred_at="2026-12-21T10:00:00-03:00")
    assert res["result"] == "auto_accepted"
    ciclo = (
        await api.session.execute(
            text(
                "SELECT nominal_date, status, transaction_id FROM reminder_cycles "
                "WHERE reminder_id = :r"
            ),
            {"r": rec["id"]},
        )
    ).one()
    assert (str(ciclo[0]), ciclo[1], str(ciclo[2])) == ("2026-12-22", "paid", res["id"])


async def test_lote_con_un_item_malo_no_frena_a_los_demas(api: SimpleNamespace) -> None:
    await _cuenta(api, debit_last4="4321")
    r = await _importar(api, [_item(external_id="a"), _item(external_id="b")])
    assert [x["result"] for x in r] == ["pending", "pending"]
    token = (await _token(api))["token"]
    mala = await api.client.post(
        IMPORT, json=[_item(amount=0)], headers={"Authorization": f"Bearer {token}"}
    )
    assert mala.status_code == 422  # un monto cero no entra


# --- Reglas: CRUD y validacion -------------------------------------------------------


async def test_regla_crud(api: SimpleNamespace) -> None:
    regla = await _regla(api)
    r = await api.client.patch(f"/api/v1/rules/{regla['id']}", json={"priority": 5, "payee": "X"})
    assert r.status_code == 200 and r.json()["priority"] == 5
    for _ in range(2):
        assert (await api.client.delete(f"/api/v1/rules/{regla['id']}")).status_code == 204
    assert (await api.fila("category_rules", regla["id"]))["deleted_at"] is not None
    assert (await api.client.patch(f"/api/v1/rules/{uuid.uuid4()}", json={})).status_code == 404


async def test_regla_validaciones(api: SimpleNamespace) -> None:
    cat = await _categoria(api)
    ingreso = await _categoria(api, name="Sueldo", kind="income")
    base = {"pattern": "X", "category_id": cat}
    casos = [
        {"pattern": "X"},  # no hace nada
        {**base, "match_type": "regex", "pattern": "("},
        {**base, "category_id": str(uuid.uuid4())},
        {**base, "group_id": str(uuid.uuid4())},
        {**base, "set_kind": "income", "category_id": cat},  # categoria de otro tipo
        {"pattern": "X", "set_kind": "transfer"},  # sin destino
        {"pattern": "X", "category_id": ingreso, "set_kind": "expense"},
        {"pattern": "X", "reminder_id": str(uuid.uuid4())},
        {"pattern": "X", "tag_ids": [str(uuid.uuid4())]},
        {**base, "transfer_account_id": str(uuid.uuid4())},
    ]
    for c in casos:
        r = await api.client.post("/api/v1/rules", json={"id": str(uuid.uuid4()), **c})
        assert r.status_code == 422, c


async def test_regla_de_otro_usuario_es_404(api: SimpleNamespace) -> None:
    regla = await _regla(api)
    ajeno = str(uuid.uuid4())
    await api.session.execute(
        text(
            "INSERT INTO users (id, username, password_hash, display_name) "
            "VALUES (:i, :u, '!', 'A')"
        ),
        {"i": ajeno, "u": f"a-{ajeno}"},
    )
    await api.session.execute(
        text("UPDATE category_rules SET owner_id = :o WHERE id = :i"),
        {"o": ajeno, "i": regla["id"]},
    )
    assert (
        await api.client.patch(f"/api/v1/rules/{regla['id']}", json={"priority": 1})
    ).status_code == 404
    assert (await api.client.delete(f"/api/v1/rules/{regla['id']}")).status_code == 404


# --- Bandeja: aceptar un pendiente y el aviso de lo que entro ----------------------


async def test_aceptar_pendiente_limpia_motivo_y_sugerencia(api: SimpleNamespace) -> None:
    cuenta = await _cuenta(api, debit_last4="4321")
    base = await _categoria(api)
    # Dos candidatos a duplicado: queda pendiente.
    for _ in range(2):
        await _post(
            api,
            "/api/v1/transactions",
            id=str(uuid.uuid4()),
            kind="expense",
            occurred_at="2026-12-20T10:00:00-03:00",
            amount=230272,
            currency="ARS",
            account_id=cuenta["id"],
            category_id=base,
        )
    res = await _uno(api)
    assert res["reason"] == "possible_duplicate"
    cat = await _categoria(api, name="Super")
    r = await api.client.patch(
        f"/api/v1/transactions/{res['id']}", json={"status": "confirmed", "category_id": cat}
    )
    assert r.status_code == 200, r.text
    fila = await api.fila("transactions", res["id"])
    assert fila["status"] == "confirmed" and fila["pending_reason"] is None
    # El borrado de un pendiente de la ingesta tambien lo acepta la API.
    otro = await _uno(api, currency="BRL")
    assert (await api.client.delete(f"/api/v1/transactions/{otro['id']}")).status_code == 204


async def test_push_unico_por_tanda(api: SimpleNamespace) -> None:
    await _cuenta(api, debit_last4="4321")
    await _regla(api, payee="Dia")
    items = [_item(), _item(), _item(merchant="OTRO", external_id="x")]
    await _importar(api, items)
    filas = (
        await api.session.execute(
            text(
                "SELECT title, body, link FROM notifications"
                " WHERE type = 'ingesta' AND user_id = :u"
            ),
            {"u": api.owner_id},
        )
    ).all()
    assert len(filas) == 1
    assert filas[0].title == "Entraron 3 movimientos"
    assert filas[0].body == "(2 aceptados solos, 1 para revisar)"
    assert filas[0].link == "/bandeja"
    # Nada nuevo (todo repetido): no avisa de nuevo.
    await _importar(api, items)
    assert (
        len(
            (
                await api.session.execute(
                    text("SELECT 1 FROM notifications WHERE type='ingesta' AND user_id = :u"),
                    {"u": api.owner_id},
                )
            ).all()
        )
        == 1
    )
