// Inventario de quimicos. El saldo de cada producto es el resultado de recorrer
// sus movimientos: aqui no hay ninguna celda que diga "quedan 1200 cc". Las
// salidas por fumigacion no se registran en esta pantalla, nacen de la ficha de
// aplicacion, igual que la guia de remision genera la salida del cuarto frio.
let ARTICULOS_ROWS = [];
let MOV_ROWS = [];
let SALDOS = [];
let KARDEX_ABIERTO = '';
let CONTEO = {};
let GUARDANDO_MOV = false;
let GUARDANDO_CONTEO = false;

const MOV_CAMPOS_POR_TIPO = {
  COMPRA:        ['movEnvasesWrap','movCostoWrap','movProveedorWrap','movDocumentoWrap','movLoteWrap','movCaducidadWrap'],
  DEVOLUCION:    ['movEnvasesWrap','movMotivoWrap'],
  MERMA:         ['movMotivoWrap'],
  AJUSTE_ENTRADA:['movMotivoWrap'],
  AJUSTE_SALIDA: ['movMotivoWrap']
};

function fmtDiferencia(valor) {
  const v = asNumber(valor);
  return `${v < 0 ? '-' : v > 0 ? '+' : ''}${fmtMoney(Math.abs(v))}`;
}

function articuloPorId(id) {
  return SALDOS.find(a => a.id_articulo === text(id)) || null;
}

function articuloEnForm() {
  return articuloPorId($('movArticulo')?.value);
}

function unidadTexto(cantidad, unidad) {
  return `${fmtInt(cantidad)} ${unidad || ''}`.trim();
}

function pintarSelectArticulos() {
  const opciones = SALDOS
    .filter(a => a.estado !== 'INACTIVO')
    .map(a => `<option value="${a.id_articulo}">${a.nombre} · ${a.categoria} · saldo ${fmtInt(a.saldo)} ${a.unidad}</option>`)
    .join('');
  const select = $('movArticulo');
  if (select) {
    const previo = select.value;
    select.innerHTML = opciones;
    if (previo && SALDOS.some(a => a.id_articulo === previo)) select.value = previo;
  }
  [['filtroCategoria', 'Todas'], ['conteoCategoria', 'Todas'], ['catalogoCategoria', 'Todas']].forEach(([id, etiqueta]) => {
    const el = $(id);
    if (!el) return;
    const previo = el.value;
    el.innerHTML = `<option value="">${etiqueta}</option>` +
      ALTITUD_CATEGORIAS_ARTICULO.map(c => `<option value="${c}">${c}</option>`).join('');
    el.value = previo;
  });
}

// Cada tipo de movimiento pide datos distintos: una compra necesita proveedor y
// factura, una merma necesita el motivo y nada mas. Mostrar todo siempre hace
// que nadie llene nada.
function pintarCamposPorTipo() {
  const tipo = text($('movTipo')?.value).toUpperCase();
  const visibles = MOV_CAMPOS_POR_TIPO[tipo] || [];
  Object.values(MOV_CAMPOS_POR_TIPO).flat().forEach(id => {
    const el = $(id);
    if (el) el.hidden = !visibles.includes(id);
  });
}

function pintarResumenMovimiento() {
  const art = articuloEnForm();
  const tipo = text($('movTipo')?.value).toUpperCase();
  const cantidad = asNumber($('movCantidad')?.value);
  const entra = esEntradaInventario(tipo);
  const saldo = art ? art.saldo : 0;
  const despues = entra ? saldo + cantidad : saldo - cantidad;
  const costoEnvase = asNumber($('movCosto')?.value);
  const costoUnitario = art && art.contenido > 0 ? costoEnvase / art.contenido : 0;

  const hint = $('movUnidadHint');
  if (hint) hint.textContent = art ? `en ${art.unidad}` : '';
  const envHint = $('movEnvasesHint');
  if (envHint) envHint.textContent = art && art.contenido ? `de ${art.presentacion} (${fmtInt(art.contenido)} ${art.unidad})` : '';

  if ($('movSaldoActual')) $('movSaldoActual').textContent = art ? unidadTexto(saldo, art.unidad) : '-';
  if ($('movImpacto')) $('movImpacto').textContent = cantidad && art
    ? `${entra ? '+' : '-'} ${unidadTexto(cantidad, art.unidad)}` : '-';
  if ($('movSaldoDespues')) $('movSaldoDespues').textContent = art && cantidad ? unidadTexto(despues, art.unidad) : '-';
  if ($('movCostoTotal')) $('movCostoTotal').textContent = tipo === 'COMPRA' && cantidad && costoUnitario
    ? `${fmtMoney(cantidad * costoUnitario)} (${fmtMoney(costoUnitario)} por ${art.unidad})` : '-';

  const avisos = [];
  if (art && !entra && cantidad > saldo) {
    avisos.push(`<div class="notice bad">No alcanza: en bodega hay ${unidadTexto(saldo, art.unidad)} y estas sacando ${unidadTexto(cantidad, art.unidad)}.</div>`);
  }
  if (tipo === 'COMPRA' && cantidad > 0 && costoEnvase <= 0) {
    avisos.push('<div class="notice warn">Sin costo, la compra entra solo en cantidad y el valor de bodega no se mueve.</div>');
  }
  if (art && art.contenido <= 0) {
    avisos.push(`<div class="notice warn">${art.nombre} no tiene definido el contenido del envase, asi que no se puede convertir envases a ${art.unidad}.</div>`);
  }
  const caja = $('movAvisos');
  if (caja) caja.innerHTML = avisos.join('');

  const boton = $('guardarMovBtn');
  if (boton) boton.disabled = GUARDANDO_MOV || !art || cantidad <= 0 || (!entra && cantidad > saldo);
}

