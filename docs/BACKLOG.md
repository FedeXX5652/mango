# Backlog

Cosas decididas-para-despues y cabos sueltos. El roadmap por fases vive en
`ESPECIFICACION.md` §7; esto es lo diferido a proposito, para no perderlo.

## Transporte y seguridad de red

- **TLS: ya esta.** En el homelab se entra por **HTTPS con Caddy**
  (`mango.rigr.duckdns.org`), que apunta al unico puerto de la app
  (`MANGO_PORT`, 0020). Lo que queda: que nadie entre por la LAN pelada en HTTP
  (la clave y el token viajarian en claro).
- **No publicar `MANGO_PORT` fuera del tailnet.** La API ya tiene auth (3a), pero
  exponerla a internet es innecesario.

## Auditoria de frontend (2026-09-30, ver 0022)

Lo que quedaba se hizo en la 1.2.0: tarjetas de cuenta a Movimientos filtrado,
escala tipografica de DESIGN.md 3, 44 px en el movil, filtros en hoja, detalle en
panel lateral, borde de los campos a 3:1, `Segmentado` como grupo de radio,
header de escritorio, espaciados en la escala de 4, esqueleto del alta en la
primera sincronizacion y el desbloqueo biometrico como interruptor. El texto
chico deliberado quedo documentado como excepcion (DESIGN.md 3). Queda:

- **Contador de pendientes en la navegacion** (DESIGN.md 7). Cobra sentido con
  la bandeja de pendientes de la fase 2.

## Plan acordado (2026-10-03)

En este orden, cada uno con su version. La fase 2 (ingesta) va al final.

- **1.4.0 - Planificador y push: HECHA** (0029). Un proceso en el backend que
  corre cada minuto (con candado en la base para no duplicar): avisos push
  (Web Push con VAPID; `pywebpush`) y la cotizacion de cada dia. Sin heimdall,
  los avisos se ven dentro de la app al abrirla (nada de alarmas en segundo
  plano). Cada aviso dice a que pertenece y usa el logo con fondo transparente
  (`icon` mango-512, `badge` mango-mono-96). Notification Triggers no sirve:
  Chrome termino su desarrollo y nunca salio a estable.
- **1.5.0 - Calendario de pagos** (0030). **Etapa 1 HECHA** (2026-10-04): el
  calendario, la repeticion y "Cargar el pago". **Etapa 2 HECHA** (2026-10-07):
  los avisos, el seguimiento, "Mas tarde" y los botones de Android. Las fechas se
  calculan con el motor en los dos lados, en vez de materializar los ciclos (0030
  explica por que); un dia habil es solo de lunes a viernes, sin feriados (R1).
  Las etapas 1 y 2 salen como **1.5.0**; la etapa 3 (grupo, tarjetas y deudas,
  recurrentes como informacion, el formato para la ingesta) como **1.6.0**
  (**HECHA** el 2026-10-09), y el
  resto del plan se corre un numero (decidido el 2026-10-08). El indicador de lo
  automatico (A1/A2) y las propuestas de la ingesta (C9) van con la fase 2: hoy
  nada crea recordatorios automaticos.
  Recordatorios (aviso o vencimiento) con
  repeticion tipo Samsung (RRULE propio, sin dependencias, mismos casos de prueba
  en servidor y app), varios avisos por ciclo, seguimiento "¿ya lo pagaste?" hasta
  responder (limitable), zona horaria del
  usuario, botones en la notificacion de Android ("Ya lo pague", "Mas tarde") con
  un permiso de un solo uso. Asociado a una **plantilla** ("Cargar el pago" abre
  el alta con ella; si se borra la plantilla, se desvincula); plantillas de grupo
  para los recordatorios de grupo. "Avisarme" en tarjetas y deudas; recurrentes
  como informacion. Dia habil: se elige al crear, sin opcion preelegida. Lo
  automatico (`origen`) se marca con un indicador chico y discreto, y editarlo
  pide confirmacion y lo pasa a ser del usuario. Formato documentado
  (`docs/recordatorios.md`) para la ingesta. (`recurring_rules.auto_create` ya
  habia salido en la inc 26.)
- **1.7.0 - Fase 4 y los cabos sueltos: HECHA** (2026-10-12, 0031). Dolar
  elegible por moneda (MEP por defecto), serie diaria con historia (ArgentinaDatos
  para los dolares, Frankfurter/BCE para el resto, pivote USD: cambiar la moneda
  base no obliga a regenerar nada) y grafico en Cotizaciones. Con los cabos
  sueltos: borrado idempotente, etiquetas de grupo, rechazados editables, avisos
  por familia y tres avisos nuevos, CSV con fecha local, `users.email` afuera.
