# 0037 - Presupuesto con bolsillos y sobres

Estado: aceptada e implementada (1.16.1 a 1.17.5).
Fecha: 2026-12-28

## Contexto

El presupuesto por sobres (0004) existia pero nadie lo usaba: habia que armarlo
de cero, con vocabulario de sobres, y no se podia seguir una regla de reparto
del ingreso (50/30/20). Tampoco media gastos que cruzan categorias (todo lo de
la pareja, una etiqueta) ni la parte propia de lo compartido.

## Decision

**Dos niveles: bolsillos que agrupan sobres.** Sin mas niveles por ahora.

- **Bolsillo**: nombre y un porcentaje del ingreso del mes (Necesidades 50%).
  Su meta se calcula sola con lo que entro en el mes. Muestra asignado, gastado
  y lo que tiene **libre** (meta menos sus sobres); en rojo si se paso. Un
  bolsillo "de ahorro" cuenta como ahorrado lo que se pasa a cuentas fuera de
  presupuesto (inversiones). Cada usuario arma los suyos: no hay plantilla fija.
- **Sobre** (antes "tope"): apunta a una categoria **o** a una etiqueta, y se
  asigna en **monto fijo o en % de su bolsillo**. El % se recalcula con el
  ingreso del mes (crece si entra mas). Se ven los dos valores: el configurado
  grande y en color, el otro chico y gris.
- **Un gasto descuenta de todos los sobres que le tocan**: un cafe en Salidas con
  la etiqueta ♥ cuenta en los dos. Para no reservar dos veces la misma plata,
  **los sobres de etiqueta solo miden**: no entran en "Por asignar" ni en la suma
  del bolsillo. Los de categoria reservan.
- **Sobres sobre lo de un grupo**: uno personal puede apuntar a una categoria o
  etiqueta de un grupo del que soy miembro. Mide **lo que salio de mis cuentas**
  (no la parte del reparto), porque lo que importa es mi disponibilidad real.
  Los de categoria de grupo reservan como los propios.
- Un sobre cuenta la categoria **exacta** (no sus hijas): los sobres van sobre
  las subcategorias donde se gasta.
- Un sobre arrastra deuda solo desde su primera asignacion: lo gastado antes de
  tener sobre no es deuda.
- **Repetir cada mes** (reglas) vale para todos: categoria propia, de grupo y
  etiqueta. Sin sobres, la pantalla propone el promedio de los ultimos 3 meses.

**Cuentas: patrimonio y presupuesto son dos preguntas** (`in_net_worth` y
`off_budget`). Una inversion suma al patrimonio de Inicio pero no es plata para
gastar; la plata de terceros no va en ninguno.

**Pantalla**: bolsillos plegables; cada sobre una linea (nombre, barra con la
marca de cuanto va del mes, gastado / asignado); tocandolo se edita todo en una
hoja, con "Quitar" al fondo y "Ver sus movimientos" (Movimientos filtrado).

## Consecuencias

- Los regalos, irregulares, no van como sobre mensual sino como sobre de ahorro
  que acumula ("Eventos y regalos").
- La suma de un bolsillo no incluye los sobres de etiqueta: es a proposito.
- "Ver movimientos" de un bolsillo filtra sus categorias, no sus etiquetas
  (Movimientos combina filtros distintos con "y").
