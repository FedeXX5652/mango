import { describe, expect, it } from "vitest"

import { promedioUltimosMeses, ritmoDelMes } from "@/lib/topes"

describe("promedioUltimosMeses", () => {
  const g = (category_id: string | null, amount: number, mes: string) => ({
    category_id,
    amount,
    mes,
  })

  it("promedia los 3 meses completos anteriores y ordena de mayor a menor", () => {
    const r = promedioUltimosMeses(
      [
        g("comida", 30000, "2026-09"),
        g("comida", 60000, "2026-10"),
        g("comida", 90000, "2026-11"),
        g("bondi", 3000, "2026-11"),
        g("comida", 999999, "2026-12"), // el mes en curso no cuenta
        g("viejo", 999999, "2026-08"), // fuera de la ventana
        g(null, 5000, "2026-10"), // transferencia: sin categoria
      ],
      "2026-12",
    )
    expect(r).toEqual([
      { category_id: "comida", amount: 60000 },
      { category_id: "bondi", amount: 1000 },
    ])
  })

  it("con un solo mes de historia, el promedio es ese mes", () => {
    expect(promedioUltimosMeses([g("comida", 5000, "2026-11")], "2026-12")).toEqual([
      { category_id: "comida", amount: 5000 },
    ])
  })

  it("cruza el cambio de año y sin historia no sugiere nada", () => {
    expect(promedioUltimosMeses([g("a", 100, "2025-12")], "2026-01")).toHaveLength(1)
    expect(promedioUltimosMeses([], "2026-01")).toEqual([])
  })
})

describe("ritmoDelMes", () => {
  it("es el porcentaje del mes en curso y null en otro mes", () => {
    expect(ritmoDelMes(2026, 5, new Date(2026, 5, 15))).toBe(50)
    expect(ritmoDelMes(2026, 4, new Date(2026, 5, 15))).toBeNull()
  })
})
