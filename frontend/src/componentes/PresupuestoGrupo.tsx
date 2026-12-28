import { usePowerSync, useQuery } from "@powersync/react"
import { Plus, X } from "lucide-react"
import { useMemo, useState } from "react"

import { CampoMonto } from "@/componentes/CampoMonto"
import { BarraTope } from "@/componentes/BarraTope"
import { type DestinoTope, SelectorDestinoTope } from "@/componentes/SelectorDestinoTope"
import { Button } from "@/componentes/ui/button"
import { Campo } from "@/componentes/ui/campo"
import { Hoja } from "@/componentes/ui/hoja"
import { FilaInset, ListaInset } from "@/componentes/ui/listaInset"
import { anunciar } from "@/lib/anuncios"
import { aCentavos, aTextoEditable, formatearMonto } from "@/lib/dinero"
import { iconoDe } from "@/lib/iconos"
import { TX_GRUPO } from "@/lib/lente"
import { ritmoDelMes } from "@/lib/topes"
import { uuidv4 } from "@/lib/uuid"

// Presupuesto del grupo (fase 3b.3, ver 0015): un tope mensual por categoria del
// grupo (o etiqueta del grupo: solo mide), contra lo que el grupo gasto ese mes. Cualquier miembro
// lo pone/edita (0014). Se escribe local (budgets con group_id) y sube por /budgets.

interface CatRow {
  id: string
  name: string
  parent_id: string | null
  icon: string | null
}

