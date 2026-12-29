import { usePowerSync, useQuery } from "@powersync/react"
import { ChevronDown, Inbox } from "lucide-react"
import { useMemo, useRef, useState } from "react"

import { EncabezadoPantalla } from "@/componentes/EncabezadoPantalla"
import { type FilaBandeja, HojaBandeja } from "@/componentes/HojaBandeja"
import { Monto } from "@/componentes/Monto"
import { Vacio } from "@/componentes/Vacio"
import { Button } from "@/componentes/ui/button"
import { Confirmar } from "@/componentes/ui/confirmar"
import { Insignia } from "@/componentes/ui/insignia"
import { FilaInset, ListaInset } from "@/componentes/ui/listaInset"
import { useLayout } from "@/hooks/useLayout"
import { useToqueLargo } from "@/hooks/useToqueLargo"
import { useVolver } from "@/hooks/useVolver"
import { anunciar } from "@/lib/anuncios"
import { leerAviso, listaParaAceptar, motivoLegible } from "@/lib/bandeja"
import { formatearFechaCorta } from "@/lib/fecha"
import {
  type Modificador,
  type Seleccion,
  SELECCION_VACIA,
  alClickear,
  alTocarEnModo,
  limpiar,
  podar,
} from "@/lib/seleccion"
import { cn } from "@/lib/utils"

// Bandeja de la ingesta (0038): lo que llego por correo. "Para revisar" falta
// algo (cuenta, categoria, ¿duplicado?); "Automáticas" las acepto una regla,
// y dice cual; "Rechazadas" las que el banco no cobro.
const SQL = `
  SELECT t.id, t.kind, t.status, t.occurred_at, t.amount, t.currency, t.payee, t.account_id,
    t.category_id, t.suggested_category_id, t.pending_reason, t.applied_rule_id,
    t.inbox_dismissed_at, t.raw_payload, a.name AS cuenta
  FROM transactions t LEFT JOIN accounts a ON a.id = t.account_id
  WHERE t.source = 'email_import' AND t.deleted_at IS NULL AND (
    t.status IN ('pending', 'rejected')
    OR (t.status = 'confirmed' AND t.applied_rule_id IS NOT NULL
        AND t.inbox_dismissed_at IS NULL AND t.created_at >= date('now', '-30 days'))
  )
  ORDER BY t.occurred_at DESC`

// Que se pide confirmar: las filas y como se llama la accion.
interface Quitar {
  filas: FilaBandeja[]
  titulo: string
  etiqueta: string
}

function detalleDe(filas: FilaBandeja[]): string {
  const n = (s: FilaBandeja["status"]) => filas.filter((f) => f.status === s).length
  const partes = []
  if (n("pending")) partes.push(`${n("pending")} para revisar (no entran a ninguna cuenta)`)
  if (n("rejected")) partes.push(`${n("rejected")} rechazadas`)
  const borra = partes.length ? `Se borran ${partes.join(" y ")}. ` : ""
  const autos = n("confirmed")
    ? `${n("confirmed")} automáticas se quitan de la bandeja pero siguen en su cuenta.`
    : ""
  return (borra + autos).trim()
}

