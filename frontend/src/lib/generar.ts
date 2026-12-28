import type { AbstractPowerSyncDatabase } from "@powersync/web"

import { fechaISO } from "@/lib/fecha"
import { usuarioActualId } from "@/lib/sesion"
import {
  type ReglaRecurrente,
  type ReglaSobre,
  idDeterminista,
  inicioDeMes,
  ocurrenciasPendientes,
  sobresPendientes,
} from "@/lib/recurrentes"
import { leerReparto, splitsDelGrupo } from "@/lib/reparto"

// Corre las recurrentes vencidas **contra la base local**. Sin red, sin
// esperar a nadie: abrís la app en el avión y el alquiler del día 1 ya está.
//
// La cuenta de qué venció vive en `recurrentes.ts`, que es puro y esta probado.
// Acá solo se lee, se arma y se escribe, todo en UNA transaccion: o entran el
// movimiento y el avance de `next_run_date` juntos, o no entra ninguno. Si se
// escribieran por separado y fallara la segunda, la proxima corrida volveria a
// generar lo mismo.

export interface Generado {
  movimientos: number
  sobres: number
  // Las reglas que cargaron algo, en orden y sin repetir: para decirlo (1.12.0).
  nombres: string[]
}

/** Lo que se cargo, dicho para la persona: "Se cargaron 2 movimientos
 *  recurrentes: Alquiler y Sueldo." null si no se cargo nada. */
export function textoGenerado(g: Generado): string | null {
  const partes: string[] = []
  if (g.movimientos > 0) {
    const n = g.movimientos
    const cuales = g.nombres.length > 0 ? `: ${enumerar(g.nombres)}` : ""
    partes.push(
      n === 1
        ? `Se cargó 1 movimiento recurrente${cuales}`
        : `Se cargaron ${n} movimientos recurrentes${cuales}`,
    )
  }
  if (g.sobres > 0) {
    const [verbo, cuantos] =
      g.sobres === 1
        ? ["se asignó", "1 sobre del mes"]
        : ["se asignaron", `${g.sobres} sobres del mes`]
    partes.push(partes.length ? `y ${verbo} ${cuantos}` : `${mayuscula(verbo)} ${cuantos}`)
  }
  return partes.length ? `${partes.join(" ")}.` : null
}

const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

// "A", "A y B", "A, B y C", "A, B y 3 más".
function enumerar(nombres: string[]): string {
  if (nombres.length <= 3) {
    return nombres.length === 1
      ? nombres[0]
      : `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`
  }
  return `${nombres.slice(0, 2).join(", ")} y ${nombres.length - 2} más`
}

// Solo las mias: las de un grupo (1.15.0) bajan a todos los miembros, pero las
// paga y las genera quien las creo. Recien creada, la fila local no tiene dueño
// hasta que vuelve de la sync.
const SQL_REGLAS = `
  SELECT id, name, group_id, kind, account_id, transfer_account_id, category_id,
         amount, currency, payee, notes, frequency, interval_count,
         start_date, next_run_date, end_date, active
  FROM recurring_rules
  WHERE deleted_at IS NULL AND active = 1 AND next_run_date <= ?
    AND (owner_id IS NULL OR owner_id = ?)`

// Para repartir un gasto del grupo como el alta: su reparto por defecto entre
// los miembros de hoy.
const SQL_REPARTOS = `
  SELECT g.id, g.default_split, m.user_id FROM groups g
  JOIN group_members m ON m.group_id = g.id AND m.deleted_at IS NULL
  WHERE g.deleted_at IS NULL`

const SQL_REGLAS_SOBRE = `
  SELECT id, category_id, tag_id, bucket_id, percent, amount, currency, active
  FROM budget_rules WHERE deleted_at IS NULL AND active = 1`

// Los sobres que ya tiene el mes, sea de una corrida anterior o cargados a mano.
const SQL_SOBRES_DEL_MES = `
  SELECT COALESCE(category_id, tag_id) AS destino, currency FROM budgets
  WHERE deleted_at IS NULL AND period_start = ?`

