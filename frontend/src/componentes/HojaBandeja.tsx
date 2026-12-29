import { usePowerSync, useQuery } from "@powersync/react"
import { Calculator } from "lucide-react"
import { useState } from "react"
import { useNavigate } from "react-router-dom"

import { Calculadora } from "@/componentes/Calculadora"
import { CampoComercio } from "@/componentes/CampoComercio"
import { Monto } from "@/componentes/Monto"
import { SelectorCategoria } from "@/componentes/SelectorCategoria"
import { SelectorEntidad } from "@/componentes/SelectorEntidad"
import { SelectorEtiquetas } from "@/componentes/SelectorEtiquetas"
import { Button } from "@/componentes/ui/button"
import { Campo } from "@/componentes/ui/campo"
import { Confirmar } from "@/componentes/ui/confirmar"
import { Hoja } from "@/componentes/ui/hoja"
import { Input } from "@/componentes/ui/input"
import { Interruptor } from "@/componentes/ui/interruptor"
import { FilaInset, ListaInset } from "@/componentes/ui/listaInset"
import { anunciar } from "@/lib/anuncios"
import { claveDeRegla, leerAviso, motivoLegible, resumenRegla } from "@/lib/bandeja"
import { SIN_AJUSTE } from "@/lib/categorias"
import { formatearFechaCorta } from "@/lib/fecha"
import { usuarioActualId } from "@/lib/sesion"
import { uuidv4 } from "@/lib/uuid"

// Un movimiento de la ingesta (0038), tal como lo lee la bandeja.
export interface FilaBandeja {
  id: string
  kind: "expense" | "income" | "transfer"
  status: "pending" | "confirmed" | "rejected"
  occurred_at: string
  amount: number
  currency: string
  payee: string | null
  account_id: string | null
  category_id: string | null
  suggested_category_id: string | null
  pending_reason: string | null
  applied_rule_id: string | null
  inbox_dismissed_at: string | null
  raw_payload: string | null
  cuenta: string | null
}

const ERROR_LOCAL =
  "No se pudo guardar en este dispositivo. Probá de nuevo; si sigue pasando, cerrá y volvé a abrir Mango."

// Lo que se ve al tocar una fila de la bandeja. Una sola hoja, tres casos.
export function HojaBandeja({ fila, onCerrar }: { fila: FilaBandeja; onCerrar: () => void }) {
  const aviso = leerAviso(fila.raw_payload)
  const original = aviso.merchant ?? aviso.counterparty ?? aviso.debit_text ?? fila.payee ?? ""
  return (
    <Hoja abierta onOpenChange={(v) => !v && onCerrar()} titulo={original || "Movimiento"}>
      <div className="space-y-4">
        <p className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
          <span>
            {formatearFechaCorta(fila.occurred_at)}
            {fila.cuenta ? ` · ${fila.cuenta}` : ""}
          </span>
          {/* En un pendiente el monto se ajusta y vive en su formulario. */}
          {fila.status !== "pending" && (
            <Monto
              centavos={fila.amount}
              moneda={fila.currency}
              direccion={
                fila.kind === "expense" ? "gasto" : fila.kind === "income" ? "ingreso" : "neutro"
              }
              className="font-medium text-foreground"
            />
          )}
        </p>
        {fila.status === "pending" ? (
          <Pendiente fila={fila} onCerrar={onCerrar} />
        ) : fila.status === "confirmed" ? (
          <Automatico fila={fila} onCerrar={onCerrar} />
        ) : (
          <Rechazada fila={fila} onCerrar={onCerrar} />
        )}
      </div>
    </Hoja>
  )
}

