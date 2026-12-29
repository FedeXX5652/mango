import { useQuery } from "@powersync/react"
import { ChevronDown, Inbox } from "lucide-react"
import { useState } from "react"

import { EncabezadoPantalla } from "@/componentes/EncabezadoPantalla"
import { type FilaBandeja, HojaBandeja } from "@/componentes/HojaBandeja"
import { Monto } from "@/componentes/Monto"
import { Vacio } from "@/componentes/Vacio"
import { Insignia } from "@/componentes/ui/insignia"
import { FilaInset, ListaInset } from "@/componentes/ui/listaInset"
import { useVolver } from "@/hooks/useVolver"
import { leerAviso, motivoLegible } from "@/lib/bandeja"
import { formatearFechaCorta } from "@/lib/fecha"

// Bandeja de la ingesta (0038): lo que llego por correo. "Para revisar" falta
// algo (cuenta, categoria, ¿duplicado?); "Entraron solos" los acepto una regla,
// y dice cual; "Rechazadas" las que el banco no cobro.
const SQL = `
  SELECT t.id, t.kind, t.status, t.occurred_at, t.amount, t.currency, t.payee, t.account_id,
    t.category_id, t.suggested_category_id, t.pending_reason, t.applied_rule_id, t.raw_payload,
    a.name AS cuenta
  FROM transactions t LEFT JOIN accounts a ON a.id = t.account_id
  WHERE t.source = 'email_import' AND t.deleted_at IS NULL AND (
    t.status IN ('pending', 'rejected')
    OR (t.status = 'confirmed' AND t.applied_rule_id IS NOT NULL
        AND t.created_at >= date('now', '-30 days'))
  )
  ORDER BY t.occurred_at DESC`

export function Bandeja() {
  const volver = useVolver("/")
  const { data } = useQuery<FilaBandeja>(SQL)
  // Por id: la fila abierta sigue la consulta (aceptada, desaparece y la hoja cierra).
  const [abierta, setAbierta] = useState<string | null>(null)
  const [verRechazadas, setVerRechazadas] = useState(false)
  const fila = data.find((f) => f.id === abierta)
  const revisar = data.filter((f) => f.status === "pending")
  const solos = data.filter((f) => f.status === "confirmed")
  const rechazadas = data.filter((f) => f.status === "rejected")

  const lista = (filas: FilaBandeja[]) => (
    <ListaInset>
      {filas.map((f) => (
        <FilaInset key={f.id} chevron onClick={() => setAbierta(f.id)}>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">
              {leerAviso(f.raw_payload).merchant ?? f.payee ?? "Sin comercio"}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {formatearFechaCorta(f.occurred_at)}
              {f.cuenta ? ` · ${f.cuenta}` : ""}
            </p>
            {f.status === "pending" && (
              <p className="text-xs text-foreground">{motivoLegible(f.pending_reason)}</p>
            )}
          </div>
          <Monto
            centavos={f.amount}
            moneda={f.currency}
            direccion={f.kind === "expense" ? "gasto" : f.kind === "income" ? "ingreso" : "neutro"}
            variante="lista"
            className="shrink-0 font-medium"
          />
        </FilaInset>
      ))}
    </ListaInset>
  )

  return (
    <div className="mx-auto max-w-xl space-y-4 p-4">
      <EncabezadoPantalla titulo="Bandeja" volver={volver} />
      {revisar.length + solos.length + rechazadas.length === 0 && (
        <Vacio
          icono={Inbox}
          titulo="Nada para revisar"
          detalle="Lo que llega de los avisos del banco aparece acá: lo que falta completar y lo que entró solo."
        />
      )}
      {revisar.length > 0 && (
        <section className="space-y-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
            Para revisar <Insignia n={revisar.length} />
          </h2>
          {lista(revisar)}
        </section>
      )}
      {solos.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground">Entraron solos</h2>
          {lista(solos)}
        </section>
      )}
      {rechazadas.length > 0 && (
        <section className="space-y-2">
          <button
            type="button"
            aria-expanded={verRechazadas}
            onClick={() => setVerRechazadas(!verRechazadas)}
            className="flex min-h-11 items-center gap-1 text-sm font-semibold text-muted-foreground"
          >
            Rechazadas ({rechazadas.length})
            <ChevronDown
              className={`h-4 w-4 motion-safe:transition-transform ${verRechazadas ? "rotate-180" : ""}`}
              aria-hidden
            />
          </button>
          {verRechazadas && lista(rechazadas)}
        </section>
      )}
      {fila && <HojaBandeja fila={fila} onCerrar={() => setAbierta(null)} />}
    </div>
  )
}
