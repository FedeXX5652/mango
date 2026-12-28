import { useQuery } from "@powersync/react"
import { ChevronRight } from "lucide-react"
import { useMemo } from "react"
import { Link } from "react-router-dom"

import { BarraTope } from "@/componentes/BarraTope"
import { Monto } from "@/componentes/Monto"
import { ENLACE_SECCION } from "@/componentes/ui/enlaceSeccion"
import { FilaInset, ListaInset } from "@/componentes/ui/listaInset"
import { useBloqueListo } from "@/hooks/bloquesListos"
import { ritmoDelMes } from "@/lib/topes"

// "Topes del mes" del Inicio: los 3 mas gastados contra su tope (el mas cerca de
// pasarse, o ya pasado, primero). Si no hay topes, no se dibuja. Lo gastado va
// por categoria exacta (topes de categoria) o por etiqueta, igual que Presupuesto.
const MAX_FILAS = 3

interface TopeMes {
  id: string
  nombre: string
  currency: string
  amount: number
  gastado: number | null
}

export function TarjetaTopes() {
  const hoy = new Date()
  const desde = new Date(hoy.getFullYear(), hoy.getMonth(), 1)
  const mes = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}`
  const { data, isLoading } = useQuery<TopeMes>(
    `SELECT b.id, COALESCE(c.name, tg.name) AS nombre, b.currency, b.amount,
       (SELECT SUM(COALESCE(t.amount_owner, t.amount)) FROM transactions t
        WHERE t.kind = 'expense' AND t.status = 'confirmed' AND t.deleted_at IS NULL
          AND t.currency = b.currency AND t.occurred_at >= ? AND t.occurred_at < ?
          AND (t.category_id = b.category_id
               OR EXISTS (SELECT 1 FROM transaction_tags tt WHERE tt.transaction_id = t.id
                          AND tt.tag_id = b.tag_id AND tt.deleted_at IS NULL))) AS gastado
     FROM budgets b
     LEFT JOIN categories c ON c.id = b.category_id
     LEFT JOIN tags tg ON tg.id = b.tag_id
     WHERE b.group_id IS NULL AND b.deleted_at IS NULL AND b.period_start = ? AND b.amount > 0`,
    [
      desde.toISOString(),
      new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1).toISOString(),
      `${mes}-01`,
    ],
  )
  useBloqueListo(isLoading)
  const ritmo = ritmoDelMes(hoy.getFullYear(), hoy.getMonth(), hoy)
  const filas = useMemo(
    () =>
      data
        .map((t) => ({ ...t, gastado: t.gastado ?? 0 }))
        .sort((a, b) => b.gastado / b.amount - a.gastado / a.amount)
        .slice(0, MAX_FILAS),
    [data],
  )
  if (filas.length === 0) return null

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-muted-foreground">Sobres del mes</h2>
        <Link to="/presupuesto" className={ENLACE_SECCION}>
          Ver presupuesto
          <ChevronRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
      <ListaInset>
        {filas.map((t) => (
          <FilaInset key={t.id} to="/presupuesto" className="flex-col items-stretch gap-1.5">
            <span className="flex items-center justify-between gap-3 text-sm">
              <span className="truncate font-medium">{t.nombre}</span>
              <span className="tabular shrink-0 text-xs text-muted-foreground">
                <Monto centavos={t.gastado} moneda={t.currency} variante="lista" /> /{" "}
                <Monto centavos={t.amount} moneda={t.currency} variante="lista" />
              </span>
            </span>
            <BarraTope gastado={t.gastado} tope={t.amount} ritmo={ritmo} />
          </FilaInset>
        ))}
      </ListaInset>
    </section>
  )
}
