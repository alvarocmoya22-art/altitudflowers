# Esquema recomendado para Google Sheets - Altitud Flowers

El dashboard debe usar un Google Sheets con pestañas separadas por proceso. Esto evita mezclar pedidos, producción y cartera en una sola tabla.

Flujo operativo vigente:

`PRODUCCION_CAMPO -> POSCOSECHA -> CONTROL_CALIDAD -> CUARTO_FRIO -> VENTAS_VENDEDORES -> FACTURAS -> ESTADO_CUENTA`

Desde el 20 de agosto de 2026, Poscosecha ya no incrementa directamente el stock. Solo los totales diarios por fecha y variedad con control `APROBADO` o `AJUSTADO` ingresan al inventario vendible.

## Pestañas principales

### CONTROL_CALIDAD
Revision obligatoria entre Poscosecha y Cuarto Frio. Se crea automaticamente al publicar el Apps Script actualizado.

Campos:
`id_control_calidad`, `clave_control`, `id_poscosecha`, `ids_poscosecha`, `fecha_proceso`, `fecha_control`, `semana`, `variedad` `categoria`, `procesadora`, `procesadoras`, `registros_procesados`, `tallos_declarados`, `tallos_70_aprobados`, `tallos_60_aprobados`, `tallos_55_aprobados`, `tallos_50_aprobados`, `nacional_aprobado`, `tallos_aprobados`, `tallos_rechazados`, `estado_calidad`, `controlador`, `motivo_rechazo`, `observaciones`, `creado_en`, `actualizado_en`, `origen`

Cada fila representa un solo control de calidad para una combinacion `fecha_proceso + variedad`. Los campos `ids_poscosecha` y `procesadoras` conservan la trazabilidad de los registros originales sin separar la revision por persona.

Estados permitidos:
`APROBADO`, `AJUSTADO`, `RECHAZADO`

Regla de inventario:
`Stock disponible = tallos aprobados por calidad - tallos vendidos`

### VENTAS_VENDEDORES
Cada fila representa una linea despachada. Ademas de descontar Cuarto Frio, conserva el empaque y su vinculo con la factura del SRI.

Campos:
`id_venta`, `fecha`, `hora`, `vendedor`, `cliente`, `variedad`, `medida_cm`, `tipo`, `bunches`, `tallos`, `precio_unitario`, `total_venta`, `tipo_caja`, `bunches_por_caja`, `cajas_enviadas`, `numero_factura`, `estado_facturacion`, `facturado_en`, `estado`, `observaciones`, `creado_en`, `origen`

Estados de facturacion:
`PENDIENTE`, `FACTURADO`

### DATOS_WEB
Producción diaria o semanal. Es la hoja que ya lee el dashboard actual.

Campos:
`id_registro`, `fecha`, `semana`, `mes`, `mes_num`, `siembra`, `cama`, `variedad`, `tallos_solicitados`, `tallos_cosechados`, `tallos_70`, `tallos_60`, `tallos_55`, `tallos_50`, `nacional`, `basura`, `cumplimiento_pct`, `descarte_pct`, `ingreso_total`, `diferencia_tallos`, `estado_cumplimiento`, `estado_descarte`, `observaciones`

### PEDIDOS
Pedidos de clientes/cargueras.

Campos:
`id_pedido`, `fecha_pedido`, `fecha_entrega`, `cliente_carguera`, `tipo_caja`, `cantidad_cajas`, `color_variedad`, `medida_cm`, `follaje`, `bonches`, `tallos`, `transporte`, `entregado`, `factura`, `estado_pedido`, `observaciones`

### ESTADO_CUENTA
Facturación, cobros y saldos.

Campos:
`id_movimiento`, `fecha`, `cliente`, `concepto`, `descripcion`, `tipo_movimiento`, `numero_factura`, `valor_factura`, `valor_pagado`, `saldo_pendiente`, `estado`, `fecha_vencimiento`, `vendedor`, `observacion`, `url_pdf_factura`, `ids_ventas`, `tallos_enviados`, `bunches_enviados`, `cajas_enviadas`, `detalle_envio`, `fecha_registro`

