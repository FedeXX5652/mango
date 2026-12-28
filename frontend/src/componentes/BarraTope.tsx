import { cn } from "@/lib/utils"

// Barra de un tope: lo gastado contra lo asignado, con una marca fina en lo que
// va del mes (el ritmo). Ambar si ya se gasto mas que lo que corresponde al dia
// de hoy, rojo si se paso del tope. `ritmo` null = sin marca (no es el mes en curso).
export function BarraTope({
  gastado,
  tope,
  ritmo,
  className,
}: {
  gastado: number
  tope: number
  ritmo: number | null
  className?: string
}) {
  const pct = tope > 0 ? (gastado / tope) * 100 : 0
  return (
    <div
      className={cn("relative h-1.5 overflow-hidden rounded-full bg-muted", className)}
      aria-hidden
    >
      <div
        className={cn(
          "h-full rounded-full",
          pct > 100 ? "bg-expense" : ritmo !== null && pct > ritmo ? "bg-amber-500" : "bg-primary",
        )}
        style={{ width: `${Math.min(pct, 100)}%` }}
      />
      {ritmo !== null && (
        <div
          className="absolute inset-y-0 w-0.5 bg-foreground/60"
          style={{ left: `${Math.min(ritmo, 100)}%` }}
        />
      )}
    </div>
  )
}
