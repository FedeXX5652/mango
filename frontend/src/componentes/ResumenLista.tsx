import { Monto } from "@/componentes/Monto"
import type { TotalDia } from "@/lib/resumenDia"
import { cn } from "@/lib/utils"

// Los totales de lo que muestra la lista de movimientos (1.16.0), con los mismos
// helpers que el encabezado de cada dia (lib/resumenDia) aplicados a toda la
// lista. Una fila por moneda: nunca se mezclan (3.6.1).
export function ResumenLista({
  columnas,
}: {
  columnas: { rotulo: string; totales: TotalDia[] }[]
}) {
  const monedas = [...new Set(columnas.flatMap((c) => c.totales.map((t) => t.moneda)))]
  if (monedas.length === 0) return null
  return (
    <div className="rounded-xl bg-card shadow-tarjeta">
      <table className="w-full text-sm">
        <thead>
          <tr>
            {columnas.map((c) => (
              <th
                key={c.rotulo}
                scope="col"
                className="px-3 pt-2 text-right text-xs font-medium text-muted-foreground"
              >
                {c.rotulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monedas.map((m) => (
            <tr key={m}>
              {columnas.map((c) => {
                const neto = c.totales.find((t) => t.moneda === m)?.neto ?? 0
                return (
                  <td key={c.rotulo} className="px-3 py-1 text-right last:pb-2">
                    <Monto
                      centavos={Math.abs(neto)}
                      moneda={m}
                      direccion={neto > 0 ? "ingreso" : neto < 0 ? "gasto" : "neutro"}
                      className={cn(
                        "font-medium",
                        neto > 0
                          ? "text-income"
                          : neto < 0
                            ? "text-expense"
                            : "text-muted-foreground",
                      )}
                    />
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