Al guardar una factura de venta de flor, `ids_ventas` vincula los despachos seleccionados. Esas ventas cambian automaticamente a `FACTURADO` y dejan de aparecer como pendientes.

Estados sugeridos:
`PENDIENTE`, `PAGADO`, `VENCIDO`, `ANULADA`

### PROYECCION_COSECHA
Proyección de cosecha por semana.

Campos:
`semana`, `fecha_inicio`, `fecha_fin`, `mes`, `siembra`, `variedades`, `tallos_brutos`, `descarte_estimado`, `tallos_vendibles`, `observaciones`

### INVENTARIO
Flor disponible para venta o despacho.

Campos:
`fecha`, `color_variedad`, `medida_cm`, `follaje`, `bonches`, `tallos`, `ubicacion`, `estado`, `observaciones`

### NACIONAL
Ventas nacionales.

Campos:
`fecha`, `cliente`, `bonches`, `tallos`, `color_variedad`, `forma_pago`, `valor`, `estado_pago`, `observaciones`

### DESCARTES
Venta de descartes.

Campos:
`fecha`, `numero_tallos`, `numero_bonches`, `variedad`, `cliente`, `valor`, `observaciones`

### NOTAS_CREDITO
Notas de crédito por calidad, anulación u otros motivos.

Campos:
`numero`, `cliente`, `fecha`, `valor`, `factura`, `motivo`, `observaciones`

### CATALOGOS
Listas maestras para evitar escribir nombres diferentes para lo mismo.

Campos:
`variedades`, `clientes_cargueras`, `tipos_caja`, `medidas_cm`, `estados_pago`, `estados_pedido`, `siembras`

## Hojas en uso que este documento no cubria

Las de abajo las usa el sistema hoy. Las secciones de mas arriba son la
recomendacion original de 2026 y varias ya no corresponden: `PEDIDOS`,
`NACIONAL` y `DESCARTES` no existen en la hoja real, y la seccion `INVENTARIO`
de arriba describe **flor disponible**, que es otra cosa que el inventario de
quimicos de aqui abajo. La verdad operativa son los encabezados que declara
`HEADERS_BY_SHEET` en `apps-script-ventas-vendedores.gs`.

Regla que vale para todas: **la primera columna es el id propio de la fila.**
El Apps Script la usa para decidir si una escritura crea o actualiza. Una hoja
que lleva dos columnas `id_` -como `CAJAS_DETALLE`, que lleva `id_linea_caja` e
`id_caja`- se rompe si el id propio no va primero: la segunda linea encuentra la
fila de la primera y la pisa.

### TIPOS_CAJA
Catalogo de cajas. Las capacidades van en **tallos**, no en bunches.

Campos:
`id_tipo_caja`, `tipo_caja`, `nombre`, `largo_cm`, `ancho_cm`, `alto_cm`, `cap_70`, `cap_60`, `cap_55`, `cap_50`, `estado`, `observaciones`, `creado_en`, `origen`

### CAJAS
Cabecera de cada caja armada. Una caja puede llevar varias medidas.

Campos:
`id_caja`, `numero_caja`, `fecha`, `tipo_caja`, `cliente`, `destino`, `tallos_total`, `bunches_total`, `ocupacion_pct`, `detalle`, `id_despacho`, `guia_remision`, `estado`, `responsable`, `observaciones`, `creado_en`, `origen`

### CAJAS_DETALLE
Que hay dentro de cada caja, una fila por medida.

Campos:
`id_linea_caja`, `id_caja`, `numero_caja`, `fecha`, `tipo_caja`, `cliente`, `variedad`, `medida_cm`, `categoria`, `bunches`, `tallos`, `estado`, `creado_en`, `origen`

### GUIAS_REMISION
Despacho de un grupo de cajas. **La guia es la que descarga el cuarto frio**: al
generarla se escriben las salidas en `VENTAS_VENDEDORES` con precio 0, y el
precio se pone despues desde Vendedores.

Campos:
`id_guia`, `numero_guia`, `fecha_emision`, `fecha_inicio_traslado`, `fecha_fin_traslado`, `cliente`, `destinatario_ruc`, `destinatario_direccion`, `punto_partida`, `punto_llegada`, `motivo_traslado`, `transportista`, `transportista_ruc`, `placa`, `documento_sustento`, `ids_cajas`, `total_cajas`, `total_bunches`, `total_tallos`, `estado`, `responsable`, `observaciones`, `creado_en`, `origen`

