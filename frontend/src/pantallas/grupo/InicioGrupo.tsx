import { useQuery } from "@powersync/react"
import { ChevronRight, Settings } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"

import { CobrosPorConfirmar } from "@/componentes/CobrosPorConfirmar"
import { CuentaConjunta } from "@/componentes/CuentaConjunta"
import { PagosPorConfirmar } from "@/componentes/PagosPorConfirmar"
import { Monto } from "@/componentes/Monto"
import { Notificaciones } from "@/componentes/Notificaciones"
import { EncabezadoEspacio } from "@/componentes/SelectorEspacio"
import { AccesosGrupo } from "@/componentes/grupo/AccesosGrupo"
import { BalanceGrupo } from "@/componentes/grupo/BalanceGrupo"
import { FilaHistoria, HojaPago } from "@/componentes/grupo/Historia"
import { TarjetaProximosPagos } from "@/componentes/recordatorios/TarjetaProximosPagos"
import { ENLACE_SECCION } from "@/componentes/ui/enlaceSeccion"
import { ListaInset } from "@/componentes/ui/listaInset"
import { type PagoGrupo, armarHistoria, useGrupo } from "@/hooks/useGrupo"
import { LS_ULTIMO_GRUPO } from "@/lib/atajos"
import { rutaEspacio } from "@/lib/espacios"
import { useGrupoDeRuta } from "@/hooks/useEspacio"
import { CargandoGrupo, GrupoNoEncontrado } from "@/pantallas/grupo/comun"
import { Esqueleto, PantallaLista } from "@/componentes/ui/cargando"
import { useBloqueListo } from "@/hooks/bloquesListos"

const MAX_ULTIMOS = 5

// Inicio de un grupo (0026), con los mismos bloques y en el mismo orden que el
// personal (1.13.0): lo que hay que confirmar, lo que vence, como quede yo, los
// accesos, la cuenta conjunta, como viene el mes y lo ultimo que paso.
export function InicioGrupo() {
  const { id, grupo, cargando } = useGrupoDeRuta()

  // El ultimo grupo abierto en este dispositivo: a donde va el atajo "Último
  // grupo" del icono (0023). Solo si el grupo existe.
  useEffect(() => {
    if (!grupo) return
    try {
      localStorage.setItem(LS_ULTIMO_GRUPO, grupo.id)
    } catch {
      // Sin storage: el atajo cae al unico grupo o a la lista.
    }
  }, [grupo])

  if (cargando) return <CargandoGrupo />
  if (!grupo) return <GrupoNoEncontrado />
  const espacio = { tipo: "grupo" as const, id }

  return (
    <div className="mx-auto max-w-2xl space-y-4 p-4">
      <h1 className="sr-only">{grupo.name}</h1>
      <EncabezadoEspacio>
        <Notificaciones />
        <Link
          to={rutaEspacio(espacio, "ajustes")}
          aria-label="Ajustes del grupo"
          className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Settings className="h-5 w-5" aria-hidden />
        </Link>
      </EncabezadoEspacio>

      {/* Aparece entero cuando todos sus bloques tienen sus datos (1.12.0): con
          los gastos pero sin los repartos, el balance cambiaba ante los ojos. */}
      <PantallaLista
        cargando={false}
        etiqueta={`Cargando ${grupo.name}`}
        className="space-y-6"
        esqueleto={
          <>
            <Esqueleto className="h-28 w-full rounded-xl" />
            <Esqueleto className="h-20 w-full rounded-xl" />
            <Esqueleto className="h-32 w-full rounded-xl" />
          </>
        }
      >
        {/* El mismo orden que el Inicio personal (1.13.0): lo que hay que
          confirmar, lo que vence, el numero principal, los accesos, las
          cuentas y lo ultimo que paso. */}
        <CobrosPorConfirmar grupo={id} />
        <PagosPorConfirmar grupo={id} />
        <TarjetaProximosPagos grupo={id} />
        <BalanceGrupo groupId={id} />
        <AccesosGrupo groupId={id} className="lg:hidden" />
        <CuentaConjunta groupId={id} />
        <MesGrupo groupId={id} moneda={grupo.base_currency} />
        <UltimosGrupo groupId={id} />
      </PantallaLista>
    </div>
  )
}