// Escribes envases o escribes la cantidad en unidad base: lo que llenes convierte
// a lo otro. Asi registras "3 frascos" sin multiplicar de cabeza.
function sincronizarDesdeEnvases() {
  const art = articuloEnForm();
  if (!art || !art.contenido) return;
  const envases = asNumber($('movEnvases')?.value);
  if (envases > 0 && $('movCantidad')) $('movCantidad').value = Math.round(envases * art.contenido * 100) / 100;
  pintarResumenMovimiento();
}

function sincronizarDesdeCantidad() {
  const art = articuloEnForm();
  if (art && art.contenido && $('movEnvases')) {
    const cantidad = asNumber($('movCantidad')?.value);
    $('movEnvases').value = cantidad ? Math.round(cantidad / art.contenido * 1000) / 1000 : '';
  }
  pintarResumenMovimiento();
}

function limpiarMovimiento() {
  ['movCantidad', 'movEnvases', 'movCosto', 'movProveedor', 'movDocumento', 'movLote', 'movCaducidad', 'movMotivo', 'movObservaciones']
    .forEach(id => { const el = $(id); if (el) el.value = ''; });
  pintarResumenMovimiento();
}

async function guardarMovimiento() {
  if (GUARDANDO_MOV) return;
  const art = articuloEnForm();
  const tipo = text($('movTipo')?.value).toUpperCase();
  const cantidad = asNumber($('movCantidad')?.value);
  if (!art || cantidad <= 0) { setStatus('Elige el producto y escribe la cantidad.'); return; }
  const entra = esEntradaInventario(tipo);
  if (!entra && cantidad > art.saldo) { setStatus('No puedes sacar mas de lo que hay en bodega.'); return; }
  if (!entra && !text($('movMotivo')?.value)) { setStatus('Escribe el motivo de la salida.'); return; }

  const costoEnvase = asNumber($('movCosto')?.value);
  const costoUnitario = art.contenido > 0 ? costoEnvase / art.contenido : 0;
  const ahora = new Date();
  const usuario = ALTITUD_PERMISOS.getCurrentUser();
  const registro = {
    id_movimiento: `MOV-${Date.now()}`,
    fecha: text($('movFecha')?.value) || todayISO(),
    hora: ahora.toTimeString().slice(0, 5),
    id_articulo: art.id_articulo,
    articulo: art.nombre,
    categoria: art.categoria,
    tipo,
    cantidad,
    unidad: art.unidad,
    costo_unitario: costoUnitario,
    costo_total: Math.round(cantidad * costoUnitario * 100) / 100,
    lote: text($('movLote')?.value).toUpperCase(),
    caducidad: text($('movCaducidad')?.value),
    documento: text($('movDocumento')?.value),
    proveedor: text($('movProveedor')?.value).toUpperCase(),
    id_aplicacion: '',
    responsable: text(usuario.nombre).toUpperCase(),
    motivo: text($('movMotivo')?.value),
    estado: 'REGISTRADO',
    observaciones: text($('movObservaciones')?.value),
    creado_en: ahora.toISOString(),
    origen: 'INVENTARIO_WEB'
  };

  GUARDANDO_MOV = true;
  const boton = $('guardarMovBtn');
  if (boton) boton.disabled = true;
  setStatus('Guardando movimiento...');
  try {
    await submitRecord(ALTITUD.sheets.movimientosInventario, registro);
    MOV_ROWS = [...MOV_ROWS, registro];
    recalcular();
    limpiarMovimiento();
    const art2 = articuloPorId(registro.id_articulo);
    setStatus(`${etiquetaMovimiento(tipo)} registrada: ${unidadTexto(cantidad, art.unidad)} de ${art.nombre}. Saldo ${unidadTexto(art2 ? art2.saldo : 0, art.unidad)}.`);
  } catch (err) {
    setStatus(`No se pudo guardar el movimiento: ${err.message}`);
  } finally {
    GUARDANDO_MOV = false;
    pintarResumenMovimiento();
  }
}

async function anularMovimiento(idMovimiento) {
  const mov = MOV_ROWS.find(m => text(m.id_movimiento) === idMovimiento);
  if (!mov) return;
  if (!confirm(`Anular ${etiquetaMovimiento(mov.tipo).toLowerCase()} de ${mov.cantidad} ${mov.unidad} de ${mov.articulo}? El saldo se recalcula.`)) return;
  setStatus('Anulando movimiento...');
  try {
    await submitRecord(ALTITUD.sheets.movimientosInventario, { id_movimiento: idMovimiento, estado: 'ANULADO' });
    mov.estado = 'ANULADO';
    recalcular();
    setStatus(`Movimiento anulado. El saldo de ${mov.articulo} se recalculo.`);
  } catch (err) {
    setStatus(`No se pudo anular: ${err.message}`);
  }
}

// --- Catalogo editable -----------------------------------------------------
// La dosis y el reingreso se escriben una vez aqui y de ahi salen en cada ficha
// de aplicacion. Los cambios se juntan en CATALOGO_EDITADO y se mandan de una
// sola vez: escribir contra el Apps Script tarda segundos, y hacerlo por cada
// tecla dejaria la pantalla inservible.
let CATALOGO_EDITADO = {};
let GUARDANDO_CATALOGO = false;
let GUARDANDO_PRODUCTO = false;

