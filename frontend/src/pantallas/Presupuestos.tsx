import { usePowerSync, useQuery } from "@powersync/react"
import { ChevronLeft, ChevronRight, PiggyBank, Plus, Repeat, Trash2 } from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { Cell, Pie, PieChart } from "recharts"

import { CampoMonto } from "@/componentes/CampoMonto"
import { Monto } from "@/componentes/Monto"
import { Cargando, Esqueleto, useDemora } from "@/componentes/ui/cargando"
import { SelectorMoneda } from "@/componentes/SelectorMoneda"
import { Button } from "@/componentes/ui/button"
import { BarraTope } from "@/componentes/BarraTope"
import { type DestinoTope, SelectorDestinoTope } from "@/componentes/SelectorDestinoTope"
import { SelectorEntidad } from "@/componentes/SelectorEntidad"
import { Campo } from "@/componentes/ui/campo"
import { Confirmar } from "@/componentes/ui/confirmar"
import { Desplegable } from "@/componentes/ui/desplegable"
import { ENLACE_SECCION } from "@/componentes/ui/enlaceSeccion"
import { Hoja } from "@/componentes/ui/hoja"
import { FilaInset, ListaInset } from "@/componentes/ui/listaInset"
import { Input } from "@/componentes/ui/input"
import { Interruptor } from "@/componentes/ui/interruptor"
import { Segmentado } from "@/componentes/ui/segmentado"
import { CabeceraPestana } from "@/componentes/SelectorEspacio"
import { useColoresTokens } from "@/hooks/useColoresTokens"
import { anunciar } from "@/lib/anuncios"
import {
  type Bolsillo,
  agruparPorBolsillo,
  asignadoDeTopes,
  basisDeMonto,
  basisDeTexto,
  metaDelBolsillo,
  textoDeBasis,
  totalesBolsillo,
} from "@/lib/bolsillos"
import { iconoDe } from "@/lib/iconos"
import { ordenarJerarquico, SIN_AJUSTE } from "@/lib/categorias"
import { aCentavos, aTextoEditable, formatearCentavos, formatearMonto } from "@/lib/dinero"
import { useMonedaBase } from "@/hooks/monedaBase"
import { mesAnio } from "@/lib/fecha"
import { TX_GRUPO } from "@/lib/lente"
import { monedaPorDefecto, ordenarMonedas } from "@/lib/monedas"
import { usuarioActualId } from "@/lib/sesion"
import { promedioUltimosMeses, ritmoDelMes } from "@/lib/topes"
import { type EntradaSobre, type SaldoSobre, calcularMes } from "@/lib/sobres"
import { uuidv4 } from "@/lib/uuid"
import { cn } from "@/lib/utils"

interface Cat {
  id: string
  name: string
  parent_id: string | null
  icon: string | null
  rollover: number | null
  // Nombre del grupo, si es una categoria de un grupo mio (solo se mide).
  grupo?: string | null
}
// Un tope es de una categoria (sobre) o de una etiqueta (solo mide): una de las dos es null.
interface BudgetRow {
  id: string
  category_id: string | null
  tag_id: string | null
  bucket_id: string | null
  // Puntos basicos de la meta del bolsillo; con valor, `amount` se ignora.
  percent: number | null
  period_start: string
  amount: number
}
interface GastoRow {
  category_id: string | null
  amount: number
  occurred_at: string
}
interface ReglaAutoRow {
  id: string
  category_id: string | null
  tag_id: string | null
  bucket_id: string | null
  percent: number | null
  amount: number
  active: number
}

interface TagRow {
  id: string
  name: string
  grupo: string | null
}

// Lo que salio de MIS cuentas en categorias y etiquetas de un grupo, en el mes:
// lo que cargue yo (lo que puse) mas lo que otros cargaron y puse yo (0032). El
// movimiento que se crea al que pago (`paid_for_id`) ya esta en las filas de
// `transaction_payers`: no se cuenta dos veces.
const FILTRO_GASTO = `t.kind='expense' AND t.status='confirmed' AND t.deleted_at IS NULL
  AND t.currency = ? AND t.occurred_at >= ? AND t.occurred_at < ?`
const SQL_GASTO_GRUPO = `
  SELECT destino, SUM(total) AS total FROM (
    SELECT t.category_id AS destino, COALESCE(t.amount_owner, t.amount) AS total FROM transactions t
    WHERE ${FILTRO_GASTO} AND t.paid_for_id IS NULL
      AND t.category_id IN (SELECT id FROM categories WHERE group_id IS NOT NULL)
    UNION ALL
    SELECT tt.tag_id, COALESCE(t.amount_owner, t.amount) FROM transactions t
    JOIN transaction_tags tt ON tt.transaction_id = t.id AND tt.deleted_at IS NULL
    WHERE ${FILTRO_GASTO} AND t.paid_for_id IS NULL
      AND tt.tag_id IN (SELECT id FROM tags WHERE group_id IS NOT NULL)
    UNION ALL
    SELECT t.category_id, p.amount FROM transaction_payers p
    JOIN ${TX_GRUPO} t ON t.id = p.transaction_id
    WHERE ${FILTRO_GASTO} AND p.user_id = ? AND p.deleted_at IS NULL AND t.category_id IS NOT NULL
    UNION ALL
    SELECT tt.tag_id, p.amount FROM transaction_payers p
    JOIN ${TX_GRUPO} t ON t.id = p.transaction_id
    JOIN transaction_tags tt ON tt.transaction_id = t.id AND tt.deleted_at IS NULL
    WHERE ${FILTRO_GASTO} AND p.user_id = ? AND p.deleted_at IS NULL
  ) GROUP BY destino`

// Un tope que solo mide (etiqueta), con su bolsillo.
interface TopeMide {
  cat: Cat
  saldo: SaldoSobre
  bucket_id: string | null
}

// La clave de un tope en los mapas: su categoria o su etiqueta (ids unicos).
const destinoDe = (r: { category_id: string | null; tag_id: string | null }) =>
  (r.category_id ?? r.tag_id)!

function ymDeFecha(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
}