function primerDiaMesISO(): string {
  const h = new Date()
  // Fecha (no datetime): el sobre es del mes. YYYY-MM-01.
  return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, "0")}-01`
}

export function PresupuestoGrupo({ groupId }: { groupId: string }) {
  const db = usePowerSync()
  const mes = primerDiaMesISO()

  const { data: grupoRows } = useQuery<{ base_currency: string }>(
    "SELECT base_currency FROM groups WHERE id = ?",
    [groupId],
  )
  const moneda = grupoRows[0]?.base_currency ?? "ARS"

  // Categorias de gasto del grupo (donde tiene sentido un tope).
  const { data: cats } = useQuery<CatRow>(
    "SELECT id, name, parent_id, icon FROM categories WHERE group_id = ? AND kind = 'expense' AND archived = 0 AND deleted_at IS NULL ORDER BY sort_order, name",
    [groupId],
  )
  // Presupuestos del grupo de este mes.
  const { data: budgets } = useQuery<{
    id: string
    category_id: string | null
    tag_id: string | null
    amount: number
  }>(
    "SELECT id, category_id, tag_id, amount FROM budgets WHERE group_id = ? AND period_start = ? AND deleted_at IS NULL",
    [groupId, mes],
  )
  // Gastado por categoria este mes (gastos compartidos del grupo), en la moneda
  // del tope (0005: el sobre es de una moneda). El servidor cuenta igual para
  // avisar que se paso (1.7.0, aviso_grupos). `occurred_at` se guarda en UTC: el
  // mes va de la medianoche local del 1 a la del 1 siguiente, pasadas a UTC.
  const { data: gastado } = useQuery<{ category_id: string; total: number }>(
    `SELECT category_id, SUM(amount) AS total FROM ${TX_GRUPO}
     WHERE group_id = ? AND visibility = 'shared' AND kind = 'expense' AND deleted_at IS NULL
       AND currency = ? AND occurred_at >= ? AND occurred_at < ?
     GROUP BY category_id`,
    [groupId, moneda, inicioDeMes(mes), inicioDeMes(finDeMes(mes))],
  )

  // Etiquetas del grupo y lo que el grupo gasto con cada una (en cualquier categoria).
  const { data: tags } = useQuery<{ id: string; name: string }>(
    "SELECT id, name FROM tags WHERE group_id = ? AND archived = 0 AND deleted_at IS NULL ORDER BY name",
    [groupId],
  )
  const { data: gastadoTag } = useQuery<{ tag_id: string; total: number }>(
    `SELECT tt.tag_id, SUM(t.amount) AS total FROM ${TX_GRUPO} t
     JOIN transaction_tags tt ON tt.transaction_id = t.id AND tt.deleted_at IS NULL
     WHERE t.group_id = ? AND t.visibility = 'shared' AND t.kind = 'expense' AND t.deleted_at IS NULL
       AND t.currency = ? AND t.occurred_at >= ? AND t.occurred_at < ?
     GROUP BY tt.tag_id`,
    [groupId, moneda, inicioDeMes(mes), inicioDeMes(finDeMes(mes))],
  )

  // Ids unicos: categorias y etiquetas comparten mapa.
  const budgetDe = useMemo(
    () => new Map(budgets.map((b) => [(b.category_id ?? b.tag_id)!, b])),
    [budgets],
  )
  const gastadoDe = useMemo(
    () =>
      new Map([
        ...gastado.map((g) => [g.category_id, g.total] as const),
        ...gastadoTag.map((g) => [g.tag_id, g.total] as const),
      ]),
    [gastado, gastadoTag],
  )
  const ritmo = ritmoDelMes(new Date().getFullYear(), new Date().getMonth())

  // Solo las categorias CON tope. Antes, sin ninguno, se listaban todas las del
  // arbol por defecto con "$ 0 · poner tope": un grupo recien creado parecia
  // tener 20 presupuestos armados. Lo gastado por categoria ya esta en el
  // resumen del grupo; aca solo lo que alguien decidio topear.
  const filas = cats.filter((c) => budgetDe.has(c.id))
  const filasTag = tags.filter((t) => budgetDe.has(t.id))
  const candidatas = cats.filter((c) => !budgetDe.has(c.id))
  const tagsLibres = tags.filter((t) => !budgetDe.has(t.id))
  const [editando, setEditando] = useState<string | null>(null)
  const [agregando, setAgregando] = useState(false)

  async function guardar(id: string, texto: string, nombre: string) {
    const centavos = aCentavos(texto, moneda) ?? 0
    const existente = budgetDe.get(id)
    if (existente) {
      if (centavos <= 0) {
        // Vaciar el monto quita el tope: la fila se va de la lista, y sin
        // decirlo parecia que se habia perdido (1.12.0).
        await db.execute("DELETE FROM budgets WHERE id = ?", [existente.id])
        anunciar(`Se quitó el tope de ${nombre} para este mes.`)
      } else
        await db.execute("UPDATE budgets SET amount = ? WHERE id = ?", [centavos, existente.id])
    } else if (centavos > 0) {
      await db.execute(
        `INSERT INTO budgets (id, group_id, ${tags.some((t) => t.id === id) ? "tag_id" : "category_id"}, period_start, amount, currency) VALUES (?, ?, ?, ?, ?, ?)`,
        [uuidv4(), groupId, id, mes, centavos, moneda],
      )
    }
    setEditando(null)
  }

  function fila(c: { id: string; name: string; icon: string | null }) {
    const usado = gastadoDe.get(c.id) ?? 0
    const tope = budgetDe.get(c.id)?.amount ?? 0
    const Icono = iconoDe(c.icon)
    return (
      <FilaInset key={c.id}>
        <span className="flex min-w-0 flex-1 items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted">
            <Icono className="h-4 w-4 text-muted-foreground" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center justify-between gap-2">
              <span className="truncate">{c.name}</span>
              {editando === c.id ? (
                <ToqueMonto
                  inicial={tope ? aTextoEditable(tope, moneda) : ""}
                  moneda={moneda}
                  onGuardar={(v) => guardar(c.id, v, c.name)}
                  onCancelar={() => setEditando(null)}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setEditando(c.id)}
                  // 44 px de area tocable sin agrandar la fila: el margen
                  // negativo absorbe el alto extra (WCAG 2.5.8; antes, 16 px).
                  className="tabular -my-3 -mr-2 inline-flex min-h-11 shrink-0 items-center rounded-md px-2 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {formatearMonto(usado, { moneda })}
                  {tope > 0 ? ` / ${formatearMonto(tope, { moneda })}` : " · poner tope"}
                </button>
              )}
            </span>
            {tope > 0 && <BarraTope className="mt-1" gastado={usado} tope={tope} ritmo={ritmo} />}
          </span>
        </span>
      </FilaInset>
    )
  }

  // Las de etiqueta solo miden: no suman al tope del grupo.
  const totalTope = budgets.reduce((s, b) => s + (b.category_id ? b.amount : 0), 0)

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-muted-foreground">Presupuesto del mes</h2>
        {totalTope > 0 && (
          <span className="tabular text-xs text-muted-foreground">
            tope {formatearMonto(totalTope, { moneda })}
          </span>
        )}
      </div>

      {filas.length === 0 && filasTag.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
          Sin topes este mes. Poné uno en una categoría o etiqueta para seguir lo que gasta el grupo
          ahí.
        </p>
      ) : (
        <>
          {filas.length > 0 && <ListaInset>{filas.map(fila)}</ListaInset>}
          {filasTag.length > 0 && (
            <>
              <h3 className="pt-1 text-xs font-semibold text-muted-foreground">Por etiqueta</h3>
              <ListaInset>{filasTag.map((t) => fila({ ...t, icon: null }))}</ListaInset>
            </>
          )}
        </>
      )}

      {(candidatas.length > 0 || tagsLibres.length > 0) && (
        <Button variant="secondary" className="w-full" onClick={() => setAgregando(true)}>
          <Plus className="h-4 w-4" aria-hidden />
          Agregar tope
        </Button>
      )}

      <HojaAgregarTope
        abierta={agregando}
        onOpenChange={setAgregando}
        candidatas={candidatas}
        etiquetas={tagsLibres}
        moneda={moneda}
        onGuardar={async (id, monto) => {
          await guardar(
            id,
            monto,
            [...candidatas, ...tagsLibres].find((c) => c.id === id)?.name ?? "",
          )
          setAgregando(false)
        }}
      />
    </section>
  )
}

// Agregar un tope: elegir la categoria del grupo y el monto del mes (como
// "Agregar sobre" en el presupuesto personal).
function HojaAgregarTope({
  abierta,
  onOpenChange,
  candidatas,
  etiquetas,
  moneda,
  onGuardar,
}: {
  abierta: boolean
  onOpenChange: (v: boolean) => void
  candidatas: CatRow[]
  etiquetas: { id: string; name: string }[]
  moneda: string
  onGuardar: (id: string, monto: string) => Promise<void>
}) {
  const [destino, setDestino] = useState<DestinoTope>({ tipo: "categoria", id: "" })
  const [monto, setMonto] = useState("")
  const [error, setError] = useState("")

  function cambiar(v: boolean) {
    onOpenChange(v)
    if (!v) {
      setDestino({ tipo: "categoria", id: "" })
      setMonto("")
      setError("")
    }
  }

  async function guardar() {
    if (!destino.id)
      return setError(destino.tipo === "categoria" ? "Elegí una categoría" : "Elegí una etiqueta")
    if ((aCentavos(monto, moneda) ?? 0) <= 0) return setError("Poné un monto")
    await onGuardar(destino.id, monto)
    cambiar(false)
  }

  return (
    <Hoja abierta={abierta} onOpenChange={cambiar} titulo="Agregar tope">
      <div className="space-y-3">
        <SelectorDestinoTope
          categorias={candidatas}
          etiquetas={etiquetas}
          valor={destino}
          onCambio={setDestino}
        />
        <Campo etiqueta={`Tope del mes (${moneda})`}>
          <CampoMonto
            moneda={moneda}
            value={monto}
            onChange={setMonto}
            placeholder="0"
            className="tabular"
          />
        </Campo>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button className="w-full" onClick={guardar}>
          Guardar
        </Button>
      </div>
    </Hoja>
  )
}

// El primer dia del mes siguiente, YYYY-MM-01.
function finDeMes(primerDia: string): string {
  const [y, m] = primerDia.split("-").map(Number)
  const finY = m === 12 ? y + 1 : y
  const finM = m === 12 ? 1 : m + 1
  return `${finY}-${String(finM).padStart(2, "0")}-01`
}

// La medianoche local de ese dia, en UTC como se guarda `occurred_at`.
function inicioDeMes(primerDia: string): string {
  const [y, m] = primerDia.split("-").map(Number)
  return new Date(y, m - 1, 1).toISOString()
}

function ToqueMonto({
  inicial,
  moneda,
  onGuardar,
  onCancelar,
}: {
  inicial: string
  moneda: string
  onGuardar: (v: string) => void
  onCancelar: () => void
}) {
  const [v, setV] = useState(inicial)
  return (
    <span className="flex shrink-0 items-center gap-1">
      <CampoMonto
        moneda={moneda}
        value={v}
        onChange={setV}
        autoFocus
        placeholder="0"
        contenedor="w-28"
        compacto
        className="tabular h-9 text-right"
        onKeyDown={(e) => {
          if (e.key === "Enter") onGuardar(v)
          if (e.key === "Escape") onCancelar()
        }}
      />
      <Button size="sm" className="h-9" onClick={() => onGuardar(v)}>
        Guardar
      </Button>
      {/* En el telefono no hay Escape: cancelar tiene que poder tocarse. */}
      <Button
        size="icon"
        variant="ghost"
        className="h-9 w-9"
        onClick={onCancelar}
        aria-label="Cancelar"
      >
        <X className="h-4 w-4" aria-hidden />
      </Button>
    </span>
  )
}
