import type {
  AbstractPowerSyncDatabase,
  CrudEntry,
  PowerSyncBackendConnector,
} from "@powersync/web"
import { UpdateType } from "@powersync/web"

import { API_BASE, api, conAuth } from "@/lib/api"
import { borrarToken } from "@/lib/sesion"
import { registrarRechazo } from "@/lib/rechazados"
import { urlAbsoluta } from "@/lib/url"
import { anunciar } from "@/lib/anuncios"
import { describirCambio } from "@/lib/describirCambio"

// Endpoint del servicio PowerSync. En la imagen de produccion es `/powersync`
// (mismo origen, nginx hace de proxy, ver 0020); en desarrollo puede ser la IP
// de la LAN. Si no viene, cae al valor que devuelve la API.
const POWERSYNC_URL = import.meta.env.VITE_POWERSYNC_URL as string | undefined

// Cada tabla local mapea a su recurso REST. La escritura sube por estos
// endpoints (los mismos que ya validan el dominio en el backend).
const RUTA: Record<string, string> = {
  transactions: "/transactions",
  accounts: "/accounts",
  categories: "/categories",
  payment_methods: "/payment-methods",
  budgets: "/budgets",
  budget_rules: "/budget-rules",
  budget_buckets: "/budget-buckets",
  // Reglas de la ingesta (0038).
  category_rules: "/rules",
  tags: "/tags",
  transaction_tags: "/transaction-tags",
  transaction_splits: "/transaction-splits",
  // Quien mas puso en un gasto compartido (0032).
  transaction_payers: "/transaction-payers",
  settlements: "/settlements",
  templates: "/templates",
  recurring_rules: "/recurring",
  goals: "/goals",
  debts: "/debts",
  reminders: "/reminders",
  // POST = alta o actualizacion: el id del ciclo es determinista (0030).
  reminder_cycles: "/reminder-cycles",
  exchange_rates: "/exchange-rates",
  // Preferencias. Solo se modifican: crear o borrar un usuario no es cosa del
  // cliente, y por eso las otras dos operaciones se descartan abajo.
  users: "/users",
  // Avisos: el cliente solo marca leido (PATCH). Crear/borrar es del servidor.
  notifications: "/notifications",
}

// Cada subida lleva el token de la sesion: la API exige Bearer desde 3a (0013).
// Sin esto, TODA escritura volvia 401 y terminaba en rechazados.
const jsonHeaders = () => conAuth({ "Content-Type": "application/json" })

// Lo minimo para subir una escritura, sin depender de la forma de `CrudEntry`:
// asi el mismo camino sirve para la cola de PowerSync y para reintentar un
// rechazado guardado (ver lib/rechazados).
export interface Subida {
  tabla: string
  op: UpdateType
  id: string
  datos: Record<string, unknown>
}

// Resultado de intentar subir: se aplico, o el servidor la rechazo con un
// motivo (4xx). Un 5xx o un error de red NO es rechazo: se relanza para que
// PowerSync reintente solo.
export type Resultado = { ok: true } | { ok: false; motivo: string }

export async function subir({ tabla, op, id, datos }: Subida): Promise<Resultado> {
  const base = `${API_BASE}/api/v1`

  let resp: Response
  if (tabla === "payment_method_accounts") {
    // Recurso anidado: (medio, moneda) -> cuenta. Se crea bajo su medio; se borra
    // por su id, porque el DELETE de la cola no trae el medio (1.7.0). No se
    // modifica: para cambiarla se borra y se crea otra.
    if (op === UpdateType.PUT) {
      resp = await fetch(`${base}/payment-methods/${datos.payment_method_id}/accounts`, {
        method: "POST",
        headers: jsonHeaders(),
        body: JSON.stringify({ id, currency: datos.currency, account_id: datos.account_id }),
      })
    } else if (op === UpdateType.DELETE) {
      resp = await fetch(`${base}/payment-method-accounts/${id}`, {
        method: "DELETE",
        headers: conAuth(),
      })
    } else {
      return { ok: false, motivo: "Operación no soportada" }
    }
  } else {
    const ruta = RUTA[tabla]
    if (!ruta) throw new Error(`Tabla sin mapeo de subida: ${tabla}`)
    if (tabla === "users" && op !== UpdateType.PATCH) {
      // Un alta o una baja de usuario no sale del cliente.
      return { ok: false, motivo: "Solo se puede modificar el usuario, no crearlo ni borrarlo" }
    }
    if (tabla === "notifications" && op !== UpdateType.PATCH) {
      // Los avisos los crea/borra el servidor; el cliente solo marca leido.
      return { ok: false, motivo: "Un aviso solo se puede marcar leído" }
    }
    if (op === UpdateType.PUT) {
      resp = await fetch(`${base}${ruta}`, {
        method: "POST",
        headers: jsonHeaders(),
        body: JSON.stringify({ id, ...datos }),
      })
    } else if (op === UpdateType.PATCH) {
      resp = await fetch(`${base}${ruta}/${id}`, {
        method: "PATCH",
        headers: jsonHeaders(),
        body: JSON.stringify(datos),
      })
    } else {
      resp = await fetch(`${base}${ruta}/${id}`, { method: "DELETE", headers: conAuth() })
    }
  }

  if (resp.ok || resp.status === 409) return { ok: true } // 409 = ya aplicado (reintento)

  if (resp.status === 401) {
    // Sesion vencida o ausente: NO es un rechazo del dato, no se descarta. Se
    // borra el token (la app vuelve al login) y se relanza: PowerSync reintenta
    // la subida con el token nuevo.
    borrarToken("vencida")
    throw new Error(`Sin sesion al subir ${tabla}`)
  }

  if (resp.status >= 400 && resp.status < 500) {
    // El cliente no puede arreglarlo reintentando igual: es un rechazo. Se
    // guarda con el motivo del servidor (ver `aplicar`) en vez de trabar la
    // cola FIFO, que dejaria colgado todo lo que viene atras.
    return { ok: false, motivo: await motivoDe(resp) }
  }
  // 5xx / red: se relanza para que PowerSync reintente solo.
  throw new Error(`Subida fallida ${resp.status} en ${tabla}`)
}