// Descartar: el movimiento se borra (el servidor lo marca borrado).
function Descartar({
  fila,
  etiqueta,
  onCerrar,
}: {
  fila: FilaBandeja
  etiqueta: string
  onCerrar: () => void
}) {
  const db = usePowerSync()
  const [abierta, setAbierta] = useState(false)
  return (
    <>
      <Button variant="ghost" className="text-destructive" onClick={() => setAbierta(true)}>
        {etiqueta}
      </Button>
      <Confirmar
        abierta={abierta}
        onOpenChange={setAbierta}
        titulo={etiqueta}
        detalle="Se borra el movimiento y no entra a ninguna cuenta."
        etiqueta={etiqueta}
        destructivo
        onConfirmar={async () => {
          await db.execute("DELETE FROM transactions WHERE id = ?", [fila.id])
          anunciar("Movimiento descartado.")
          onCerrar()
        }}
      />
    </>
  )
}

function Rechazada({ fila, onCerrar }: { fila: FilaBandeja; onCerrar: () => void }) {
  return (
    <>
      <p className="text-sm">El banco lo rechazó: no cuenta en ningún saldo.</p>
      <Descartar fila={fila} etiqueta="Quitar" onCerrar={onCerrar} />
    </>
  )
}

function Pendiente({ fila, onCerrar }: { fila: FilaBandeja; onCerrar: () => void }) {
  const db = usePowerSync()
  const aviso = leerAviso(fila.raw_payload)
  const clave = claveDeRegla(aviso)
  const transferencia = fila.kind === "transfer"
  const duplicado = fila.pending_reason === "possible_duplicate"
  const [categoria, setCategoria] = useState(fila.suggested_category_id ?? fila.category_id ?? "")
  const [cuenta, setCuenta] = useState(fila.account_id ?? "")
  const [payee, setPayee] = useState(fila.payee ?? "")
  const [recordar, setRecordar] = useState(false)
  // Aviso sin cuenta que trae la tarjeta: se puede anotar en la cuenta elegida.
  const tarjetaSuelta = !fila.account_id && aviso.last4 ? aviso.last4 : null
  const [anotarTarjeta, setAnotarTarjeta] = useState(false)
  const [etiquetas, setEtiquetas] = useState<string[]>([])
  // El monto se puede ajustar con la calculadora (en centavos, como siempre).
  const [monto, setMonto] = useState(fila.amount)
  const [calculando, setCalculando] = useState(false)
  const [montoTmp, setMontoTmp] = useState(fila.amount)
  const [error, setError] = useState("")
  const [guardando, setGuardando] = useState(false)

  const { data: categorias } = useQuery<{
    id: string
    name: string
    parent_id: string | null
    icon: string | null
  }>(
    `SELECT id, name, parent_id, icon FROM categories
     WHERE kind = ? AND group_id IS NULL AND deleted_at IS NULL AND archived = 0 AND ${SIN_AJUSTE}`,
    [fila.kind],
  )
  const { data: cuentas } = useQuery<{ id: string; name: string }>(
    `SELECT id, name FROM accounts WHERE owner_id IS NOT NULL AND deleted_at IS NULL
       AND archived = 0 AND currency = ? ORDER BY sort_order, name`,
    [fila.currency],
  )
  const { data: candidatos } = useQuery<{
    id: string
    occurred_at: string
    amount: number
    currency: string
    payee: string | null
    categoria: string | null
  }>(
    `SELECT t.id, t.occurred_at, t.amount, t.currency, t.payee, c.name AS categoria
     FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.deleted_at IS NULL AND t.id IN (SELECT value FROM json_each(?))`,
    [JSON.stringify(duplicado ? (aviso.candidatos ?? []) : [])],
  )

  async function aceptar() {
    if (!cuenta) return setError("Elegí la cuenta")
    if (!transferencia && !categoria) return setError("Elegí la categoría")
    // La tarjeta va en la cuenta principal (el saldo en otra moneda hereda):
    // credito en `last4`, el resto en `debit_last4`. Un solo numero por lugar.
    const destino =
      tarjetaSuelta && anotarTarjeta
        ? await db.getOptional<{
            id: string
            type: string
            last4: string | null
            debit_last4: string | null
          }>(
            `SELECT p.id, p.type, p.last4, p.debit_last4 FROM accounts a
               JOIN accounts p ON p.id = COALESCE(a.parent_account_id, a.id) WHERE a.id = ?`,
            [cuenta],
          )
        : null
    const columna = destino?.type === "credit_card" ? "last4" : "debit_last4"
    const ocupada = destino ? destino[columna] : null
    if (destino && ocupada && ocupada !== tarjetaSuelta)
      return setError(`Esa cuenta ya tiene la tarjeta ${ocupada}: cambiala en Cuentas`)
    setGuardando(true)
    try {
      await db.execute(
        `UPDATE transactions SET status = 'confirmed', account_id = ?, category_id = ?, payee = ?,
           amount = ?, pending_reason = NULL, suggested_category_id = NULL, suggestion_source = NULL
         WHERE id = ?`,
        [cuenta, transferencia ? null : categoria, payee.trim() || null, monto, fila.id],
      )
      for (const tagId of etiquetas)
        await db.execute(
          "INSERT INTO transaction_tags (id, transaction_id, tag_id) VALUES (?, ?, ?)",
          [uuidv4(), fila.id, tagId],
        )
      // "Recordar para la próxima": una regla aprendida, o se corrige la que ya
      // mira el mismo texto.
      if (recordar && clave && !transferencia) {
        const previa = await db.getOptional<{ id: string }>(
          `SELECT id FROM category_rules WHERE rule_type = ? AND match_type = 'exact'
             AND lower(pattern) = lower(?) AND deleted_at IS NULL`,
          [clave.rule_type, clave.pattern],
        )
        if (previa)
          await db.execute("UPDATE category_rules SET category_id = ?, payee = ? WHERE id = ?", [
            categoria,
            payee.trim() || null,
            previa.id,
          ])
        else
          await db.execute(
            `INSERT INTO category_rules (id, owner_id, rule_type, match_type, pattern, priority,
               source, category_id, payee, ignore) VALUES (?, ?, ?, 'exact', ?, 100, 'learned', ?, ?, 0)`,
            [
              uuidv4(),
              usuarioActualId(),
              clave.rule_type,
              clave.pattern,
              categoria,
              payee.trim() || null,
            ],
          )
      }
      if (destino && !ocupada)
        await db.execute(`UPDATE accounts SET ${columna} = ? WHERE id = ?`, [
          tarjetaSuelta,
          destino.id,
        ])
      anunciar("Movimiento aceptado.")
      onCerrar()
    } catch {
      setError(ERROR_LOCAL)
      setGuardando(false)
    }
  }

  async function esElMismo(id: string) {
    // El que ya estaba es el verdadero: se borra el que llego del correo.
    await db.execute("DELETE FROM transactions WHERE id = ?", [id])
    anunciar("Era un duplicado: se descartó el del correo.")
    onCerrar()
  }

  return (
    <>
      <p role="status" className="rounded-md bg-muted p-3 text-sm">
        {motivoLegible(fila.pending_reason, aviso.last4)}
      </p>
      <Campo etiqueta="Monto">
        <button
          type="button"
          onClick={() => {
            setMontoTmp(monto)
            setCalculando(true)
          }}
          className="flex min-h-11 w-full items-center justify-between rounded-md border border-input px-3 text-left"
        >
          <Monto
            centavos={monto}
            moneda={fila.currency}
            direccion={
              fila.kind === "expense" ? "gasto" : fila.kind === "income" ? "ingreso" : "neutro"
            }
            className="font-medium"
          />
          <Calculator className="h-4 w-4 text-muted-foreground" aria-hidden />
        </button>
      </Campo>
      <Hoja abierta={calculando} onOpenChange={setCalculando} titulo="Monto">
        {calculando && (
          <div className="space-y-3">
            <Calculadora moneda={fila.currency} inicial={monto} onCambio={setMontoTmp} />
            <Button
              className="w-full"
              disabled={montoTmp <= 0}
              onClick={() => {
                setMonto(montoTmp)
                setCalculando(false)
              }}
            >
              Listo
            </Button>
          </div>
        )}
      </Hoja>
      {duplicado && candidatos.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-muted-foreground">¿Es alguno de estos?</h3>
          <ListaInset>
            {candidatos.map((c) => (
              <FilaInset key={c.id}>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{c.payee ?? c.categoria ?? "Sin comercio"}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatearFechaCorta(c.occurred_at)}
                  </p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => void esElMismo(fila.id)}>
                  Es este
                </Button>
              </FilaInset>
            ))}
          </ListaInset>
        </section>
      )}
      <Campo etiqueta="Comercio">
        <CampoComercio valor={payee} onCambio={setPayee} categoriaId={categoria} />
      </Campo>
      {!fila.account_id && (
        <Campo etiqueta="Cuenta">
          <SelectorEntidad
            titulo="¿De qué cuenta salió?"
            placeholder="Elegí una cuenta"
            opciones={cuentas.map((c) => ({ id: c.id, nombre: c.name }))}
            valor={cuenta}
            onCambio={setCuenta}
          />
        </Campo>
      )}
      {!transferencia && (
        <Campo etiqueta="Categoría">
          <SelectorCategoria categorias={categorias} valor={categoria} onCambio={setCategoria} />
        </Campo>
      )}
      <Campo etiqueta="Etiquetas (opcional)">
        <SelectorEtiquetas seleccionadas={etiquetas} onCambio={setEtiquetas} />
      </Campo>
      {tarjetaSuelta && cuenta && (
        <div className="flex min-h-11 items-center justify-between gap-3 text-sm">
          <span>Recordar: la tarjeta {tarjetaSuelta} es de esta cuenta</span>
          <Interruptor
            encendido={anotarTarjeta}
            onCambio={setAnotarTarjeta}
            etiqueta={`Recordar que la tarjeta ${tarjetaSuelta} es de esta cuenta`}
          />
        </div>
      )}
      {clave && !transferencia && (
        <div className="flex min-h-11 items-center justify-between gap-3 text-sm">
          <span>Recordar para la próxima</span>
          <Interruptor
            encendido={recordar}
            onCambio={setRecordar}
            etiqueta="Recordar para la próxima"
          />
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <Button disabled={guardando} onClick={() => void aceptar()}>
          {duplicado ? "Es otro distinto" : "Aceptar"}
        </Button>
        <Descartar fila={fila} etiqueta="Descartar" onCerrar={onCerrar} />
      </div>
    </>
  )
}