- **1.8.0 - Pagos en conjunto: HECHA** (2026-10-19, 0032). Un gasto compartido = total + cuanto puso cada
  uno + cuanto le toca a cada uno. Lo que puso otro le llega como "pago por
  confirmar" (de que cuenta salio); cuenta en el balance desde que se carga; lo
  edita quien lo cargo y cada pagador solo su parte. Rechazar es reversible:
  deshacer al instante, sin boton negativo en la notificacion, y "Cambiar" desde
  el gasto. Queda para despues: entre varios con una cuenta en otra moneda que la
  del gasto (hoy se pide una en la misma moneda).

## PWA: ideas que salieron con los atajos (0023)

- **Grupo favorito** para el atajo del grupo, si "el ultimo abierto" no alcanza
  (varios grupos de uso parejo).
- **`share_target`**: compartir la foto de un ticket a Mango desde la galeria y
  que abra un movimiento nuevo con el adjunto (los adjuntos ya existen, fase 5).
- **`screenshots`** en el manifiesto: Android y Chrome de escritorio muestran un
  dialogo de instalacion mas rico con capturas.
- **App nativa de Android** (descartada por ahora, 2026-10-03): seria la unica
  forma de tener alarmas locales exactas sin servidor.
- **Suscribir el calendario del telefono** (.ics) a los recordatorios: alarmas
  locales exactas sin heimdall, pero sin botones ni enterarse a tiempo de que se
  pago. Para mas adelante.

## Cabos sueltos

- **Espacios personales aislados** (0026): un emprendimiento separado de lo
  personal = un grupo de una sola persona con su cuenta comun, fondeada con plata
  propia. Evaluar despues de los espacios de grupo (y si hace falta una vista
  "Todo" que sume patrimonios).
- **Conciliacion por extractos** (2026-12-28, ver 0038): que los extractos del
  banco (planillas de los bancos y PDF del resumen de la tarjeta) pasen por
  Mango con el mismo `import`: lo que ya esta se vincula, lo que falta entra por
  las reglas o queda pendiente, y el saldo final queda como saldo del banco. Hoy
  se hace a mano con `privado/conciliar/`.
- **Copia de los backups fuera del servidor** (2026-12-21): los manuales y los
  automaticos viven en el mismo disco que la base; si ese disco falla se pierde
  todo. Copiarlos a otra maquina, disco externo o nube. Ademas, el automatico
  corre al arrancar y cada 24 h, asi que con el servidor apagado de noche quedan
  dias sin respaldo: evaluar un horario fijo o respaldar al prender. La
  restauracion se verifico entera ese dia (todos restauran).

## Plan 1.11.0 a 1.15.0 (2026-10-30, ampliado el 2026-11-02)

- **1.11.0 - Tarjeta es una cuenta** (0034): tarjeta de credito como tipo de
  cuenta con brand, last4, closing_day, due_day, credit_limit; saldo en otra
  moneda como cuenta secundaria (parent_account_id); pagar tarjeta desde
  cualquier cuenta, segmentado por moneda; cuotas (installments); "lo que
  vences" (resumen) y disponible; "Avisarme" sigue la cuenta, no el medio;
  migracion de medios de pago tarjeta a sus cuentas. Medios de pago en retiro
  (servidor sigue aceptando 1.10; interfaz no los usa).
- ~~**1.12.0 - Pulido**~~ (hecho): resumen del dia en Movimientos; logo en
  todos los encabezados; `PantallaLista` (enmienda de 0008); accesos del grupo
  con "Más" y barra lateral del grupo; anchos y ritmo entre pestañas; avisos
  (`anunciar`), franja de rechazados, errores en palabras.
  - Quedo de la revision didactica, para mas adelante: el editor de reparto que
    se reabre en otro modo del que se guardo; ofrecer la huella justo despues de
    crear el PIN; el error al no poder leer una cuenta compartida; probar a mano
    las escrituras que no paso la sonda (metas, deudas, cotizaciones a mano).
- ~~**1.12.1 - Nombre por grupo**~~ (hecho, 0035): cada miembro elige como se
  llama en cada grupo; lo edita cada uno para si y lo ve todo el grupo.