const CATALOGO_CAMPOS = ['dosis_sugerida', 'reingreso_horas', 'stock_minimo', 'estado'];

function valorCatalogo(art, campo) {
  const cambio = CATALOGO_EDITADO[art.id_articulo];
  if (cambio && campo in cambio) return cambio[campo];
  return art[campo] ?? '';
}

function hayCambiosCatalogo() {
  return Object.keys(CATALOGO_EDITADO).length > 0;
}

function anotarCambioCatalogo(idArticulo, campo, valor) {
  const art = articuloPorId(idArticulo);
  if (!art) return;
  const original = art[campo] ?? '';
  const cambios = CATALOGO_EDITADO[idArticulo] || {};
  // Volver al valor original borra el cambio: asi "3 productos modificados" no
  // cuenta a alguien que escribio y se arrepintio.
  if (String(valor) === String(original)) delete cambios[campo];
  else cambios[campo] = valor;
  if (Object.keys(cambios).length) CATALOGO_EDITADO[idArticulo] = cambios;
  else delete CATALOGO_EDITADO[idArticulo];
  actualizarEstadoCatalogo();
}

// Una dosis mal escrita no se puede calcular. Se avisa, pero no se bloquea:
// puede ser un producto que se dosifica por planta y no por litro.
function dosisInvalidas() {
  return Object.entries(CATALOGO_EDITADO)
    .filter(([, c]) => 'dosis_sugerida' in c && text(c.dosis_sugerida) && !partirDosis(c.dosis_sugerida).cantidad)
    .map(([id]) => articuloPorId(id))
    .filter(Boolean);
}

function actualizarEstadoCatalogo() {
  const n = Object.keys(CATALOGO_EDITADO).length;
  const estado = $('catalogoEstado');
  if (estado) estado.textContent = n ? `${n} producto(s) modificado(s) sin guardar` : '';
  const boton = $('guardarCatalogoBtn');
  if (boton) boton.disabled = GUARDANDO_CATALOGO || !n;
  const malas = dosisInvalidas();
  const avisos = $('catalogoAvisos');
  if (avisos) avisos.innerHTML = malas.length
    ? `<div class="notice warn">No se entiende la dosis de ${malas.map(a => a.nombre).join(', ')}. Se guarda igual, pero el consumo no se va a poder calcular. El formato que si se entiende es "0,4 gr/l" o "1 cc/l".</div>`
    : '';
}

function catalogoFiltrado() {
  const cat = text($('catalogoCategoria')?.value);
  const falta = text($('catalogoFalta')?.value);
  const busqueda = text($('catalogoBusqueda')?.value).toUpperCase();
  return SALDOS.filter(a => {
    if (cat && a.categoria !== cat) return false;
    if (falta === 'SIN_DOSIS' && text(valorCatalogo(a, 'dosis_sugerida'))) return false;
    if (falta === 'SIN_REINGRESO' && asNumber(valorCatalogo(a, 'reingreso_horas')) > 0) return false;
    if (busqueda && !`${a.nombre} ${a.ingrediente_activo}`.includes(busqueda)) return false;
    return true;
  });
}

function renderCatalogo() {
  renderRows($('catalogoBody'), catalogoFiltrado(), [
    a => a.nombre,
    a => a.categoria,
    a => a.ingrediente_activo || '-',
    a => a.presentacion ? `${a.presentacion} (${fmtInt(a.contenido)} ${a.unidad})` : '-',
    a => `<input type="text" value="${valorCatalogo(a, 'dosis_sugerida')}" placeholder="0,4 ${a.unidad}/l" data-cat="${a.id_articulo}" data-campo="dosis_sugerida" style="max-width:130px">`,
    a => `<input type="number" min="0" value="${valorCatalogo(a, 'reingreso_horas') || ''}" placeholder="-" data-cat="${a.id_articulo}" data-campo="reingreso_horas" style="max-width:90px;text-align:right">`,
    a => `<input type="number" min="0" step="any" value="${valorCatalogo(a, 'stock_minimo') || ''}" placeholder="-" data-cat="${a.id_articulo}" data-campo="stock_minimo" style="max-width:110px;text-align:right">`,
    a => `<select data-cat="${a.id_articulo}" data-campo="estado" style="max-width:120px">
            <option value="ACTIVO"${valorCatalogo(a, 'estado') === 'ACTIVO' ? ' selected' : ''}>Activo</option>
            <option value="INACTIVO"${valorCatalogo(a, 'estado') === 'INACTIVO' ? ' selected' : ''}>Ya no se usa</option>
          </select>`
  ], 'No hay productos que coincidan.');
  actualizarEstadoCatalogo();
}

