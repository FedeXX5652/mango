// Bolsillos de topes (1.17.0): agrupan topes personales y les ponen una meta
// como porcentaje del ingreso. `percent` va en puntos basicos (5000 = 50%).

export interface Bolsillo {
  id: string
  name: string
  percent: number
  sort_order: number
  // 1 = cuenta lo que se pasa a cuentas fuera del presupuesto (SQLite no tiene bool).
  savings: number
}

// Ingreso objetivo del bolsillo: porcentaje del ingreso, en centavos enteros.
export const metaDelBolsillo = (ingreso: number, percent: number): number =>
  Math.round((ingreso * percent) / 10000)

// Asignado y gastado de un bolsillo: la suma de sus topes que reservan (de
// categoria, personal o de un grupo; los de etiqueta solo miden y no entran). Si
// es de ahorro, lo gastado incluye lo que se paso a cuentas fuera del
// presupuesto en el mes (neto de lo que volvio).
export function totalesBolsillo(
  saldos: { assigned: number; spent: number }[],
  ahorro: boolean,
  ahorrado: number,
): { asignado: number; gastado: number } {
  return {
    asignado: saldos.reduce((t, s) => t + s.assigned, 0),
    gastado: saldos.reduce((t, s) => t + s.spent, 0) + (ahorro ? ahorrado : 0),
  }
}

// "50" o "12,5" -> puntos basicos; null si no es un porcentaje de 0 a 100.
export function basisDeTexto(texto: string): number | null {
  const t = texto.trim().replace(",", ".")
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null
  const basis = Math.round(Number(t) * 100)
  return basis <= 10000 ? basis : null
}

export const textoDeBasis = (basis: number): string => String(basis / 100).replace(".", ",")

// Una seccion por bolsillo (en su orden) y, al final, "Sin bolsillo" (null) con
// lo que no tiene o apunta a uno que ya no existe.
export function agruparPorBolsillo<T extends { bucket_id: string | null }>(
  bolsillos: Bolsillo[],
  items: T[],
): { bolsillo: Bolsillo | null; items: T[] }[] {
  const orden = [...bolsillos].sort(
    (a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, "es"),
  )
  const ids = new Set(bolsillos.map((b) => b.id))
  const secciones: { bolsillo: Bolsillo | null; items: T[] }[] = orden.map((b) => ({
    bolsillo: b,
    items: items.filter((i) => i.bucket_id === b.id),
  }))
  secciones.push({
    bolsillo: null,
    items: items.filter((i) => !i.bucket_id || !ids.has(i.bucket_id)),
  })
  return secciones
}
