import { usePowerSync, useQuery } from "@powersync/react"
import { Scale, Trash2 } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { useParams } from "react-router-dom"

import { CampoComercio } from "@/componentes/CampoComercio"
import { CampoMonto } from "@/componentes/CampoMonto"
import { Adjuntos } from "@/componentes/Adjuntos"
import { BotonSalir } from "@/componentes/BotonSalir"
import { EspacioDelMovimiento } from "@/componentes/EspacioDelMovimiento"
import { EditorPagadores } from "@/componentes/EditorPagadores"
import { EditorSplit, type ParteSplit, type ValorSplit } from "@/componentes/EditorSplit"
import { type PagoMio, SQL_PAGOS_MIOS, TuParte } from "@/componentes/PagosPorConfirmar"
import { EtiquetaGrupo } from "@/componentes/EtiquetaGrupo"
import { SelectorEtiquetas } from "@/componentes/SelectorEtiquetas"
import { Button } from "@/componentes/ui/button"
import { CampoNota } from "@/componentes/CampoNota"
import { Campo } from "@/componentes/ui/campo"
import { Confirmar } from "@/componentes/ui/confirmar"
import { Input } from "@/componentes/ui/input"
import { useEspacio } from "@/hooks/useEspacio"
import { usePanel } from "@/hooks/usePanel"
import { useVolver } from "@/hooks/useVolver"
import { esAjuste, ordenarJerarquico, SIN_AJUSTE } from "@/lib/categorias"
import { SelectorCategoria } from "@/componentes/SelectorCategoria"
import { SelectorEntidad } from "@/componentes/SelectorEntidad"
import { cotizacionDe, cotizacionLegible } from "@/lib/conversion"
import { anunciar } from "@/lib/anuncios"
import { aCentavos, aTextoEditable, formatearMonto } from "@/lib/dinero"
import { rutaEspacio } from "@/lib/espacios"
import { NOMBRE_EN_GRUPO } from "@/lib/grupo"
import {
  LO_PAGUE_YO,
  type PagadorGuardado,
  type ValorPagadores,
  guardarPagadores,
} from "@/lib/pagadores"
import { usuarioActualId } from "@/lib/sesion"
import { opcionesCuotas } from "@/lib/tarjeta"
import { uuidv4 } from "@/lib/uuid"

interface Tx {
  id: string
  kind: "expense" | "income" | "transfer"
  amount: number
  currency: string
  amount_account: number | null
  exchange_rate: string | null
  occurred_at: string
  account_id: string | null
  transfer_account_id: string | null
  category_id: string | null
  payee: string | null
  notes: string | null
  group_id: string | null
  // Pagos en conjunto (0032): lo que puse si pusieron otros, y si esto es mi
  // parte de un gasto que cargo otro.
  amount_owner: number | null
  paid_for_id: string | null
  // Compra en cuotas (0034). NULL = una sola.
  installments: number | null
}
interface Opcion {
  id: string
  name: string
  currency?: string
  kind?: string
  parent_id?: string | null
  icon?: string | null
  group_id?: string | null
  type?: string
}

const KIND_LABEL = { expense: "Gasto", income: "Ingreso", transfer: "Transferencia" }