async function guardarCatalogo() {
  if (GUARDANDO_CATALOGO || !hayCambiosCatalogo()) return;
  const entradas = Object.entries(CATALOGO_EDITADO);
  GUARDANDO_CATALOGO = true;
  const boton = $('guardarCatalogoBtn');
  if (boton) boton.disabled = true;
  setStatus(`Guardando ${entradas.length} producto(s)...`);
  let guardados = 0;
  try {
    for (const [idArticulo, cambios] of entradas) {
      // Solo viajan el id y lo que cambio: el Apps Script actualiza esas
      // columnas y deja el resto de la fila como estaba.
      await submitRecord(ALTITUD.sheets.articulos, { id_articulo: idArticulo, ...cambios });
      const fila = ARTICULOS_ROWS.find(r => text(r.id_articulo) === idArticulo);
      if (fila) Object.assign(fila, cambios);
      delete CATALOGO_EDITADO[idArticulo];
      guardados++;
    }
    recalcular();
    setStatus(`Catalogo actualizado: ${guardados} producto(s).`);
  } catch (err) {
    recalcular();
    setStatus(`Se guardaron ${guardados} de ${entradas.length} y fallo: ${err.message}`);
  } finally {
    GUARDANDO_CATALOGO = false;
    actualizarEstadoCatalogo();
  }
}

function descartarCatalogo() {
  CATALOGO_EDITADO = {};
  renderCatalogo();
  setStatus('Cambios del catalogo descartados.');
}

// Agregar un producto nuevo: sin esto el catalogo quedaria congelado en los 41
// que vinieron del archivo, y una compra de algo nuevo no se podria registrar.
function siguienteIdArticulo(categoria) {
  const prefijos = { FUNGICIDA: 'FUN', INSECTICIDA: 'INS', FIJADORES: 'FIJ', BIOESTIMULANTES: 'BIO' };
  const pref = prefijos[text(categoria).toUpperCase()] || 'OTR';
  const usados = SALDOS
    .map(a => (a.id_articulo.match(new RegExp(`^ART-${pref}-(\\d+)$`)) || [])[1])
    .filter(Boolean).map(Number);
  const siguiente = (usados.length ? Math.max(...usados) : 0) + 1;
  return `ART-${pref}-${String(siguiente).padStart(2, '0')}`;
}

function pintarAvisosNuevoProducto() {
  const nombre = text($('nuevoNombre')?.value).toUpperCase();
  const unidad = text($('nuevoUnidad')?.value);
  const dosis = text($('nuevoDosis')?.value);
  const avisos = [];
  if (nombre && SALDOS.some(a => a.nombre === nombre)) {
    avisos.push(`<div class="notice bad">${nombre} ya esta en el catalogo. Editalo en la tabla de arriba en vez de agregarlo otra vez.</div>`);
  }
  if (dosis && !partirDosis(dosis).cantidad) {
    avisos.push('<div class="notice warn">No se entiende esa dosis. El formato que si se entiende es "0,4 gr/l".</div>');
  }
  const hint = $('nuevoContenidoHint');
  if (hint) hint.textContent = `en ${unidad}: una presentacion de 1 litro son 1000 cc`;
  const caja = $('nuevoAvisos');
  if (caja) caja.innerHTML = avisos.join('');
  const boton = $('guardarProductoBtn');
  if (boton) boton.disabled = GUARDANDO_PRODUCTO || !nombre || SALDOS.some(a => a.nombre === nombre);
}

async function guardarProductoNuevo() {
  if (GUARDANDO_PRODUCTO) return;
  const nombre = text($('nuevoNombre')?.value).toUpperCase();
  const categoria = text($('nuevoCategoria')?.value).toUpperCase();
  const unidad = text($('nuevoUnidad')?.value);
  const contenido = asNumber($('nuevoContenido')?.value);
  if (!nombre) { setStatus('Escribe el nombre del producto.'); return; }
  if (SALDOS.some(a => a.nombre === nombre)) { setStatus(`${nombre} ya esta en el catalogo.`); return; }

  const idArticulo = siguienteIdArticulo(categoria);
  const ahora = new Date();
  const usuario = ALTITUD_PERMISOS.getCurrentUser();
  const saldo = asNumber($('nuevoSaldo')?.value);

  GUARDANDO_PRODUCTO = true;
  const boton = $('guardarProductoBtn');
  if (boton) boton.disabled = true;
  setStatus(`Agregando ${nombre} al catalogo...`);
  try {
    const articulo = {
      id_articulo: idArticulo,
      categoria,
      nombre,
      ingrediente_activo: text($('nuevoIngrediente')?.value).toUpperCase(),
      presentacion: text($('nuevoPresentacion')?.value).toUpperCase(),
      contenido,
      unidad,
      dosis_sugerida: text($('nuevoDosis')?.value),
      reingreso_horas: asNumber($('nuevoReingreso')?.value) || '',
      stock_minimo: '',
      costo_promedio: 0,
      estado: 'ACTIVO',
      observaciones: '',
      creado_en: ahora.toISOString(),
      origen: 'INVENTARIO_WEB'
    };
    await submitRecord(ALTITUD.sheets.articulos, articulo);
    ARTICULOS_ROWS = [...ARTICULOS_ROWS, articulo];
    if (saldo > 0) {
      await submitRecord(ALTITUD.sheets.movimientosInventario, {
        id_movimiento: `MOV-SI-${idArticulo}`,
        fecha: todayISO(), hora: ahora.toTimeString().slice(0, 5),
        id_articulo: idArticulo, articulo: nombre, categoria,
        tipo: 'SALDO_INICIAL', cantidad: saldo, unidad,
        costo_unitario: 0, costo_total: 0,
        lote: '', caducidad: '', documento: 'ALTA MANUAL', proveedor: '', id_aplicacion: '',
        responsable: text(usuario.nombre).toUpperCase(),
        motivo: 'Saldo que ya habia en bodega al dar de alta el producto',
        estado: 'REGISTRADO', observaciones: '',
        creado_en: ahora.toISOString(), origen: 'INVENTARIO_WEB'
      });
      MOV_ROWS = [...MOV_ROWS, { id_movimiento: `MOV-SI-${idArticulo}`, fecha: todayISO(), id_articulo: idArticulo, articulo: nombre, categoria, tipo: 'SALDO_INICIAL', cantidad: saldo, unidad, costo_unitario: 0, estado: 'REGISTRADO' }];
    }
    ['nuevoNombre', 'nuevoIngrediente', 'nuevoPresentacion', 'nuevoContenido', 'nuevoDosis', 'nuevoReingreso', 'nuevoSaldo']
      .forEach(id => { const el = $(id); if (el) el.value = ''; });
    recalcular();
    setStatus(`${nombre} agregado al catalogo${saldo > 0 ? ` con ${fmtInt(saldo)} ${unidad} de saldo` : ''}.`);
  } catch (err) {
    setStatus(`No se pudo agregar el producto: ${err.message}`);
  } finally {
    GUARDANDO_PRODUCTO = false;
    pintarAvisosNuevoProducto();
  }
}

