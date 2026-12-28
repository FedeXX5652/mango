// Cuentas chicas de los topes (ver decision 0004). Puras, para probarlas sin pantalla.

// Cuanto del mes paso (0-100), o null si no es el mes en curso: en uno pasado o
// futuro no hay ritmo que comparar.
export function ritmoDelMes(anio: number, mes: number, hoy: Date = new Date()): number | null {
  if (hoy.getFullYear() !== anio || hoy.getMonth() !== mes) return null
  return (hoy.getDate() / new Date(anio, mes + 1, 0).getDate()) * 100
}

export interface GastoDelMes {
  category_id: string | null
  amount: number
  mes: string // YYYY-MM
}

// Promedio mensual por categoria de los ultimos `n` meses completos antes de
// `mesKey`, de mayor a menor. Se divide por los meses de esa ventana que tienen
// algun gasto: con un solo mes de historia, el promedio es ese mes, no un tercio.
export function promedioUltimosMeses(
  gastos: GastoDelMes[],
  mesKey: string,
  n = 3,
): { category_id: string; amount: number }[] {
  const [y, m] = mesKey.split("-").map(Number)
  const ventana = new Set(
    Array.from({ length: n }, (_, i) => {
      const d = new Date(y, m - 2 - i, 1)
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
    }),
  )
  const suma = new Map<string, number>()
  const conDatos = new Set<string>()
  for (const g of gastos) {
    if (!g.category_id || !ventana.has(g.mes)) continue
    conDatos.add(g.mes)
    suma.set(g.category_id, (suma.get(g.category_id) ?? 0) + g.amount)
  }
  return [...suma.entries()]
    .map(([category_id, total]) => ({ category_id, amount: Math.round(total / conDatos.size) }))
    .filter((s) => s.amount > 0)
    .sort((a, b) => b.amount - a.amount)
}