- ~~**1.12.2 - Categorias y plantillas del grupo**~~ (hecho): Categorias
  personal sin las del grupo; la plantilla del grupo propone la ultima cuenta de
  quien paga (enmienda de 0030); iconos nuevos para madres e hijas.
- ~~**1.13.0 - Coherencia, Inicio y Accesos**~~ (hecho): accesos iguales en los
  dos espacios, editables por persona y por grupo (enmienda de 0024); Inicio
  del grupo en el orden del personal; lo personal muestra los pagos de los
  grupos (G1 cambiado, 0030).
- ~~**1.14.0 - Montos y categorias**~~ (hecho): `SelectorCategoria` con
  frecuentes y madres como titulo; `CampoMonto` con la calculadora del alta en
  todos los montos (tambien los chicos de una fila); comercios sugeridos por
  uso; `CampoNota`.
- ~~**1.15.0 - Herramientas del grupo**~~ (hecho, 0036): plantillas,
  recurrentes y metas son la misma pantalla en los dos espacios. La recurrente
  del grupo la paga y la maneja quien la crea; la meta va con una conjunta.
  Deudas quedan personales (lo de entre miembros es el balance).
- ~~**1.15.1 - Comercio y conjunta sin conexion**~~ (hecho): el comercio usa
  `SelectorEntidad` con texto libre (`CampoComercio`, adios `<datalist>`); el
  alta marca `paid_from_group` local.
- **Etiquetas** (a ver con el usuario): propuestas Viaje, Reintegrable,
  Equipamiento, Juntadas.
- **Contraer medios de pago** (posterior): borrar `payment_methods`,
  `payment_method_accounts` y las columnas `payment_method_id` (sin clientes
  1.10). Ver 0034.

## Plan ingesta por correo (2026-12-28, ver 0038) - sigue aca

Orden acordado: el minimo util primero (1 + 3 + 4), las reglas despues,
aprendiendo de lo que se corrige en la bandeja.

1. **Token de servicio por usuario + `import`**: token revocable, solo red
   local; identificadores de cuenta (ultimos 4 de debito, CBU, alias);
   `POST /api/v1/transactions/import` con duplicados (id del correo y
   autorizacion; misma cuenta, mismo monto, fecha a 2 dias o menos) y cuenta
   resuelta. Lo que no resuelve queda pendiente con su motivo.
2. **Bandeja** de pendientes y auto-aceptados: aceptar, corregir con "Recordar
   para la proxima" (tildado), ver la regla usada y editarla o borrarla; push de
   lo que entro ("5 movimientos, 4 auto-aceptados").
3. **n8n**: "Mango IMAP sorter" (ya parsea Visa) manda a `import`; ntfy si no
   pudo leer. Revisar que "RIGR IMAP" no marque leido antes de que Mango confirme.
4. **Reglas**: ampliar `category_rules` con tipo y acciones (comercio,
   categoria, espacio y reparto, tipo, etiquetas, recordatorio, ignorar); el
   import las aplica y auto-acepta lo que queda completo. Sin reglas iniciales.
5. **Saldo del banco** por cuenta: coincide o difiere; "Ajustar al saldo del
   banco" o dejarlo diferir y conciliar a mano.
6. **Parsers de los otros bancos** (debitos, transferencias, reintegros, sueldo) y
   debito automatico vinculado a su recordatorio. Hacen falta ejemplos reales de
   correos (.eml).

Sin IA por ahora. Cada incremento: agente Sonnet implementa, revision y prueba
en navegador; commit y deploy solo cuando se pide.

## Fases del roadmap que faltan (resumen; detalle en ESPECIFICACION §7)

- **Fase 2 - Ingesta automatica.** n8n lee el correo, postea a la API, cae en la
  **bandeja de pendientes**; reglas por comercio (`category_rules`) y **sugerencias
  de IA** que nunca se aplican solas; deduplicacion. Es el otro pilar del producto
  y esta **entero pendiente** (las tablas existen en el esquema, sin usar).
- **Fase 4: HECHA.** El reparto y la liquidacion en 3b (splits, settlements,
  cobros); los tipos de cambio con historico y el dolar de cada moneda en la
  1.7.0 (0031). Los reportes ya convertian a moneda base desde 0005.
- **Fase 5 - Extras.** HECHA (metas, deudas/prestamos, fechas de tarjeta, adjuntos).
  Pendiente relacionado: **adjuntos offline** (hoy subir/ver necesita conexion) y
  **limpieza de binarios** de adjuntos borrados (hoy queda el archivo en disco).