export async function generarVencidas(
  db: AbstractPowerSyncDatabase,
  hoy: string = fechaISO(new Date()),
): Promise<Generado> {
  const reglas = await db.getAll<ReglaRecurrente>(SQL_REGLAS, [hoy, usuarioActualId()])
  const reglasSobre = await db.getAll<ReglaSobre>(SQL_REGLAS_SOBRE)
  const yaEstan = await db.getAll<{ destino: string; currency: string }>(SQL_SOBRES_DEL_MES, [
    inicioDeMes(hoy),
  ])

  const existentes = new Set(yaEstan.map((b) => `${b.destino}|${b.currency}`))
  const sobres = sobresPendientes(reglasSobre, hoy, existentes)
  const pendientes = reglas.map((r) => ({ regla: r, ...ocurrenciasPendientes(r, hoy) }))
  const candidatos = pendientes.flatMap((p) => p.ocurrencias)

  // El id es determinista, asi que una ocurrencia que ya se genero choca contra
  // la clave primaria y voltea la transaccion entera. Pasa si `next_run_date`
  // retrocede, que es lo que ocurre al editarle la fecha a una regla vieja.
  const yaGenerados = await idsExistentes(
    db,
    candidatos.map((o) => o.id),
  )
  const movimientos = candidatos.filter((o) => !yaGenerados.has(o.id))

  if (movimientos.length === 0 && sobres.length === 0) {
    return { movimientos: 0, sobres: 0, nombres: [] }
  }

  const delGrupo = movimientos.some((o) => o.regla.group_id)
  const repartos = delGrupo
    ? await db.getAll<{ id: string; default_split: string | null; user_id: string }>(SQL_REPARTOS)
    : []
  // Pagado con la conjunta no genera deuda (0016). El servidor lo marca al
  // subir; se marca ya para que, sin conexion, el balance no muestre una deuda
  // que no existe.
  const conjuntas = new Set(
    delGrupo
      ? (await db.getAll<{ id: string }>("SELECT id FROM accounts WHERE group_id IS NOT NULL")).map(
          (c) => c.id,
        )
      : [],
  )
  const splitsDe = (grupo: string, total: number) => {
    const filas = repartos.filter((r) => r.id === grupo)
    return splitsDelGrupo(
      total,
      filas.map((r) => r.user_id),
      leerReparto(filas[0]?.default_split),
    )
  }

  await db.writeTransaction(async (tx) => {
    for (const o of movimientos) {
      const r = o.regla
      await tx.execute(
        `INSERT INTO transactions
           (id, owner_id, kind, occurred_at, amount, currency, account_id, transfer_account_id,
            category_id, payee, notes, visibility, group_id, paid_from_group, source, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'recurring', 'confirmed')`,
        [
          o.id,
          // Como en el alta: la fila local con su dueño (el servidor lo ignora).
          usuarioActualId(),
          r.kind,
          o.occurred_at,
          r.amount,
          r.currency,
          r.account_id,
          r.kind === "transfer" ? r.transfer_account_id : null,
          r.kind === "transfer" ? null : r.category_id,
          r.payee,
          r.notes,
          r.group_id ? "shared" : "private",
          r.group_id ?? null,
          r.group_id ? (conjuntas.has(r.account_id) ? 1 : 0) : null,
        ],
      )
      // El reparto del grupo, como el alta. Ids deterministas, como el del
      // movimiento: dos dispositivos mios no suben dos repartos.
      for (const parte of (r.group_id && splitsDe(r.group_id, r.amount)) || []) {
        await tx.execute(
          "INSERT INTO transaction_splits (id, transaction_id, user_id, amount) VALUES (?, ?, ?, ?)",
          [idDeterminista(`split:${o.id}`, parte.user_id), o.id, parte.user_id, parte.amount],
        )
      }
    }
    for (const p of pendientes) {
      if (p.ocurrencias.length === 0) continue
      await tx.execute("UPDATE recurring_rules SET next_run_date = ? WHERE id = ?", [
        p.proxima,
        p.regla.id,
      ])
    }
    for (const s of sobres) {
      await tx.execute(
        `INSERT INTO budgets (id, category_id, tag_id, bucket_id, percent, period_start, amount, currency)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          s.id,
          s.category_id,
          s.tag_id,
          s.bucket_id,
          s.percent,
          s.period_start,
          s.amount,
          s.currency,
        ],
      )
    }
  })

  // Confirmado desde ya, como el alta: el saldo cambia en el momento, tambien
  // sin conexion (sin status no contaba hasta que volvia de la sincronizacion).
  const nombres = [...new Set(movimientos.map((o) => o.regla.name).filter((n): n is string => !!n))]
  return { movimientos: movimientos.length, sobres: sobres.length, nombres }
}

// Cuales de esos ids ya estan en la base. En bloques, porque SQLite tiene un
// tope de parametros por consulta y una regla diaria abandonada un año son 365.
async function idsExistentes(db: AbstractPowerSyncDatabase, ids: string[]): Promise<Set<string>> {
  const encontrados = new Set<string>()
  for (let i = 0; i < ids.length; i += 200) {
    const bloque = ids.slice(i, i + 200)
    const filas = await db.getAll<{ id: string }>(
      `SELECT id FROM transactions WHERE id IN (${bloque.map(() => "?").join(",")})`,
      bloque,
    )
    for (const f of filas) encontrados.add(f.id)
  }
  return encontrados
}
