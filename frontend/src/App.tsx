import { usePowerSync } from "@powersync/react"
import { useEffect } from "react"
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from "react-router-dom"

import { api } from "@/lib/api"
import { esRutaDeLaApp, refrescarSuscripcion } from "@/lib/push"
import { Anunciador } from "@/componentes/ui/anunciador"
import { anunciar } from "@/lib/anuncios"
import { generarVencidas, textoGenerado } from "@/lib/generar"
import { VERSION } from "@/lib/version"
import { ProveedorBloqueo } from "@/hooks/bloqueo"
import { ProveedorSesion } from "@/hooks/sesion"
import { ProveedorMonedaBase } from "@/hooks/monedaBase"
import { ProveedorTema } from "@/hooks/tema"
import { useLayout } from "@/hooks/useLayout"
import { ProveedorPowerSync } from "@/lib/powersync/proveedor"
import { Sesion } from "@/componentes/Sesion"
import { LayoutEscritorio } from "@/layouts/escritorio/LayoutEscritorio"
import { LayoutMovil } from "@/layouts/movil/LayoutMovil"
import { Accesos } from "@/pantallas/Accesos"
import { Grupos } from "@/pantallas/Grupos"
import { AjustesGrupo } from "@/pantallas/grupo/AjustesGrupo"
import { CalendarioGrupo } from "@/pantallas/grupo/CalendarioGrupo"
import { DetalleGastoGrupo } from "@/pantallas/grupo/DetalleGastoGrupo"
import { EstadisticasGrupo } from "@/pantallas/grupo/EstadisticasGrupo"
import { InicioGrupo } from "@/pantallas/grupo/InicioGrupo"
import { MovimientosGrupo } from "@/pantallas/grupo/MovimientosGrupo"
import { PresupuestoDelGrupo } from "@/pantallas/grupo/PresupuestoDelGrupo"
import { UltimoGrupo } from "@/pantallas/UltimoGrupo"
import { Bandeja } from "@/pantallas/Bandeja"
import { Rechazados } from "@/pantallas/Rechazados"
import { Ajustes } from "@/pantallas/Ajustes"
import { Alta } from "@/pantallas/Alta"
import { Categorias } from "@/pantallas/Categorias"
import { Cotizaciones } from "@/pantallas/Cotizaciones"
import { Cuentas } from "@/pantallas/Cuentas"
import { CalendarioPagos } from "@/pantallas/CalendarioPagos"
import { Deudas } from "@/pantallas/Deudas"
import { DetalleMovimiento } from "@/pantallas/DetalleMovimiento"
import { Estadisticas } from "@/pantallas/Estadisticas"
import { Etiquetas } from "@/pantallas/Etiquetas"
import { Inicio } from "@/pantallas/Inicio"
import { Metas } from "@/pantallas/Metas"
import { Movimientos } from "@/pantallas/Movimientos"
import { Plantillas } from "@/pantallas/Plantillas"
import { Presupuestos } from "@/pantallas/Presupuestos"
import { Recurrentes } from "@/pantallas/Recurrentes"