function estadoArticuloPill(art) {
  if (art.agotado) return '<span class="pill bad">AGOTADO</span>';
  if (art.bajo_minimo) return '<span class="pill warn">BAJO MINIMO</span>';
  return '<span class="pill ok">CON SALDO</span>';
}

function existenciasFiltradas() {
  const cat = text($('filtroCategoria')?.value);
  const estado = text($('filtroEstado')?.value);
  const busqueda = text($('filtroBusqueda')?.value).toUpperCase();
  return SALDOS.filter(a => {
    if (cat && a.categoria !== cat) return false;
    if (estado === 'CON_STOCK' && a.saldo <= 0) return false;
    if (estado === 'AGOTADO' && a.saldo > 0) return false;
    if (estado === 'BAJO_MINIMO' && !a.bajo_minimo) return false;
    if (busqueda && !`${a.nombre} ${a.ingrediente_activo}`.includes(busqueda)) return false;
    return true;
  });
}

function renderExistencias() {
  renderRows($('existenciasBody'), existenciasFiltradas(), [
    a => a.nombre,
    a => a.ingrediente_activo || '-',
    a => a.categoria,
    a => a.presentacion || '-',
    a => `${fmtInt(a.saldo)} ${a.unidad}`,
    a => a.contenido ? envasesATexto(a, a.saldo) : '-',
    a => a.costo_promedio ? fmtMoney(a.costo_promedio) : '<span class="muted">sin costo</span>',
    a => a.valor ? fmtMoney(a.valor) : '-',
    a => estadoArticuloPill(a),
    a => `<button class="btn small" type="button" data-kardex="${a.id_articulo}">Ver kardex</button>`
  ], 'No hay productos que coincidan.');
}

function renderKardex() {
  const panel = $('kardex');
  if (!panel) return;
  if (!KARDEX_ABIERTO) { panel.hidden = true; return; }
  const art = articuloPorId(KARDEX_ABIERTO);
  if (!art) { panel.hidden = true; return; }
  panel.hidden = false;
  const k = kardexArticulo(movimientosVivos(MOV_ROWS), art.id_articulo);
  if ($('kardexTitulo')) $('kardexTitulo').textContent = `Kardex de ${art.nombre}`;
  if ($('kardexSubtitulo')) $('kardexSubtitulo').textContent =
    `${art.categoria}${art.ingrediente_activo ? ' · ' + art.ingrediente_activo : ''} · envase de ${art.presentacion} · saldo ${fmtInt(k.saldo)} ${art.unidad}${k.promedio ? ' · costo promedio ' + fmtMoney(k.promedio) : ''}`;
  renderRows($('kardexBody'), [...k.lineas].reverse(), [
    l => l.fecha,
    l => etiquetaMovimiento(l.tipo),
    l => l.documento || '-',
    l => esEntradaInventario(l.tipo) ? `${fmtInt(l.cantidad)} ${l.unidad}` : '',
    l => esSalidaInventario(l.tipo) ? `${fmtInt(l.cantidad)} ${l.unidad}` : '',
    l => `${fmtInt(l.saldo)} ${l.unidad}`,
    l => l.promedio ? fmtMoney(l.promedio) : '-',
    l => l.valor ? fmtMoney(l.valor) : '-',
    l => [l.proveedor, l.lote ? `lote ${l.lote}` : '', l.motivo, l.observaciones].filter(Boolean).join(' · ') || '-',
    l => l.origen === 'APLICACION_WEB'
      ? '<span class="muted">por aplicacion</span>'
      : `<button class="btn danger small" type="button" data-anular-mov="${l.id_movimiento}">Anular</button>`
  ], 'Este producto todavia no tiene movimientos.');
}

function renderMovimientos() {
  const movs = movimientosVivos(MOV_ROWS).slice(-60).reverse();
  renderRows($('movimientosBody'), movs, [
    m => m.fecha,
    m => m.articulo,
    m => etiquetaMovimiento(m.tipo),
    m => `${esEntradaInventario(m.tipo) ? '+' : '-'} ${fmtInt(m.cantidad)} ${m.unidad}`,
    m => m.costo_total ? fmtMoney(m.costo_total) : '-',
    m => m.documento || '-',
    m => m.responsable || '-',
    m => [m.proveedor, m.lote ? `lote ${m.lote}` : '', m.motivo].filter(Boolean).join(' · ') || '-',
    m => m.origen === 'APLICACION_WEB'
      ? '<span class="muted">por aplicacion</span>'
      : `<button class="btn danger small" type="button" data-anular-mov="${m.id_movimiento}">Anular</button>`
  ], 'Todavia no hay movimientos.');
}