export function Bandeja() {
  const volver = useVolver("/")
  const db = usePowerSync()
  const layout = useLayout()
  const { data } = useQuery<FilaBandeja>(SQL)
  // Por id: la fila abierta sigue la consulta (aceptada, desaparece y la hoja cierra).
  const [abierta, setAbierta] = useState<string | null>(null)
  const [verRechazadas, setVerRechazadas] = useState(false)
  const [sel, setSel] = useState<Seleccion>(SELECCION_VACIA)
  // Movil: el toque largo entra al modo seleccion; en escritorio, Ctrl/Shift+click.
  const [modoSeleccion, setModoSeleccion] = useState(false)
  const [quitar, setQuitar] = useState<Quitar | null>(null)
  const fila = data.find((f) => f.id === abierta)
  const revisar = data.filter((f) => f.status === "pending")
  const solos = data.filter((f) => f.status === "confirmed")
  const rechazadas = data.filter((f) => f.status === "rejected")
  const orden = useMemo(
    () => [...revisar, ...solos, ...(verRechazadas ? rechazadas : [])].map((f) => f.id),
    [revisar, solos, rechazadas, verRechazadas],
  )
  // La seleccion se poda contra lo que sigue en pantalla.
  const seleccion = useMemo(() => podar(sel, orden), [sel, orden])
  const nSel = seleccion.ids.size
  const enSeleccion = modoSeleccion || nSel > 0
  const elegidas = data.filter((f) => seleccion.ids.has(f.id))
  const listas = revisar.filter(listaParaAceptar)
  const listasElegidas = elegidas.filter((f) => f.status === "pending" && listaParaAceptar(f))

  function terminarSeleccion() {
    setSel(limpiar)
    setModoSeleccion(false)
  }

  function clic(f: FilaBandeja, e: React.MouseEvent) {
    const mod: Modificador = e.shiftKey ? "rango" : e.ctrlKey || e.metaKey ? "toggle" : "ninguno"
    if (mod !== "ninguno") setSel((s) => alClickear(s, f.id, mod, orden))
    else if (enSeleccion) setSel((s) => alTocarEnModo(s, f.id))
    else setAbierta(f.id)
  }

  // Mismo UPDATE que aceptar() de la hoja, sin crear reglas.
  async function aceptarListas(filas: FilaBandeja[]) {
    for (const f of filas)
      await db.execute(
        `UPDATE transactions SET status = 'confirmed', category_id = ?,
           pending_reason = NULL, suggested_category_id = NULL, suggestion_source = NULL
         WHERE id = ?`,
        [f.kind === "transfer" ? null : (f.suggested_category_id ?? f.category_id), f.id],
      )
    anunciar(`${filas.length} aceptadas.`)
    terminarSeleccion()
  }

  // Pendientes y rechazadas se borran; las automaticas solo salen de la bandeja.
  async function quitarFilas(filas: FilaBandeja[]) {
    const ahora = new Date().toISOString()
    for (const f of filas)
      if (f.status === "confirmed")
        await db.execute("UPDATE transactions SET inbox_dismissed_at = ? WHERE id = ?", [
          ahora,
          f.id,
        ])
      else await db.execute("DELETE FROM transactions WHERE id = ?", [f.id])
    anunciar("Listo.")
    terminarSeleccion()
  }

  const lista = (filas: FilaBandeja[]) => (
    <ListaInset>
      {filas.map((f) => (
        <FilaBandejaItem
          key={f.id}
          f={f}
          elegida={seleccion.ids.has(f.id)}
          casillas={enSeleccion || layout === "escritorio"}
          largo={layout === "movil"}
          onClick={(e) => clic(f, e)}
          onLargo={() => {
            setModoSeleccion(true)
            setSel((s) => alTocarEnModo(s, f.id))
          }}
        />
      ))}
    </ListaInset>
  )

  const quitarTodas = (filas: FilaBandeja[], titulo: string) => (
    <button
      type="button"
      onClick={() => setQuitar({ filas, titulo, etiqueta: "Quitar" })}
      className="min-h-11 text-xs text-muted-foreground underline-offset-2 hover:underline"
    >
      Quitar todas
    </button>
  )

  return (
    <div className="mx-auto max-w-xl space-y-4 p-4">
      <EncabezadoPantalla titulo="Bandeja" volver={volver} />
      {revisar.length + solos.length + rechazadas.length === 0 && (
        <Vacio
          icono={Inbox}
          titulo="Nada para revisar"
          detalle="Lo que llega de los avisos del banco aparece acá: lo que falta completar y lo que entró automáticamente."
        />
      )}
      {enSeleccion ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">{nSel} elegidas</span>
          {listasElegidas.length > 0 && (
            <Button onClick={() => void aceptarListas(listasElegidas)}>
              Aceptar {listasElegidas.length}
            </Button>
          )}
          <Button
            variant="secondary"
            className="text-destructive"
            disabled={nSel === 0}
            onClick={() => setQuitar({ filas: elegidas, titulo: "Borrar", etiqueta: "Borrar" })}
          >
            Borrar {nSel}
          </Button>
          <Button variant="ghost" onClick={terminarSeleccion}>
            Cancelar
          </Button>
        </div>
      ) : (
        data.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {listas.length > 0 && (
              <Button onClick={() => void aceptarListas(listas)}>
                Aceptar {listas.length} {listas.length === 1 ? "lista" : "listas"}
              </Button>
            )}
            <Button
              variant="secondary"
              className="text-destructive"
              onClick={() =>
                setQuitar({ filas: data, titulo: "Borrar todo", etiqueta: "Borrar todo" })
              }
            >
              Borrar todo
            </Button>
          </div>
        )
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
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-muted-foreground">Automáticas</h2>
            {quitarTodas(solos, "Quitar las automáticas")}
          </div>
          {lista(solos)}
        </section>
      )}
      {rechazadas.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between">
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
            {quitarTodas(rechazadas, "Quitar las rechazadas")}
          </div>
          {verRechazadas && lista(rechazadas)}
        </section>
      )}
      {fila && <HojaBandeja fila={fila} onCerrar={() => setAbierta(null)} />}
      <Confirmar
        abierta={quitar !== null}
        onOpenChange={(v) => !v && setQuitar(null)}
        titulo={quitar?.titulo ?? ""}
        detalle={quitar ? detalleDe(quitar.filas) : undefined}
        etiqueta={quitar?.etiqueta}
        destructivo
        onConfirmar={() => quitar && quitarFilas(quitar.filas)}
      />
    </div>
  )
}

