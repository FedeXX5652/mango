// Bandeja de la ingesta (0038): helpers puros de lo que llego por correo.

const MOTIVOS: Record<string, string> = {
  no_account_for_currency: "No sé de qué cuenta es",
  possible_duplicate: "¿Es un duplicado?",
  no_category: "Falta la categoría",
}

// `last4`: los ultimos digitos de la tarjeta del aviso, si los trajo.
export function motivoLegible(motivo: string | null, last4?: string): string {
  if (motivo === "no_account_for_currency" && last4) return `${MOTIVOS[motivo]} (tarjeta ${last4})`
  return (motivo && MOTIVOS[motivo]) || "Para revisar"
}

// El aviso tal como llego (`raw_payload`, JSON). Solo lo que la bandeja usa.
export interface Aviso {
  merchant?: string
  counterparty?: string
  debit_text?: string
  last4?: string
  candidatos?: string[]
}

export function leerAviso(raw: string | null): Aviso {
  try {
    const x: unknown = raw ? JSON.parse(raw) : null
    return x && typeof x === "object" ? (x as Aviso) : {}
  } catch {
    return {}
  }
}

// Lista para aceptar de un toque: tiene cuenta y (es transferencia o tiene
// categoria, propia o sugerida), y no hay duda de duplicado.
export function listaParaAceptar(f: {
  kind: string
  account_id: string | null
  category_id: string | null
  suggested_category_id: string | null
  pending_reason: string | null
}): boolean {
  return (
    !!f.account_id &&
    f.pending_reason !== "possible_duplicate" &&
    (f.kind === "transfer" || !!(f.category_id || f.suggested_category_id))
  )
}

export type TipoRegla = "merchant" | "counterparty" | "debit_text"

const CAMPOS: [TipoRegla, keyof Aviso][] = [
  ["merchant", "merchant"],
  ["counterparty", "counterparty"],
  ["debit_text", "debit_text"],
]

// Que mira la regla que se aprende de este aviso: el primer texto que trajo,
// igual (`exact`), para no tapar de mas. null si el aviso no trajo ninguno.
export function claveDeRegla(a: Aviso): { rule_type: TipoRegla; pattern: string } | null {
  for (const [tipo, campo] of CAMPOS) {
    const v = a[campo]
    if (typeof v === "string" && v.trim()) return { rule_type: tipo, pattern: v.trim() }
  }
  return null
}

const QUE_MIRA: Record<TipoRegla, string> = {
  merchant: "el comercio",
  counterparty: "la contraparte",
  debit_text: "el texto del débito",
}
const COMO: Record<string, string> = { exact: "es", contains: "contiene", regex: "coincide con" }

// "Si el comercio es «DIA» → categoría Comida, comercio «Dia»".
export function resumenRegla(r: {
  rule_type: string
  match_type: string
  pattern: string
  categoria: string | null
  payee: string | null
}): string {
  const si = `Si ${QUE_MIRA[r.rule_type as TipoRegla] ?? "el aviso"} ${COMO[r.match_type] ?? "contiene"} «${r.pattern}»`
  const hace = [r.categoria && `categoría ${r.categoria}`, r.payee && `comercio «${r.payee}»`]
  return `${si} → ${hace.filter(Boolean).join(", ") || "se acepta"}`
}