// Conteo fisico: lo que importa no es que el usuario calcule la diferencia, sino
// que escriba lo que conto. La diferencia y su signo los pone el sistema.
function articulosParaConteo() {
  const cat = text($('conteoCategoria')?.value);
  return SALDOS.filter(a => a.estado !== 'INACTIVO' && (!cat || a.categoria === cat));
}

function renderConteo() {
  renderRows($('conteoBody'), articulosParaConteo(), [
    a => a.nombre,
    a => a.unidad,
    a => fmtInt(a.saldo),
    a => `<input class="conteo-input" type="number" step="any" min="0" placeholder="-" value="${CONTEO[a.id_articulo] ?? ''}" data-conteo="${a.id_articulo}" style="max-width:120px">`,
    a => {
      const contado = CONTEO[a.id_articulo];
      if (contado === '' || contado === undefined) return '<span class="muted">sin contar</span>';
      const dif = asNumber(contado) - a.saldo;
      if (!dif) return '<span class="pill ok">CUADRA</span>';
      return `<span class="pill ${dif < 0 ? 'bad' : 'warn'}">${dif > 0 ? '+' : ''}${fmtInt(dif)} ${a.unidad}</span>`;
    },
    a => {
      const contado = CONTEO[a.id_articulo];
      if (contado === '' || contado === undefined) return '-';
      const dif = asNumber(contado) - a.saldo;
      return dif && a.costo_promedio ? fmtDiferencia(dif * a.costo_promedio) : '-';
    }
  ], 'No hay productos en esta categoria.');
  actualizarResumenConteo();
}

function diferenciasDelConteo() {
  return SALDOS.map(a => {
    const contado = CONTEO[a.id_articulo];
    if (contado === '' || contado === undefined) return null;
    const dif = Math.round((asNumber(contado) - a.saldo) * 100) / 100;
    return dif ? { articulo: a, contado: asNumber(contado), diferencia: dif } : null;
  }).filter(Boolean);
}

function actualizarResumenConteo() {
  const difs = diferenciasDelConteo();
  const faltan = difs.filter(d => d.diferencia < 0);
  const sobran = difs.filter(d => d.diferencia > 0);
  const valor = lista => lista.reduce((a, d) => a + Math.abs(d.diferencia) * d.articulo.costo_promedio, 0);
  if ($('conteoProductos')) $('conteoProductos').textContent = fmtInt(difs.length);
  if ($('conteoFaltante')) $('conteoFaltante').textContent = faltan.length
    ? `${faltan.length} producto(s) · ${fmtMoney(valor(faltan))}` : '-';
  if ($('conteoSobrante')) $('conteoSobrante').textContent = sobran.length
    ? `${sobran.length} producto(s) · ${fmtMoney(valor(sobran))}` : '-';
  const boton = $('guardarConteoBtn');
  if (boton) boton.disabled = GUARDANDO_CONTEO || !difs.length;
}

async function guardarConteo() {
  if (GUARDANDO_CONTEO) return;
  const difs = diferenciasDelConteo();
  if (!difs.length) { setStatus('No hay diferencias que registrar.'); return; }
  const fecha = text($('conteoFecha')?.value) || todayISO();
  if (!confirm(`Registrar ${difs.length} ajuste(s) del conteo del ${fecha}?`)) return;

  GUARDANDO_CONTEO = true;
  const boton = $('guardarConteoBtn');
  if (boton) boton.disabled = true;
  setStatus('Registrando ajustes del conteo...');
  const ahora = new Date();
  const usuario = ALTITUD_PERMISOS.getCurrentUser();
  let guardados = 0;
  try {
    for (const d of difs) {
      const entra = d.diferencia > 0;
      const registro = {
        id_movimiento: `MOV-CF-${fecha.replace(/-/g, '')}-${d.articulo.id_articulo}`,
        fecha,
        hora: ahora.toTimeString().slice(0, 5),
        id_articulo: d.articulo.id_articulo,
        articulo: d.articulo.nombre,
        categoria: d.articulo.categoria,
        tipo: entra ? 'AJUSTE_ENTRADA' : 'AJUSTE_SALIDA',
        cantidad: Math.abs(d.diferencia),
        unidad: d.articulo.unidad,
        costo_unitario: d.articulo.costo_promedio,
        costo_total: Math.round(Math.abs(d.diferencia) * d.articulo.costo_promedio * 100) / 100,
        lote: '', caducidad: '',
        documento: `CONTEO ${fecha}`,
        proveedor: '', id_aplicacion: '',
        responsable: text(usuario.nombre).toUpperCase(),
        motivo: `Conteo fisico: sistema ${fmtInt(d.articulo.saldo)}, contado ${fmtInt(d.contado)}`,
        estado: 'REGISTRADO', observaciones: '',
        creado_en: ahora.toISOString(),
        origen: 'CONTEO_FISICO_WEB'
      };
      await submitRecord(ALTITUD.sheets.movimientosInventario, registro);
      MOV_ROWS = [...MOV_ROWS.filter(m => text(m.id_movimiento) !== registro.id_movimiento), registro];
      guardados++;
    }
    CONTEO = {};
    recalcular();
    setStatus(`Conteo del ${fecha} registrado: ${guardados} ajuste(s). El saldo ya refleja lo que contaste.`);
  } catch (err) {
    recalcular();
    setStatus(`Se registraron ${guardados} de ${difs.length} ajustes y fallo: ${err.message}`);
  } finally {
    GUARDANDO_CONTEO = false;
    actualizarResumenConteo();
  }
}