function FilaBandejaItem({
  f,
  elegida,
  casillas,
  largo,
  onClick,
  onLargo,
}: {
  f: FilaBandeja
  elegida: boolean
  casillas: boolean
  largo: boolean
  onClick: (e: React.MouseEvent) => void
  onLargo: () => void
}) {
  // Tras un toque largo el soltar dispara un click: se ignora para no deshacer.
  const hubo = useRef(false)
  const { iniciar, cancelar } = useToqueLargo(() => {
    hubo.current = true
    onLargo()
  })
  return (
    <FilaInset
      chevron={!casillas}
      className={cn(elegida && "bg-accent")}
      onClick={(e) => {
        if (hubo.current) hubo.current = false
        else onClick(e)
      }}
    >
      <div
        className="flex min-w-0 flex-1 items-center justify-between gap-3"
        onPointerDown={largo ? iniciar : undefined}
        onPointerUp={cancelar}
        onPointerMove={cancelar}
        onPointerCancel={cancelar}
      >
        {casillas && (
          <input
            type="checkbox"
            checked={elegida}
            // El estado lo maneja el gesto de la fila; el checkbox es un espejo.
            readOnly
            tabIndex={-1}
            aria-hidden
            className="h-4 w-4 shrink-0 accent-primary"
          />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">
            {leerAviso(f.raw_payload).merchant ?? f.payee ?? "Sin comercio"}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {formatearFechaCorta(f.occurred_at)}
            {f.cuenta ? ` · ${f.cuenta}` : ""}
          </p>
          {f.status === "pending" && (
            <p className="text-xs text-foreground">
              {motivoLegible(f.pending_reason, leerAviso(f.raw_payload).last4)}
            </p>
          )}
        </div>
        <Monto
          centavos={f.amount}
          moneda={f.currency}
          direccion={f.kind === "expense" ? "gasto" : f.kind === "income" ? "ingreso" : "neutro"}
          variante="lista"
          className="shrink-0 font-medium"
        />
      </div>
    </FilaInset>
  )
}