// Los mensajes de Pydantic vienen en ingles: los comunes, en castellano (1.12.0).
export function traducirValidacion(msg: string): string {
  const m = msg.trim()
  let r: RegExpMatchArray | null
  if ((r = m.match(/greater than or equal to (-?\d+)/))) return `tiene que ser ${r[1]} o más`
  if ((r = m.match(/greater than (-?\d+)/))) return `tiene que ser mayor a ${r[1]}`
  if ((r = m.match(/less than or equal to (-?\d+)/))) return `tiene que ser ${r[1]} o menos`
  if ((r = m.match(/less than (-?\d+)/))) return `tiene que ser menor a ${r[1]}`
  if (/field required/i.test(m)) return "falta"
  if (/valid (integer|number)/i.test(m)) return "tiene que ser un número"
  if (/should match pattern/i.test(m)) return "no tiene el formato esperado"
  if (/valid UUID/i.test(m)) return "no es un identificador válido"
  if (/valid (datetime|date)/i.test(m)) return "no es una fecha válida"
  if (/Input should be/i.test(m)) return "no es un valor permitido"
  if (/at most \d+ character/i.test(m)) return "es demasiado largo"
  return m
}

// El `detail` de FastAPI, en texto legible. Un 422 de Pydantic trae una lista
// de errores; se arma una frase con el primero, que es el accionable. El campo
// queda con su nombre crudo (campoDelMotivo lo usa para marcarlo); la pantalla
// lo muestra con su nombre de pantalla (motivoLegible).
async function motivoDe(resp: Response): Promise<string> {
  try {
    const cuerpo = await resp.json()
    const d = cuerpo?.detail
    if (typeof d === "string") return d
    if (Array.isArray(d) && d.length > 0) {
      const e = d[0]
      const campo = Array.isArray(e.loc) ? e.loc[e.loc.length - 1] : ""
      const msg = traducirValidacion(String(e.msg ?? ""))
      return campo ? `${campo}: ${msg}` : msg
    }
  } catch {
    /* respuesta sin JSON: se cae al generico */
  }
  if (resp.status === 403)
    return "No tenés permiso para cambiar esto: es de otro miembro, o ya no estás en el grupo."
  if (resp.status === 404) return "Ya no existe en el servidor: se borró en otro dispositivo."
  return `El servidor rechazó el cambio (código ${resp.status}).`
}

async function aplicar(db: AbstractPowerSyncDatabase, entry: CrudEntry): Promise<void> {
  const r = await subir({
    tabla: entry.table,
    op: entry.op,
    id: entry.id,
    datos: entry.opData ?? {},
  })
  if (!r.ok) {
    // No se pierde: queda en la tabla local de rechazados, a la vista y con la
    // opcion de reintentar o descartar (ver 0011). La cola sigue fluyendo.
    await registrarRechazo(db, {
      tabla: entry.table,
      op: entry.op,
      fila_id: entry.id,
      datos: JSON.stringify(entry.opData ?? {}),
      motivo: r.motivo,
    })
    // Se dice en el momento (1.12.0): si no, en la proxima sincronizacion el
    // dato vuelve a como estaba en el servidor y parece que se borro solo.
    anunciar(`No se guardó: ${describirCambio(entry.table, entry.op, entry.opData ?? {})}.`, {
      importante: true,
      accion: { etiqueta: "Revisar", to: "/rechazados" },
    })
  }
}

export class ConectorMango implements PowerSyncBackendConnector {
  async fetchCredentials() {
    const cred = await api.getSyncToken()
    // Absoluta y sin barra final: una relativa no le sirve al SDK (ver lib/url).
    const endpoint = urlAbsoluta(POWERSYNC_URL || cred.powersync_url, window.location.origin)
    return { endpoint, token: cred.token }
  }

  async uploadData(database: AbstractPowerSyncDatabase): Promise<void> {
    const tx = await database.getNextCrudTransaction()
    if (!tx) return
    for (const entry of tx.crud) {
      await aplicar(database, entry)
    }
    await tx.complete()
  }
}