function renderKpis() {
  const conSaldo = SALDOS.filter(a => a.saldo > 0);
  const valor = SALDOS.reduce((a, x) => a + x.valor, 0);
  const sinCosto = conSaldo.filter(a => !a.costo_promedio).length;
  if ($('kArticulos')) $('kArticulos').textContent = fmtInt(SALDOS.length);
  if ($('kArticulosNota')) $('kArticulosNota').textContent = `${fmtInt(conSaldo.length)} con saldo`;
  if ($('kValor')) $('kValor').textContent = fmtMoney(valor);
  if ($('kAgotados')) $('kAgotados').textContent = fmtInt(SALDOS.filter(a => a.saldo <= 0).length);
  if ($('kBajoMinimo')) $('kBajoMinimo').textContent = fmtInt(SALDOS.filter(a => a.bajo_minimo).length);
  const movs = movimientosVivos(MOV_ROWS);
  if ($('kMovimientos')) $('kMovimientos').textContent = fmtInt(movs.length);
  if ($('kMovimientosNota')) $('kMovimientosNota').textContent = sinCosto
    ? `${fmtInt(sinCosto)} producto(s) aun sin costo` : 'Todos con costo';
}

function recalcular() {
  SALDOS = saldosInventario(ARTICULOS_ROWS, MOV_ROWS);
  renderKpis();
  pintarSelectArticulos();
  renderCatalogo();
  renderExistencias();
  renderKardex();
  renderMovimientos();
  renderConteo();
  pintarResumenMovimiento();
}

function imprimirKardex() {
  const art = KARDEX_ABIERTO ? articuloPorId(KARDEX_ABIERTO) : null;
  const destino = $('kardexPrintReport');
  if (!destino) return;
  if (art) {
    const k = kardexArticulo(movimientosVivos(MOV_ROWS), art.id_articulo);
    destino.innerHTML = `
      <h2>Kardex de ${art.nombre}</h2>
      <p>${art.categoria}${art.ingrediente_activo ? ' · ' + art.ingrediente_activo : ''} · envase de ${art.presentacion} · costeo a promedio ponderado</p>
      <table><thead><tr><th>Fecha</th><th>Movimiento</th><th>Documento</th><th>Entra</th><th>Sale</th><th>Saldo</th><th>Costo prom.</th><th>Valor</th></tr></thead><tbody>
      ${k.lineas.map(l => `<tr><td>${l.fecha}</td><td>${etiquetaMovimiento(l.tipo)}</td><td>${l.documento || ''}</td>
        <td>${esEntradaInventario(l.tipo) ? fmtInt(l.cantidad) : ''}</td>
        <td>${esSalidaInventario(l.tipo) ? fmtInt(l.cantidad) : ''}</td>
        <td>${fmtInt(l.saldo)} ${l.unidad}</td><td>${l.promedio ? fmtMoney(l.promedio) : ''}</td><td>${l.valor ? fmtMoney(l.valor) : ''}</td></tr>`).join('')}
      </tbody></table>
      <p>Saldo final: ${fmtInt(k.saldo)} ${art.unidad} · valor ${fmtMoney(k.valor)}</p>`;
  } else {
    destino.innerHTML = `
      <h2>Existencias de bodega</h2>
      <p>Al ${todayISO()} · costeo a promedio ponderado</p>
      <table><thead><tr><th>Producto</th><th>Ingrediente activo</th><th>Categoria</th><th>Envase</th><th>Saldo</th><th>Costo prom.</th><th>Valor</th></tr></thead><tbody>
      ${SALDOS.map(a => `<tr><td>${a.nombre}</td><td>${a.ingrediente_activo}</td><td>${a.categoria}</td><td>${a.presentacion}</td>
        <td>${fmtInt(a.saldo)} ${a.unidad}</td><td>${a.costo_promedio ? fmtMoney(a.costo_promedio) : ''}</td><td>${a.valor ? fmtMoney(a.valor) : ''}</td></tr>`).join('')}
      </tbody></table>
      <p>Valor total: ${fmtMoney(SALDOS.reduce((a, x) => a + x.valor, 0))}</p>`;
  }
  window.print();
}

async function cargarInventario() {
  setStatus('Cargando inventario...');
  const [articulos, movimientos] = await Promise.all([
    loadSheet(ALTITUD.sheets.articulos).catch(() => []),
    loadSheet(ALTITUD.sheets.movimientosInventario).catch(() => [])
  ]);
  ARTICULOS_ROWS = articulos || [];
  MOV_ROWS = movimientos || [];
  recalcular();
  const valor = SALDOS.reduce((a, x) => a + x.valor, 0);
  setStatus(`${fmtInt(SALDOS.length)} productos en catalogo · ${fmtInt(movimientosVivos(MOV_ROWS).length)} movimientos${valor ? ' · ' + fmtMoney(valor) + ' en bodega' : ''}`);
}