function inicioDeMes(): string {
  const h = new Date()
  return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, "0")}-01`
}

// Como viene el mes: lo gastado en la moneda del grupo y, si hay, contra los
// topes. El detalle esta en Presupuesto y Estadisticas del grupo.
function MesGrupo({ groupId, moneda }: { groupId: string; moneda: string }) {
  const { gastos, cargando } = useGrupo(groupId)
  const mes = inicioDeMes()
  const { data: topes, isLoading: cargaTopes } = useQuery<{ total: number | null }>(
    "SELECT SUM(amount) AS total FROM budgets WHERE group_id = ? AND period_start = ? AND currency = ? AND category_id IS NOT NULL AND deleted_at IS NULL",
    [groupId, mes, moneda],
  )
  // Sin los topes, el mes se ve sin "de $X" y despues aparece.
  useBloqueListo(cargando || cargaTopes)
  const gastado = useMemo(
    () =>
      gastos
        .filter((g) => g.currency === moneda && g.occurred_at >= mes)
        .reduce((s, g) => s + g.amount, 0),
    [gastos, moneda, mes],
  )
  const tope = topes[0]?.total ?? 0
  const nombreMes = new Date().toLocaleDateString("es-AR", { month: "long" })
  const espacio = { tipo: "grupo" as const, id: groupId }

  return (
    <section className="space-y-3 rounded-xl bg-card p-4 shadow-tarjeta">
      <h2 className="text-sm font-medium text-muted-foreground">Gasto del grupo en {nombreMes}</h2>
      <p className="text-2xl font-semibold">
        <Monto centavos={gastado} moneda={moneda} />
        {tope > 0 && (
          <span className="text-base font-normal text-muted-foreground">
            {" "}
            de <Monto centavos={tope} moneda={moneda} />
          </span>
        )}
      </p>
      <div className="flex flex-wrap gap-x-6 border-t border-border pt-1">
        <Link to={rutaEspacio(espacio, "presupuesto")} className={ENLACE_SECCION}>
          Presupuesto
          <ChevronRight className="h-4 w-4" aria-hidden />
        </Link>
        <Link to={rutaEspacio(espacio, "estadisticas")} className={ENLACE_SECCION}>
          Estadísticas
          <ChevronRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
    </section>
  )
}

function UltimosGrupo({ groupId }: { groupId: string }) {
  const { gastos, pagos, aportes, miId, miembros, splitsDe, categoria, nombre, cargando } =
    useGrupo(groupId)
  useBloqueListo(cargando)
  const [pago, setPago] = useState<PagoGrupo | null>(null)
  const items = useMemo(
    () => armarHistoria(gastos, pagos, aportes).slice(0, MAX_ULTIMOS),
    [gastos, pagos, aportes],
  )

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-muted-foreground">Últimos movimientos</h2>
        {items.length > 0 && (
          <Link
            to={rutaEspacio({ tipo: "grupo", id: groupId }, "movimientos")}
            className={ENLACE_SECCION}
          >
            Ver todos
            <ChevronRight className="h-4 w-4" aria-hidden />
          </Link>
        )}
      </div>
      {items.length === 0 ? (
        <p className="rounded-xl bg-card shadow-tarjeta p-4 text-sm text-muted-foreground">
          Cuando alguien cargue un gasto compartido con el grupo, aparece acá.
        </p>
      ) : (
        <ListaInset>
          {items.map((it) => (
            <FilaHistoria
              key={`${it.tipo}-${it.id}`}
              item={it}
              groupId={groupId}
              miId={miId}
              miembros={miembros}
              splitsDe={splitsDe}
              categoria={categoria}
              nombre={nombre}
              onPago={setPago}
            />
          ))}
        </ListaInset>
      )}
      <HojaPago pago={pago} nombre={nombre} onClose={() => setPago(null)} />
    </section>
  )
}
