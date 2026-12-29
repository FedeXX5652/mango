import { describe, expect, it } from "vitest"

import { claveDeRegla, leerAviso, motivoLegible, resumenRegla } from "@/lib/bandeja"

describe("bandeja", () => {
  it("dice el motivo en castellano", () => {
    expect(motivoLegible("no_category")).toBe("Falta la categoría")
    expect(motivoLegible("possible_duplicate")).toBe("¿Es un duplicado?")
    expect(motivoLegible(null)).toBe("Para revisar")
  })

  it("lee el aviso y tolera JSON roto", () => {
    expect(leerAviso('{"merchant":"DIA","candidatos":["a"]}')).toEqual({
      merchant: "DIA",
      candidatos: ["a"],
    })
    expect(leerAviso("{no")).toEqual({})
    expect(leerAviso(null)).toEqual({})
  })

  it("la regla aprendida mira el primer texto que trajo el aviso", () => {
    expect(claveDeRegla({ merchant: " DIA 12 ", counterparty: "X" })).toEqual({
      rule_type: "merchant",
      pattern: "DIA 12",
    })
    expect(claveDeRegla({ counterparty: "Juan" })).toEqual({
      rule_type: "counterparty",
      pattern: "Juan",
    })
    expect(claveDeRegla({})).toBeNull()
  })

  it("resume la regla", () => {
    expect(
      resumenRegla({
        rule_type: "merchant",
        match_type: "contains",
        pattern: "DIA",
        categoria: "Comida",
        payee: "Dia",
      }),
    ).toBe("Si el comercio contiene «DIA» → categoría Comida, comercio «Dia»")
  })
})