### ARTICULOS
Catalogo de quimicos. `contenido` es cuanto trae el envase en unidad base: una
funda de 1 kg son 1000 gr. `unidad` es siempre `cc` o `gr`.

Campos:
`id_articulo`, `categoria`, `nombre`, `ingrediente_activo`, `presentacion`, `contenido`, `unidad`, `dosis_sugerida`, `reingreso_horas`, `stock_minimo`, `costo_promedio`, `estado`, `observaciones`, `creado_en`, `origen`

### MOVIMIENTOS_INVENTARIO
El kardex. **El saldo no se guarda en ninguna parte**: se calcula recorriendo
estos movimientos en orden, igual que el stock del cuarto frio. Costeo a
promedio ponderado.

`tipo` entra: `SALDO_INICIAL`, `COMPRA`, `DEVOLUCION`, `AJUSTE_ENTRADA`.
`tipo` sale: `APLICACION`, `SALIDA`, `MERMA`, `AJUSTE_SALIDA`.

Campos:
`id_movimiento`, `fecha`, `hora`, `id_articulo`, `articulo`, `categoria`, `tipo`, `cantidad`, `unidad`, `costo_unitario`, `costo_total`, `lote`, `caducidad`, `documento`, `proveedor`, `id_aplicacion`, `responsable`, `motivo`, `estado`, `observaciones`, `creado_en`, `origen`

### APLICACIONES
Ficha de aplicacion fitosanitaria. Es la unica puerta por la que sale producto
de bodega para fumigar: al guardarla se escriben las salidas del kardex.

Campos:
`id_aplicacion`, `numero_aplicacion`, `fecha`, `hora_inicio`, `hora_fin`, `siembra`, `camas`, `variedad`, `objetivo`, `litros_agua`, `equipo`, `aplicador`, `reingreso_horas`, `reingreso_hasta`, `clima`, `total_productos`, `costo_total`, `estado`, `responsable`, `observaciones`, `creado_en`, `origen`

### APLICACIONES_DETALLE
La mezcla, una fila por producto. `cantidad` es el consumo calculado: la dosis
por los litros de agua.

Campos:
`id_linea_aplicacion`, `id_aplicacion`, `numero_aplicacion`, `fecha`, `id_articulo`, `articulo`, `ingrediente_activo`, `categoria`, `dosis`, `dosis_unidad`, `litros_agua`, `cantidad`, `unidad`, `costo_unitario`, `costo_total`, `lote`, `estado`, `creado_en`, `origen`

## Reglas importantes

- No cambiar los nombres de las pestañas ni de los encabezados.
- Usar fechas reales, no texto libre.
- Usar números sin símbolos: por ejemplo `1328.40`, no `$1.328,40`.
- Registrar porcentajes como decimal o fórmula: `0.95` para 95%.
- Mantener clientes, variedades y estados con nombres consistentes usando la hoja `CATALOGOS`.
- No unir celdas en las tablas de datos.
- No dejar filas de títulos dentro de las tablas, solo encabezados en la fila 1.

## Archivo listo

La plantilla creada para importar o copiar a Google Sheets está en:

`Plantilla_Google_Sheets_Altitud_Flowers.xlsx`

### Categoria A y B

Al procesar, la flor se separa en dos categorias: **A** y **B**. La B tiene menos
calidad pero **se vende al mismo precio**: la categoria sirve para seguimiento
interno, no para facturar. Por eso vive solo en `POSCOSECHA` y `CONTROL_CALIDAD`,
y no llega a cuarto frio ni a ventas, donde partir el stock en dos no aportaria
nada y ensuciaria el selector de despachos.

Adry revisa cada categoria por separado, asi que la clave de agrupacion del
control pasa de `fecha_proceso|variedad` a `fecha_proceso|variedad|categoria`.
Cuando la categoria viene vacia la clave queda como antes, de modo que los
controles anteriores a este cambio se siguen reconociendo y no reaparecen
pendientes.