function Rutas() {
  const layout = useLayout()
  const Layout = layout === "movil" ? LayoutMovil : LayoutEscritorio
  const escritorio = layout !== "movil"
  return (
    <Routes>
      {/* Alta: pantalla focal (sin barra ni FAB), se llega por el + o el boton. */}
      <Route path="nuevo" element={<Alta />} />
      <Route path="grupos/:grupo/nuevo" element={<Alta />} />
      <Route element={<Layout />}>
        <Route index element={<Inicio />} />
        {/* El detalle de un movimiento: en escritorio, panel al lado de la lista
            (ruta hija, ver ConPanel); en el movil, una pantalla (DESIGN.md 2). */}
        {escritorio ? (
          <Route path="movimientos" element={<Movimientos />}>
            <Route path=":id" element={<DetalleMovimiento />} />
          </Route>
        ) : (
          <>
            <Route path="movimientos" element={<Movimientos />} />
            <Route path="movimientos/:id" element={<DetalleMovimiento />} />
          </>
        )}
        <Route path="estadisticas" element={<Estadisticas />} />
        <Route path="ajustes" element={<Ajustes />} />
        {/* "Más" del panel de Inicio (0024): todos los accesos y su edicion. */}
        <Route path="accesos" element={<Accesos />} />
        <Route path="bandeja" element={<Bandeja />} />
        <Route path="rechazados" element={<Rechazados />} />
        <Route path="grupos" element={<Grupos />} />
        {/* Espacios (0026): cada grupo tiene las mismas pantallas que Personal,
            con los mismos nombres de seccion, bajo /grupos/<grupo>. */}
        {/* Atajo del icono (0023): resuelve en el dispositivo. Estatica, gana
            sobre `grupos/:grupo`. */}
        <Route path="grupos/ultimo" element={<UltimoGrupo />} />
        <Route path="grupos/:grupo" element={<InicioGrupo />} />
        {escritorio ? (
          <Route path="grupos/:grupo/movimientos" element={<MovimientosGrupo />}>
            <Route path=":id" element={<DetalleGastoGrupo />} />
          </Route>
        ) : (
          <>
            <Route path="grupos/:grupo/movimientos" element={<MovimientosGrupo />} />
            <Route path="grupos/:grupo/movimientos/:id" element={<DetalleGastoGrupo />} />
          </>
        )}
        <Route path="grupos/:grupo/presupuesto" element={<PresupuestoDelGrupo />} />
        <Route path="grupos/:grupo/estadisticas" element={<EstadisticasGrupo />} />
        <Route path="grupos/:grupo/ajustes" element={<AjustesGrupo />} />
        {/* El calendario de pagos del grupo (1.6.0, 0030 G1). */}
        <Route path="grupos/:grupo/calendario" element={<CalendarioGrupo />} />
        {/* "Más" de los accesos del grupo: la misma pantalla que la personal (1.13.0). */}
        <Route path="grupos/:grupo/accesos" element={<Accesos />} />
        <Route path="grupos/:grupo/plantillas" element={<Plantillas />} />
        <Route path="grupos/:grupo/recurrentes" element={<Recurrentes />} />
        <Route path="grupos/:grupo/metas" element={<Metas />} />
        <Route path="cuentas" element={<Cuentas />} />
        <Route path="categorias" element={<Categorias />} />
        {/* Los medios de pago se fueron (0034): la tarjeta es una cuenta. */}
        <Route path="medios" element={<Navigate to="/cuentas" replace />} />
        <Route path="etiquetas" element={<Etiquetas />} />
        <Route path="cotizaciones" element={<Cotizaciones />} />
        <Route path="plantillas" element={<Plantillas />} />
        <Route path="recurrentes" element={<Recurrentes />} />
        <Route path="presupuesto" element={<Presupuestos />} />
        <Route path="metas" element={<Metas />} />
        <Route path="deudas" element={<Deudas />} />
        <Route path="calendario" element={<CalendarioPagos />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

// Al abrir la app, dispara las reglas recurrentes vencidas (best-effort: si no
// Lo que se dispara al abrir la app. No hay timers ni cron.
//
// Las recurrentes se generan **en el dispositivo**, contra la base local: no
// necesitan conexion y por eso van primero. El refresco de cotizaciones si sale
// a la red, y si no hay, falla en silencio y la app sigue con lo que tiene.
//
// Las dos son idempotentes —las recurrentes por su proxima fecha, las
// cotizaciones por la fecha del dato—, asi que llamarlas de mas no hace nada.
function DisparadorInicio() {
  const db = usePowerSync()
  useEffect(() => {
    // Mano para verificar la sincronizacion desde la consola del navegador:
    // `__db.getAll("SELECT count(*) FROM accounts")`. Una tabla que dejo de
    // sincronizar se ve igual que una tabla vacia, y esta es la unica forma de
    // distinguirlas sin adivinar. Solo en desarrollo.
    if (import.meta.env.DEV) {
      ;(window as unknown as { __db?: unknown }).__db = db
    }
    // Lo que se cargo solo se dice (1.12.0): si no, aparece un alquiler que nadie
    // recuerda haber cargado y el saldo cambia sin explicacion.
    generarVencidas(db)
      .then((r) => {
        const texto = textoGenerado(r)
        if (texto) anunciar(texto, { accion: { etiqueta: "Ver", to: "/movimientos" } })
      })
      .catch((e) => {
        // No se traga el error: si la generacion falla, las recurrentes dejan de
        // aparecer y desde afuera parece que no habia nada vencido.
        console.error("No se pudieron generar las recurrentes vencidas", e)
        anunciar(
          "No se pudieron cargar los recurrentes vencidos. Probá con «Cargar las vencidas» en Recurrentes.",
          { importante: true, accion: { etiqueta: "Ir", to: "/recurrentes" } },
        )
      })
    avisarSiSeActualizo()
    api.refrescarCotizaciones().catch(() => {})
    // Si este dispositivo ya tenia avisos, se le recuerda al servidor (1.4.0).
    refrescarSuscripcion().catch(() => {})
  }, [db])
  return null
}

// La PWA se actualiza sola (0028): al arrancar con otra version que la ultima
// vista en este dispositivo, se dice (1.12.0). La primera vez no hay con que
// comparar y no se dice nada.
const LS_VERSION_VISTA = "mango.version-vista"
function avisarSiSeActualizo(): void {
  try {
    const antes = localStorage.getItem(LS_VERSION_VISTA)
    localStorage.setItem(LS_VERSION_VISTA, VERSION.version)
    if (antes && antes !== VERSION.version) anunciar(`Mango se actualizó a la ${VERSION.version}.`)
  } catch {
    // Sin storage no hay aviso: la app sigue igual.
  }
}

// Tocar un aviso push con la app abierta: el service worker la trae al frente y
// pide ir a la pantalla del aviso. La navegacion la hace la app, sin recargar
// (public/sw-push.js).
function AbrirDesdeAviso() {
  const navigate = useNavigate()
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return
    const alMensaje = (e: MessageEvent) => {
      const d = e.data as { tipo?: string; link?: string } | null
      if (d?.tipo === "abrir" && esRutaDeLaApp(d.link)) {
        navigate(d.link)
      }
    }
    navigator.serviceWorker.addEventListener("message", alMensaje)
    return () => navigator.serviceWorker.removeEventListener("message", alMensaje)
  }, [navigate])
  return null
}

export function App() {
  return (
    <BrowserRouter>
      <ProveedorTema>
        <ProveedorSesion>
          {/* Sesión primero: sin login no se monta PowerSync ni se ve un dato.
              Después el PIN (lock de dispositivo), después la sync. */}
          <Sesion>
            <ProveedorMonedaBase>
              <ProveedorBloqueo>
                <ProveedorPowerSync>
                  <DisparadorInicio />
                  {/* Adentro del bloqueo: con la app bloqueada no se ve ni un aviso. */}
                  <Anunciador />
                  <AbrirDesdeAviso />
                  <Rutas />
                </ProveedorPowerSync>
              </ProveedorBloqueo>
            </ProveedorMonedaBase>
          </Sesion>
        </ProveedorSesion>
      </ProveedorTema>
    </BrowserRouter>
  )
}
