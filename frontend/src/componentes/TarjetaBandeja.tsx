import { useQuery } from "@powersync/react"
import { Inbox } from "lucide-react"
import { Link } from "react-router-dom"

import { Insignia } from "@/componentes/ui/insignia"
import { useBloqueListo } from "@/hooks/bloquesListos"

// "Bandeja: N para revisar" en el Inicio (0038). Sin nada para revisar, no se dibuja.
export function TarjetaBandeja() {
  const { data, isLoading } = useQuery<{ n: number }>(
    `SELECT COUNT(*) AS n FROM transactions
     WHERE source = 'email_import' AND status = 'pending' AND deleted_at IS NULL`,
  )
  useBloqueListo(isLoading)
  const n = data[0]?.n ?? 0
  if (n === 0) return null
  return (
    <Link
      to="/bandeja"
      className="flex min-h-11 items-center gap-3 rounded-xl bg-card p-3 shadow-tarjeta transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Inbox className="h-5 w-5 text-muted-foreground" aria-hidden />
      <span className="flex-1 text-sm font-medium">Bandeja: {n} para revisar</span>
      <Insignia n={n} />
    </Link>
  )
}
