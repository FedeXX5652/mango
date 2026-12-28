import { SelectorCategoria } from "@/componentes/SelectorCategoria"
import { SelectorEntidad } from "@/componentes/SelectorEntidad"
import { Campo } from "@/componentes/ui/campo"
import { Segmentado } from "@/componentes/ui/segmentado"

// A que se le pone un tope: una categoria (sobre) o una etiqueta (solo mide).
// Lo usan el presupuesto personal y el del grupo.
export interface DestinoTope {
  tipo: "categoria" | "etiqueta"
  id: string
}

export function SelectorDestinoTope({
  categorias,
  etiquetas,
  valor,
  onCambio,
}: {
  categorias: {
    id: string
    name: string
    parent_id: string | null
    icon: string | null
    grupo?: string | null
  }[]
  etiquetas: { id: string; name: string; grupo?: string | null }[]
  valor: DestinoTope
  onCambio: (d: DestinoTope) => void
}) {
  return (
    <div className="space-y-3">
      <Segmentado
        etiqueta="Sobre por"
        opciones={[
          { valor: "categoria", etiqueta: "Categoría" },
          { valor: "etiqueta", etiqueta: "Etiqueta" },
        ]}
        valor={valor.tipo}
        onCambio={(tipo) => onCambio({ tipo, id: "" })}
      />
      {valor.tipo === "categoria" ? (
        <Campo etiqueta="Categoría">
          <SelectorCategoria
            categorias={categorias}
            valor={valor.id}
            onCambio={(id) => onCambio({ tipo: "categoria", id })}
          />
        </Campo>
      ) : (
        <Campo etiqueta="Etiqueta">
          <SelectorEntidad
            opciones={etiquetas.map((e) => ({ id: e.id, nombre: e.name, detalle: e.grupo }))}
            valor={valor.id}
            onCambio={(id) => onCambio({ tipo: "etiqueta", id })}
            titulo="Etiqueta"
            placeholder="Elegí una etiqueta"
            vacioSinOpciones="No hay etiquetas sin sobre. Creá una al cargar un movimiento."
          />
        </Campo>
      )}
    </div>
  )
}