interface ReglaLocal {
  id: string
  rule_type: string
  match_type: string
  pattern: string
  priority: number
  category_id: string | null
  payee: string | null
  group_id: string | null
  set_kind: string | null
  reminder_id: string | null
  tag_ids: string | null
  categoria: string | null
}

function Automatico({ fila, onCerrar }: { fila: FilaBandeja; onCerrar: () => void }) {
  const navigate = useNavigate()
  const { data } = useQuery<ReglaLocal>(
    `SELECT r.id, r.rule_type, r.match_type, r.pattern, r.priority, r.category_id, r.payee, r.group_id,
       r.set_kind, r.reminder_id, r.tag_ids, c.name AS categoria
     FROM category_rules r LEFT JOIN categories c ON c.id = r.category_id
     WHERE r.id = ? AND r.deleted_at IS NULL`,
    [fila.applied_rule_id ?? ""],
  )
  const regla = data[0]
  const [editando, setEditando] = useState(false)
  const [borrando, setBorrando] = useState(false)
  const db = usePowerSync()
  return (
    <>
      <p className="rounded-md bg-muted p-3 text-sm">
        {regla
          ? `Entró solo por la regla: ${resumenRegla(regla)}`
          : "Entró solo por una regla que ya no existe."}
      </p>
      {regla && editando && (
        <EditorRegla regla={regla} kind={fila.kind} onListo={() => setEditando(false)} />
      )}
      {!editando && (
        <div className="flex flex-col gap-2">
          {regla && (
            <div className="flex gap-2">
              <Button className="flex-1" variant="secondary" onClick={() => setEditando(true)}>
                Editar regla
              </Button>
              <Button className="flex-1" variant="secondary" onClick={() => setBorrando(true)}>
                Borrar regla
              </Button>
            </div>
          )}
          <Button variant="ghost" onClick={() => navigate(`/movimientos/${fila.id}`)}>
            Abrir movimiento
          </Button>
        </div>
      )}
      <Confirmar
        abierta={borrando}
        onOpenChange={setBorrando}
        titulo="Borrar regla"
        detalle="Los próximos avisos como este van a quedar para revisar. Lo que ya entró no cambia."
        etiqueta="Borrar"
        destructivo
        onConfirmar={async () => {
          await db.execute("DELETE FROM category_rules WHERE id = ?", [regla?.id])
          anunciar("Regla borrada.")
          onCerrar()
        }}
      />
    </>
  )
}