async function initInventario() {
  if (!(await ALTITUD_PERMISOS.enforcePagePermission())) return;
  if ($('movFecha')) $('movFecha').value = todayISO();
  if ($('conteoFecha')) $('conteoFecha').value = todayISO();

  $('logoutBtn')?.addEventListener('click', () => ALTITUD_AUTH.cerrarSesion());
  $('movTipo')?.addEventListener('change', () => { pintarCamposPorTipo(); pintarResumenMovimiento(); });
  $('movArticulo')?.addEventListener('change', () => { sincronizarDesdeCantidad(); });
  $('movCantidad')?.addEventListener('input', sincronizarDesdeCantidad);
  $('movEnvases')?.addEventListener('input', sincronizarDesdeEnvases);
  $('movCosto')?.addEventListener('input', pintarResumenMovimiento);
  $('guardarMovBtn')?.addEventListener('click', guardarMovimiento);
  $('limpiarMovBtn')?.addEventListener('click', limpiarMovimiento);
  $('imprimirKardexBtn')?.addEventListener('click', imprimirKardex);
  $('cerrarKardexBtn')?.addEventListener('click', () => { KARDEX_ABIERTO = ''; renderKardex(); });

  ['filtroCategoria', 'filtroEstado', 'filtroBusqueda'].forEach(id =>
    $(id)?.addEventListener('input', renderExistencias));
  $('conteoCategoria')?.addEventListener('change', renderConteo);
  if ($('nuevoCategoria')) {
    $('nuevoCategoria').innerHTML = ALTITUD_CATEGORIAS_ARTICULO
      .map(c => `<option value="${c}">${c}</option>`).join('');
  }
  ['catalogoCategoria', 'catalogoFalta', 'catalogoBusqueda'].forEach(id =>
    $(id)?.addEventListener('input', renderCatalogo));
  $('guardarCatalogoBtn')?.addEventListener('click', guardarCatalogo);
  $('descartarCatalogoBtn')?.addEventListener('click', descartarCatalogo);
  $('guardarProductoBtn')?.addEventListener('click', guardarProductoNuevo);
  ['nuevoNombre', 'nuevoDosis', 'nuevoUnidad'].forEach(id =>
    $(id)?.addEventListener('input', pintarAvisosNuevoProducto));
  $('nuevoUnidad')?.addEventListener('change', pintarAvisosNuevoProducto);

  // Igual que en el conteo: se anota el cambio sin repintar la tabla, porque
  // repintarla mientras alguien escribe le saca el cursor de la casilla.
  $('catalogoBody')?.addEventListener('input', event => {
    const campo = event.target.closest('[data-cat]');
    if (campo) anotarCambioCatalogo(campo.dataset.cat, campo.dataset.campo, campo.value);
  });
  $('catalogoBody')?.addEventListener('change', event => {
    const campo = event.target.closest('[data-cat]');
    if (campo && campo.tagName === 'SELECT') anotarCambioCatalogo(campo.dataset.cat, campo.dataset.campo, campo.value);
  });
  $('guardarConteoBtn')?.addEventListener('click', guardarConteo);

  document.addEventListener('click', event => {
    const verKardex = event.target.closest('[data-kardex]');
    if (verKardex) {
      KARDEX_ABIERTO = verKardex.dataset.kardex;
      renderKardex();
      $('kardex')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const anular = event.target.closest('[data-anular-mov]');
    if (anular) anularMovimiento(anular.dataset.anularMov);
  });

  // El conteo se escribe fila por fila: guardar el valor en memoria en vez de
  // repintar la tabla evita que el cursor salte de casilla mientras tecleas.
  $('conteoBody')?.addEventListener('input', event => {
    const campo = event.target.closest('[data-conteo]');
    if (!campo) return;
    CONTEO[campo.dataset.conteo] = campo.value;
    const art = articuloPorId(campo.dataset.conteo);
    const fila = campo.closest('tr');
    if (art && fila) {
      const dif = asNumber(campo.value) - art.saldo;
      const celdas = fila.querySelectorAll('td');
      if (campo.value === '') {
        celdas[4].innerHTML = '<span class="muted">sin contar</span>';
        celdas[5].textContent = '-';
      } else {
        celdas[4].innerHTML = dif
          ? `<span class="pill ${dif < 0 ? 'bad' : 'warn'}">${dif > 0 ? '+' : ''}${fmtInt(dif)} ${art.unidad}</span>`
          : '<span class="pill ok">CUADRA</span>';
        celdas[5].textContent = dif && art.costo_promedio ? fmtDiferencia(dif * art.costo_promedio) : '-';
      }
    }
    actualizarResumenConteo();
  });

  // Los cambios del catalogo viven en memoria hasta que se guardan. Si alguien
  // edita veinte dosis y cierra la pestana, las pierde sin enterarse.
  window.addEventListener('beforeunload', event => {
    if (!hayCambiosCatalogo()) return;
    event.preventDefault();
    event.returnValue = '';
  });

  pintarCamposPorTipo();
  pintarAvisosNuevoProducto();
  try {
    await cargarInventario();
  } catch (err) {
    setStatus(`No se pudo cargar el inventario: ${err.message}`);
  }
  // Una aplicacion escribe salidas en el kardex: si se registra en otra pestana,
  // esta se entera sin que haya que recargar.
  document.addEventListener('altitud:aplicacion-guardada', () => cargarInventario().catch(() => {}));
}

document.addEventListener('DOMContentLoaded', initInventario);
