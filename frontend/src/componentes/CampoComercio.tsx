import { useQuery } from "@powersync/react"

import { SelectorEntidad } from "@/componentes/SelectorEntidad"

// El comercio de un movimiento o una plantilla (1.15.1): texto libre con los ya
// usados a mano. Es el mismo selector de cuentas y categorias, en su hoja, con
// "Usar «...»" para uno nuevo. Antes era un `<datalist>`: su desplegable lo
// dibuja el navegador, se veia distinto y se quedaba abierto.
//
// Los sugeridos van primero los usados con la categoria elegida y, entre ellos,
// los mas usados (1.14.0).
const SQL_COMERCIOS = `
  SELECT payee FROM transactions WHERE payee IS NOT NULL AND payee <> '' AND deleted_at IS NULL
  GROUP BY payee ORDER BY SUM(category_id = ?) DESC, COUNT(*) DESC, MAX(occurred_at) DESC`

export function CampoComercio({
  valor,
  onCambio,
  categoriaId = "",
}: {
  valor: string
  onCambio: (texto: string) => void
  categoriaId?: string
}) {
  const { data } = useQuery<{ payee: string }>(SQL_COMERCIOS, [categoriaId])
  return (
    <SelectorEntidad
      libre
      titulo="Comercio"
      placeholder="Dónde se hizo el gasto"
      vacio="Sin comercio"
      opciones={data.map((r) => ({ id: r.payee, nombre: r.payee }))}
      valor={valor}
      onCambio={onCambio}
    />
  )
}
