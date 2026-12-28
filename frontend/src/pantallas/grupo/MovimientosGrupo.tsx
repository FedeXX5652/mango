import { ChevronLeft, ChevronRight, Receipt } from "lucide-react"
import { useMemo, useState } from "react"
import { useSearchParams } from "react-router-dom"

import { EncabezadoDia } from "@/componentes/EncabezadoDia"
import { ResumenLista } from "@/componentes/ResumenLista"
import { SelectorCategoria } from "@/componentes/SelectorCategoria"
import { SelectorEntidad } from "@/componentes/SelectorEntidad"
import { CabeceraPestana } from "@/componentes/SelectorEspacio"
import { Vacio } from "@/componentes/Vacio"
import { ConPanel } from "@/componentes/ConPanel"
import { FilaHistoria, HojaPago } from "@/componentes/grupo/Historia"
import { Button } from "@/componentes/ui/button"
import { ListaInset } from "@/componentes/ui/listaInset"
import { type PagoGrupo, armarHistoria, useGrupo } from "@/hooks/useGrupo"
import { useGrupoDeRuta } from "@/hooks/useEspacio"
import { CargandoGrupo, GrupoNoEncontrado } from "@/pantallas/grupo/comun"
import { useMonedaBase } from "@/hooks/monedaBase"
import { claveDia, etiquetaDia } from "@/lib/fecha"
import { gastoDelDia } from "@/lib/resumenDia"

