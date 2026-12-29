# 0038 - Ingesta por correo y reglas

Estado: aceptada, sin implementar. Amplia ESPECIFICACION 4.
Fecha: 2026-12-28

## Contexto

Mango tiene que ser la fuente de verdad de la disponibilidad, y hoy eso depende
de conciliar a mano contra los extractos. n8n ya lee una casilla y parsea las
alertas de Visa (workflow "Mango IMAP sorter"), pero no le manda nada a Mango.

## Decision

**Canal.** Los avisos del banco se reenvian a una **casilla aparte**, solo para
Mango; n8n la lee por IMAP. Un parser por remitente, en n8n (el de Visa ya
existe). Avisos: push de Mango y ntfy (ya configurado en n8n). **Sin IA por
ahora.**

**Endpoint.** `POST /api/v1/transactions/import`, con un **token de servicio por
usuario**, revocable, solo desde la red local. n8n manda campos planos: id del
correo (y autorizacion o referencia si hay), fecha con hora, monto en centavos y
moneda, tipo (compra, rechazo, devolucion, transferencia, reintegro, debito
automatico, ingreso), de donde salio (ultimos 4 de la tarjeta, CBU o alias) y el
comercio o contraparte tal como vino. Opcionales: pais, ciudad, cuotas, monto
original en el exterior, texto del correo. La API resuelve todo lo demas.

**Identificar la cuenta.** Ademas de los ultimos 4 de las tarjetas de credito,
una cuenta puede tener los de su tarjeta de debito, su CBU y su alias: asi se
reconoce una compra con debito o una transferencia entre cuentas propias.

**Reglas: una sola tabla** (amplia `category_rules`), con un **tipo** que dice
que mira y que hace, para poder editarlas o separarlas a futuro.

- Miran el comercio, la contraparte (nombre o CUIT) o el texto del debito; por
  igualdad, contenido o patron, con prioridad.
- Pueden poner: nombre del comercio, categoria, espacio y reparto (un grupo),
  tipo (el pago de la tarjeta es una transferencia), etiquetas, marcar pagado un
  recordatorio, o ignorar el movimiento.
- **Si una regla resuelve todo, el movimiento se acepta solo**, pero aparece en
  la bandeja como **auto-aceptado** y dice **que regla uso**, con accesos para
  editarla o borrarla.
- **Al corregir algo en la bandeja**, "Recordar para la proxima" viene tildado y
  crea o ajusta la regla.
- **Sin reglas iniciales**: se arman con el uso.

**Pendientes.** Lo que falta (cuenta, categoria) queda pendiente con su motivo
(ESPECIFICACION 4.7) y avisa por push. Nada pendiente nace de una carga manual
(regla 4).

**Duplicados.** Un correo repetido se descarta por su id (y su autorizacion).
Si ya existe un movimiento de la **misma cuenta, mismo monto y fecha a 2 dias o
menos** (cargado a mano, por ejemplo), no se crea otro: se vinculan y el
importado completa lo que faltaba (hora, comercio original). Con mas de un
candidato queda pendiente: "¿cual de estos es?".

**Aviso de lo que entro.** Lo auto-aceptado se dice en el aviso ("entraron 5
movimientos, 4 auto-aceptados") y en la bandeja, marcado como tal.

**Saldo del banco.** Cada cuenta puede tener el ultimo saldo que informo el
banco (cargado a mano, o por n8n si un correo lo trae, como el resumen de la
tarjeta). Cuentas muestra si coincide con Mango o cuanto difiere, con acceso a
Movimientos desde la ultima vez que coincidio. Si difiere, se puede **ajustar
al saldo del banco** (un "Ajuste de cuenta", como el de 0033) o **dejarlo
diferir** y conciliar a mano o por otro medio: nada se ajusta solo.

## Abierto

- Conciliacion por extractos del banco (que pasen por Mango): en el backlog.
- IA para sugerir categoria: mas adelante, siempre sin aplicarse sola.

## Incrementos

1. Token de servicio por usuario, identificadores de cuenta (ultimos 4 de
   debito, CBU, alias) e `import` con duplicados y cuenta resuelta.
2. Reglas: la tabla ampliada con su tipo y acciones; el import las aplica y
   auto-acepta lo que queda completo.
3. Bandeja de pendientes y auto-aceptados: aceptar, corregir con "Recordar para
   la proxima", ver la regla usada y editarla o borrarla; push de lo que entro.
4. n8n: el workflow de Visa manda a `import` y avisa por ntfy lo que no pudo leer.
5. Saldo del banco por cuenta, con "Ajustar al saldo del banco".
6. Parsers de los otros bancos (debitos, transferencias, reintegros, sueldo) y
   vinculo de un debito automatico con su recordatorio.
