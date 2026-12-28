"""Bolsillos de topes personales, y topes personales sobre lo de un grupo."""

import uuid
from types import SimpleNamespace

from tests.api.test_tags_grupo import _como, _otro_usuario


def _bolsillo(**over) -> dict:
    return {"id": str(uuid.uuid4()), "name": "Necesidades", "percent": 5000} | over


async def _crear(api: SimpleNamespace, **over) -> str:
    r = await api.client.post("/api/v1/budget-buckets", json=_bolsillo(**over))
    assert r.status_code == 201, r.text
    return r.json()["id"]


async def _categoria(api: SimpleNamespace, **over) -> str:
    r = await api.client.post(
        "/api/v1/categories",
        json={"id": str(uuid.uuid4()), "name": "Cat", "kind": "expense", **over},
    )
    assert r.status_code == 201, r.text
    return r.json()["id"]


def _tope(cat: str, **over) -> dict:
    return {
        "id": str(uuid.uuid4()),
        "category_id": cat,
        "period_start": "2026-08-01",
        "amount": 100000,
        "currency": "ARS",
    } | over


async def test_crear_editar_y_borrar(api: SimpleNamespace) -> None:
    bid = await _crear(api)
    r = await api.client.patch(f"/api/v1/budget-buckets/{bid}", json={"percent": 3000})
    assert r.status_code == 200 and r.json()["percent"] == 3000
    assert (await api.client.delete(f"/api/v1/budget-buckets/{bid}")).status_code == 204
    # Idempotente: borrar lo ya borrado no es error.
    assert (await api.client.delete(f"/api/v1/budget-buckets/{bid}")).status_code == 204
    assert (await api.fila("budget_buckets", bid))["deleted_at"] is not None


async def test_porcentaje_fuera_de_rango(api: SimpleNamespace) -> None:
    for p in (-1, 10001):
        r = await api.client.post("/api/v1/budget-buckets", json=_bolsillo(percent=p))
        assert r.status_code == 422
    bid = await _crear(api, percent=10000)
    r = await api.client.patch(f"/api/v1/budget-buckets/{bid}", json={"percent": 10001})
    assert r.status_code == 422
    r = await api.client.post("/api/v1/budget-buckets", json=_bolsillo(name="  "))
    assert r.status_code == 422


async def test_de_otro_usuario_404(api: SimpleNamespace) -> None:
    ajeno = await _otro_usuario(api, "ajeno-bolsillo")
    with _como(ajeno):
        bid = await _crear(api)
    assert (
        await api.client.patch(f"/api/v1/budget-buckets/{bid}", json={"name": "X"})
    ).status_code == 404
    assert (await api.client.delete(f"/api/v1/budget-buckets/{bid}")).status_code == 404


async def test_tope_y_regla_en_un_bolsillo(api: SimpleNamespace) -> None:
    bid = await _crear(api)
    cat = await _categoria(api)
    r = await api.client.post("/api/v1/budgets", json=_tope(cat, bucket_id=bid))
    assert r.status_code == 201, r.text
    assert r.json()["bucket_id"] == bid
    # Moverlo y sacarlo del bolsillo (null explicito).
    r2 = await api.client.patch(f"/api/v1/budgets/{r.json()['id']}", json={"bucket_id": None})
    assert r2.status_code == 200 and r2.json()["bucket_id"] is None
    rule = await api.client.post(
        "/api/v1/budget-rules",
        json={
            "id": str(uuid.uuid4()),
            "category_id": cat,
            "amount": 1,
            "currency": "ARS",
            "bucket_id": bid,
        },
    )
    assert rule.status_code == 201 and rule.json()["bucket_id"] == bid


