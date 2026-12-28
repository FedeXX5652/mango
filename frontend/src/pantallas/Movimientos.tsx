import { usePowerSync, useQuery, useStatus } from "@powersync/react"
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  List,
  type LucideIcon,
  Receipt,
  RefreshCw,
  SlidersHorizontal,
  X,
} from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { useLocation, useNavigate, useSearchParams } from "react-router-dom"

import { Calendario } from "@/componentes/Calendario"
import { ConPanel } from "@/componentes/ConPanel"
import { EtiquetaGrupo } from "@/componentes/EtiquetaGrupo"
import { Vacio } from "@/componentes/Vacio"
import { FilaInset, ListaInset } from "@/componentes/ui/listaInset"
import { Monto } from "@/componentes/Monto"
import { Cargando, Esqueleto, useDemora } from "@/componentes/ui/cargando"
import { Button } from "@/componentes/ui/button"
import { Campo } from "@/componentes/ui/campo"
import { Hoja } from "@/componentes/ui/hoja"
import { Input } from "@/componentes/ui/input"
import { ResumenLista } from "@/componentes/ResumenLista"
import { SelectorEntidad } from "@/componentes/SelectorEntidad"
import { CabeceraPestana } from "@/componentes/SelectorEspacio"
import { useConexion } from "@/hooks/conexion"
import { EncabezadoDia } from "@/componentes/EncabezadoDia"
import { useMonedaBase } from "@/hooks/monedaBase"
import { useLayout } from "@/hooks/useLayout"
import { ordenarJerarquico } from "@/lib/categorias"
import { iconoDe } from "@/lib/iconos"
import { type Direccion } from "@/lib/dinero"
import { netoDelDia } from "@/lib/resumenDia"
import { claveDia, etiquetaDia, fechaISO, formatearFechaCorta, mesAnio } from "@/lib/fecha"
import { monedaPorDefecto, ordenarMonedas } from "@/lib/monedas"
import { cn } from "@/lib/utils"

interface Fila {
  id: string
  kind: "expense" | "income" | "transfer"
  amount: number
  currency: string
  occurred_at: string
  payee: string | null
  status: string
  categoria: string | null
  categoria_icon: string | null
  cuenta: string | null
  grupo_nombre: string | null
  grupo_color: string | null
}
interface Opcion {
  id: string
  name: string
  kind?: string
  parent_id?: string | null
  icon?: string | null
  // Nombre del grupo, en las categorias de un grupo (0014).
  grupo?: string | null
}

const DIRECCION: Record<Fila["kind"], Direccion> = {
  expense: "gasto",
  income: "ingreso",
  transfer: "neutro",
}
const COLOR: Record<Fila["kind"], string> = {
  expense: "text-expense",
  income: "text-income",
  transfer: "text-transfer",
}
const ICONO_MOV: Record<Fila["kind"], LucideIcon> = {
  expense: ArrowDownLeft,
  income: ArrowUpRight,
  transfer: ArrowLeftRight,
}

