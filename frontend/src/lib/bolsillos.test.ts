import { describe, expect, it } from "vitest"

import {
  agruparPorBolsillo,
  asignadoDeTopes,
  basisDeMonto,
  basisDeTexto,
  metaDelBolsillo,
  textoDeBasis,
  totalesBolsillo,
} from "./bolsillos"

describe("bolsillos", () => {
  it("meta = porcentaje del ingreso, en enteros", () => {
    expect(metaDelBolsillo(100000000, 5000)).toBe(50000000)
    expect(metaDelBolsillo(100001, 3333)).toBe(33330)
    expect(metaDelBolsillo(0, 5000)).toBe(0)
  })

  it("lee el porcentaje escrito", () => {
    expect(basisDeTexto("50")).toBe(5000)
    expect(basisDeTexto("12,5")).toBe(1250)
    expect(basisDeTexto("100")).toBe(10000)
    expect(basisDeTexto("101")).toBeNull()
    expect(basisDeTexto("-1")).toBeNull()
    expect(basisDeTexto("")).toBeNull()
    expect(textoDeBasis(1250)).toBe("12,5")
  })

  it("tope en % = % de la meta del bolsillo de ese mes, al vuelo", () => {
    const f = (o: object) => ({
      category_id: "c",
      tag_id: null,
      bucket_id: "n",
      period_start: "2026-08-01",
      amount: 999,
      percent: null,
      ...o,
    })
    const b = [{ id: "n", percent: 5000 }]
    const ingreso = new Map([
      ["2026-08", 1000000],
      ["2026-09", 2000001],
    ])
    // 12,5% de (50% de 10.000,00) = 625,00; el amount guardado se ignora.
    const r = asignadoDeTopes(
      [f({ percent: 1250 }), f({ period_start: "2026-09-01", percent: 1250 })],
      b,
      ingreso,
    )
    expect(r.get("c|2026-08")).toBe(62500)
    expect(r.get("c|2026-09")).toBe(Math.round((1250 * 1000000) / 10000)) // meta 1000001 -> 125000
    // Fijo, sin ingreso del mes, o con bolsillo borrado: su monto / 0 / su monto.
    expect(asignadoDeTopes([f({})], b, ingreso).get("c|2026-08")).toBe(999)
    expect(
      asignadoDeTopes([f({ percent: 1250, period_start: "2026-07-01" })], b, ingreso).get(
        "c|2026-07",
      ),
    ).toBe(0)
    expect(
      asignadoDeTopes([f({ percent: 1250, bucket_id: "x" })], b, ingreso).get("c|2026-08"),
    ).toBe(999)
    expect(basisDeMonto(62500, 500000)).toBe(1250)
    expect(basisDeMonto(1, 0)).toBeNull()
  })

  it("agrupa por bolsillo y deja el resto en Sin bolsillo", () => {
    const b = [
      { id: "a", name: "Deseos", percent: 3000, sort_order: 1, savings: 0 },
      { id: "n", name: "Necesidades", percent: 5000, sort_order: 0, savings: 0 },
    ]
    const items = [
      { id: 1, bucket_id: "a" },
      { id: 2, bucket_id: null },
      { id: 3, bucket_id: "n" },
      { id: 4, bucket_id: "borrado" },
    ]
    const r = agruparPorBolsillo(b, items)
    expect(r.map((s) => s.bolsillo?.id ?? null)).toEqual(["n", "a", null])
    expect(r[2].items.map((i) => i.id)).toEqual([2, 4])
  })
})

describe("totalesBolsillo", () => {
  const saldos = [
    { assigned: 1000, spent: 300 },
    { assigned: 500, spent: 700 },
  ]
  it("suma lo asignado y lo gastado de sus topes", () => {
    expect(totalesBolsillo(saldos, false, 999)).toEqual({ asignado: 1500, gastado: 1000 })
    expect(totalesBolsillo([], false, 0)).toEqual({ asignado: 0, gastado: 0 })
  })
  it("el de ahorro suma lo pasado a inversiones (neto, puede ser negativo)", () => {
    expect(totalesBolsillo(saldos, true, 250).gastado).toBe(1250)
    expect(totalesBolsillo(saldos, true, -250).gastado).toBe(750)
  })
})