async def test_tope_en_porcentaje(api: SimpleNamespace) -> None:
    bid = await _crear(api)
    cat = await _categoria(api)
    r = await api.client.post("/api/v1/budgets", json=_tope(cat, bucket_id=bid, percent=1250))
    assert r.status_code == 201 and r.json()["percent"] == 1250, r.text
    tope = r.json()["id"]
    r = await api.client.patch(f"/api/v1/budgets/{tope}", json={"percent": 10001})
    assert r.status_code == 422
    # Sacarlo del bolsillo sin sacar el porcentaje no tiene base.
    r = await api.client.patch(f"/api/v1/budgets/{tope}", json={"bucket_id": None})
    assert r.status_code == 422
    r = await api.client.patch(f"/api/v1/budgets/{tope}", json={"bucket_id": None, "percent": None})
    assert r.status_code == 200 and r.json()["percent"] is None
    regla = {"id": str(uuid.uuid4()), "category_id": cat, "amount": 1, "currency": "ARS"}
    r = await api.client.post(
        "/api/v1/budget-rules", json=regla | {"bucket_id": bid, "percent": 500}
    )
    assert r.status_code == 201 and r.json()["percent"] == 500, r.text


async def test_porcentaje_sin_bolsillo_422(api: SimpleNamespace) -> None:
    cat = await _categoria(api)
    r = await api.client.post("/api/v1/budgets", json=_tope(cat, percent=1000))
    assert r.status_code == 422 and "bolsillo" in r.json()["detail"]
    regla = {"id": str(uuid.uuid4()), "category_id": cat, "amount": 1, "currency": "ARS"}
    r = await api.client.post("/api/v1/budget-rules", json=regla | {"percent": 1000})
    assert r.status_code == 422


async def test_bolsillo_ajeno_o_borrado_se_rechaza(api: SimpleNamespace) -> None:
    ajeno = await _otro_usuario(api, "ajeno-bolsillo2")
    with _como(ajeno):
        ajeno_id = await _crear(api)
    borrado = await _crear(api)
    await api.client.delete(f"/api/v1/budget-buckets/{borrado}")
    cat = await _categoria(api)
    for bid in (ajeno_id, borrado, str(uuid.uuid4())):
        r = await api.client.post("/api/v1/budgets", json=_tope(cat, bucket_id=bid))
        assert r.status_code == 422, r.text
        assert "bolsillo" in r.json()["detail"]


async def test_tope_personal_sobre_categoria_y_etiqueta_de_mi_grupo(api: SimpleNamespace) -> None:
    gid = str(uuid.uuid4())
    assert (
        await api.client.post("/api/v1/groups", json={"id": gid, "name": "Casa"})
    ).status_code == 201
    cat = await _categoria(api, group_id=gid)
    tag = str(uuid.uuid4())
    await api.client.post("/api/v1/tags", json={"id": tag, "name": "Obra", "group_id": gid})
    r = await api.client.post("/api/v1/budgets", json=_tope(cat))
    assert r.status_code == 201, r.text
    assert r.json()["group_id"] is None
    t = _tope(cat) | {"tag_id": tag, "category_id": None}
    assert (await api.client.post("/api/v1/budgets", json=t)).status_code == 201


async def test_tope_personal_sobre_grupo_ajeno_se_rechaza(api: SimpleNamespace) -> None:
    ajeno = await _otro_usuario(api, "ajeno-grupo")
    gid = str(uuid.uuid4())
    with _como(ajeno):
        await api.client.post("/api/v1/groups", json={"id": gid, "name": "Ajeno"})
        cat = await _categoria(api, group_id=gid)
    r = await api.client.post("/api/v1/budgets", json=_tope(cat))
    assert r.status_code == 422


async def test_bolsillo_de_ahorro(api: SimpleNamespace) -> None:
    bid = await _crear(api)
    r = await api.client.patch(f"/api/v1/budget-buckets/{bid}", json={"savings": True})
    assert r.status_code == 200 and r.json()["savings"] is True
    assert (await api.fila("budget_buckets", bid))["savings"] is True
    assert (await _crear_y_leer(api))["savings"] is False


async def _crear_y_leer(api: SimpleNamespace) -> dict:
    r = await api.client.post("/api/v1/budget-buckets", json=_bolsillo(name="Otro"))
    return r.json()