// La lista se agrupa por dia (DESIGN.md 7) con `claveDia` y `etiquetaDia`
// (lib/fecha), y cada fila lleva la hora corta a la derecha.
//
// 24 horas, que es como se lee la hora en Argentina; el formato de 12 con
// "a. m." tambien queda largo al lado del monto.
function horaCorta(iso: string): string {
  return new Date(iso).toLocaleTimeString("es-AR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
}

function EstadoSync() {
  const status = useStatus()
  const navigate = useNavigate()
  // `status.connected` solo no alcanza: tarda demasiado en enterarse de que se
  // corto la red y el indicador se queda diciendo "Al día" sin serlo. Ver
  // hooks/conexion.
  const hayConexion = useConexion()
  // Rechazadas: reactivo, es una tabla local normal. Si hay, es lo mas urgente
  // que puede decir el indicador, y se toca para ir a resolverlas (ver 0011).
  const { data: rechazadas } = useQuery<{ n: number }>(
    "SELECT count(*) AS n FROM subidas_rechazadas",
  )
  const nRechazadas = rechazadas[0]?.n ?? 0
  // Cuantos cambios esperan subir (DESIGN.md 7, "Estado sin conexion"). La cola
  // de PowerSync no es una tabla que se pueda mirar con useQuery: se lee cada
  // pocos segundos, y solo sin conexion, que es cuando se muestra.
  const db = usePowerSync()
  const [porSubir, setPorSubir] = useState(0)
  useEffect(() => {
    if (hayConexion) return
    let vivo = true
    const leer = () =>
      db
        .getUploadQueueStats()
        .then((s) => {
          if (vivo) setPorSubir(s.count)
        })
        .catch(() => undefined)
    void leer()
    const t = window.setInterval(leer, 3000)
    return () => {
      vivo = false
      window.clearInterval(t)
    }
  }, [db, hayConexion])

  if (nRechazadas > 0) {
    return (
      <button
        type="button"
        onClick={() => navigate("/rechazados")}
        className="text-xs font-medium text-destructive underline-offset-2 hover:underline"
      >
        {nRechazadas} no se {nRechazadas === 1 ? "guardó" : "guardaron"}
      </button>
    )
  }

  // Con icono y en gris (1.9.0): "Al día" suelto y en verde no se entendia que
  // era. Lo urgente (lo rechazado) es lo unico que se pinta.
  const sincronizando = status.dataFlowStatus.downloading || status.dataFlowStatus.uploading
  const [Icono, texto]: [LucideIcon, string] = !hayConexion
    ? [CloudOff, "Sin conexión"]
    : sincronizando
      ? [RefreshCw, "Sincronizando…"]
      : [Check, "Sincronizado"]
  // Lo que espera subir va en un segundo renglon: en una linea no entraba al
  // lado del logo y el selector en 360 px.
  return (
    <span className="flex flex-col items-end text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-1">
        <Icono
          className={cn("h-3.5 w-3.5", sincronizando && hayConexion && "motion-safe:animate-spin")}
          aria-hidden
        />
        {texto}
      </span>
      {!hayConexion && porSubir > 0 && (
        <span>
          {porSubir} {porSubir === 1 ? "cambio" : "cambios"} por subir
        </span>
      )}
    </span>
  )
}

const TIPOS_FILTRO: Record<string, string> = {
  expense: "Gastos",
  income: "Ingresos",
  transfer: "Transferencias",
}
const TIPOS_LISTA = Object.entries(TIPOS_FILTRO).map(([id, name]) => ({ id, name }))

// Los filtros son listas de ids separados por coma (?categoria=a,b): dentro de
// un filtro vale cualquiera (OR), entre filtros todos (AND).
const partir = (v: string) => v.split(",").filter(Boolean)
const marcas = (n: number) => Array(n).fill("?").join(",")

export function Movimientos() {
  const navigate = useNavigate()
  const hoy = new Date()
  const movil = useLayout() === "movil"
  const location = useLocation()
  // El que se acaba de cargar (lo manda el alta): se resalta una vez.
  const nuevo = (location.state as { nuevo?: string } | null)?.nuevo
  // El movimiento abierto en el panel de escritorio (la ruta hija), para
  // marcarlo en la lista.
  const abierto = location.pathname.match(/^\/movimientos\/([^/]+)/)?.[1] ?? null
  // Todo lo que define la lista vive en la URL (DESIGN.md 7): el mes, la vista
  // y los filtros (?mes=2026-09&cuenta=...&q=...). Al abrir un movimiento y
  // volver, la lista queda igual; y una tarjeta de cuenta del Inicio llega ya
  // filtrada.
  const [urlParams, setUrlParams] = useSearchParams()
  const [anioParam, mesParam] = (urlParams.get("mes") ?? "").split("-").map(Number)
  const anio = anioParam || hoy.getFullYear()
  const mes = mesParam ? mesParam - 1 : hoy.getMonth()
  const param = (k: string) => urlParams.get(k) ?? ""
  const vista: "lista" | "calendario" = param("vista") === "calendario" ? "calendario" : "lista"
  const tipo = param("tipo")
  const texto = param("q")
  const monedaFiltro = param("moneda")
  // "Faltan datos de conversion": movimientos en otra moneda que la cuenta y
  // sin el monto debitado. Es un FILTRO, no un estado: el movimiento esta
  // completo, lo que falta es un dato del banco (regla 4, ver 0005).
  const soloSinConversion = param("sinconv") === "1"
  const diaSel = Number(param("dia")) || null
  // `replace`: cambiar un filtro no es una pantalla nueva; "volver" sale de la
  // lista, no deshace filtros de a uno.
  function cambiar(cambios: Record<string, string | null>) {
    const nuevos = new URLSearchParams(urlParams)
    for (const [k, v] of Object.entries(cambios)) {
      if (v) nuevos.set(k, v)
      else nuevos.delete(k)
    }
    setUrlParams(nuevos, { replace: true })
  }
  const [verFiltros, setVerFiltros] = useState(false)

  const { data: cuentas, isLoading: cargaCuentas } = useQuery<Opcion>(
    "SELECT id, name FROM accounts WHERE deleted_at IS NULL ORDER BY name",
  )
  const { data: categorias } = useQuery<Opcion>(
    // Con el nombre del grupo: una categoria de Casa y una personal pueden
    // llamarse igual ("Comida"), y en el filtro tienen que distinguirse.
    `SELECT c.id, c.name, c.kind, c.parent_id, c.icon, g.name AS grupo
     FROM categories c LEFT JOIN groups g ON g.id = c.group_id
     WHERE c.deleted_at IS NULL ORDER BY c.name`,
  )
  const { data: etiquetas } = useQuery<Opcion>(
    "SELECT id, name FROM tags WHERE deleted_at IS NULL AND archived = 0",
  )
  // Los ids de la direccion que ya no existen (una cuenta borrada, un enlace
  // viejo) no filtran: si no, la lista quedaba vacia con el selector en "Toda
  // cuenta". Mientras la lista todavia no llego, se respeta.
  const vigentes = (v: string, lista: { id: string }[]) =>
    lista.length === 0
      ? v
      : partir(v)
          .filter((id) => lista.some((x) => x.id === id))
          .join(",")
  const cuentaId = vigentes(param("cuenta"), cuentas)
  const categoriaId = vigentes(param("categoria"), categorias)
  const etiquetaId = vigentes(param("etiqueta"), etiquetas)
  const base = useMonedaBase()
  // Cuantos movimientos del mes esperan el monto debitado del banco.
  const { data: sinConversion } = useQuery<{ n: number }>(
    `SELECT COUNT(*) AS n FROM transactions t JOIN accounts a ON a.id = t.account_id
     WHERE t.deleted_at IS NULL AND t.amount_account IS NULL AND a.currency <> t.currency`,
  )
  const { data: monedaRows } = useQuery<{ currency: string }>(
    "SELECT DISTINCT currency FROM transactions WHERE deleted_at IS NULL",
  )
  const monedas = useMemo(
    () =>
      ordenarMonedas(
        monedaRows.map((r) => r.currency),
        base,
      ),
    [monedaRows, base],
  )
  const etiquetasOrden = useMemo(
    () => [...etiquetas].sort((a, b) => a.name.localeCompare(b.name, "es")),
    [etiquetas],
  )

  // Consulta del mes con los filtros (menos el dia, que se aplica en JS para
  // compartir los datos entre la lista y el calendario).
  const { sql, params } = useMemo(() => {
    const inicio = new Date(anio, mes, 1).toISOString()
    const fin = new Date(anio, mes + 1, 1).toISOString()
    const cond = ["t.deleted_at IS NULL", "t.occurred_at >= ?", "t.occurred_at < ?"]
    const p: (string | number)[] = [inicio, fin]
    if (tipo) {
      cond.push(`t.kind IN (${marcas(partir(tipo).length)})`)
      p.push(...partir(tipo))
    }
    if (cuentaId) {
      const ids = partir(cuentaId)
      cond.push(
        `(t.account_id IN (${marcas(ids.length)}) OR t.transfer_account_id IN (${marcas(ids.length)}))`,
      )
      p.push(...ids, ...ids)
    }
    if (categoriaId) {
      // Elegir una categoria madre incluye a sus hijas.
      const elegidas = partir(categoriaId)
      const hijas = categorias
        .filter((c) => c.parent_id && elegidas.includes(c.parent_id))
        .map((c) => c.id)
      const ids = [...new Set([...elegidas, ...hijas])]
      cond.push(`t.category_id IN (${marcas(ids.length)})`)
      p.push(...ids)
    }
    if (monedaFiltro) {
      cond.push(`t.currency IN (${marcas(partir(monedaFiltro).length)})`)
      p.push(...partir(monedaFiltro))
    }
    if (soloSinConversion) {
      cond.push(`t.amount_account IS NULL AND a.currency IS NOT NULL AND a.currency <> t.currency`)
    }
    if (etiquetaId) {
      // EXISTS y no JOIN: un movimiento con varias etiquetas no debe duplicarse.
      cond.push(
        `EXISTS (SELECT 1 FROM transaction_tags tt
                 WHERE tt.transaction_id = t.id AND tt.tag_id IN (${marcas(partir(etiquetaId).length)}) AND tt.deleted_at IS NULL)`,
      )
      p.push(...partir(etiquetaId))
    }
    if (texto.trim()) {
      cond.push("(t.payee LIKE ? OR t.notes LIKE ?)")
      p.push(`%${texto.trim()}%`, `%${texto.trim()}%`)
    }
    return {
      // En un gasto que pagaron varios, lo mio es lo que puse (0032).
      sql: `SELECT t.id, t.kind, COALESCE(t.amount_owner, t.amount) AS amount, t.currency,
                   t.occurred_at, t.payee, t.status,
                   c.name AS categoria, c.icon AS categoria_icon, a.name AS cuenta,
                   g.name AS grupo_nombre, g.color AS grupo_color
            FROM transactions t
            LEFT JOIN categories c ON c.id = t.category_id
            LEFT JOIN accounts a ON a.id = t.account_id
            LEFT JOIN groups g ON g.id = t.group_id
            WHERE ${cond.join(" AND ")}
            ORDER BY t.occurred_at DESC`,
      params: p,
    }
  }, [
    anio,
    mes,
    tipo,
    cuentaId,
    categoriaId,
    categorias,
    etiquetaId,
    monedaFiltro,
    soloSinConversion,
    texto,
  ])

  const { data: mesMovs, isLoading: cargaMovs } = useQuery<Fila>(sql, params)

  const lista = useMemo(
    () => (diaSel ? mesMovs.filter((f) => new Date(f.occurred_at).getDate() === diaSel) : mesMovs),
    [mesMovs, diaSel],
  )

  // Grupos por dia, en el orden que ya trae la consulta (occurred_at DESC).
  const grupos = useMemo(() => {
    const m = new Map<string, Fila[]>()
    for (const f of lista) {
      const k = claveDia(f.occurred_at)
      const g = m.get(k)
      if (g) g.push(f)
      else m.set(k, [f])
    }
    return [...m.entries()]
  }, [lista])

  function cambiarMes(delta: number) {
    const d = new Date(anio, mes + delta, 1)
    cambiar({
      mes: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      dia: null,
    })
  }

  const etiquetaMes = mesAnio(anio, mes)

  // Los filtros, una sola vez: van en la barra (escritorio) o en la hoja
  // (movil). Cada uno con nombre: la opcion "Toda cuenta" no le dice al lector
  // de pantalla que se esta filtrando (WCAG 4.1.2; axe lo marcaba critico).
  function filtro(
    clave: string,
    etiqueta: string,
    vacio: string,
    valor: string,
    lista: { id: string; name: string }[],
  ) {
    return {
      clave,
      etiqueta,
      control: (
        <SelectorEntidad
          multiple
          titulo={etiqueta}
          placeholder={vacio}
          vacio={vacio}
          opciones={lista.map((x) => ({ id: x.id, nombre: x.name }))}
          valor={valor}
          onCambio={(v) => cambiar({ [clave]: v })}
        />
      ),
    }
  }
  const selectores: { clave: string; etiqueta: string; control: React.ReactNode }[] = [
    filtro("tipo", "Tipo", "Todos", tipo, TIPOS_LISTA),
    filtro("cuenta", "Cuenta", "Toda cuenta", cuentaId, cuentas),
    {
      clave: "categoria",
      etiqueta: "Categoría",
      control: (
        <SelectorEntidad
          multiple
          titulo="Categoría"
          placeholder="Toda categoría"
          vacio="Toda categoría"
          opciones={ordenarJerarquico(categorias).map((c) => ({
            id: c.id,
            nombre: c.name,
            detalle: c.grupo,
            icono: c.icon ?? null,
            sangria: !!c.parent_id,
          }))}
          valor={categoriaId}
          onCambio={(v) => cambiar({ categoria: v })}
        />
      ),
    },
    ...(monedas.length > 1
      ? [
          filtro(
            "moneda",
            "Moneda",
            "Toda moneda",
            monedaFiltro,
            monedas.map((m) => ({ id: m, name: m })),
          ),
        ]
      : []),
    ...(etiquetasOrden.length > 0
      ? [filtro("etiqueta", "Etiqueta", "Toda etiqueta", etiquetaId, etiquetasOrden)]
      : []),
  ]
  const buscador = (
    <Input
      type="search"
      aria-label="Buscar comercio"
      placeholder="Buscar comercio…"
      value={texto}
      onChange={(e) => cambiar({ q: e.target.value })}
      className={movil ? "flex-1" : undefined}
    />
  )
  // Lo que esta filtrando ahora, para los chips del movil.
  // Un chip por filtro: los nombres si son pocos, la cuenta si son muchos.
  const chip = (
    clave: string,
    ids: string,
    lista: { id: string; name: string }[],
    plural: string,
  ) => {
    if (!ids) return null
    const nombres = partir(ids).map((id) => lista.find((x) => x.id === id)?.name ?? id)
    return {
      clave,
      texto: nombres.length <= 2 ? nombres.join(" y ") : `${nombres.length} ${plural}`,
    }
  }
  const activos = [
    chip("tipo", tipo, TIPOS_LISTA, "tipos"),
    chip("cuenta", cuentaId, cuentas, "cuentas"),
    chip("categoria", categoriaId, categorias, "categorías"),
    chip(
      "moneda",
      monedaFiltro,
      monedas.map((m) => ({ id: m, name: m })),
      "monedas",
    ),
    chip("etiqueta", etiquetaId, etiquetas, "etiquetas"),
  ].filter((a) => a !== null)
  // Todo lo que achica la lista del mes, para el estado vacio: los selectores,
  // la busqueda, "sin el monto debitado" y el dia elegido.
  const hayFiltros = activos.length > 0 || texto.trim() !== "" || soloSinConversion || !!diaSel
  function quitarFiltros() {
    cambiar({
      tipo: null,
      cuenta: null,
      categoria: null,
      moneda: null,
      etiqueta: null,
      q: null,
      sinconv: null,
      dia: null,
    })
  }

  // Sin esto la lista dice "Sin movimientos" antes de tener la respuesta.
  const cargando = cargaMovs || cargaCuentas
  // El umbral solo decide si el esqueleto se VE; el corte es `cargando`.
  const mostrarEsqueleto = useDemora(cargando)

  if (cargando) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 p-4">
        <CabeceraPestana titulo="Movimientos">
          <EstadoSync />
        </CabeceraPestana>
        <Cargando visible={mostrarEsqueleto} className="space-y-3" etiqueta="Cargando movimientos">
          <div className="grid grid-cols-2 gap-2">
            <Esqueleto className="h-10" />
            <Esqueleto className="h-10" />
          </div>
          <Esqueleto className="h-4 w-28" />
          <Esqueleto className="h-64 w-full rounded-xl" />
        </Cargando>
      </div>
    )
  }

  return (
    <ConPanel etiqueta="Detalle del movimiento">
      <div className="mx-auto max-w-2xl space-y-4 p-4">
        <CabeceraPestana titulo="Movimientos">
          <EstadoSync />
        </CabeceraPestana>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => cambiarMes(-1)}
              aria-label="Mes anterior"
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <span className="min-w-36 text-center text-sm font-medium">{etiquetaMes}</span>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => cambiarMes(1)}
              aria-label="Mes siguiente"
            >
              <ChevronRight className="h-5 w-5" />
            </Button>
          </div>
          <div className="flex gap-1">
            <Button
              variant={vista === "lista" ? "secondary" : "ghost"}
              size="icon"
              onClick={() => cambiar({ vista: null })}
              aria-label="Lista"
              aria-pressed={vista === "lista"}
            >
              <List className="h-4 w-4" />
            </Button>
            <Button
              variant={vista === "calendario" ? "secondary" : "ghost"}
              size="icon"
              onClick={() => cambiar({ vista: "calendario" })}
              aria-label="Calendario"
              aria-pressed={vista === "calendario"}
            >
              <CalendarDays className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {movil ? (
          // Movil (DESIGN.md 2): la busqueda a la vista y el resto en una hoja.
          // Seis controles en tres filas empujaban la lista fuera de la pantalla.
          <div className="space-y-2">
            <div className="flex gap-2">
              {buscador}
              <Button
                variant="secondary"
                onClick={() => setVerFiltros(true)}
                aria-label={activos.length > 0 ? `Filtros, ${activos.length} activos` : "Filtros"}
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden />
                Filtros{activos.length > 0 ? ` (${activos.length})` : ""}
              </Button>
            </div>
            {activos.length > 0 && (
              <ul className="flex flex-wrap gap-2" aria-label="Filtros activos">
                {activos.map((a) => (
                  <li key={a.clave}>
                    <button
                      type="button"
                      onClick={() => cambiar({ [a.clave]: null })}
                      aria-label={`Quitar filtro: ${a.texto}`}
                      className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border border-border bg-card px-3 text-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="truncate">{a.texto}</span>
                      <X className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <Hoja abierta={verFiltros} onOpenChange={setVerFiltros} titulo="Filtros">
              <div className="space-y-3">
                {selectores.map((sel) => (
                  <Campo key={sel.clave} etiqueta={sel.etiqueta}>
                    {sel.control}
                  </Campo>
                ))}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Button
                    variant="secondary"
                    disabled={activos.length === 0}
                    onClick={() => cambiar(Object.fromEntries(activos.map((a) => [a.clave, null])))}
                  >
                    Limpiar
                  </Button>
                  <Button onClick={() => setVerFiltros(false)}>Ver resultados</Button>
                </div>
              </div>
            </Hoja>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {selectores.map((sel) => (
              <div key={sel.clave}>{sel.control}</div>
            ))}
            {buscador}
          </div>
        )}

        {/* Solo aparece si hay algo que completar: un filtro que nunca encuentra
          nada es ruido. */}
        {(sinConversion[0]?.n ?? 0) > 0 && (
          <button
            type="button"
            onClick={() => cambiar({ sinconv: soloSinConversion ? null : "1" })}
            className={cn(
              "flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors",
              soloSinConversion
                ? "border-primary bg-primary/10"
                : "border-border bg-card hover:bg-muted",
            )}
          >
            <span>
              {sinConversion[0].n} movimiento{sinConversion[0].n === 1 ? "" : "s"} sin el monto
              debitado
            </span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {soloSinConversion ? "ver todos" : "ver solo esos"}
            </span>
          </button>
        )}

        {vista === "calendario" ? (
          <Calendario
            anio={anio}
            mes={mes}
            moneda={monedaFiltro || monedaPorDefecto(monedas, base)}
            movimientos={mesMovs}
            onDia={(d) => cambiar({ dia: String(d), vista: null })}
          />
        ) : (
          <>
            {diaSel && (
              <button
                className="min-h-6 text-sm font-medium text-enlace underline underline-offset-2"
                onClick={() => cambiar({ dia: null })}
              >
                Día {formatearFechaCorta(fechaISO(new Date(anio, mes, diaSel)))} — quitar filtro
              </button>
            )}
            {lista.length === 0 ? (
              // Vacio por filtros no es lo mismo que vacio de verdad: el primero
              // se resuelve quitando filtros, el segundo cargando algo.
              hayFiltros ? (
                <Vacio
                  icono={Receipt}
                  titulo={`Ningún movimiento de ${etiquetaMes.toLowerCase()} coincide con los filtros`}
                  accion={{ onClick: quitarFiltros, etiqueta: "Quitar filtros" }}
                />
              ) : (
                <Vacio
                  icono={Receipt}
                  titulo={`Todavía no hay movimientos en ${etiquetaMes.toLowerCase()}`}
                  detalle="Cada gasto, ingreso o transferencia que cargues aparece acá, agrupado por día."
                  accion={{ to: "/nuevo", etiqueta: "Nuevo movimiento" }}
                />
              )
            ) : (
              <div className="space-y-4">
                <ResumenLista
                  columnas={[
                    {
                      rotulo: "Ingresos",
                      totales: netoDelDia(
                        lista.filter((f) => f.kind === "income"),
                        base,
                      ),
                    },
                    {
                      rotulo: "Egresos",
                      totales: netoDelDia(
                        lista.filter((f) => f.kind === "expense"),
                        base,
                      ),
                    },
                    { rotulo: "Resultado", totales: netoDelDia(lista, base) },
                  ]}
                />
                {grupos.map(([clave, filas]) => (
                  <section key={clave}>
                    <EncabezadoDia
                      etiqueta={etiquetaDia(filas[0].occurred_at)}
                      totales={netoDelDia(filas, base)}
                      descripcion="Ingresos menos gastos del día"
                    />
                    <ListaInset>
                      {filas.map((f) => {
                        // El icono de la categoria dice mas que el del tipo, que
                        // ya lo comunican el signo y el color del monto. Sin
                        // categoria (una transferencia, por ejemplo) se cae al
                        // del tipo.
                        const Icono = f.categoria ? iconoDe(f.categoria_icon) : ICONO_MOV[f.kind]
                        const titulo =
                          f.payee || f.categoria || (f.kind === "transfer" ? "Transferencia" : "—")
                        const sub = [f.payee ? f.categoria : null, f.cuenta].filter(Boolean)
                        // "pendiente" solo no dice que falta: lo trae la
                        // ingesta y espera que se elija la cuenta (regla 4).
                        if (f.status === "pending")
                          sub.push("pendiente · falta confirmar la cuenta")
                        return (
                          <FilaInset
                            key={f.id}
                            // Con el mes y los filtros: en escritorio la lista
                            // sigue a la vista, al lado del detalle (ConPanel).
                            onClick={() =>
                              navigate(
                                { pathname: `/movimientos/${f.id}`, search: location.search },
                                { replace: abierto !== null },
                              )
                            }
                            className={cn(
                              abierto === f.id && "bg-muted",
                              nuevo === f.id && "motion-safe:animate-resaltar",
                            )}
                            actual={abierto === f.id}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted">
                                <Icono className={cn("h-4 w-4", COLOR[f.kind])} />
                              </span>
                              <div className="min-w-0">
                                <p className="truncate font-medium">{titulo}</p>
                                {/* El grupo va en la linea de abajo, como un
                                    dato mas: en un renglon propio la fila
                                    crecia a tres lineas. */}
                                {(sub.length > 0 || f.grupo_nombre) && (
                                  <p className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                                    {f.grupo_nombre && (
                                      <EtiquetaGrupo
                                        variante="punto"
                                        nombre={f.grupo_nombre}
                                        color={f.grupo_color}
                                        className="min-w-0 max-w-[50%] shrink-0"
                                      />
                                    )}
                                    {f.grupo_nombre && sub.length > 0 && <span aria-hidden>·</span>}
                                    <span className="truncate">{sub.join(" · ")}</span>
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="shrink-0 text-right">
                              <Monto
                                centavos={f.amount}
                                moneda={f.currency}
                                direccion={DIRECCION[f.kind]}
                                variante="lista"
                                className={cn("font-medium", COLOR[f.kind])}
                              />
                              <p className="font-mono text-xs text-muted-foreground">
                                {horaCorta(f.occurred_at)}
                              </p>
                            </div>
                          </FilaInset>
                        )
                      })}
                    </ListaInset>
                  </section>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </ConPanel>
  )
}
