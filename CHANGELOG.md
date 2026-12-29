# Cambios

Todas las versiones de Mango. Formato basado en
[Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/); versionado
[SemVer](https://semver.org/lang/es/) (ver `docs/decisiones/0025-versionado.md`).

## [1.18.2] - 2026-12-29

### Agregado

- **Cuentas**: últimos 4 de la débito, CBU/CVU y alias, para reconocer la cuenta
  en los avisos del banco.
- En la hoja de un aviso sin cuenta: "Recordar: la tarjeta 1234 es de esta
  cuenta" la anota en la cuenta elegida (crédito o débito), sin pisar otra.

## [1.18.1] - 2026-12-29

### Agregado

- **Bandeja en lote**: "Aceptar listas", "Borrar todo", "Quitar todas" por
  sección y selección con toque largo (Ctrl/Shift en escritorio). Las
  automáticas se quitan de la bandeja sin borrar el movimiento
  (`transactions.inbox_dismissed_at`).
- En la hoja de un aviso: ajustar el monto con la calculadora y agregar
  etiquetas. "Recordar para la próxima" arranca apagado.

### Cambiado

- "Entraron solos" pasa a "Automáticas"; el motivo sin cuenta dice
  "No sé de qué cuenta es (tarjeta 1234)".

## [1.18.0] - 2026-12-29

### Agregado

- **Ingesta por correo, del lado de Mango** (0038): `POST /transactions/import`
  para n8n, con token de servicio por usuario y solo desde la red local. Evita
  duplicados (mismo correo, o misma cuenta y monto a 2 días o menos), resuelve la
  cuenta y guarda los rechazos aparte.
- **Reglas**: cuando llega algo que coincide, ponen comercio, categoría, espacio
  y reparto, tipo, etiquetas, marcan pagado un recordatorio o lo ignoran. Lo que
  queda completo entra solo y dice qué regla usó.
- **Bandeja**: lo que entró por correo para revisar, lo que entró solo y lo
  rechazado. Al corregir, "Recordar para la próxima" crea la regla. Un aviso por
  tanda: "Entraron N movimientos".
- **Saldo del banco** en cada cuenta: coincide o cuánto difiere, con "Ajustar al
  saldo del banco".

## [1.17.5] - 2026-12-28

### Agregado

- **Ver los movimientos de un sobre o un bolsillo**: desde la hoja del sobre
  ("Ver sus movimientos") o desde el bolsillo abierto ("Ver movimientos"), se
  abre Movimientos ya filtrado por ese mes y esas categorías o etiqueta.

## [1.17.4] - 2026-12-28

### Cambiado

- **Cada cuenta responde dos cosas por separado**: si suma al patrimonio y si es
  plata para gastar (entra al presupuesto). Una inversión suma al patrimonio de
  Inicio pero no al presupuesto; la plata de terceros, a ninguno.

## [1.17.3] - 2026-12-28

### Cambiado

- **Presupuesto más simple**: "Bolsillo" y "Sobre". Los bolsillos se abren y
  cierran; cada sobre es una línea con su barra, y tocándolo se edita todo
  (asignado, bolsillo, repetir, ahorro y quitar, al fondo).
- La repetición mensual también cubre los sobres sobre categorías de un grupo.

## [1.17.2] - 2026-12-28

### Agregado

- **Topes en porcentaje de su bolsillo**: un tope puede ser un monto fijo o un %
  del bolsillo, que crece con lo que entra en el mes. Cada tope muestra los dos:
  el que elegiste grande y en color, el otro chico y en gris.
- Cada bolsillo muestra lo que tiene **libre** sin asignar (y si se pasó).

## [1.17.1] - 2026-12-28

### Corregido

- Un tope tuyo sobre una categoría de un grupo reserva plata y suma en su
  bolsillo, como uno de tus categorías (solo los de etiqueta miden sin reservar).

### Agregado

- Un bolsillo puede contar lo que pasás a cuentas fuera de presupuesto
  (inversiones) como ahorrado.
- "Agregar tope" desde cada bolsillo, con el bolsillo ya elegido.

## [1.17.0] - 2026-12-28

### Agregado

- **Bolsillos**: agrupá tus topes en bolsillos con un porcentaje de lo que
  cobrás en el mes (por ejemplo Necesidades 50%, Deseos 30%, Ahorro 20%). Cada
  bolsillo muestra su meta, lo asignado y lo gastado. Los armás como quieras.
- **Topes personales sobre lo del grupo**: un tope tuyo puede apuntar a una
  categoría o etiqueta de un grupo, y mide lo que salió de tus cuentas.

### Cambiado

- Los totales de Movimientos van sin caja y ya no desbordan en el teléfono.

## [1.16.1] - 2026-12-28

### Agregado

- **Topes por etiqueta**: un tope puede ser de una categoría o de una etiqueta,
  y un gasto descuenta de todos los que le tocan (un café en Salidas con ♥
  cuenta en los dos). Los de etiqueta miden, no reservan plata: no tocan "por
  asignar".
- **El presupuesto arranca lleno**: sin topes, propone tu promedio de los
  últimos 3 meses por categoría y "Usar como topes" los arma y los repite cada
  mes.
- **Barra con ritmo** en cada tope (cuánto gastaste contra cuánto va del mes) y
  "Topes del mes" en Inicio.

### Cambiado

- "Sobre" pasa a llamarse "tope" en lo que se ve.

### Corregido

- Un tope nuevo ya no arrastra como deuda lo gastado en esa categoría antes de
  tener tope.

## [1.16.0] - 2026-12-28

### Agregado

- **Totales de lo que estás viendo en Movimientos**: arriba de la lista,
  ingresos, egresos y resultado del mes con los filtros, la búsqueda y el día
  elegidos, por moneda. En un grupo, lo gastado.
- **Varios a la vez en cada filtro**: cuentas, categorías, etiquetas, monedas y
  tipos (en un grupo, quién y categoría). Dentro de un filtro suma ("Comida o
  Salidas"), entre filtros achica ("y con ♥"). Una categoría madre trae sus hijas.

## [1.15.1] - 2026-11-13

### Cambiado

- **El comercio se elige como la cuenta y la categoría**: se abre en su hoja,
  con los que más usás arriba; escribís uno nuevo y tocás "Usar". Antes era un
  desplegable del navegador que se veía distinto y se quedaba abierto. Igual en
  el alta, el detalle de un movimiento y las plantillas.

### Corregido

- Un gasto del grupo pagado con la cuenta conjunta, cargado sin conexión, ya no
  muestra en el balance una deuda que no existe hasta sincronizar.

## [1.15.0] - 2026-11-03

### Agregado

- **Recurrentes del grupo**: lo que pagás vos siempre para el grupo (el
  alquiler, internet) se carga solo, desde tu cuenta o la conjunta y con el
  reparto del grupo. Todos la ven, también en el calendario del grupo; la pausa
  o borra quien la creó.
- **Metas del grupo**: un objetivo de ahorro de todos, que avanza con el saldo
  de una cuenta conjunta. La edita cualquier miembro.

### Cambiado

- **Plantillas, recurrentes y metas son la misma pantalla en lo personal y en
  cada grupo**, con su acceso en los dos. Las plantillas del grupo dejan Ajustes
  del grupo y tienen su pantalla, como las personales.

## [1.14.0] - 2026-11-03

### Cambiado

- **Elegir la categoría es más rápido**: arriba están tus más usadas, el
  buscador queda fijo y cada categoría madre es el título de su sección (para
  elegirla está "Comida (en general)"). Es el mismo selector en el alta, el
  detalle, las plantillas, las recurrentes y los topes.
- **La calculadora, en todos los montos**: al lado de cada monto (metas, deudas,
  topes, sobres, saldos, plantillas, recurrentes, saldar, quién pagó) hay un
  botón que abre la misma calculadora del alta.
- **Comercios sugeridos por uso**: al escribir el comercio, primero aparecen los
  que usaste con esa categoría y los más usados.
- **La nota, cuando la necesitás**: va detrás de "Agregar nota"; si el
  movimiento tiene nota, se ve abierta.

## [1.13.0] - 2026-11-02

### Cambiado

- **Accesos iguales en lo personal y en cada grupo**: en un grupo también elegís
  y ordenás tus cuatro accesos, y "Más" es la misma pantalla que en lo personal
  (antes era una ventana distinta y sin editar). Los dos van en Acciones,
  Lugares y Configuración, y cada uno dice para qué sirve. Los de cada grupo son
  tuyos: los demás miembros eligen los suyos.
- **El Inicio del grupo, en el mismo orden que el personal**: primero lo que hay
  que confirmar y los próximos pagos, después el balance, los accesos, la cuenta
  conjunta, el mes y los últimos movimientos.
- **Tus próximos pagos incluyen los de tus grupos**: el calendario y la tarjeta
  del Inicio personal muestran también lo que vence en tus grupos, con el nombre
  del grupo. El calendario de cada grupo sigue con lo del grupo.
- Lo que tenés que confirmar de un grupo (pagos y cobros) aparece también en el
  Inicio de ese grupo.

## [1.12.2] - 2026-11-02

### Agregado

- **Las plantillas del grupo traen tu cuenta**: al cargar una, Mango elige la
  última cuenta con la que pagaste esa categoría en el grupo (o, si nunca la
  pagaste, la última que usaste ahí) y te dice cuál. Cada uno ve la suya.
- Íconos nuevos para categorías: comida, transporte, taxi, inteligencia
  artificial y facturas. Así una categoría madre y sus hijas no comparten ícono.

### Arreglado

- **Categorías** (la personal) mostraba también las categorías de tus grupos,
  mezcladas y repetidas. Ahora muestra solo las tuyas; las de un grupo siguen en
  los Ajustes de ese grupo.
- Al crear una recurrente personal se ofrecían también las categorías de los
  grupos.

## [1.12.1] - 2026-11-02

### Agregado

- **Tu nombre en cada grupo** (0035): en Ajustes del grupo, tocá el lápiz al lado
  de tu nombre y elegí cómo te llaman en ese grupo ("Mamá" en Familia, "Fefi" en
  Casa). Lo ven todos los del grupo: en los gastos, el balance y los avisos. En
  tus otros grupos no cambia, y si lo dejás vacío vuelve tu nombre de Mango.
  Cada uno cambia solo el suyo.

## [1.12.0] - 2026-10-30

### Agregado

- **El total de cada día** en Movimientos, a la derecha de la fecha: cuánto
  entró y salió ese día (sin contar transferencias), en cada moneda. En un grupo,
  cuánto gastó el grupo.
- **Avisos que dicen qué pasó**: al guardar un movimiento ("Gasto de $ 1.500,00
  guardado en Casa, en septiembre de 2026"), al cargar las recurrentes vencidas,
  al archivar, borrar o saldar algo. Algunos traen "Ver" o "Deshacer".
- **Todo lo del grupo a un toque**: los accesos del grupo suman Sacar plata,
  Calendario y "Más", con presupuesto, estadísticas, plantillas, categorías,
  etiquetas, miembros y ajustes. En la computadora, la barra lateral del grupo
  muestra lo del grupo.
- **Si un cambio no se pudo guardar en el servidor**, una franja roja arriba lo
  avisa y te lleva a ver por qué, explicado en palabras.
- **Cerrar un movimiento a medio cargar pregunta** antes de descartarlo.
- Si se te venció la sesión, el inicio de sesión te lo dice.

### Cambiado

- **Las pantallas aparecen enteras**: Inicio (personal y del grupo) espera a
  tener todos sus números y aparece de una vez, con un fundido suave. Ya no se ve
  un número que al instante cambia por otro.
- **El logo está arriba a la izquierda en todas las pantallas**, también dentro
  de un grupo.
- **Todas las pestañas tienen el mismo ancho y los mismos márgenes**: pasar de una
  a otra no mueve nada de lugar.
- Al guardar un movimiento de otro mes, la lista se abre en ese mes.
- Lo que no se puede hacer sin conexión (adjuntar, exportar) se apaga y dice por
  qué antes de tocarlo. Sin conexión, Movimientos dice cuántos cambios faltan
  subir.
- Al cambiar el espacio de un movimiento, se explica por qué se quitaron la
  categoría o las etiquetas.
- Los errores dicen qué hacer, no un código.
- Quien dejó un grupo aparece como "Ex miembro".

### Corregido

- Un movimiento recién cargado no contaba en los saldos hasta que se subía al
  servidor.
- En pantallas de 360 px, el botón de calendario de Movimientos se salía por la
  derecha.
- Un movimiento que ya no existe quedaba en "Cargando…" para siempre.
- Algunos cambios que el servidor rechazaba se daban por guardados.
- Dejar en cero el tope de una categoría del grupo lo borraba sin avisar.

## [1.11.0] - 2026-10-30

### Agregado

- **La tarjeta de crédito es una cuenta** (0034). Su marca, los últimos 4, el día
  de cierre, el de vencimiento y el límite se cargan en la tarjeta misma. Si
  comprás en dólares, la tarjeta tiene un saldo aparte en dólares: un gasto con
  la tarjeta en dólares va solo a ese saldo, sin pedir el monto debitado.
- **Cada tarjeta tiene su hoja**: tocala en Cuentas y ves cuánto debés en cada
  moneda, cuánto vence del último resumen y cuánto te queda disponible.
- **Pagar la tarjeta**, desde cualquier cuenta: todo o solo el resumen, o la parte
  que quieras con la calculadora. Los pesos y los dólares se pagan por separado;
  los dólares se pueden pagar con pesos (propone el monto con el dólar tarjeta y
  lo corregís con lo que cobró el banco). Antes de pagar, la hoja dice qué se va
  a anotar y cuánto te queda.
- **Compras en cuotas**: en un gasto con tarjeta elegís las cuotas y Mango te dice
  cuánto es cada una. La compra cuenta entera ese día; las cuotas dicen en qué
  resumen entra cada parte.
- **El recordatorio del vencimiento de una tarjeta** ofrece "Pagar la tarjeta": lo
  pagás desde ahí y el vencimiento queda marcado.

### Cambiado

- **Los medios de pago se fueron.** Para gastar con la tarjeta, elegís la tarjeta
  como cuenta. Ya no está la pantalla Medios de pago ni el campo en el alta, las
  plantillas, las recurrentes o al saldar un pago del grupo. Lo que tenías en un
  medio de tarjeta de crédito pasó solo a su cuenta (datos y "Avisarme").
- **"Avisarme" de una tarjeta** sigue a la cuenta de la tarjeta: si cambiás su día
  de vencimiento, el recordatorio se corre solo.

## [1.10.0] - 2026-10-21

### Agregado

- **Ajustar el saldo de una cuenta**, como en Money Manager (0033): en Cuentas,
  tocá la cuenta y "Ajustar saldo". La calculadora arranca en el saldo que
  calcula Mango; escribí el que de verdad tiene (o hacé la cuenta) y la
  diferencia queda como un ingreso o un egreso "Ajuste de cuenta". Para el saldo
  negativo de una tarjeta, la calculadora tiene la tecla "±".
- **Cuentas muestra el saldo de hoy** de cada una.
- **Íconos nuevos** para las categorías: carnicería, verdulería, panadería,
  quesería, helado, agua, gas, expensas, muebles, psicología y suscripciones.

### Cambiado

- **El usuario no distingue mayúsculas**: "Ana" y "ana" son el mismo para
  entrar, y ya no se pueden crear los dos.

### Corregido

- Al iniciar sesión, un `_` o un `%` en el usuario funcionaban como comodines.

## [1.9.0] - 2026-10-20

### Cambiado

- **Un diseño más limpio, más cerca de las apps de Apple.**
  - Las tarjetas y las listas ya no tienen borde: se separan del fondo con una
    sombra suave (en oscuro, por ser más claras). Lo de adentro de una tarjeta va
    con líneas, nunca con otra tarjeta.
  - Los botones secundarios son de relleno suave, sin borde. La calculadora,
    como la del iPhone: números en gris, operaciones en tinte y el "=" en
    amarillo.
  - **Un solo amarillo por pantalla**: crear algo en una lista (una cuenta, una
    meta, un recordatorio) es el **+** de arriba a la derecha.
  - **Ajustes** es una lista como la del iPhone, con un ícono chico por fila.
  - Los colores de gasto, ingreso, transferencia y pendiente están parejos entre
    sí; en oscuro, el verde ya no encandila.
- **Tocar una fila la edita**: en Cuentas, Categorías, Medios, Etiquetas, Metas,
  Deudas y Cotizaciones. Archivar y eliminar están al pie de la edición (con el
  mouse, también sobre la fila). Las categorías ahora se pueden renombrar.
- **Una deuda se abre en su hoja**: ahí se salda, se pide el aviso del
  vencimiento y se elimina. "Avisarme" de una tarjeta pasó a su edición.
- **Arriba de cada pestaña, una sola fila**: el espacio a la izquierda y lo de
  esa pantalla a la derecha. En Movimientos, "Sincronizado" (antes "Al día").
- **Estadísticas**: la moneda y el modo van en un solo botón, "ARS · Global";
  debajo queda solo el período.
- **Movimientos**: el grupo va en la línea de abajo (la fila ya no crece a tres
  líneas), y una categoría sin ícono muestra el de etiqueta en vez de una flecha.
- **Cobros por confirmar**: la cuenta y la categoría, una debajo de la otra.
- **Más fluido**: las filas responden al toque, las pantallas que se abren desde
  otra suben suavemente, "Cómo se llegó a esto" se despliega, un cobro o pago
  confirmado se cierra antes de irse de la lista y el movimiento recién cargado
  se resalta un instante. Con "reducir movimiento" en el teléfono, nada de esto.

### Corregido

- **La manija de las hojas no se veía**, y otros fondos y bordes tenues (los no
  leídos de la campanita, lo elegido en los filtros) nunca se dibujaban.
- **Con un sobre cerrado, el teclado entraba igual a sus controles**.
- **El gráfico de anillo** mostraba una muesca con una sola categoría.
- **El interruptor apagado** casi no se veía sobre una tarjeta blanca.

## [1.8.0] - 2026-10-19

### Agregado

- **Pagos en conjunto** (0032): un gasto del grupo ahora dice **quién pagó**.
  - "Lo pagué yo", como siempre, o **"Entre varios"**: cuánto pusiste vos, cada
    miembro y la cuenta conjunta. Sirve también para cargar un gasto que pagó
    otro (tengo el ticket, no puse nada).
  - A cada uno que puso plata le llega un **"Pago por confirmar"**: en el Inicio,
    en la campanita y en el teléfono. Elige de qué cuenta salió, con la última
    que usó ya elegida; en Android, con el botón "Pagada con Efectivo" del aviso.
  - **"No la pagué"** va abajo, se puede deshacer durante 30 segundos, y recién
    después le avisa a quien lo cargó. El gasto queda "en revisión", y la
    respuesta se cambia cuando quieras desde el gasto.
  - El balance del grupo lo cuenta desde que se carga. Lo que puso la conjunta
    no es deuda de nadie.
  - Lo edita quien lo cargó. Si cambia lo que puso otro, se le vuelve a pedir
    que lo confirme; si lo borra, se borran los pagos de los demás, con aviso.
  - En lo personal (la lista, el Inicio, las estadísticas) cada uno ve lo que
    puso, no el total.

### Corregido

- **Las cotizaciones se traen apenas arranca el servidor.** Con heimdall recién
  prendido, la tarea de cada hora esperaba una hora para la primera vuelta.

## [1.7.0] - 2026-10-12

### Agregado

- **Los dólares argentinos, solos y con su historia** (0031): oficial, MEP, blue
  y tarjeta, el valor de venta, día por día desde hace dos años (o desde tu
  primer movimiento, si es más viejo).
  - Las demás monedas van contra el dólar, con el Banco Central Europeo; el peso
    uruguayo y el chileno, con el oficial del BNA.
  - Se actualizan solas cada hora, aunque nadie abra la app.
- **Cada moneda elige con qué dólar se convierte**, MEP por defecto, en
  Cotizaciones. Ahí ves cuánto vale hoy, cuánto daría con cada dólar y un gráfico
  de cómo vino (mes, 3 meses, año o todo).
  - Lo que pagaste de verdad se carga a mano y gana en su fecha. "A mano" pasa
    la moneda entera a lo que cargues vos.
  - Cambiar la moneda base no obliga a regenerar nada.
- **Elegir qué avisos llegan a cada dispositivo**, en Ajustes › Notificaciones:
  Vencimientos, Gastos del grupo y Grupos.
- **Avisos nuevos:**
  - "Gasto nuevo", cuando alguien carga un gasto del grupo en el que tenés parte,
    con cuánto te toca;
  - "Se pasaron del tope", una vez, cuando lo gastado en una categoría del grupo
    pasa su tope del mes;
  - "Te sacaron del grupo".
- **Etiquetas del grupo**, en Ajustes del grupo. Un gasto del grupo usa las del
  grupo, y uno personal, las tuyas.
- **Ver y corregir un cambio rechazado** antes de reintentarlo, o volver a lo
  que se subió primero.

### Cambiado

- **El CSV** trae la fecha como en la app (dd/mm/aaaa) y la hora en una columna
  aparte, las dos en hora de Argentina.
- El tope del presupuesto del grupo cuenta solo los gastos en su moneda.
- Las cotizaciones automáticas no se editan ni se borran: son las mismas para
  todos. Para otro valor, se carga una a mano.

### Corregido

- **Borrar algo dos veces** (desde dos dispositivos, o en un reintento) ya no
  termina en "Rechazados". Borrar la cuenta de un medio de pago tampoco.
- Reintentar lo rechazado va en el orden en que se cargó, no al revés.
- Abrir la app ya no pisa los avisos que se eligieron para el dispositivo.
- En el CSV, la categoría de un gasto del grupo y la cuenta conjunta salían
  vacías, y lo cargado a la noche aparecía con la fecha del día siguiente.
- Un movimiento de las 22 del 31 se convertía con el dólar del 1.
- El lector de pantalla anuncia lo elegido en los selectores ("Cuenta,
  Efectivo"). Los títulos de cada día de Movimientos siguen el orden de la
  página, y el detalle de un movimiento en el panel de escritorio (personal o del
  grupo) ya no repite el título principal.
- El cuadro que aparece al tocar un gráfico se lee en el tema oscuro.

### Quitado

- La columna `users.email`: el ingreso es por usuario desde la fase 3a.

## [1.6.1] - 2026-10-12

### Corregido

- **Los avisos llegan a horario.** Salían con prioridad normal, y un Android en
  reposo los podía retener minutos u horas. Ahora salen con urgencia alta, la
  que se usa para lo que tiene hora.

## [1.6.0] - 2026-10-09

### Agregado

- **Recordatorios de grupo** (0030): "Casa: vencen las expensas".
  - Avisan a todos los miembros, y cualquiera lo marca pagado o carga el pago,
    que queda como gasto del grupo. Se frena para todos, y el calendario dice
    quién lo pagó.
  - "Más tarde" calla solo a quien lo pidió: a los demás les sigue avisando.
  - Los edita o borra cualquier miembro.
  - El grupo tiene su calendario, en el acceso **"Calendario"** del Inicio del
    grupo (en lugar de "Categorías", que sigue en Ajustes del grupo), y su
    tarjeta "Próximos pagos".
- **Plantillas de grupo**: gastos que se repiten en el grupo, con su categoría y
  sin cuenta (cada uno paga con la suya). Se administran en **Ajustes del
  grupo**, y el alta del grupo las ofrece.
- **"Avisarme" en tarjetas y deudas**: la campana de una tarjeta de crédito
  (Medios de pago) o de una deuda con fecha arma el recordatorio, y lo mantiene
  al día.
  - Si cambiás el día de vencimiento de la tarjeta o la fecha de la deuda, se
    corre solo. Saldar la deuda lo marca pagado, y borrar la tarjeta o la deuda
    lo borra.
  - El vencimiento de una deuda se responde con **"Saldar la deuda"**.
- **Las recurrentes en el calendario**, como información: lo que viene de cada
  regla, con "se carga solo".
- **Editar un medio de pago** (antes solo se creaba) y **editar una
  plantilla**.
- `docs/recordatorios.md`: el formato de los recordatorios, para la ingesta.

### Corregido

- **Una recurrente del 31 se quedaba en el 28** después de febrero. Ahora vuelve
  al día de la regla (31/1 → 28/2 → 31/3).
- **Una plantilla con una categoría o una cuenta que no correspondía se perdía
  sin aviso** al subirla. Ahora se valida, y si no corresponde queda en
  "Rechazados" con el motivo.
- En Medios de pago, el nombre y el detalle de una tarjeta ya no se cortan en el
  teléfono.
- **Un "Más tarde" hecho sin conexión ya no deshace un pago** que se marcó
  mientras tanto desde otro dispositivo (venía de la 1.5.0) o, ahora, desde otro
  miembro del grupo.

## [1.5.1] - 2026-10-08

### Cambiado

- **Los avisos van a cualquier hora.** Se sacó la franja de 8 a 22: los avisos,
  el seguimiento y "Más tarde" salen a la hora que elijas, aunque sea de noche.
- **Todas las fechas se ven como dd/mm/aaaa** ("12/10/2026"), en la app y en
  los avisos.
  - Calendario de pagos: la fecha encabeza cada vencimiento ("12/10/2026 ·
    lunes, en 8 días"), en lugar del chip "12 OCT".
  - Movimientos (los títulos de cada día y el filtro por día), Inicio,
    Recurrentes y el período de Estadísticas ("Lunes 14/09/2026", "05/10/2026
    al 11/10/2026").
  - Los meses ("Octubre de 2026") siguen con su nombre. El eje del gráfico de
    Estadísticas va como dd/mm, para que entre en el teléfono.

### Corregido

- Deudas y metas mostraban la fecha como "2026-10-20". En Deudas, además, la
  fecha quedaba cortada en el teléfono.

## [1.5.0] - 2026-10-08

### Agregado

- **Calendario de pagos** (0030): anotá lo que tenés que pagar (alquiler,
  tarjeta, expensas) con su vencimiento y su repetición, como en Samsung
  Reminder.
  - Repetición: no se repite, todos los días, semanas (en los días que elijas),
    meses (el día D, o el primero o el último lunes…) o años. Para siempre, unas
    veces o hasta una fecha.
  - Si vence sábado o domingo, se elige si queda ese día, pasa al lunes o se
    adelanta al viernes.
  - Está en **Más › Calendario de pagos**: lo vencido sin marcar, lo de hoy, lo
    de los próximos 30 días y más adelante.
  - Cada vencimiento se responde con **"Cargar el pago"** (abre el alta con la
    plantilla del recordatorio y queda vinculado al movimiento), **"Ya lo
    pagué"**, **"Más tarde"** u **"Omitir"**, y se puede deshacer.
  - El Inicio muestra **"Próximos pagos"** cuando hay algo vencido o que vence
    en la semana.
- **Avisos de los vencimientos** (0030), por push y en la campanita.
  - A la hora que elijas, uno o varios por vencimiento (por defecto, el mismo
    día a las 9). Nunca entre las 22 y las 8.
  - Si no respondés, sigue preguntando una vez por día (3 días, o hasta que
    respondas).
  - Tocarlo abre ese vencimiento.
- **"Más tarde"**: en 1 hora, en 3, mañana o el lunes a las 9, o cuando
  elijas.
- **Botones en el aviso de Android**: **"Ya lo pagué"** y **"Más tarde"**
  responden sin abrir la app. El botón "Más tarde" usa la opción nueva de
  **Ajustes › Notificaciones** (3 horas si no elegís otra).

## [1.4.0] - 2026-10-03

### Agregado

- **Avisos push** (0029): los avisos de la campanita también llegan con la app
  cerrada. Se prenden por dispositivo en **Ajustes › Notificaciones**, que tiene
  un botón para mandar un aviso de prueba. Cada aviso dice a qué grupo pertenece
  ("Casa · Te registraron un pago"), usa el logo de Mango y al tocarlo abre su
  pantalla. En iPhone, con la app instalada en la pantalla de inicio.
- **Planificador en el servidor** (0029): manda los avisos apenas se crean y pide
  la cotización del día de cada usuario aunque nadie abra la app. Con el servidor
  apagado no hay push: los avisos esperan en la campanita, y lo de más de 48
  horas no sale al volver.
- Para el push, el servidor necesita claves VAPID (`.env.example`). Se generan
  con la imagen del backend, sin mostrarlas. Sin claves, todo sigue como antes.

### Cambiado

- Los títulos de los avisos de grupo empiezan con el nombre del grupo.
- Los montos de los avisos se arman con enteros, sin pasar por punto flotante
  (regla 1).

## [1.3.0] - 2026-10-03

### Agregado

- **Reintegros de grupo** (0026, etapa 3): lo que te devuelve alguien de un grupo
  ya no infla tus ingresos. Estadísticas y la tarjeta de Resumen lo muestran en
  su propia línea ("Reintegros"), y el resultado no cambia. Se reconoce por el
  vínculo con el pago, así que cuentan también los cobros que ya habías
  confirmado con otra categoría.
- Los cobros por confirmar llegan con la categoría **"Reintegros de grupo"** ya
  puesta: solo hace falta elegir la cuenta. Es una categoría del sistema: se
  puede renombrar, no borrar.

### Cambiado

- **La app se actualiza sola al salir o al bloquearse** (0028). Busca versión
  nueva al volver a primer plano y cada media hora, y recarga solo cuando no se
  pierde nada: con la app oculta o en la pantalla del PIN. Antes, en Android, un
  deploy tardaba una o dos aperturas de cero en verse.
- **PowerSync fijo en la 1.26.1** (con su digest), en vez de `latest`: un deploy
  ya no puede traer una versión nueva que rompa la sincronización.

### Arreglado

- **El bloqueo por inactividad se podía esquivar en Android**: con la app en
  segundo plano el temporizador se congelaba, y al volver se reiniciaba aunque
  hubieran pasado horas. Ahora se mide el tiempo transcurrido.

## [1.2.0] - 2026-10-02

### Agregado

- **El "+" carga en el espacio donde estás** (0026, etapa 2): dentro de un grupo,
  el gasto sale compartido, con las categorías, la cuenta conjunta y el reparto
  del grupo. El formulario dice **"Se carga en ● Casa"** y se cambia ahí mismo.
  Al guardar, vas a Movimientos del espacio donde quedó.
- **Poner y sacar plata** de la cuenta conjunta: una transferencia con la
  conjunta ya elegida. Si el grupo no tiene una, primero se ofrece crearla. Los
  aportes y retiros aparecen en la historia del grupo.
- **Accesos del Inicio del grupo**: Saldar (directo al pago si hay una sola deuda
  que te toca), Poner plata, Miembros y Categorías.
- **Tarjeta de grupos en el Inicio personal** ("Casa: Beto te debe $X ›"), con la
  misma línea en el selector de espacio.
- **Reparto por partes** ("2 a 1") y **reparto por defecto del grupo** (Casa
  60/40), como Splitwise (0027): cada gasto nuevo del grupo arranca con él y se
  puede cambiar al cargarlo. Se configura en Ajustes del grupo.
- **Detalle en un panel al lado de la lista** en escritorio: la lista queda a la
  vista con su mes y sus filtros, y la fila abierta, marcada.
- **Filtros de Movimientos en una hoja** en el teléfono: la búsqueda a la vista,
  el resto en "Filtros (n)" y los activos como chips que se quitan.
- Las **tarjetas de cuenta del Inicio** llevan a los movimientos de esa cuenta.

### Cambiado

- **Barra móvil: Inicio · Movimientos · + · Presupuesto · Estadísticas**. Grupos
  salió: se entra con el selector de espacio ("Administrar" lleva a la lista).
- **Todos los filtros de Movimientos van en la dirección**: volver de un
  movimiento deja la lista como estaba.
- **Escala tipográfica de DESIGN.md**: cuerpo 15 px, secundaria 13, título 24 y
  monto destacado 32.
- **44 px en el teléfono** para botones, campos, desplegables, controles
  segmentados e interruptores.
- El **borde de los campos** llega a 3:1 de contraste en todos los temas.
- `Segmentado` es un grupo de opciones para el lector de pantalla y se maneja con
  las flechas del teclado.
- El desbloqueo biométrico es un interruptor.

### Arreglado

- **Un gasto cargado sin conexión rompía las pantallas del grupo** (y se veía
  como ajeno) hasta que sincronizaba: ahora se guarda con su dueño desde el
  principio. Lo mismo para una cuenta nueva, que no aparecía en Cuentas.
- **El reparto por porcentaje usaba punto flotante** y podía darle un centavo a
  alguien con 0 %: ahora es entero, por el método del mayor resto.
- **Montos en monedas sin decimales (JPY, CLP)**: la calculadora los convertía
  con la moneda base (guardaba 100 veces lo tipeado), y al editar un movimiento,
  un reparto, un tope, un pago o una deuda el campo mostraba un monto 100 veces
  más chico, que al guardarse lo corrompía. Ahora cada campo se llena y se lee
  con los decimales de su moneda, sin punto flotante.
- En el escritorio, **Escape en un selector abierto sobre el alta cerraba los
  dos** y se perdía lo cargado. Los modales ahora llevan el foco adentro, lo
  retienen y lo devuelven al cerrar.
- La calculadora tomaba las teclas de un selector abierto encima: **Escape
  borraba el monto** y Enter no activaba Guardar.
- La historia del grupo mostraba **el día equivocado** para lo cargado después de
  las 21 (usaba la fecha UTC). Lo mismo en las fechas de avisos y rechazados.
- El panel de detalle se iba de la vista al bajar por la lista: el escritorio
  scrollea el contenido, no la página entera.
- Las anclas de Ajustes del grupo (Miembros, Categorías) llegan a su sección.
- Un enlace a una cuenta, categoría o etiqueta borrada ya no filtra la lista por
  algo invisible.
- Los montos no se parten en dos líneas en columnas angostas.
- El alta muestra un esqueleto hasta la primera sincronización, en vez de "No
  tenés cuentas".
- El header de escritorio ya no dice "Finanzas".

## [1.1.0] - 2026-10-01

### Agregado

- **Espacios** (0026, etapa 1): Personal y cada grupo tienen las mismas
  pantallas —Inicio, Movimientos, Presupuesto y Estadísticas— y se pasa de uno a
  otro con un **selector** siempre a la vista (arriba de cada pantalla en el
  teléfono, arriba de la barra lateral en la compu). Cambiar de espacio deja en
  la misma sección.
- **Movimientos del grupo**: gastos y pagos entre miembros intercalados por
  fecha, con "pagó Beto · tu parte $X", navegación por mes y filtros por quién
  pagó y categoría. Un pago se abre en una hoja con **Deshacer**.
- **Gasto ajeno en solo lectura**: monto, categoría, quién pagó, reparto, fecha
  y comercio. Solo lo edita quien lo cargó.
- **Inicio del grupo**: cómo quedás y cómo saldar, el gasto del mes contra los
  topes, la cuenta conjunta y lo último que pasó.
- **Ajustes del grupo**: nombre, color, miembros (con nombre y dueño) y
  categorías, fuera de las pantallas de uso.

### Cambiado

- **Direcciones unificadas**: un grupo vive en `/grupos/<grupo>` y sus
  secciones en `/grupos/<grupo>/movimientos`, `…/presupuesto`, `…/estadisticas`
  y `…/ajustes`, con los mismos nombres que lo personal. El presupuesto personal
  pasa de `/presupuestos` a `/presupuesto`. No quedan rutas viejas: una dirección
  desconocida lleva a Inicio.
- **El mes y los filtros van en la dirección** (`?mes=2026-09`): entrar a un
  movimiento y volver deja la lista en el mismo mes.
- La pantalla única del grupo (ocho bloques apilados) se repartió en las
  pantallas del espacio.

### Arreglado

- **Borrar un movimiento pide confirmación**, como el resto de lo que elimina
  (DESIGN.md 7). Antes se borraba con un toque.
- Volver, guardar o borrar desde el detalle de un movimiento regresa a la lista
  de donde se vino, con su mes; si se entró directo, a Movimientos del espacio
  actual (antes, borrar desde un grupo llevaba a lo personal).

## [1.0.1] - 2026-10-01

### Arreglado

- **Presupuesto del grupo**: un grupo recién creado mostraba las ~20 categorías
  de su árbol por defecto con "$ 0 · poner tope", como si tuviera presupuestos
  armados. Ahora muestra solo las categorías con tope y, sin ninguno, un estado
  vacío con **Agregar tope** (categoría + monto). No se había creado ningún
  presupuesto: era solo lo que mostraba la pantalla.

## [1.0.0] - 2026-10-01

Primera versión numerada: la que ya está en uso diario en el homelab.

### Incluye

- **Finanzas personales**: cuentas, medios de pago, categorías de dos niveles,
  etiquetas, presupuesto por sobres, recurrentes, plantillas, metas de ahorro,
  deudas y préstamos, adjuntos y multimoneda.
- **Compartido**: grupos con su propia taxonomía, reparto estilo Splitwise,
  saldar deudas, cuenta conjunta, presupuesto del grupo y notificaciones in-app.
- **Local-first**: base en cada dispositivo con PowerSync; lo del grupo, en sus
  propias tablas locales (0021).
- **PWA**: instalable, con atajos del ícono (0023) y accesos de Inicio elegibles
  (0024).
- **Self-hosted**: imágenes en GHCR, una sola puerta de entrada y respaldos
  diarios verificados (0020).