// Movimientos de un grupo (0026): los gastos compartidos de TODOS los miembros
// con los pagos entre ellos intercalados, por mes y agrupados por dia. Lo ajeno
// se abre en solo lectura (solo lo edita quien lo cargo).
export function MovimientosGrupo() {
  const { id, grupo, cargando } = useGrupoDeRuta()
  const datos = useGrupo(id)
  const base = useMonedaBase()
  // El mes y los filtros viven en la URL (?mes=2026-09&quien=…&categoria=…):
  // al entrar a un gasto y volver, la lista queda donde estaba. Antes se
  // reiniciaba al mes actual (0026: el estado de la pantalla, en la direccion).
  const [params, setParams] = useSearchParams()
  const hoy = new Date()
  const [anioParam, mesParam] = (params.get("mes") ?? "").split("-").map(Number)
  const anio = anioParam || hoy.getFullYear()
  const mes = mesParam ? mesParam - 1 : hoy.getMonth()
  // Listas de ids separados por coma (?quien=a,b): dentro de un filtro vale
  // cualquiera, entre filtros todos.
  const quien = params.get("quien") ?? ""
  const categoriaId = params.get("categoria") ?? ""

  const [pago, setPago] = useState<PagoGrupo | null>(null)

  function cambiar(clave: string, valor: string) {
    const nuevos = new URLSearchParams(params)
    if (valor) nuevos.set(clave, valor)
    else nuevos.delete(clave)
    setParams(nuevos, { replace: true })
  }

  const desde = new Date(anio, mes, 1).toISOString()
  const hasta = new Date(anio, mes + 1, 1).toISOString()
  const etiquetaMes = new Date(anio, mes, 1).toLocaleDateString("es-AR", {
    month: "long",
    year: "numeric",
  })

  const porDia = useMemo(() => {
    // Un filtro de categoria es de gastos: los pagos no tienen categoria.
    const quienes = quien.split(",").filter(Boolean)
    // Elegir una categoria madre incluye a sus hijas.
    const categoriasElegidas = categoriaId.split(",").filter(Boolean)
    const catsFiltro = new Set(
      datos.categorias
        .filter(
          (c) =>
            categoriasElegidas.includes(c.id) ||
            (c.parent_id && categoriasElegidas.includes(c.parent_id)),
        )
        .map((c) => c.id),
    )
    const gastos = datos.gastos.filter(
      (g) =>
        g.occurred_at >= desde &&
        g.occurred_at < hasta &&
        (!quien || quienes.includes(g.owner_id)) &&
        (!categoriaId || catsFiltro.has(g.category_id ?? "")),
    )
    const pagos = categoriaId
      ? []
      : datos.pagos.filter(
          (p) =>
            p.occurred_at >= desde &&
            p.occurred_at < hasta &&
            (!quien || quienes.includes(p.from_user_id) || quienes.includes(p.to_user_id)),
        )
    // Los aportes a la conjunta tampoco tienen categoria; "quien" es quien puso.
    const aportes = categoriaId
      ? []
      : datos.aportes.filter(
          (a) =>
            a.occurred_at >= desde &&
            a.occurred_at < hasta &&
            (!quien || quienes.includes(a.owner_id)),
        )
    const grupos = new Map<string, ReturnType<typeof armarHistoria>>()
    for (const it of armarHistoria(gastos, pagos, aportes)) {
      const dia = claveDia(it.fecha)
      grupos.set(dia, [...(grupos.get(dia) ?? []), it])
    }
    return [...grupos.entries()]
  }, [datos.gastos, datos.pagos, datos.aportes, datos.categorias, desde, hasta, quien, categoriaId])

  if (cargando) return <CargandoGrupo />
  if (!grupo) return <GrupoNoEncontrado />

  function cambiarMes(d: number) {
    const f = new Date(anio, mes + d, 1)
    cambiar("mes", `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}`)
  }

  return (
    <ConPanel etiqueta="Detalle del movimiento">
      <div className="mx-auto max-w-2xl space-y-4 p-4">
        <CabeceraPestana titulo="Movimientos" />

        <div className="flex items-center justify-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => cambiarMes(-1)}
            aria-label="Mes anterior"
          >
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <span className="min-w-40 text-center text-sm font-medium first-letter:uppercase">
            {etiquetaMes}
          </span>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => cambiarMes(1)}
            aria-label="Mes siguiente"
          >
            <ChevronRight className="h-5 w-5" />
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <SelectorEntidad
            multiple
            titulo="Quién"
            placeholder="Todos"
            vacio="Todos"
            opciones={datos.miembros.map((m) => ({
              id: m.user_id,
              nombre: datos.nombre(m.user_id),
            }))}
            valor={quien}
            onCambio={(v) => cambiar("quien", v)}
          />
          <SelectorCategoria
            multiple
            categorias={datos.categorias}
            valor={categoriaId}
            onCambio={(v) => cambiar("categoria", v)}
            vacio="Toda categoría"
          />
        </div>

        {porDia.length === 0 ? (
          <Vacio
            icono={Receipt}
            titulo="Nada este mes"
            detalle={
              quien || categoriaId
                ? "No hay movimientos con estos filtros."
                : "Cuando alguien cargue un gasto compartido o se registre un pago, aparece acá."
            }
          />
        ) : (
          // Los dias con el mismo aire y el mismo encabezado que en lo personal.
          <div className="space-y-4">
            <ResumenLista
              columnas={[
                {
                  rotulo: "Gastado",
                  totales: gastoDelDia(
                    porDia.flatMap(([, items]) => items),
                    base,
                  ),
                },
              ]}
            />
            {porDia.map(([dia, items]) => (
              <section key={dia}>
                <EncabezadoDia
                  etiqueta={etiquetaDia(items[0].fecha)}
                  totales={gastoDelDia(items, base)}
                  descripcion="Lo que gastó el grupo ese día"
                />
                <ListaInset>
                  {items.map((it) => (
                    <FilaHistoria
                      key={`${it.tipo}-${it.id}`}
                      item={it}
                      groupId={id}
                      miId={datos.miId}
                      miembros={datos.miembros}
                      splitsDe={datos.splitsDe}
                      categoria={datos.categoria}
                      nombre={datos.nombre}
                      onPago={setPago}
                      conFecha={false}
                    />
                  ))}
                </ListaInset>
              </section>
            ))}
          </div>
        )}

        <HojaPago pago={pago} nombre={datos.nombre} onClose={() => setPago(null)} />
      </div>
    </ConPanel>
  )
}