function isoALocal(iso: string): string {
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export function DetalleMovimiento() {
  const { id } = useParams()
  // A la lista de donde se vino (con su mes); si se entro directo, a los
  // Movimientos del espacio actual (0026): desde un grupo no salta a lo personal.
  const { espacio } = useEspacio()
  const volverDePantalla = useVolver(rutaEspacio(espacio, "movimientos"))
  // En el panel de escritorio, guardar o borrar cierra el panel (la lista
  // queda como estaba); como pantalla, vuelve.
  const panel = usePanel()
  const volver = panel?.cerrar ?? volverDePantalla
  const Titulo = panel ? "h2" : "h1"
  const db = usePowerSync()

  const { data: filas, isLoading: cargandoTx } = useQuery<Tx>(
    "SELECT * FROM transactions WHERE id = ?",
    [id ?? ""],
  )
  const tx = filas[0]

  const { data: cuentas } = useQuery<Opcion>(
    "SELECT id, name, currency, group_id, type FROM accounts WHERE deleted_at IS NULL ORDER BY name",
  )
  // La categoria del movimiento: si es un ajuste de saldo (0033), no se cambia
  // ni se pasa a un grupo.
  const { data: categoriaActual } = useQuery<{ system_key: string | null }>(
    "SELECT system_key FROM categories WHERE id = ?",
    [tx?.category_id ?? ""],
  )
  const deAjuste = esAjuste(categoriaActual[0]?.system_key)
  const { data: categorias } = useQuery<Opcion>(
    `SELECT id, name, kind, parent_id, icon, group_id FROM categories WHERE deleted_at IS NULL AND archived = 0 AND ${SIN_AJUSTE}`,
  )

  // Etiquetas ya asociadas a este movimiento (ver 3.5.1).
  const { data: etiquetasActuales } = useQuery<{ tag_id: string }>(
    "SELECT tag_id FROM transaction_tags WHERE transaction_id = ? AND deleted_at IS NULL",
    [id ?? ""],
  )
  const idsActuales = useMemo(() => etiquetasActuales.map((r) => r.tag_id), [etiquetasActuales])

  // Grupo del movimiento, para el chip de origen (3b.2c). Reactivo al group_id
  // guardado: si se deja de compartir, desaparece.
  const { data: grupoRows } = useQuery<{ name: string; color: string | null }>(
    "SELECT name, color FROM groups WHERE id = ? AND deleted_at IS NULL",
    [tx?.group_id ?? ""],
  )
  const grupo = grupoRows[0]

  // Miembros del grupo y splits ya guardados, para editar el reparto (3b.3).
  const { data: miembrosRows } = useQuery<{ user_id: string; display_name: string | null }>(
    `SELECT gm.user_id, ${NOMBRE_EN_GRUPO} AS display_name FROM group_members gm LEFT JOIN member_profiles u ON u.id = gm.user_id
     WHERE gm.group_id = ? AND gm.deleted_at IS NULL`,
    [tx?.group_id ?? ""],
  )
  const miembros = useMemo(
    () =>
      miembrosRows.map((m) => ({
        user_id: m.user_id,
        nombre: m.display_name || m.user_id.slice(0, 8),
      })),
    [miembrosRows],
  )
  const { data: splitsActuales } = useQuery<ParteSplit>(
    "SELECT user_id, amount FROM transaction_splits WHERE transaction_id = ? AND deleted_at IS NULL",
    [id ?? ""],
  )

  const [confirmarBorrar, setConfirmarBorrar] = useState(false)
  // Un doble toque en Guardar no guarda dos veces (1.12.0).
  const [guardando, setGuardando] = useState(false)
  // Por que se vacio algo al cambiar de espacio: se dice al lado (1.12.0).
  const [pista, setPista] = useState("")
  const [etiquetas, setEtiquetas] = useState<string[]>([])
  const [monto, setMonto] = useState("")
  // Monto debitado de la cuenta, cuando la moneda del movimiento no es la de
  // la cuenta. Es la fuente de verdad; la cotizacion se deduce (ver 0005).
  const [debitado, setDebitado] = useState("")
  const [cuentaId, setCuentaId] = useState("")
  const [destinoId, setDestinoId] = useState("")
  const [categoriaId, setCategoriaId] = useState("")
  const [payee, setPayee] = useState("")
  const [notas, setNotas] = useState("")
  const [cuando, setCuando] = useState("")
  const [grupoId, setGrupoId] = useState("")
  // Cuotas de un gasto con tarjeta (0034). 1 = sin cuotas.
  const [cuotas, setCuotas] = useState(1)
  const [split, setSplit] = useState<ValorSplit>({ splits: null, valido: true })
  // Quien mas puso (0032): lo guardado y lo que se esta editando.
  const { data: pagadoresActuales, isLoading: cargandoPagadores } = useQuery<PagadorGuardado>(
    "SELECT id, user_id, account_id, amount, status FROM transaction_payers WHERE transaction_id = ? AND deleted_at IS NULL",
    [id ?? ""],
  )
  const [pagadores, setPagadores] = useState<ValorPagadores>(LO_PAGUE_YO)
  // `pagadores` vale "lo pague yo" hasta que el editor dice lo guardado: antes
  // de eso, el aviso de que se borran los demas seria falso.
  const [pagadoresSembrados, setPagadoresSembrados] = useState(false)
  // Si esto es mi parte de un gasto que cargo otro, se responde, no se edita.
  const { data: mias } = useQuery<PagoMio>(`${SQL_PAGOS_MIOS} AND t.id = ?`, [id ?? ""])
  const [error, setError] = useState("")

  // Prefill cuando llega la transaccion (una vez por id).
  useEffect(() => {
    if (!tx) return
    // Cada monto con los decimales de SU moneda (lib/dinero, aTextoEditable).
    setMonto(aTextoEditable(tx.amount, tx.currency))
    const monedaDebito = cuentas.find((c) => c.id === tx.account_id)?.currency ?? tx.currency
    setDebitado(tx.amount_account ? aTextoEditable(tx.amount_account, monedaDebito) : "")
    setCuentaId(tx.account_id ?? "")
    setDestinoId(tx.transfer_account_id ?? "")
    setCategoriaId(tx.category_id ?? "")
    setPayee(tx.payee ?? "")
    setNotas(tx.notes ?? "")
    setGrupoId(tx.group_id ?? "")
    setCuotas(tx.installments ?? 1)
    setCuando(isoALocal(tx.occurred_at))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tx?.id])

  // Las asociaciones llegan por su propia consulta: se siembran aparte.
  const etiquetasSembradas = useRef(false)
  useEffect(() => {
    if (etiquetasSembradas.current || idsActuales.length === 0) return
    etiquetasSembradas.current = true
    setEtiquetas(idsActuales)
  }, [idsActuales])

  // Si al cambiar el grupo la categoria elegida queda fuera de ambito (personal
  // cuando se comparte, o de otro grupo), se limpia: un gasto compartido usa la
  // categoria del grupo (0014). Va en el CAMBIO que hace la persona, no en un
  // efecto: el efecto corria mientras las consultas llegaban de a una y, con las
  // categorias todavia sin llegar, abria el detalle con la categoria borrada.
  function cambiarGrupo(g: string) {
    const avisos: string[] = []
    // Las etiquetas son del espacio (1.7.0): al cambiarlo, las del otro se quitan.
    if (g !== grupoId && etiquetas.length > 0) {
      setEtiquetas([])
      avisos.push("Se quitaron las etiquetas: cada espacio tiene las suyas.")
    }
    setGrupoId(g)
    const valida = categorias.some(
      (c) => c.id === categoriaId && (g ? c.group_id === g : !c.group_id),
    )
    if (categoriaId && !valida) {
      setCategoriaId("")
      avisos.push(
        g
          ? "Elegí una categoría del grupo: un gasto compartido usa las del grupo."
          : "Elegí una categoría personal: las del grupo son para lo compartido.",
      )
    }
    setPista(avisos.join(" "))
  }

  if (!tx) {
    // Que no este puede ser que todavia no llego o que ya no existe: con la
    // consulta resuelta, se dice (antes quedaba "Cargando…" para siempre).
    if (cargandoTx) return <div className="p-6 text-sm text-muted-foreground">Cargando…</div>
    return (
      <div className="mx-auto max-w-md space-y-3 p-6">
        <p className="font-medium">Este movimiento ya no está</p>
        <p className="text-sm text-muted-foreground">
          Se borró, o pasó a un espacio que no ves desde acá.
        </p>
        <Button variant="secondary" onClick={volver}>
          Volver
        </Button>
      </div>
    )
  }

  // Mi parte de un gasto que cargo otro (0032): elijo la cuenta o digo que no la
  // pague; el gasto lo edita quien lo cargo.
  if (tx.paid_for_id) {
    return (
      <div className="mx-auto max-w-md space-y-4 p-4">
        <header className="flex items-center gap-2">
          <BotonSalir volver={volver} />
          <Titulo className="text-2xl font-semibold">Tu parte de un gasto</Titulo>
        </header>
        {mias[0] && <TuParte pago={mias[0]} conEnlace />}
        <p className="text-sm text-muted-foreground">
          El gasto lo edita quien lo cargó. Acá elegís de qué cuenta salió lo tuyo, o decís que no
          lo pusiste.
        </p>
      </div>
    )
  }

  const categoriasDelTipo = ordenarJerarquico(categorias).filter(
    (c) =>
      c.kind === (tx.kind === "income" ? "income" : "expense") &&
      (grupoId ? c.group_id === grupoId : !c.group_id),
  )

  // Cuotas (0034): solo en un gasto con tarjeta. En otra cuenta se sacan, como
  // hace el servidor.
  const conCuotas =
    tx.kind === "expense" && cuentas.find((c) => c.id === cuentaId)?.type === "credit_card"

  // Moneda de la cuenta elegida (puede cambiar en el formulario) y cotizacion
  // que implica lo tipeado.
  const monedaCuentaSel = cuentas.find((c) => c.id === cuentaId)?.currency ?? tx?.currency ?? ""
  const cotizacionVista =
    tx && monedaCuentaSel !== tx.currency && debitado.trim()
      ? cotizacionDe(
          aCentavos(monto, tx.currency) ?? 0,
          tx.currency,
          aCentavos(debitado, monedaCuentaSel) ?? 0,
          monedaCuentaSel,
        )
      : null

  async function guardar() {
    setError("")
    const centavos = aCentavos(monto, tx!.currency)
    if (!centavos || centavos <= 0)
      return setError("Escribí un monto mayor a cero, por ejemplo 1500,50.")
    // Entre varios (0032): si no puse nada, de mi cuenta no sale nada.
    const entreVarios = tx!.kind === "expense" && Boolean(grupoId) && pagadores.mio !== null
    const sinCuenta = entreVarios && pagadores.mio === 0
    if (!sinCuenta && !cuentaId) return setError("Elegí una cuenta")
    if (entreVarios && !pagadores.valido)
      return setError("Lo que puso cada uno no cierra con el total")
    if (entreVarios && !sinCuenta && cuentas.find((c) => c.id === cuentaId)?.group_id)
      return setError("Lo que puso la conjunta va en su línea, no como tu cuenta")
    if (!grupoId && pagadoresActuales.length > 0)
      return setError("Lo pusieron entre varios: para dejar de compartirlo, sacá a los demás")
    // Fuera de ambito cuenta como no elegida (0014). Un ajuste de saldo (0033)
    // conserva la suya, que no esta entre las que se eligen.
    if (
      tx!.kind !== "transfer" &&
      !deAjuste &&
      !categoriasDelTipo.some((c) => c.id === categoriaId)
    )
      return setError("Elegí una categoría")
    if (tx!.kind === "transfer" && !destinoId) return setError("Elegí la cuenta de destino")
    if (tx!.kind === "transfer" && destinoId === cuentaId)
      return setError("Las cuentas deben ser distintas")
    if (tx!.kind === "expense" && grupoId && !split.valido)
      return setError("La división no cierra con el total")

    // La conversion se recalcula desde el monto debitado, que es lo que figura
    // en el resumen del banco. Si las monedas coinciden, los dos quedan NULL.
    const monedaCuenta = cuentas.find((c) => c.id === cuentaId)?.currency ?? tx!.currency
    const difieren = !sinCuenta && tx!.currency !== monedaCuenta
    if (entreVarios && difieren)
      return setError("Entre varios va con una cuenta en la moneda del gasto")
    const centavosDebitado = debitado.trim() ? (aCentavos(debitado, monedaCuenta) ?? 0) : 0
    const cotizacion =
      difieren && centavosDebitado > 0
        ? cotizacionDe(centavos, tx!.currency, centavosDebitado, monedaCuenta)
        : null

    if (guardando) return
    setGuardando(true)
    try {
      await db.execute(
        `UPDATE transactions SET amount = ?, account_id = ?, transfer_account_id = ?,
         category_id = ?, payee = ?, notes = ?, occurred_at = ?,
         amount_account = ?, exchange_rate = ?, visibility = ?, group_id = ?,
         amount_owner = ?, installments = ? WHERE id = ?`,
        [
          centavos,
          sinCuenta ? null : cuentaId,
          tx!.kind === "transfer" ? destinoId : null,
          tx!.kind === "transfer" ? null : categoriaId,
          payee || null,
          notas || null,
          new Date(cuando).toISOString(),
          difieren && centavosDebitado > 0 ? centavosDebitado : null,
          difieren && cotizacion ? cotizacion : null,
          grupoId ? "shared" : "private",
          grupoId || null,
          // Lo que puse yo, si pusieron otros (0032). NULL = lo pague entero.
          entreVarios ? pagadores.mio : null,
          conCuotas && cuotas > 1 ? cuotas : null,
          tx!.id,
        ],
      )

      // Diff de etiquetas: solo lo que cambio (el unico parcial no admite
      // duplicados, asi que no se re-inserta lo que ya estaba).
      for (const tagId of etiquetas.filter((t) => !idsActuales.includes(t))) {
        await db.execute(
          "INSERT INTO transaction_tags (id, transaction_id, tag_id) VALUES (?, ?, ?)",
          [uuidv4(), tx!.id, tagId],
        )
      }
      for (const tagId of idsActuales.filter((t) => !etiquetas.includes(t))) {
        await db.execute("DELETE FROM transaction_tags WHERE transaction_id = ? AND tag_id = ?", [
          tx!.id,
          tagId,
        ])
      }

      // Reparto (3b.3): se reescribe entero (borrar lo viejo, insertar lo nuevo).
      // Solo si el movimiento es compartido; `null` = igual entre todos, sin filas.
      if (tx!.kind === "expense" && grupoId) {
        await db.execute("DELETE FROM transaction_splits WHERE transaction_id = ?", [tx!.id])
        if (split.splits) {
          for (const parte of split.splits) {
            await db.execute(
              "INSERT INTO transaction_splits (id, transaction_id, user_id, amount) VALUES (?, ?, ?, ?)",
              [uuidv4(), tx!.id, parte.user_id, parte.amount],
            )
          }
        }
      }
      // Quien mas puso (0032): crea, cambia o saca lo que corresponda. Pasar a
      // "lo pague yo" saca a todos (y sus pagos se borran, con aviso).
      if (tx!.kind === "expense" && grupoId) {
        await guardarPagadores(db, tx!.id, entreVarios ? pagadores.otros : [], pagadoresActuales)
      }
    } catch {
      setGuardando(false)
      return setError(
        "No se pudo guardar en este dispositivo. Probá de nuevo; si sigue pasando, cerrá y volvé a abrir Mango.",
      )
    }
    anunciar("Cambios guardados.")
    volver()
  }

  async function borrar() {
    await db.execute("DELETE FROM transactions WHERE id = ?", [tx!.id])
    anunciar(
      tx!.group_id
        ? "Movimiento borrado: ya no cuenta en tus saldos ni en el balance del grupo."
        : "Movimiento borrado: ya no cuenta en tus saldos.",
    )
    volver()
  }

  // Pasar a "lo pague yo" un gasto que pusieron entre varios borra la parte de
  // los demas: se dice ANTES de guardar (1.12.0).
  const sacaPagadores =
    pagadoresSembrados &&
    pagadoresActuales.length > 0 &&
    !(tx.kind === "expense" && Boolean(grupoId) && pagadores.mio !== null)

  return (
    <div className="mx-auto max-w-md space-y-4 p-4">
      <header className="flex items-center gap-2">
        <BotonSalir volver={volver} />
        {/* En el panel de escritorio la pagina ya tiene su h1 (Movimientos). */}
        <Titulo className="text-2xl font-semibold">{KIND_LABEL[tx.kind]}</Titulo>
        {grupo && <EtiquetaGrupo nombre={grupo.name} color={grupo.color} />}
      </header>

      <Campo etiqueta={`Monto (${tx.currency})`}>
        <CampoMonto
          moneda={tx.currency}
          value={monto}
          onChange={setMonto}
          className="tabular text-lg"
        />
        <span className="text-xs text-muted-foreground">
          = {formatearMonto(aCentavos(monto) ?? 0, { moneda: tx?.currency })}
        </span>
      </Campo>

      {/* Solo si la moneda del movimiento no es la de la cuenta. La cotizacion
          es informativa: se deduce del monto debitado (ver 0005). */}
      {monedaCuentaSel !== tx.currency && (
        <Campo etiqueta={`Monto debitado de la cuenta (${monedaCuentaSel})`}>
          <CampoMonto
            moneda={monedaCuentaSel}
            value={debitado}
            onChange={setDebitado}
            placeholder="Lo que figura en el resumen"
            className="tabular"
          />
          <span className="text-xs text-muted-foreground">
            {cotizacionVista
              ? `1 ${tx.currency} = ${cotizacionLegible(cotizacionVista)} ${monedaCuentaSel}`
              : "Falta este dato: el movimiento vale igual, la cotización se completa cuando llegue el resumen."}
          </span>
        </Campo>
      )}

      <Campo etiqueta={tx.kind === "transfer" ? "Desde" : "Cuenta"}>
        <SelectorEntidad
          titulo="Cuenta"
          placeholder="Elegí una cuenta"
          opciones={cuentas.map((c) => ({ id: c.id, nombre: c.name, detalle: c.currency ?? null }))}
          valor={cuentaId}
          onCambio={setCuentaId}
        />
      </Campo>

      {tx.kind === "transfer" && (
        <Campo etiqueta="Hacia">
          <SelectorEntidad
            titulo="Cuenta"
            placeholder="Elegí una cuenta"
            opciones={cuentas
              .filter((c) => c.id !== cuentaId)
              .map((c) => ({ id: c.id, nombre: c.name, detalle: c.currency ?? null }))}
            valor={destinoId}
            onCambio={setDestinoId}
          />
        </Campo>
      )}

      {/* Compartir antes de la categoria: define el ambito de las categorias
          ofrecidas (personales o del grupo, ver 0014). */}
      {tx.kind !== "transfer" && !deAjuste && (
        <EspacioDelMovimiento valor={grupoId} onCambio={cambiarGrupo} />
      )}

      {deAjuste && (
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">Categoría</p>
          <p className="flex min-h-11 items-center gap-2 text-sm">
            <Scale className="h-4 w-4 text-muted-foreground" aria-hidden />
            Ajuste de cuenta
            <span className="text-muted-foreground">· la anota la app al ajustar el saldo</span>
          </p>
        </div>
      )}

      {tx.kind !== "transfer" && !deAjuste && (
        <Campo etiqueta="Categoría">
          <SelectorCategoria
            categorias={categoriasDelTipo.map((c) => ({
              id: c.id,
              name: c.name,
              parent_id: c.parent_id ?? null,
              icon: c.icon ?? null,
            }))}
            valor={categoriaId}
            onCambio={setCategoriaId}
          />
        </Campo>
      )}

      {tx.kind === "expense" && grupoId && (aCentavos(monto) ?? 0) > 0 && (
        <EditorSplit
          total={aCentavos(monto) ?? 0}
          currency={tx.currency}
          miembros={miembros}
          inicial={splitsActuales}
          onCambio={setSplit}
        />
      )}

      {tx.kind === "expense" && grupoId && (aCentavos(monto) ?? 0) > 0 && !cargandoPagadores && (
        <EditorPagadores
          total={aCentavos(monto, tx.currency) ?? 0}
          moneda={tx.currency}
          yoId={usuarioActualId() ?? ""}
          miembros={miembros}
          conjunta={
            cuentas
              .filter((c) => c.group_id === grupoId)
              .map((c) => ({ id: c.id, nombre: c.name }))[0] ?? null
          }
          inicial={
            tx.amount_owner !== null
              ? { mio: tx.amount_owner, otros: pagadoresActuales, valido: true }
              : LO_PAGUE_YO
          }
          estados={Object.fromEntries(
            pagadoresActuales.filter((p) => p.user_id).map((p) => [p.user_id, p.status]),
          )}
          onCambio={(v) => {
            setPagadores(v)
            setPagadoresSembrados(true)
          }}
        />
      )}

      {conCuotas && (
        <Campo etiqueta="Cuotas">
          <SelectorEntidad
            titulo="En cuántas cuotas"
            placeholder="Sin cuotas"
            opciones={opcionesCuotas(cuotas)}
            valor={String(cuotas)}
            onCambio={(v) => setCuotas(Number(v) || 1)}
          />
        </Campo>
      )}

      <Campo etiqueta="Comercio / contraparte">
        <CampoComercio valor={payee} onCambio={setPayee} categoriaId={categoriaId} />
      </Campo>

      <Campo etiqueta="Fecha y hora">
        <Input type="datetime-local" value={cuando} onChange={(e) => setCuando(e.target.value)} />
      </Campo>

      <CampoNota valor={notas} onCambio={setNotas} />

      <Campo etiqueta="Etiquetas">
        <SelectorEtiquetas
          seleccionadas={etiquetas}
          onCambio={setEtiquetas}
          grupo={grupoId || null}
        />
      </Campo>

      <Adjuntos transactionId={tx.id} />

      {pista && (
        <p role="status" className="text-sm text-muted-foreground">
          {pista}
        </p>
      )}
      {sacaPagadores && (
        <p role="status" className="rounded-md bg-muted p-3 text-sm">
          Al guardar, los demás dejan de figurar como que pusieron plata: se borra su parte y se les
          avisa.
        </p>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex gap-2">
        <Button className="flex-1" disabled={guardando} onClick={guardar}>
          {guardando ? "Guardando…" : "Guardar"}
        </Button>
        <Button
          variant="destructive"
          size="icon"
          onClick={() => setConfirmarBorrar(true)}
          aria-label="Borrar"
        >
          <Trash2 className="h-5 w-5" />
        </Button>
      </div>

      {/* Eliminar pide confirmacion (DESIGN.md 7). */}
      <Confirmar
        abierta={confirmarBorrar}
        onOpenChange={setConfirmarBorrar}
        titulo="Borrar movimiento"
        detalle={
          pagadoresActuales.length > 0
            ? "Deja de contar en tus saldos y en el balance del grupo. Lo que pusieron los demás también se borra, y se les avisa."
            : tx.group_id
              ? "Deja de contar en tus saldos y en el balance del grupo."
              : "Deja de contar en tus saldos y en tus estadísticas."
        }
        etiqueta="Borrar"
        destructivo
        onConfirmar={borrar}
      />
    </div>
  )
}
