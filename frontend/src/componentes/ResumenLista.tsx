import { Monto } from "@/componentes/Monto"
import type { TotalDia } from "@/lib/resumenDia"
import { cn } from "@/lib/utils"

// Los totales de lo que muestra la lista de movimientos (1.16.0), con los mismos
// helpers que el encabezado de cada dia (lib/resumenDia) aplicados a toda la
// lista. Sin caja: una fila de cifras que baja de linea si no entra (en la caja
// con tabla desbordaba en el telefono). Cada moneda aparte: nunca se mezclan.
export function ResumenLista({
  columnas,
}: {
  columnas: { rotulo: string; totales: TotalDia[] }[]
}) {
  if (columnas.every((c) => c.totales.length === 0)) return null
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-2 px-1">
      {columnas.map((c) => (
        <div key={c.rotulo} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{c.rotulo}</dt>
          {c.totales.length === 0 ? (
            <dd className="text-sm text-muted-foreground">—</dd>
          ) : (
            c.totales.map((t) => (
              <dd key={t.moneda}>
                <Monto
                  centavos={Math.abs(t.neto)}
                  moneda={t.moneda}
                  direccion={t.neto > 0 ? "ingreso" : t.neto < 0 ? "gasto" : "neutro"}
                  className={cn(
                    "text-sm font-semibold",
                    t.neto > 0 ? "text-income" : t.neto < 0 && "text-expense",
                  )}
                />
              </dd>
            ))
          )}
        </div>
      ))}
    </dl>
  )
}