export function Presupuestos() {
  const db = usePowerSync()
  const hoy = new Date()
  const [anio, setAnio] = useState(hoy.getFullYear())
  const [mes, setMes] = useState(hoy.getMonth())
  const [agregando, setAgregando] = useState(false)
  // Bolsillo preseleccionado al agregar un sobre desde su seccion ("" = ninguno).
  const [bolsilloAlta, setBolsilloAlta] = useState("")
  // Sobre abierto en su hoja de edicion (id de categoria o etiqueta) y secciones
  // desplegadas ("sin" = Sin bolsillo); por defecto todo cerrado.
  const [editando, setEditando] = useState<string | null>(null)
  const [desplegadas, setDesplegadas] = useState<Set<string>>(new Set())
  const alternar = (id: string) =>
    setDesplegadas((d) => {
      const n = new Set(d)
      if (!n.delete(id)) n.add(id)
      return n
    })
  const [bolsilloEd, setBolsilloEd] = useState<{
    id: string | null
    nombre: string
    pct: string
    ahorro: boolean
  } | null>(null)

  // El sobre es categoria + moneda + mes (ver 0005): la pantalla presupuesta
  // UNA moneda a la vez, con su propio "por asignar". Solo se ofrecen las
  // monedas que tienen cuentas presupuestables: no se puede repartir plata que
  // no entra al presupuesto.
  const base = useMonedaBase()
  const { data: monedaRows } = useQuery<{ currency: string }>(
    `SELECT DISTINCT currency FROM accounts
     WHERE deleted_at IS NULL AND archived = 0 AND COALESCE(off_budget,0) = 0`,
  )
  const monedas = useMemo(
    () =>
      ordenarMonedas(
        monedaRows.map((r) => r.currency),
        base,
      ),
    [monedaRows, base],
  )
  const [monedaElegida, setMonedaElegida] = useState<string | null>(null)
  const moneda = monedaElegida ?? monedaPorDefecto(monedas, base)

  const mesKey = `${anio}-${String(mes + 1).padStart(2, "0")}`
  const periodStart = `${mesKey}-01`
  const finMesISO = new Date(anio, mes + 1, 1).toISOString()

  // Solo lo PERSONAL: las categorias y los sobres de un grupo son del grupo y se
  // presupuestan en su pantalla (0016). Sin este filtro aparecian aca, con el
  // mismo nombre que los personales, y su asignado se restaba de mis fondos.
  const { data: categorias, isLoading: cargaCats } = useQuery<Cat>(
    `SELECT id, name, parent_id, rollover, icon FROM categories WHERE kind='expense' AND group_id IS NULL AND deleted_at IS NULL AND archived = 0 AND ${SIN_AJUSTE}`,
  )
  const catById = useMemo(() => new Map(categorias.map((c) => [c.id, c])), [categorias])
  const { data: budgetRows, isLoading: cargaBudgets } = useQuery<BudgetRow>(
    "SELECT id, category_id, tag_id, bucket_id, percent, period_start, amount FROM budgets WHERE group_id IS NULL AND deleted_at IS NULL AND currency = ?",
    [moneda],
  )
  const { data: gastoRows } = useQuery<GastoRow>(
    `SELECT category_id, COALESCE(amount_owner, amount) AS amount, occurred_at FROM transactions
     WHERE kind='expense' AND status='confirmed' AND deleted_at IS NULL AND currency = ?`,
    [moneda],
  )
  const { data: reglaRows } = useQuery<ReglaAutoRow>(
    "SELECT id, category_id, tag_id, bucket_id, percent, amount, active FROM budget_rules WHERE deleted_at IS NULL AND currency = ?",
    [moneda],
  )
  const reglaPorCat = useMemo(() => new Map(reglaRows.map((r) => [destinoDe(r), r])), [reglaRows])
  // Etiquetas (personales y de mis grupos) y lo gastado con cada una este mes (en
  // cualquier categoria: un gasto puede contar en un tope de categoria y en uno
  // de etiqueta).
  const { data: etiquetas } = useQuery<TagRow>(
    `SELECT t.id, t.name, g.name AS grupo FROM tags t LEFT JOIN groups g ON g.id = t.group_id
     WHERE t.deleted_at IS NULL AND t.archived = 0 ORDER BY t.name`,
  )
  // Categorias de gasto de mis grupos: un tope personal puede medirlas.
  const { data: categoriasGrupo } = useQuery<Cat>(
    `SELECT id, name, parent_id, rollover, icon,
            (SELECT name FROM groups g WHERE g.id = categories.group_id) AS grupo
     FROM categories WHERE kind='expense' AND group_id IS NOT NULL AND deleted_at IS NULL AND archived = 0 AND ${SIN_AJUSTE}`,
  )
  const { data: bolsillos } = useQuery<Bolsillo>(
    "SELECT id, name, percent, sort_order, savings FROM budget_buckets WHERE deleted_at IS NULL",
  )
  const inicioMesISO = new Date(anio, mes, 1).toISOString()
  const yo = usuarioActualId()
  const { data: gastoGrupoRows } = useQuery<{ destino: string; total: number }>(SQL_GASTO_GRUPO, [
    ...[moneda, inicioMesISO, finMesISO, moneda, inicioMesISO, finMesISO],
    ...[moneda, inicioMesISO, finMesISO, yo, moneda, inicioMesISO, finMesISO, yo],
  ])
  // Ingreso de cada mes en esta moneda, en cuentas dentro del presupuesto: la base
  // de la meta de cada bolsillo (y de los topes en %, que se calculan por mes).
  const { data: ingresoRows } = useQuery<{ amount: number; occurred_at: string }>(
    `SELECT COALESCE(t.amount_account, t.amount) AS amount, t.occurred_at
     FROM transactions t JOIN accounts a ON a.id = t.account_id
     WHERE t.kind='income' AND t.status='confirmed' AND t.deleted_at IS NULL
       AND COALESCE(a.off_budget,0)=0 AND a.owner_id IS NOT NULL AND a.deleted_at IS NULL
       AND a.currency = ?`,
    [moneda],
  )
  const ingresoPorMes = useMemo(() => {
    const m = new Map<string, number>()
    for (const r of ingresoRows) {
      const k = ymDeFecha(r.occurred_at)
      m.set(k, (m.get(k) ?? 0) + r.amount)
    }
    return m
  }, [ingresoRows])
  const ingreso = ingresoPorMes.get(mesKey) ?? 0
  // Neto del mes pasado de cuentas dentro del presupuesto a cuentas fuera (mias,
  // misma moneda), menos lo que volvio: lo "ahorrado" de los bolsillos de ahorro.
  const { data: ahorradoRows } = useQuery<{ neto: number }>(
    `SELECT COALESCE(SUM(CASE WHEN COALESCE(f.off_budget,0)=0 THEN t.amount ELSE -t.amount END), 0) AS neto
     FROM transactions t
     JOIN accounts f ON f.id = t.account_id AND f.deleted_at IS NULL
     JOIN accounts d ON d.id = t.transfer_account_id AND d.deleted_at IS NULL
     WHERE t.kind='transfer' AND t.status='confirmed' AND t.deleted_at IS NULL
       AND f.owner_id IS NOT NULL AND d.owner_id IS NOT NULL
       AND f.currency = ? AND d.currency = ?
       AND COALESCE(f.off_budget,0) <> COALESCE(d.off_budget,0)
       AND t.occurred_at >= ? AND t.occurred_at < ?`,
    [moneda, moneda, inicioMesISO, finMesISO],
  )
  const ahorrado = ahorradoRows[0]?.neto ?? 0
  const { data: gastoEtiquetaRows } = useQuery<{ tag_id: string; total: number }>(
    `SELECT tt.tag_id, SUM(COALESCE(t.amount_owner, t.amount)) AS total FROM transactions t
     JOIN transaction_tags tt ON tt.transaction_id = t.id AND tt.deleted_at IS NULL
     WHERE t.kind='expense' AND t.status='confirmed' AND t.deleted_at IS NULL AND t.currency = ?
       AND t.occurred_at >= ? AND t.occurred_at < ?
     GROUP BY tt.tag_id`,
    [moneda, new Date(anio, mes, 1).toISOString(), finMesISO],
  )
  // Fondos presupuestables DE ESTA MONEDA, de MIS cuentas: la conjunta es del
  // grupo (0016) y los pagos reales de deudas salen de mi cuenta (0017), igual
  // que en el saldo de Inicio (lib/saldos). El ancla es la moneda de la cuenta,
  // y el monto que se suma del lado `account_id` es
  // `COALESCE(amount_account, amount)`: con una compra en otra moneda, lo que
  // salio de la cuenta es `amount_account` (ver 0005).
  const { data: fondosRows, isLoading: cargaFondos } = useQuery<{ fondos: number }>(
    `SELECT
       (SELECT COALESCE(SUM(opening_balance),0) FROM accounts
          WHERE COALESCE(off_budget,0)=0 AND owner_id IS NOT NULL AND deleted_at IS NULL AND currency = ?)
       + COALESCE((SELECT SUM(CASE WHEN t.kind='income' THEN COALESCE(t.amount_account, t.amount)
                                   WHEN t.kind='expense' THEN -COALESCE(t.amount_account, t.amount_owner, t.amount) ELSE 0 END)
            FROM transactions t JOIN accounts a ON a.id=t.account_id
            WHERE COALESCE(a.off_budget,0)=0 AND a.owner_id IS NOT NULL AND a.deleted_at IS NULL AND a.currency = ?
              AND t.status='confirmed' AND t.deleted_at IS NULL AND t.occurred_at < ?),0)
       + COALESCE((SELECT SUM(t.amount) FROM transactions t JOIN accounts a ON a.id=t.transfer_account_id
            WHERE COALESCE(a.off_budget,0)=0 AND a.owner_id IS NOT NULL AND a.deleted_at IS NULL AND a.currency = ?
              AND t.kind='transfer' AND t.status='confirmed' AND t.deleted_at IS NULL AND t.occurred_at < ?),0)
       - COALESCE((SELECT SUM(COALESCE(t.amount_account, t.amount)) FROM transactions t JOIN accounts a ON a.id=t.account_id
            WHERE COALESCE(a.off_budget,0)=0 AND a.owner_id IS NOT NULL AND a.deleted_at IS NULL AND a.currency = ?
              AND t.kind='transfer' AND t.status='confirmed' AND t.deleted_at IS NULL AND t.occurred_at < ?),0)
       - COALESCE((SELECT SUM(s.amount) FROM settlements s
            LEFT JOIN settlement_accounts sa ON sa.id = s.id
            JOIN accounts a ON a.id = COALESCE(s.account_id, sa.account_id)
            WHERE COALESCE(a.off_budget,0)=0 AND a.owner_id IS NOT NULL AND a.deleted_at IS NULL AND a.currency = ?
              AND s.deleted_at IS NULL AND s.occurred_at < ?),0)
       AS fondos`,
    [moneda, moneda, finMesISO, moneda, finMesISO, moneda, finMesISO, moneda, finMesISO],
  )
  const fondos = fondosRows[0]?.fondos ?? 0

  // Un sobre = una categoria que se agrego (tiene alguna fila de budgets).
  const sobreIds = useMemo(
    () => new Set(budgetRows.flatMap((b) => (b.category_id ? [b.category_id] : []))),
    [budgetRows],
  )
  const etiquetaIds = useMemo(
    () => new Set(budgetRows.flatMap((b) => (b.tag_id ? [b.tag_id] : []))),
    [budgetRows],
  )

  // Un tope en % se calcula del ingreso en cada render; el resto, su monto.
  const asignado = useMemo(
    () => asignadoDeTopes(budgetRows, bolsillos, ingresoPorMes),
    [budgetRows, bolsillos, ingresoPorMes],
  )
  const percentPorClave = useMemo(() => {
    const m = new Map<string, number>()
    for (const b of budgetRows)
      if (b.percent !== null) m.set(`${destinoDe(b)}|${b.period_start.slice(0, 7)}`, b.percent)
    return m
  }, [budgetRows])
  // A que bolsillo va cada tope: el de su fila mas reciente (las de todos los
  // meses se mueven juntas).
  const bucketPorDestino = useMemo(() => {
    const m = new Map<string, string | null>()
    for (const b of [...budgetRows].sort((a, c) => a.period_start.localeCompare(c.period_start)))
      m.set(destinoDe(b), b.bucket_id)
    return m
  }, [budgetRows])
  const budgetIdPorClave = useMemo(() => {
    const m = new Map<string, string>()
    for (const b of budgetRows) m.set(`${destinoDe(b)}|${b.period_start.slice(0, 7)}`, b.id)
    return m
  }, [budgetRows])
  const gastado = useMemo(() => {
    const m = new Map<string, number>()
    for (const g of gastoRows) {
      if (!g.category_id) continue
      const k = `${g.category_id}|${ymDeFecha(g.occurred_at)}`
      m.set(k, (m.get(k) ?? 0) + g.amount)
    }
    // Un tope sobre categoria de grupo mide lo que salio de MIS cuentas: pisa
    // lo anterior (que incluiria el total de la transaccion). Solo el mes elegido.
    for (const g of gastoGrupoRows) m.set(`${g.destino}|${mesKey}`, g.total)
    return m
  }, [gastoRows, gastoGrupoRows, mesKey])

  const meses = useMemo(() => {
    const set = new Set<string>([mesKey])
    for (const b of budgetRows) set.add(b.period_start.slice(0, 7))
    for (const g of gastoRows) if (g.category_id) set.add(ymDeFecha(g.occurred_at))
    const ord = [...set].filter((m) => m <= mesKey).sort()
    return ord.length ? ord : [mesKey]
  }, [budgetRows, gastoRows, mesKey])

  const sobreCats = useMemo(
    () => categorias.filter((c) => sobreIds.has(c.id)),
    [categorias, sobreIds],
  )
  // Los topes sobre categorias de un grupo reservan como los demas; su arrastre
  // no es mio de configurar (rollover apagado).
  const sobreCatsGrupo = useMemo(
    () =>
      categoriasGrupo
        .filter((c) => sobreIds.has(c.id))
        .map((c) => ({ ...c, name: `${c.name} · ${c.grupo}`, rollover: null })),
    [categoriasGrupo, sobreIds],
  )
  const resultado = useMemo(() => {
    const sobres: EntradaSobre[] = [...sobreCats, ...sobreCatsGrupo].map((c) => ({
      categoryId: c.id,
      rollover: c.rollover === 1,
    }))
    return calcularMes({ sobres, asignado, gastado, fondos, meses })
  }, [sobreCats, sobreCatsGrupo, asignado, gastado, fondos, meses])
  const saldoPorId = useMemo(
    () => new Map(resultado.sobres.map((s) => [s.categoryId, s])),
    [resultado],
  )
  // Los topes de etiqueta miden, no reservan: quedan fuera de calcularMes (y de
  // "Por asignar", asignado y fondos) y no tienen arrastre.
  const etiquetaPorId = useMemo(() => new Map(etiquetas.map((t) => [t.id, t])), [etiquetas])
  const topesMiden = useMemo<TopeMide[]>(() => {
    const gasto = new Map(gastoEtiquetaRows.map((g) => [g.tag_id, g.total]))
    for (const g of gastoGrupoRows) gasto.set(g.destino, g.total)
    return etiquetas
      .filter((t) => etiquetaIds.has(t.id))
      .map((t) => {
        const assigned = asignado.get(`${t.id}|${mesKey}`) ?? 0
        const spent = gasto.get(t.id) ?? 0
        const saldo: SaldoSobre = {
          categoryId: t.id,
          assigned,
          spent,
          carry: 0,
          balance: assigned - spent,
        }
        const nombre = t.grupo ? `${t.name} · ${t.grupo}` : t.name
        return {
          cat: { id: t.id, name: nombre, parent_id: null, icon: null, rollover: null },
          saldo,
          bucket_id: bucketPorDestino.get(t.id) ?? null,
        }
      })
  }, [
    etiquetas,
    etiquetaIds,
    gastoEtiquetaRows,
    gastoGrupoRows,
    asignado,
    mesKey,
    bucketPorDestino,
  ])
  const etiquetasLibres = etiquetas.filter((t) => !etiquetaIds.has(t.id))
  const catsGrupoLibres = categoriasGrupo.filter((c) => !sobreIds.has(c.id))
  const ritmo = ritmoDelMes(anio, mes)

  // Arranca lleno: sin topes este mes, el promedio de los ultimos 3 meses.
  const sinTopesMes = !budgetRows.some((b) => b.period_start.slice(0, 7) === mesKey)
  const sugerencias = useMemo(
    () =>
      sinTopesMes
        ? promedioUltimosMeses(
            gastoRows.map((g) => ({ ...g, mes: ymDeFecha(g.occurred_at) })),
            mesKey,
          ).filter((s) => catById.has(s.category_id))
        : [],
    [sinTopesMes, gastoRows, mesKey, catById],
  )

  const totalAsignado = resultado.sobres.reduce((s, e) => s + e.assigned, 0)
  const totalGastado = resultado.sobres.reduce((s, e) => s + e.spent, 0)
  const totalDisponible = resultado.sobres.reduce((s, e) => s + e.balance, 0)
  const pctGastado = totalAsignado > 0 ? Math.min((totalGastado / totalAsignado) * 100, 100) : 0
  const excedido = totalGastado > totalAsignado
  const colores = useColoresTokens()
  const donut =
    totalAsignado > 0
      ? [
          { name: "Gastado", value: Math.min(totalGastado, totalAsignado) },
          { name: "Resto", value: Math.max(0, totalAsignado - totalGastado) },
        ]
      : [{ name: "vacío", value: 1 }]

  // Columna del tope: ids unicos, asi que el id dice si es de etiqueta.
  const columna = (id: string) => (etiquetaPorId.has(id) ? "tag_id" : "category_id")

  function asignadoSel(catId: string): number {
    return asignado.get(`${catId}|${mesKey}`) ?? 0
  }
  const percentSel = (catId: string) => percentPorClave.get(`${catId}|${mesKey}`) ?? null
  // Meta del mes de un bolsillo (sin bolsillo: 0).
  const metaDeBolsillo = (bucketId: string | null | undefined) => {
    const b = bolsillos.find((x) => x.id === bucketId)
    return b ? metaDelBolsillo(ingreso, b.percent) : 0
  }
  // `percent` null = tope de monto fijo; con valor, `centavos` es solo lo que
  // vale hoy (el calculo vivo lo hace asignadoDeTopes).
  async function asignar(
    catId: string,
    centavos: number,
    bucketId?: string,
    percent: number | null = null,
  ) {
    const clave = `${catId}|${mesKey}`
    const existente = budgetIdPorClave.get(clave)
    if (existente) {
      await db.execute("UPDATE budgets SET amount = ?, percent = ? WHERE id = ?", [
        centavos,
        percent,
        existente,
      ])
    } else {
      await db.execute(
        `INSERT INTO budgets (id, ${columna(catId)}, bucket_id, percent, period_start, amount, currency) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          uuidv4(),
          catId,
          bucketId || (bucketPorDestino.get(catId) ?? null),
          percent,
          periodStart,
          centavos,
          moneda,
        ],
      )
    }
    // Si el sobre tiene asignacion automatica, la regla sigue al monto asignado.
    const regla = reglaPorCat.get(catId)
    if (regla?.active) {
      await db.execute(
        "UPDATE budget_rules SET amount = ?, percent = ?, bucket_id = ? WHERE id = ?",
        [centavos, percent, bucketId || regla.bucket_id, regla.id],
      )
    }
  }
  const asignarPct = (catId: string, basis: number) =>
    asignar(
      catId,
      Math.round((basis * metaDeBolsillo(bucketPorDestino.get(catId))) / 10000),
      undefined,
      basis,
    )
  // Cambia entre monto y % conservando lo que vale hoy.
  const cambiarModo = (catId: string, aPct: boolean) =>
    asignar(
      catId,
      asignadoSel(catId),
      undefined,
      aPct
        ? (basisDeMonto(asignadoSel(catId), metaDeBolsillo(bucketPorDestino.get(catId))) ?? 0)
        : null,
    )
  async function quitarSobre(catId: string) {
    // Solo el sobre de ESTA moneda: el mismo sobre en otra moneda es otro sobre.
    const col = columna(catId)
    await db.execute(`DELETE FROM budgets WHERE ${col} = ? AND currency = ?`, [catId, moneda])
    await db.execute(`DELETE FROM budget_rules WHERE ${col} = ? AND currency = ?`, [catId, moneda])
  }
  // Mueve un tope (todos sus meses y su regla automatica) a un bolsillo, o a
  // ninguno con "".
  async function mover(destinoId: string, bucketId: string) {
    const col = columna(destinoId)
    const valor = bucketId || null
    await db.writeTransaction(async (tx) => {
      // Sin bolsillo no hay de que ser %: vuelve a monto fijo.
      await tx.execute(
        `UPDATE budgets SET bucket_id = ?, percent = CASE WHEN ? IS NULL THEN NULL ELSE percent END
         WHERE ${col} = ? AND currency = ? AND group_id IS NULL`,
        [valor, valor, destinoId, moneda],
      )
      await tx.execute(
        `UPDATE budget_rules SET bucket_id = ?, percent = CASE WHEN ? IS NULL THEN NULL ELSE percent END
         WHERE ${col} = ? AND currency = ?`,
        [valor, valor, destinoId, moneda],
      )
    })
  }
  async function guardarBolsillo(
    id: string | null,
    nombre: string,
    basis: number,
    ahorro: boolean,
  ) {
    if (id) {
      await db.execute(
        "UPDATE budget_buckets SET name = ?, percent = ?, savings = ? WHERE id = ?",
        [nombre, basis, ahorro ? 1 : 0, id],
      )
    } else {
      await db.execute(
        "INSERT INTO budget_buckets (id, name, percent, sort_order, savings) VALUES (?, ?, ?, ?, ?)",
        [uuidv4(), nombre, basis, bolsillos.length, ahorro ? 1 : 0],
      )
    }
    setBolsilloEd(null)
  }
  // Sus topes quedan en "Sin bolsillo".
  async function borrarBolsillo(id: string) {
    await db.writeTransaction(async (tx) => {
      await tx.execute("UPDATE budgets SET bucket_id = NULL, percent = NULL WHERE bucket_id = ?", [
        id,
      ])
      await tx.execute(
        "UPDATE budget_rules SET bucket_id = NULL, percent = NULL WHERE bucket_id = ?",
        [id],
      )
      await tx.execute("DELETE FROM budget_buckets WHERE id = ?", [id])
    })
    setBolsilloEd(null)
  }
  async function toggleAhorro(catId: string, rollover: boolean) {
    await db.execute("UPDATE categories SET rollover = ? WHERE id = ?", [rollover ? 1 : 0, catId])
  }
  // Asignacion automatica cada mes = una budget_rule con el monto del sobre.
  async function toggleAuto(catId: string, on: boolean) {
    const regla = reglaPorCat.get(catId)
    if (on) {
      const monto = asignadoSel(catId)
      if (regla) {
        await db.execute(
          "UPDATE budget_rules SET amount = ?, percent = ?, active = 1 WHERE id = ?",
          [monto, percentSel(catId), regla.id],
        )
      } else {
        await db.execute(
          `INSERT INTO budget_rules (id, ${columna(catId)}, bucket_id, percent, amount, currency, active) VALUES (?, ?, ?, ?, ?, ?, 1)`,
          [uuidv4(), catId, bucketPorDestino.get(catId) ?? null, percentSel(catId), monto, moneda],
        )
      }
    } else if (regla) {
      await db.execute("DELETE FROM budget_rules WHERE id = ?", [regla.id])
    }
  }

  // "Usar como topes": un tope de este mes por categoria sugerida, y la regla
  // automatica para que se repita todos los meses.
  async function usarSugerencias() {
    await db.writeTransaction(async (tx) => {
      for (const s of sugerencias) {
        await tx.execute(
          "INSERT INTO budgets (id, category_id, period_start, amount, currency) VALUES (?, ?, ?, ?, ?)",
          [uuidv4(), s.category_id, periodStart, s.amount, moneda],
        )
        const regla = reglaPorCat.get(s.category_id)
        if (regla) {
          await tx.execute("UPDATE budget_rules SET amount = ?, active = 1 WHERE id = ?", [
            s.amount,
            regla.id,
          ])
        } else {
          await tx.execute(
            "INSERT INTO budget_rules (id, category_id, amount, currency, active) VALUES (?, ?, ?, ?, 1)",
            [uuidv4(), s.category_id, s.amount, moneda],
          )
        }
      }
    })
  }

  function abrirAlta(bucketId: string) {
    setBolsilloAlta(bucketId)
    setAgregando(true)
  }
  function cambiarMes(delta: number) {
    const d = new Date(anio, mes + delta, 1)
    setAnio(d.getFullYear())
    setMes(d.getMonth())
  }
  const etiquetaMes = mesAnio(anio, mes)
  // Los gastos que cuenta un sobre o un bolsillo, en Movimientos ya filtrado
  // (como tocar una cuenta en Inicio). Un bolsillo junta sus categorias; las
  // etiquetas no, porque Movimientos combina filtros distintos con "y".
  const mesParam = `${anio}-${String(mes + 1).padStart(2, "0")}`
  const hrefMovs = (filtro: "categoria" | "etiqueta", ids: string[]) =>
    `/movimientos?mes=${mesParam}&${filtro}=${ids.join(",")}`

  // Una seccion por bolsillo y "Sin bolsillo": sus topes de categoria (personal o
  // de un grupo, que reservan) y los de etiqueta (que solo miden).
  const secciones = useMemo(() => {
    const deSobres = agruparPorBolsillo(
      bolsillos,
      [...sobreCats, ...sobreCatsGrupo].map((c) => ({
        ...c,
        bucket_id: bucketPorDestino.get(c.id) ?? null,
      })),
    )
    const deMiden = agruparPorBolsillo(bolsillos, topesMiden)
    return deSobres.map((s, i) => ({
      bolsillo: s.bolsillo,
      sobres: s.items,
      miden: deMiden[i].items,
    }))
  }, [bolsillos, sobreCats, sobreCatsGrupo, topesMiden, bucketPorDestino])
  const opcionesBolsillo = bolsillos.map((b) => ({ id: b.id, nombre: b.name }))
  const nombreDe = (c: Cat) => {
    const madre = c.parent_id ? catById.get(c.parent_id) : undefined
    return madre ? `${madre.name} › ${c.name}` : c.name
  }
  const sobresTotal = sobreCats.length + sobreCatsGrupo.length + topesMiden.length
  const saldoTodos = new Map([
    ...saldoPorId,
    ...topesMiden.map((m) => [m.cat.id, m.saldo] as const),
  ])
  const sobreEd =
    (editando &&
      [...sobreCats, ...sobreCatsGrupo, ...topesMiden.map((m) => m.cat)].find(
        (c) => c.id === editando,
      )) ||
    null

  const noSobres = ordenarJerarquico(
    categorias,
    new Set(categorias.filter((c) => !sobreIds.has(c.id)).map((c) => c.id)),
  )

  const sinCandidatas =
    noSobres.length === 0 && etiquetasLibres.length === 0 && catsGrupoLibres.length === 0
  const cargando = cargaCats || cargaBudgets || cargaFondos
  // El umbral solo decide si el esqueleto se VE; el corte es `cargando`.
  const mostrarEsqueleto = useDemora(cargando)

  if (cargando) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 p-4">
        <CabeceraPestana titulo="Presupuesto" />
        <Cargando visible={mostrarEsqueleto} className="space-y-4" etiqueta="Cargando presupuesto">
          <Esqueleto className="h-40 w-full rounded-xl" />
          <Esqueleto className="mx-auto h-6 w-40" />
          <Esqueleto className="h-11 w-full rounded-xl" />
          <Esqueleto className="h-28 w-full rounded-xl" />
          <Esqueleto className="h-28 w-full rounded-xl" />
        </Cargando>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4 p-4">
      {/* Cada moneda tiene su propio presupuesto y su propio "por asignar"
          (ver 0005). Con una sola no hay nada que elegir. */}
      <CabeceraPestana titulo="Presupuesto">
        <SelectorMoneda suelto monedas={monedas} valor={moneda} onCambio={setMonedaElegida} />
      </CabeceraPestana>
      <div className="rounded-xl bg-card p-4 shadow-tarjeta">
        <div className="flex items-center gap-4">
          {/* Tamano fijo: los radios son fijos y el ciclo de medicion del
              ResponsiveContainer dejaba el anillo vacio al entrar (ver 0008). */}
          <div className="relative h-28 w-28 shrink-0">
            <PieChart width={112} height={112}>
              <Pie
                isAnimationActive={false}
                data={donut}
                dataKey="value"
                innerRadius={40}
                outerRadius={54}
                startAngle={90}
                endAngle={-270}
                paddingAngle={totalAsignado > 0 ? 2 : 0}
                cornerRadius={4}
                stroke="none"
              >
                <Cell fill={excedido ? colores.expense : colores.primary} />
                <Cell fill={colores.muted} />
              </Pie>
            </PieChart>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="tabular text-lg font-semibold">{Math.round(pctGastado)}%</span>
              <span className="text-xs text-muted-foreground">gastado</span>
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-muted-foreground">Por asignar</p>
            <Monto
              centavos={resultado.porAsignar}
              moneda={moneda}
              className={cn(
                "block text-2xl font-semibold",
                resultado.porAsignar < 0 && "text-expense",
              )}
            />
            <dl className="mt-2 space-y-1 text-xs">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Asignado</dt>
                <dd>
                  <Monto centavos={totalAsignado} moneda={moneda} variante="lista" />
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Gastado</dt>
                <dd>
                  <Monto centavos={totalGastado} moneda={moneda} variante="lista" />
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Disponible</dt>
                <dd>
                  <Monto
                    centavos={totalDisponible}
                    moneda={moneda}
                    variante="lista"
                    className={cn(totalDisponible < 0 && "text-expense")}
                  />
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => cambiarMes(-1)}
          aria-label="Mes anterior"
        >
          <ChevronLeft className="h-5 w-5" />
        </Button>
        <span className="min-w-40 text-center text-sm font-medium">{etiquetaMes}</span>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => cambiarMes(1)}
          aria-label="Mes siguiente"
        >
          <ChevronRight className="h-5 w-5" />
        </Button>
      </div>

      {sobresTotal < 3 && (
        <p className="text-center text-xs text-muted-foreground">
          Tocá un bolsillo para abrirlo y un sobre para editarlo.
        </p>
      )}

      <Button
        variant="secondary"
        className="w-full"
        onClick={() => abrirAlta("")}
        disabled={sinCandidatas}
        aria-describedby={sinCandidatas ? "sin-candidatas" : undefined}
      >
        <Plus className="h-4 w-4" /> Agregar sobre
      </Button>
      {/* Un boton apagado sin motivo es un callejon: se dice por que y adonde ir. */}
      {sinCandidatas && (
        <p id="sin-candidatas" className="text-center text-xs text-muted-foreground">
          {categorias.length === 0
            ? "No tenés categorías de gasto. "
            : "Todas tus categorías de gasto ya tienen sobre. "}
          <Link to="/categorias" className="font-medium text-enlace underline underline-offset-2">
            Creá {categorias.length === 0 ? "una" : "otra"} en Categorías
          </Link>
          .
        </p>
      )}
      <Hoja abierta={agregando} onOpenChange={setAgregando} titulo="Agregar sobre">
        <FormAgregar
          moneda={moneda}
          candidatas={[...noSobres, ...catsGrupoLibres]}
          etiquetas={etiquetasLibres}
          bolsillos={opcionesBolsillo}
          bolsilloInicial={bolsilloAlta}
          onCerrar={() => setAgregando(false)}
          onAgregar={async (id, ahorro, centavos, bucketId, percent) => {
            // El arrastre es de la categoria: las de un grupo no se configuran aca.
            if (ahorro && !catsGrupoLibres.some((c) => c.id === id)) await toggleAhorro(id, true)
            const monto =
              percent === null ? centavos : Math.round((percent * metaDeBolsillo(bucketId)) / 10000)
            await asignar(id, monto, bucketId, percent)
            setAgregando(false)
          }}
        />
      </Hoja>

      {sugerencias.length > 0 && (
        <div className="space-y-3 rounded-xl bg-card p-4 shadow-tarjeta">
          <div>
            <h2 className="font-medium">Empezá con lo que gastás</h2>
            <p className="text-xs text-muted-foreground">
              Promedio mensual de los últimos 3 meses, por categoría.
            </p>
          </div>
          <ul className="divide-y divide-border text-sm">
            {sugerencias.map((s) => (
              <li key={s.category_id} className="flex items-center justify-between gap-3 py-2">
                <span className="truncate">{catById.get(s.category_id)?.name}</span>
                <Monto centavos={s.amount} moneda={moneda} variante="lista" />
              </li>
            ))}
          </ul>
          <Button
            className="w-full"
            onClick={() =>
              usarSugerencias().catch(() =>
                anunciar("No se pudieron crear los sobres.", { importante: true }),
              )
            }
          >
            Usar como sobres
          </Button>
        </div>
      )}

      {bolsillos.length === 0 ? (
        <div className="space-y-2 rounded-xl bg-card p-4 shadow-tarjeta">
          <h2 className="font-medium">Bolsillos</h2>
          <p className="text-xs text-muted-foreground">
            Un bolsillo agrupa sobres bajo una meta en % de tu ingreso (ej. 50% necesidades).
          </p>
          <Button
            variant="secondary"
            className="w-full"
            onClick={() => setBolsilloEd({ id: null, nombre: "", pct: "", ahorro: false })}
          >
            <Plus className="h-4 w-4" /> Nuevo bolsillo
          </Button>
        </div>
      ) : (
        <Button
          variant="ghost"
          className="w-full"
          onClick={() => setBolsilloEd({ id: null, nombre: "", pct: "", ahorro: false })}
        >
          <Plus className="h-4 w-4" /> Nuevo bolsillo
        </Button>
      )}
      <Hoja
        abierta={bolsilloEd !== null}
        onOpenChange={(o) => !o && setBolsilloEd(null)}
        titulo={bolsilloEd?.id ? "Editar bolsillo" : "Nuevo bolsillo"}
      >
        {bolsilloEd && (
          <FormBolsillo
            inicial={bolsilloEd}
            onCerrar={() => setBolsilloEd(null)}
            onGuardar={guardarBolsillo}
            onBorrar={borrarBolsillo}
          />
        )}
      </Hoja>

      {sobresTotal === 0 ? (
        <p className="p-8 text-center text-sm text-muted-foreground">
          Un sobre es la plata que reservás para una categoría este mes. Agregá uno para empezar.
        </p>
      ) : (
        <div className="space-y-3">
          {secciones.map(({ bolsillo, sobres, miden }) => {
            if (!bolsillo && sobres.length === 0 && miden.length === 0) return null
            const filas = [...sobres, ...miden.map((m) => m.cat)]
              .map((c) => ({ c, nombre: nombreDe(c) }))
              .sort((a, b) => a.nombre.localeCompare(b.nombre))
            const lista = (
              <ListaInset>
                {filas.map(({ c, nombre }) => (
                  <FilaSobre
                    key={c.id}
                    cat={c}
                    icono={iconoDe(c.icon)}
                    nombre={nombre}
                    saldo={saldoTodos.get(c.id)}
                    asignadoSel={asignadoSel(c.id)}
                    percent={percentSel(c.id)}
                    autoOn={reglaPorCat.get(c.id)?.active === 1}
                    ritmo={ritmo}
                    moneda={moneda}
                    onAbrir={() => setEditando(c.id)}
                  />
                ))}
              </ListaInset>
            )
            // Sin bolsillos no hay nada que plegar: los sobres van a la vista.
            if (!bolsillo && bolsillos.length === 0) return <section key="sin">{lista}</section>
            const { asignado: asig, gastado: gast } = totalesBolsillo(
              sobres.flatMap((c) => saldoPorId.get(c.id) ?? []),
              bolsillo?.savings === 1,
              ahorrado,
            )
            // Lo que queda de la meta sin repartir entre sus sobres de categoria.
            const metaB = bolsillo ? metaDelBolsillo(ingreso, bolsillo.percent) : 0
            const libre = metaB - asig
            const clave = bolsillo?.id ?? "sin"
            const abierta = desplegadas.has(clave)
            return (
              <section key={clave} className="space-y-2">
                <button
                  type="button"
                  className="flex min-h-11 w-full items-start gap-2 rounded-xl bg-card p-3 text-left shadow-tarjeta"
                  onClick={() => alternar(clave)}
                  aria-expanded={abierta}
                  aria-controls={`sec-${clave}`}
                >
                  <ChevronRight
                    aria-hidden
                    className={cn(
                      "mt-0.5 h-4 w-4 shrink-0 text-muted-foreground motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-salida",
                      abierta && "rotate-90",
                    )}
                  />
                  <span className="block min-w-0 flex-1 space-y-1.5">
                    {bolsillo ? (
                      <>
                        <span className="block truncate font-semibold">
                          {bolsillo.name} · {textoDeBasis(bolsillo.percent)}%
                        </span>
                        <BarraTope gastado={gast} tope={metaB} ritmo={ritmo} />
                        <span className="block text-xs text-muted-foreground">
                          {bolsillo.savings === 1 ? "ahorrado" : "gastado"}{" "}
                          {formatearMonto(gast, { moneda })} de {formatearMonto(metaB, { moneda })}
                          {" · "}
                          <span className={cn(libre < 0 && "text-expense")}>
                            {libre < 0 ? "sobreasignado" : "libre"}{" "}
                            {formatearMonto(Math.abs(libre), { moneda })}
                          </span>
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="block font-semibold">Sin bolsillo</span>
                        <span className="block text-xs text-muted-foreground">
                          {filas.length} {filas.length === 1 ? "sobre" : "sobres"}
                        </span>
                      </>
                    )}
                  </span>
                </button>
                <Desplegable abierto={abierta} id={`sec-${clave}`}>
                  <div className="space-y-2 p-1">
                    {filas.length > 0 && lista}
                    <div className="flex flex-wrap justify-end gap-1">
                      {sobres.length > 0 && (
                        <Link
                          to={hrefMovs(
                            "categoria",
                            sobres.map((c) => c.id),
                          )}
                          className={ENLACE_SECCION}
                        >
                          Ver movimientos
                        </Link>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={sinCandidatas}
                        onClick={() => abrirAlta(bolsillo?.id ?? "")}
                      >
                        Agregar sobre
                      </Button>
                      {bolsillo && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setBolsilloEd({
                              id: bolsillo.id,
                              nombre: bolsillo.name,
                              pct: textoDeBasis(bolsillo.percent),
                              ahorro: bolsillo.savings === 1,
                            })
                          }
                        >
                          Editar bolsillo
                        </Button>
                      )}
                    </div>
                  </div>
                </Desplegable>
              </section>
            )
          })}
        </div>
      )}
      <Hoja
        abierta={sobreEd !== null}
        onOpenChange={(o) => !o && setEditando(null)}
        titulo={sobreEd ? `Editar sobre ${nombreDe(sobreEd)}` : undefined}
      >
        {sobreEd && (
          <EditarSobre
            key={sobreEd.id}
            cat={sobreEd}
            descripcion={
              etiquetaPorId.has(sobreEd.id)
                ? `Cuenta los gastos de la etiqueta ${sobreEd.name}. Solo mide: no reserva plata.`
                : sobreEd.grupo
                  ? `Cuenta lo que pagaste vos en ${sobreEd.name}.`
                  : `Cuenta los gastos de ${nombreDe(sobreEd)}.`
            }
            soloMide={etiquetaPorId.has(sobreEd.id) || !!sobreEd.grupo}
            hrefMovs={hrefMovs(etiquetaPorId.has(sobreEd.id) ? "etiqueta" : "categoria", [
              sobreEd.id,
            ])}
            asignadoSel={asignadoSel(sobreEd.id)}
            autoOn={reglaPorCat.get(sobreEd.id)?.active === 1}
            moneda={moneda}
            bolsillos={opcionesBolsillo}
            bucketId={bucketPorDestino.get(sobreEd.id) ?? ""}
            percent={percentSel(sobreEd.id)}
            onAsignar={asignar}
            onAsignarPct={asignarPct}
            onModo={cambiarModo}
            onQuitar={async (id) => {
              await quitarSobre(id)
              setEditando(null)
            }}
            onAhorro={toggleAhorro}
            onToggleAuto={toggleAuto}
            onMover={mover}
          />
        )}
      </Hoja>
    </div>
  )
}

// El input de asignado muestra el monto formateado (miles) cuando no se edita,
// y crudo al enfocar; aCentavos hace el round-trip ("10.000,00" -> centavos).
const fmtAsignado = (cent: number, moneda: string) =>
  cent > 0 ? formatearCentavos(cent, moneda) : "0"
const editableAsignado = (cent: number, moneda: string) =>
  cent > 0 ? aTextoEditable(cent, moneda) : ""

// Fila compacta de un sobre: una linea, toda tocable; los controles estan en su hoja.
function FilaSobre({
  cat,
  icono: Icono,
  nombre,
  saldo,
  asignadoSel,
  percent,
  autoOn,
  ritmo,
  moneda,
  onAbrir,
}: {
  cat: Cat
  icono: LucideIcon
  nombre: string
  saldo: SaldoSobre | undefined
  asignadoSel: number
  // Puntos basicos de la meta del bolsillo, o null si es de monto fijo.
  percent: number | null
  autoOn: boolean
  // Lo que va del mes (0-100), o null si no es el mes en curso.
  ritmo: number | null
  moneda: string
  onAbrir: () => void
}) {
  const gastado = saldo?.spent ?? 0
  return (
    <FilaInset onClick={onAbrir} className="min-h-11 gap-2 px-3">
      <Icono className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      {/* Nombre y montos arriba, la barra abajo a todo el ancho: con la barra en
          la misma linea el nombre se cortaba y los montos se partian. */}
      <span className="flex min-w-0 flex-1 flex-col gap-1.5 py-2">
        <span className="flex items-center gap-2">
          <span className="flex min-w-0 flex-1 items-center gap-1 text-sm font-medium">
            <span className="truncate">{nombre}</span>
            {cat.rollover === 1 && (
              <PiggyBank
                className="h-3.5 w-3.5 shrink-0 text-income"
                role="img"
                aria-label="Sobre de ahorro"
              />
            )}
            {autoOn && (
              <Repeat
                className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                role="img"
                aria-label="Se repite cada mes"
              />
            )}
          </span>
          <span className="tabular shrink-0 whitespace-nowrap text-xs text-muted-foreground">
            {formatearMonto(gastado, { moneda })} / {formatearMonto(asignadoSel, { moneda })}
            {percent !== null && ` · ${textoDeBasis(percent)}%`}
          </span>
        </span>
        <BarraTope gastado={gastado} tope={asignadoSel} ritmo={ritmo} />
      </span>
    </FilaInset>
  )
}

// Todos los controles de un sobre, en la hoja que abre su fila.
function EditarSobre({
  cat,
  descripcion,
  hrefMovs,
  soloMide,
  asignadoSel,
  autoOn,
  moneda,
  bolsillos,
  bucketId,
  percent,
  onAsignar,
  onAsignarPct,
  onModo,
  onQuitar,
  onAhorro,
  onToggleAuto,
  onMover,
}: {
  cat: Cat
  descripcion: string
  hrefMovs: string
  // Etiqueta o categoria de grupo: sin ahorro ni arrastre.
  soloMide: boolean
  asignadoSel: number
  autoOn: boolean
  moneda: string
  bolsillos: { id: string; nombre: string }[]
  // "" = sin bolsillo.
  bucketId: string
  percent: number | null
  onAsignar: (catId: string, centavos: number) => Promise<void>
  onAsignarPct: (catId: string, basis: number) => Promise<void>
  onModo: (catId: string, aPct: boolean) => Promise<void>
  onQuitar: (catId: string) => Promise<void>
  onAhorro: (catId: string, rollover: boolean) => void
  onToggleAuto: (catId: string, on: boolean) => void
  onMover: (catId: string, bucketId: string) => Promise<void>
}) {
  const [texto, setTexto] = useState(fmtAsignado(asignadoSel, moneda))
  const [textoPct, setTextoPct] = useState<string | null>(null)
  const [confirmarQuitar, setConfirmarQuitar] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const falla = (m: string) => () => anunciar(m, { importante: true })
  function guardarAsignado(t: string) {
    const c = Math.max(0, aCentavos(t, moneda) ?? 0)
    onAsignar(cat.id, c).then(
      () => c !== asignadoSel && anunciar("Monto guardado."),
      falla("No se pudo guardar el monto asignado."),
    )
    setTexto(fmtAsignado(c, moneda))
  }
  // Resincroniza si la asignacion cambia por fuera (recurrente, cambio de modo).
  useEffect(() => {
    if (document.activeElement !== inputRef.current) setTexto(fmtAsignado(asignadoSel, moneda))
  }, [asignadoSel, moneda])
  function guardarPct() {
    const basis = basisDeTexto(textoPct ?? "")
    setTextoPct(null)
    if (basis !== null && basis !== percent)
      onAsignarPct(cat.id, basis).then(
        () => anunciar("Porcentaje guardado."),
        falla("No se pudo guardar el porcentaje."),
      )
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {descripcion}{" "}
        <Link to={hrefMovs} className="font-medium text-enlace underline underline-offset-2">
          Ver sus movimientos
        </Link>
      </p>
      <Campo etiqueta="Asignado">
        <div className="space-y-2">
          {bucketId && (
            <Segmentado
              etiqueta="Asignar en"
              opciones={[
                { valor: "monto", etiqueta: "Monto" },
                { valor: "pct", etiqueta: "% del bolsillo" },
              ]}
              valor={percent === null ? "monto" : "pct"}
              onCambio={(v) =>
                onModo(cat.id, v === "pct").catch(falla("No se pudo cambiar el modo del sobre."))
              }
            />
          )}
          {percent === null ? (
            <CampoMonto
              ref={inputRef}
              moneda={moneda}
              titulo={`Asignado a ${cat.name}`}
              value={texto}
              onChange={setTexto}
              onFocus={() => setTexto(editableAsignado(asignadoSel, moneda))}
              onBlur={() => guardarAsignado(texto)}
              onListo={guardarAsignado}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              className="tabular text-right"
              aria-label="Asignado"
            />
          ) : (
            <div className="relative">
              <Input
                inputMode="decimal"
                value={textoPct ?? textoDeBasis(percent)}
                onChange={(e) => setTextoPct(e.target.value)}
                onBlur={guardarPct}
                onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                className="tabular pr-8 text-right"
                aria-label={`Porcentaje del bolsillo para ${cat.name}`}
              />
              <span
                aria-hidden
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              >
                %
              </span>
            </div>
          )}
          {percent !== null && (
            <p className="text-xs text-muted-foreground">
              Hoy vale {formatearMonto(asignadoSel, { moneda })}
            </p>
          )}
        </div>
      </Campo>
      {bolsillos.length > 0 && (
        <Campo etiqueta="Bolsillo">
          <SelectorEntidad
            opciones={bolsillos}
            valor={bucketId}
            onCambio={(id) => onMover(cat.id, id).catch(falla("No se pudo mover el sobre."))}
            titulo="Bolsillo"
            placeholder="Sin bolsillo"
            vacio="Sin bolsillo"
          />
        </Campo>
      )}
      <div className="flex min-h-11 items-center justify-between gap-3 text-sm">
        <span>Repetir cada mes</span>
        <Interruptor
          encendido={autoOn}
          onCambio={(v) => onToggleAuto(cat.id, v)}
          etiqueta="Repetir cada mes"
        />
      </div>
      {!soloMide && (
        <div className="flex min-h-11 items-center justify-between gap-3 text-sm">
          <span>Ahorro: lo que no gastás pasa al mes siguiente</span>
          <Interruptor
            encendido={cat.rollover === 1}
            onCambio={(v) => onAhorro(cat.id, v)}
            etiqueta="Ahorro: lo que no gastás pasa al mes siguiente"
          />
        </div>
      )}
      <Button
        variant="ghost"
        className="w-full text-expense"
        onClick={() => setConfirmarQuitar(true)}
      >
        <Trash2 className="h-4 w-4" /> Quitar sobre
      </Button>
      <Confirmar
        destructivo
        abierta={confirmarQuitar}
        onOpenChange={setConfirmarQuitar}
        titulo="Quitar sobre"
        // Dice todo lo que se borra: todos los meses de esta moneda y la regla.
        detalle={`«${cat.name}» deja de ser un sobre. Se borran las asignaciones de todos los meses en ${moneda}${autoOn ? " y la repetición mensual" : ""}. Los movimientos no se tocan.`}
        etiqueta="Quitar"
        onConfirmar={() => onQuitar(cat.id)}
      />
    </div>
  )
}

function FormAgregar({
  moneda,
  candidatas,
  etiquetas,
  bolsillos,
  bolsilloInicial,
  onCerrar,
  onAgregar,
}: {
  // La moneda del presupuesto que se esta viendo: el monto se lee en ella.
  moneda: string
  candidatas: Cat[]
  etiquetas: TagRow[]
  bolsillos: { id: string; nombre: string }[]
  bolsilloInicial: string
  onCerrar: () => void
  // `id` es de una categoria o de una etiqueta; `bucketId` "" = sin bolsillo.
  onAgregar: (
    id: string,
    ahorro: boolean,
    centavos: number,
    bucketId: string,
    percent: number | null,
  ) => void
}) {
  const [destino, setDestino] = useState<DestinoTope>({ tipo: "categoria", id: "" })
  const [ahorro, setAhorro] = useState(false)
  const [monto, setMonto] = useState("")
  const [bucketId, setBucketId] = useState(bolsilloInicial)
  const [enPct, setEnPct] = useState(false)
  const [pct, setPct] = useState("")
  const [error, setError] = useState("")
  // El % es de la meta del bolsillo: sin bolsillo, solo monto.
  const porcentaje = enPct && bucketId !== ""

  return (
    <div className="space-y-3">
      <SelectorDestinoTope
        categorias={candidatas.map((c) => ({
          id: c.id,
          name: c.name,
          parent_id: c.parent_id ?? null,
          icon: c.icon ?? null,
          grupo: c.grupo ?? null,
        }))}
        etiquetas={etiquetas}
        valor={destino}
        onCambio={setDestino}
      />
      <Campo etiqueta="Asignación de este mes (opcional)">
        {porcentaje ? (
          <Input
            inputMode="decimal"
            value={pct}
            onChange={(e) => setPct(e.target.value)}
            placeholder="% del bolsillo, ej. 12,5"
            aria-label="Porcentaje del bolsillo"
          />
        ) : (
          <CampoMonto moneda={moneda} value={monto} onChange={setMonto} placeholder="0" />
        )}
      </Campo>
      {bolsillos.length > 0 && (
        <Campo etiqueta="Bolsillo (opcional)">
          <SelectorEntidad
            opciones={bolsillos}
            valor={bucketId}
            onCambio={setBucketId}
            titulo="Bolsillo"
            placeholder="Sin bolsillo"
            vacio="Sin bolsillo"
          />
        </Campo>
      )}
      {bucketId !== "" && (
        <Segmentado
          etiqueta="Asignar en"
          opciones={[
            { valor: "monto", etiqueta: "Monto" },
            { valor: "pct", etiqueta: "%" },
          ]}
          valor={enPct ? "pct" : "monto"}
          onCambio={(v) => setEnPct(v === "pct")}
        />
      )}
      {destino.tipo === "categoria" && !candidatas.some((c) => c.id === destino.id && c.grupo) && (
        <div className="flex min-h-11 items-center justify-between gap-3 text-sm">
          <span>Sobre de ahorro (el saldo acumula mes a mes)</span>
          <Interruptor
            encendido={ahorro}
            onCambio={setAhorro}
            etiqueta="Sobre de ahorro (el saldo acumula mes a mes)"
          />
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Button
          className="flex-1"
          onClick={() => {
            if (!destino.id)
              return setError(
                destino.tipo === "categoria" ? "Elegí una categoría" : "Elegí una etiqueta",
              )
            const basis = pct.trim() === "" ? 0 : basisDeTexto(pct)
            if (porcentaje && basis === null) return setError("El porcentaje va de 0 a 100")
            onAgregar(
              destino.id,
              ahorro && destino.tipo === "categoria",
              Math.max(0, aCentavos(monto, moneda) ?? 0),
              bucketId,
              porcentaje ? basis : null,
            )
          }}
        >
          Agregar
        </Button>
        <Button variant="secondary" onClick={onCerrar}>
          Cancelar
        </Button>
      </div>
    </div>
  )
}

function FormBolsillo({
  inicial,
  onCerrar,
  onGuardar,
  onBorrar,
}: {
  inicial: { id: string | null; nombre: string; pct: string; ahorro: boolean }
  onCerrar: () => void
  onGuardar: (id: string | null, nombre: string, basis: number, ahorro: boolean) => Promise<void>
  onBorrar: (id: string) => Promise<void>
}) {
  const [nombre, setNombre] = useState(inicial.nombre)
  const [pct, setPct] = useState(inicial.pct)
  const [ahorro, setAhorro] = useState(inicial.ahorro)
  const [error, setError] = useState("")
  const [confirmar, setConfirmar] = useState(false)

  function guardar() {
    const basis = basisDeTexto(pct)
    if (!nombre.trim()) return setError("Poné un nombre")
    if (basis === null) return setError("El porcentaje va de 0 a 100")
    onGuardar(inicial.id, nombre.trim(), basis, ahorro).catch(() =>
      anunciar("No se pudo guardar el bolsillo.", { importante: true }),
    )
  }

  return (
    <div className="space-y-3">
      <Campo etiqueta="Nombre">
        <Input
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="Necesidades"
        />
      </Campo>
      <Campo etiqueta="Porcentaje de tu ingreso">
        <Input
          inputMode="decimal"
          value={pct}
          onChange={(e) => setPct(e.target.value)}
          placeholder="50"
        />
      </Campo>
      <div className="flex min-h-11 items-center justify-between gap-3 text-sm">
        <span>Cuenta lo que pasás a inversiones</span>
        <Interruptor
          encendido={ahorro}
          onCambio={setAhorro}
          etiqueta="Cuenta lo que pasás a inversiones"
        />
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Button className="flex-1" onClick={guardar}>
          Guardar
        </Button>
        <Button variant="secondary" onClick={onCerrar}>
          Cancelar
        </Button>
      </div>
      {inicial.id && (
        <Button variant="ghost" className="w-full text-expense" onClick={() => setConfirmar(true)}>
          <Trash2 className="h-4 w-4" /> Eliminar bolsillo
        </Button>
      )}
      <Confirmar
        destructivo
        abierta={confirmar}
        onOpenChange={setConfirmar}
        titulo="Eliminar bolsillo"
        detalle={`«${inicial.nombre}» se elimina. Sus sobres no se borran: pasan a «Sin bolsillo».`}
        etiqueta="Eliminar"
        onConfirmar={() => onBorrar(inicial.id!)}
      />
    </div>
  )
}
