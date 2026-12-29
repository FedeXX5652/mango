import { describe, expect, it } from "vitest"

import {
  claveDeRegla,
  leerAviso,
  listaParaAceptar,
  motivoLegible,
  resumenRegla,
} from "@/lib/bandeja"

describe("bandeja", () => {
  it("dice el motivo en castellano", () => {
    expect(motivoLegible("no_category")).toBe("Falta la categoría")
    expect(motivoLegible("possible_duplicate")).toBe("¿Es un duplicado?")
    expect(motivoLegible(null)).toBe("Para revisar")
    expect(motivoLegible("no_account_for_currency")).toBe("No sé de qué cuenta es")
    expect(motivoLegible("no_account_for_currency", "1234")).toBe(
      "No sé de qué cuenta es (tarjeta 1234)",
    )
  })

  it("sabe cuales se pueden aceptar sin preguntar", () => {
    const base = {
      kind: "expense",
      account_id: "a",
      category_id: null,
      suggested_category_id: "c",
      pending_reason: null,
    }
    expect(listaParaAceptar(base)).toBe(true)
    expect(listaParaAceptar({ ...base, suggested_category_id: null })).toBe(false)
    expect(listaParaAceptar({ ...base, suggested_category_id: null, kind: "transfer" })).toBe(true)
    expect(listaParaAceptar({ ...base, account_id: null })).toBe(false)
    expect(listaParaAceptar({ ...base, pending_reason: "possible_duplicate" })).toBe(false)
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