function EditorRegla({
  regla,
  kind,
  onListo,
}: {
  regla: ReglaLocal
  kind: string
  onListo: () => void
}) {
  const db = usePowerSync()
  const [pattern, setPattern] = useState(regla.pattern)
  const [payee, setPayee] = useState(regla.payee ?? "")
  const [categoria, setCategoria] = useState(regla.category_id ?? "")
  const [prioridad, setPrioridad] = useState(String(regla.priority))
  const [error, setError] = useState("")
  const { data: categorias } = useQuery<{
    id: string
    name: string
    parent_id: string | null
    icon: string | null
  }>(
    `SELECT id, name, parent_id, icon FROM categories
     WHERE kind = ? AND group_id IS NULL AND deleted_at IS NULL AND archived = 0 AND ${SIN_AJUSTE}`,
    [kind],
  )
  // Una transferencia no lleva categoria.
  const conCategoria = regla.set_kind !== "transfer"

  async function guardar() {
    const n = Number(prioridad)
    if (!pattern.trim()) return setError("El texto no puede quedar vacío")
    if (!prioridad.trim() || !Number.isInteger(n))
      return setError("La prioridad es un número entero")
    const otras = regla.group_id || regla.set_kind || regla.reminder_id || regla.tag_ids
    if (!categoria && !payee.trim() && !otras)
      return setError("Elegí al menos una categoría o un comercio")
    try {
      await db.execute(
        "UPDATE category_rules SET pattern = ?, payee = ?, category_id = ?, priority = ? WHERE id = ?",
        [
          pattern.trim(),
          payee.trim() || null,
          conCategoria ? categoria || null : null,
          n,
          regla.id,
        ],
      )
      anunciar("Regla guardada.")
      onListo()
    } catch {
      setError(ERROR_LOCAL)
    }
  }

  return (
    <div className="space-y-3">
      <Campo etiqueta="Texto que busca">
        <Input value={pattern} onChange={(e) => setPattern(e.target.value)} />
      </Campo>
      <Campo etiqueta="Comercio">
        <CampoComercio valor={payee} onCambio={setPayee} categoriaId={categoria} />
      </Campo>
      {conCategoria && (
        <Campo etiqueta="Categoría">
          <SelectorCategoria categorias={categorias} valor={categoria} onCambio={setCategoria} />
        </Campo>
      )}
      <Campo etiqueta="Prioridad (el número más bajo va primero)">
        <Input
          value={prioridad}
          onChange={(e) => setPrioridad(e.target.value.replace(/[^\d-]/g, ""))}
          inputMode="numeric"
        />
      </Campo>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button className="flex-1" onClick={() => void guardar()}>
          Guardar regla
        </Button>
        <Button variant="secondary" onClick={onListo}>
          Cancelar
        </Button>
      </div>
    </div>
  )
}
