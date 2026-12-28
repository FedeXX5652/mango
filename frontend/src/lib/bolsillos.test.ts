import { describe, expect, it } from "vitest"

import { agruparPorBolsillo, basisDeTexto, metaDelBolsillo, textoDeBasis } from "./bolsillos"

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

  it("agrupa por bolsillo y deja el resto en Sin bolsillo", () => {
    const b = [
      { id: "a", name: "Deseos", percent: 3000, sort_order: 1 },
      { id: "n", name: "Necesidades", percent: 5000, sort_order: 0 },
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
