// Ficha de aplicacion fitosanitaria. Es la unica puerta por la que sale producto
// de bodega para fumigar: al guardar escribe las salidas en el kardex, igual que
// la guia de remision escribe la salida del cuarto frio. Por eso el inventario
// nunca hay que "cuadrarlo a mano" despues de una fumigacion.
let AP_ARTICULOS = [];
let AP_MOVIMIENTOS = [];
let AP_SALDOS = [];
let APLICACIONES_ROWS = [];
let APLICACIONES_DETALLE_ROWS = [];
let MEZCLA = [];
let AP_BORRADOR_ID = '';
let GUARDANDO_APLICACION = false;

function idBorradorAplicacion() {
  if (!AP_BORRADOR_ID) AP_BORRADOR_ID = `AP-${Date.now()}`;
  return AP_BORRADOR_ID;
}

function saldoDe(idArticulo) {
  return AP_SALDOS.find(a => a.id_articulo === text(idArticulo)) || null;
}

function litrosAgua() {
  return asNumber($('apLitros')?.value);
}

// Se fumiga por siembra, no cama por cama: la bomba recorre la siembra entera.
// Por eso aqui se marcan las 14 siembras y no las 7 camas de una sola, que es
// como estaba y obligaba a registrar una aplicacion por cada siembra.
function siembrasSeleccionadasAp() {
  return Array.from(document.querySelectorAll('#apSiembrasGrupo input:checked')).map(i => Number(i.value));
}

function resumenSiembrasAp() {
  const siembras = siembrasSeleccionadasAp();
  const total = ALTITUD.totalSiembras || 14;
  const resumen = $('apSiembrasResumen');
  if (!resumen) return;
  if (!siembras.length) resumen.textContent = 'Marca todas las siembras que se aplicaron.';
  else if (siembras.length === total) resumen.textContent = `Se guardara como toda la finca (${total} siembras)`;
  else resumen.textContent = `Se guardara como ${formatearSiembras(siembras)} · ${siembras.length} siembra(s)`;
}

function pintarSiembrasAp() {
  const grupo = $('apSiembrasGrupo');
  if (!grupo) return;
  const total = ALTITUD.totalSiembras || 14;
  grupo.innerHTML = Array.from({ length: total }, (_, i) => i + 1)
    .map(n => `<label><input type="checkbox" value="${n}"> Siembra ${n}</label>`).join('');
  grupo.addEventListener('change', resumenSiembrasAp);
  resumenSiembrasAp();
}

function marcarSiembrasAp(marcadas) {
  document.querySelectorAll('#apSiembrasGrupo input').forEach(i => { i.checked = marcadas; });
  resumenSiembrasAp();
}

function pintarSelectoresAp() {
  const select = $('mezclaArticulo');
  if (select) {
    const previo = select.value;
    select.innerHTML = AP_SALDOS
      .filter(a => a.estado !== 'INACTIVO' && a.saldo > 0)
      .map(a => `<option value="${a.id_articulo}">${a.nombre} · ${a.categoria} · ${fmtInt(a.saldo)} ${a.unidad}</option>`)
      .join('') || '<option value="">No hay productos con saldo</option>';
    if (previo) select.value = previo;
  }
  const variedad = $('apVariedad');
  if (variedad && !variedad.options.length) {
    variedad.innerHTML = '<option value="">Todas</option>' +
      ALTITUD.variedades.map(v => `<option value="${v}">${v}</option>`).join('');
  }
}

// Al elegir producto se propone su dosis de etiqueta, si esta cargada. Es el
// camino para que el catalogo se vaya completando solo: la primera vez se
// escribe, las siguientes ya sale sugerida.
function pintarDosisSugerida() {
  const art = saldoDe($('mezclaArticulo')?.value);
  const hint = $('mezclaDosisHint');
  if (hint) hint.textContent = art ? (art.dosis_sugerida ? `sugerida ${art.dosis_sugerida}` : `en ${art.unidad}/l`) : '';
  if (art && art.dosis_sugerida && !text($('mezclaDosis')?.value)) {
    if ($('mezclaDosis')) $('mezclaDosis').value = art.dosis_sugerida;
  }
  calcularConsumoLinea();
}

function calcularConsumoLinea() {
  const art = saldoDe($('mezclaArticulo')?.value);
  const dosis = partirDosis($('mezclaDosis')?.value);
  const litros = litrosAgua();
  const consumo = consumoPorDosis(dosis, litros);
  const campo = $('mezclaConsumo');
  if (campo) campo.value = art && consumo ? `${fmtInt(consumo)} ${art.unidad}` : '';

  const avisos = [];
  if (art && dosis.unidad && dosis.unidad !== art.unidad) {
    avisos.push(`<div class="notice warn mezcla-aviso">${art.nombre} se mide en ${art.unidad} y la dosis dice ${dosis.unidad}. Se va a descontar en ${art.unidad}; revisa la etiqueta.</div>`);
  }
  if (art && consumo > art.saldo - consumoYaEnMezcla(art.id_articulo)) {
    avisos.push(`<div class="notice bad mezcla-aviso">No alcanza: quedan ${fmtInt(art.saldo - consumoYaEnMezcla(art.id_articulo))} ${art.unidad} de ${art.nombre} y la mezcla pide ${fmtInt(consumo)}.</div>`);
  }
  if (!litros && dosis.cantidad) {
    avisos.push('<div class="notice warn mezcla-aviso">Falta cuantos litros de agua lleva la bomba: sin eso no se puede calcular el consumo.</div>');
  }
  const caja = $('mezclaAvisos');
  if (caja) caja.innerHTML = avisos.join('');
}

function consumoYaEnMezcla(idArticulo) {
  return MEZCLA.filter(l => l.id_articulo === text(idArticulo)).reduce((a, l) => a + l.cantidad, 0);
}

function agregarAMezcla() {
  const art = saldoDe($('mezclaArticulo')?.value);
  const dosisTexto = text($('mezclaDosis')?.value);
  const dosis = partirDosis(dosisTexto);
  const litros = litrosAgua();
  if (!art) { setStatus('Elige un producto.'); return; }
  if (!litros) { setStatus('Escribe cuantos litros de agua lleva la bomba.'); return; }
  if (!dosis.cantidad) { setStatus('Escribe la dosis, por ejemplo 0,4 gr/l.'); return; }
  const consumo = consumoPorDosis(dosis, litros);
  if (consumo > art.saldo - consumoYaEnMezcla(art.id_articulo)) {
    setStatus(`No hay suficiente ${art.nombre} en bodega.`);
    return;
  }
  MEZCLA.push({
    id_articulo: art.id_articulo,
    articulo: art.nombre,
    ingrediente_activo: art.ingrediente_activo,
    categoria: art.categoria,
    dosis: dosisTexto,
    dosis_unidad: dosis.unidad || art.unidad,
    cantidad: consumo,
    unidad: art.unidad,
    costo_unitario: art.costo_promedio,
    lote: text($('mezclaLote')?.value).toUpperCase(),
    reingreso_horas: art.reingreso_horas
  });
  ['mezclaDosis', 'mezclaConsumo', 'mezclaLote'].forEach(id => { const el = $(id); if (el) el.value = ''; });
  renderMezcla();
}

function quitarDeMezcla(indice) {
  MEZCLA.splice(Number(indice), 1);
  renderMezcla();
}

// Cuando la mezcla lleva varios productos, el reingreso que manda es el mas
// restrictivo: si uno pide 24 horas, no se entra en 12 porque otro lo permita.
function reingresoDeLaMezcla() {
  return MEZCLA.reduce((max, l) => Math.max(max, asNumber(l.reingreso_horas)), 0);
}

function renderMezcla() {
  renderRows($('mezclaBody'), MEZCLA.map((l, i) => ({ ...l, indice: i })), [
    l => l.articulo,
    l => l.ingrediente_activo || '-',
    l => l.categoria,
    l => l.dosis,
    l => `${fmtInt(l.cantidad)} ${l.unidad}`,
    l => {
      const art = saldoDe(l.id_articulo);
      const queda = art ? art.saldo - consumoYaEnMezcla(l.id_articulo) : 0;
      return `${fmtInt(queda)} ${l.unidad}`;
    },
    l => l.costo_unitario ? fmtMoney(l.cantidad * l.costo_unitario) : '<span class="muted">sin costo</span>',
    l => `<button class="btn danger small" type="button" data-quitar-mezcla="${l.indice}">Quitar</button>`
  ], 'Agrega los productos de la mezcla.');

  const horas = reingresoDeLaMezcla();
  const costo = MEZCLA.reduce((a, l) => a + l.cantidad * l.costo_unitario, 0);
  if ($('apProductos')) $('apProductos').textContent = fmtInt(MEZCLA.length);
  if ($('apAgua')) $('apAgua').textContent = litrosAgua() ? `${fmtInt(litrosAgua())} litros` : '-';
  if ($('apCosto')) $('apCosto').textContent = costo ? fmtMoney(costo) : '<span class="muted">sin costo</span>'.replace(/<[^>]+>/g, '');
  if ($('apReingreso')) {
    const hasta = reingresoHasta(text($('apFecha')?.value), text($('apHoraFin')?.value) || text($('apHoraInicio')?.value), horas);
    $('apReingreso').textContent = horas ? `${horas} h · hasta ${hasta}` : 'Sin horas definidas';
  }
  const boton = $('guardarAplicacionBtn');
  if (boton) boton.disabled = GUARDANDO_APLICACION || !MEZCLA.length;
  calcularConsumoLinea();
}

function limpiarAplicacion() {
  MEZCLA = [];
  AP_BORRADOR_ID = '';
  ['apObjetivo', 'apLitros', 'apObservaciones', 'mezclaDosis', 'mezclaConsumo', 'mezclaLote']
    .forEach(id => { const el = $(id); if (el) el.value = ''; });
  marcarSiembrasAp(false);
  renderMezcla();
}

function siguienteNumeroAplicacion() {
  const nums = APLICACIONES_ROWS
    .filter(r => text(r.estado).toUpperCase() !== 'ANULADA')
    .map(r => asNumber(r.numero_aplicacion));
  return (nums.length ? Math.max(...nums) : 0) + 1;
}

async function guardarAplicacion() {
  if (GUARDANDO_APLICACION) return;
  if (!MEZCLA.length) { setStatus('La mezcla esta vacia.'); return; }
  const fecha = text($('apFecha')?.value) || todayISO();
  const litros = litrosAgua();
  if (!litros) { setStatus('Escribe cuantos litros de agua lleva la bomba.'); return; }
  if (!text($('apObjetivo')?.value)) { setStatus('Escribe contra que se aplico.'); return; }

  // Se revisa contra el saldo justo antes de escribir: entre que se armo la
  // mezcla y que se guarda, alguien pudo haber sacado producto de bodega.
  const faltantes = MEZCLA.filter(l => {
    const art = saldoDe(l.id_articulo);
    return !art || consumoYaEnMezcla(l.id_articulo) > art.saldo;
  });
  if (faltantes.length) {
    setStatus(`No hay saldo suficiente de ${faltantes.map(f => f.articulo).join(', ')}.`);
    return;
  }

  const idAplicacion = idBorradorAplicacion();
  const numero = siguienteNumeroAplicacion();
  const ahora = new Date();
  const usuario = ALTITUD_PERMISOS.getCurrentUser();
  const horaFin = text($('apHoraFin')?.value);
  const horaInicio = text($('apHoraInicio')?.value);
  const horas = reingresoDeLaMezcla();
  const costo = MEZCLA.reduce((a, l) => a + l.cantidad * l.costo_unitario, 0);

  const aplicacion = {
    id_aplicacion: idAplicacion,
    numero_aplicacion: numero,
    fecha,
    hora_inicio: horaInicio,
    hora_fin: horaFin,
    siembra: formatearSiembras(siembrasSeleccionadasAp()),
    camas: '',
    variedad: text($('apVariedad')?.value).toUpperCase(),
    objetivo: text($('apObjetivo')?.value).toUpperCase(),
    litros_agua: litros,
    equipo: text($('apEquipo')?.value).toUpperCase(),
    aplicador: text($('apAplicador')?.value).toUpperCase(),
    reingreso_horas: horas,
    reingreso_hasta: reingresoHasta(fecha, horaFin || horaInicio, horas),
    clima: text($('apClima')?.value),
    total_productos: MEZCLA.length,
    costo_total: Math.round(costo * 100) / 100,
    estado: 'REGISTRADA',
    responsable: text(usuario.nombre).toUpperCase(),
    observaciones: text($('apObservaciones')?.value),
    creado_en: ahora.toISOString(),
    origen: 'APLICACION_WEB'
  };

  GUARDANDO_APLICACION = true;
  const boton = $('guardarAplicacionBtn');
  if (boton) boton.disabled = true;
  setStatus('Guardando aplicacion y descontando bodega...');
  try {
    // Primero las salidas del kardex, despues el detalle y al final la cabecera.
    // Si se corta a mitad, los ids son estables: reintentar pisa las mismas
    // filas en vez de descontar dos veces.
    for (let i = 0; i < MEZCLA.length; i++) {
      const l = MEZCLA[i];
      await submitRecord(ALTITUD.sheets.movimientosInventario, {
        id_movimiento: `${idAplicacion}-M${i + 1}`,
        fecha, hora: horaInicio || ahora.toTimeString().slice(0, 5),
        id_articulo: l.id_articulo, articulo: l.articulo, categoria: l.categoria,
        tipo: 'APLICACION',
        cantidad: l.cantidad, unidad: l.unidad,
        costo_unitario: l.costo_unitario,
        costo_total: Math.round(l.cantidad * l.costo_unitario * 100) / 100,
        lote: l.lote, caducidad: '',
        documento: `APLICACION ${numero}`,
        proveedor: '',
        id_aplicacion: idAplicacion,
        responsable: text(usuario.nombre).toUpperCase(),
        motivo: `${aplicacion.objetivo} · ${aplicacion.siembra || 'sin siembra'} · ${l.dosis} en ${fmtInt(litros)} l`,
        estado: 'REGISTRADO', observaciones: '',
        creado_en: ahora.toISOString(), origen: 'APLICACION_WEB'
      });
      await submitRecord(ALTITUD.sheets.aplicacionesDetalle, {
        id_linea_aplicacion: `${idAplicacion}-L${i + 1}`,
        id_aplicacion: idAplicacion, numero_aplicacion: numero, fecha,
        id_articulo: l.id_articulo, articulo: l.articulo,
        ingrediente_activo: l.ingrediente_activo, categoria: l.categoria,
        dosis: l.dosis, dosis_unidad: l.dosis_unidad, litros_agua: litros,
        cantidad: l.cantidad, unidad: l.unidad,
        costo_unitario: l.costo_unitario,
        costo_total: Math.round(l.cantidad * l.costo_unitario * 100) / 100,
        lote: l.lote, estado: 'REGISTRADA',
        creado_en: ahora.toISOString(), origen: 'APLICACION_WEB'
      });
    }
    await submitRecord(ALTITUD.sheets.aplicaciones, aplicacion);
    AP_BORRADOR_ID = '';
    APLICACIONES_ROWS = [aplicacion, ...APLICACIONES_ROWS];
    pintarFichaImprimible(aplicacion, MEZCLA);
    const resumen = `Aplicacion ${numero} guardada: ${MEZCLA.length} producto(s) en ${fmtInt(litros)} litros.`;
    const avisoReingreso = horas ? ` No entrar al bloque hasta ${aplicacion.reingreso_hasta}.` : '';
    MEZCLA = [];
    await cargarDatosAplicaciones();
    limpiarAplicacion();
    document.dispatchEvent(new CustomEvent('altitud:aplicacion-guardada'));
    setStatus(`${resumen} Bodega descontada.${avisoReingreso}`);
    window.print();
  } catch (err) {
    setStatus(`No se pudo guardar la aplicacion: ${err.message}`);
  } finally {
    GUARDANDO_APLICACION = false;
    renderMezcla();
  }
}

function lineasDeAplicacion(idAplicacion) {
  return APLICACIONES_DETALLE_ROWS
    .filter(r => text(r.id_aplicacion) === text(idAplicacion))
    .map(r => ({
      articulo: text(r.articulo).toUpperCase(),
      ingrediente_activo: text(r.ingrediente_activo).toUpperCase(),
      categoria: text(r.categoria).toUpperCase(),
      dosis: text(r.dosis),
      cantidad: asNumber(r.cantidad),
      unidad: text(r.unidad),
      lote: text(r.lote),
      costo_unitario: asNumber(r.costo_unitario)
    }));
}

function mezclaTexto(idAplicacion) {
  const lineas = lineasDeAplicacion(idAplicacion);
  if (!lineas.length) return '-';
  return lineas.map(l => `${l.articulo} ${l.dosis} (${fmtInt(l.cantidad)} ${l.unidad})`).join(' + ');
}

function aplicacionesNormalizadas() {
  return APLICACIONES_ROWS.map(r => ({
    id_aplicacion: text(r.id_aplicacion),
    numero_aplicacion: asNumber(r.numero_aplicacion),
    fecha: normalizarFecha(r.fecha),
    hora_inicio: text(r.hora_inicio),
    hora_fin: text(r.hora_fin),
    siembra: text(r.siembra),
    camas: text(r.camas),
    variedad: text(r.variedad).toUpperCase(),
    objetivo: text(r.objetivo).toUpperCase(),
    litros_agua: asNumber(r.litros_agua),
    equipo: text(r.equipo).toUpperCase(),
    aplicador: text(r.aplicador).toUpperCase(),
    reingreso_horas: asNumber(r.reingreso_horas),
    reingreso_hasta: text(r.reingreso_hasta),
    clima: text(r.clima),
    costo_total: asNumber(r.costo_total),
    estado: text(r.estado).toUpperCase() || 'REGISTRADA',
    responsable: text(r.responsable).toUpperCase(),
    observaciones: text(r.observaciones)
  })).filter(r => r.id_aplicacion && r.estado !== 'ANULADA')
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.numero_aplicacion - a.numero_aplicacion);
}

function aplicacionesFiltradas() {
  const desde = text($('filtroDesde')?.value);
  const hasta = text($('filtroHasta')?.value);
  const busqueda = text($('filtroObjetivo')?.value).toUpperCase();
  return aplicacionesNormalizadas().filter(a => {
    if (desde && a.fecha < desde) return false;
    if (hasta && a.fecha > hasta) return false;
    if (busqueda) {
      const heno = `${a.objetivo} ${a.siembra} ${a.camas} ${a.variedad} ${mezclaTexto(a.id_aplicacion)}`.toUpperCase();
      if (!heno.includes(busqueda)) return false;
    }
    return true;
  });
}

function reingresoPill(a) {
  if (!a.reingreso_hasta) return '<span class="muted">sin definir</span>';
  const activo = new Date(a.reingreso_hasta.replace(' ', 'T')) > new Date();
  return `<span class="pill ${activo ? 'bad' : 'ok'}">${activo ? 'CERRADO hasta ' : 'libre desde '}${a.reingreso_hasta}</span>`;
}

function renderAplicaciones() {
  renderRows($('aplicacionesBody'), aplicacionesFiltradas(), [
    a => a.fecha,
    a => fmtInt(a.numero_aplicacion),
    a => [a.siembra, a.camas].filter(Boolean).join(' · ') || '-',
    a => a.variedad || 'Todas',
    a => a.objetivo,
    a => `${fmtInt(a.litros_agua)} l`,
    a => mezclaTexto(a.id_aplicacion),
    a => a.costo_total ? fmtMoney(a.costo_total) : '-',
    a => reingresoPill(a),
    a => `<button class="btn small" type="button" data-reimprimir-ficha="${a.id_aplicacion}">Reimprimir</button>`
  ], 'Todavia no hay aplicaciones registradas.');
}

function renderKpisAp() {
  const apps = aplicacionesNormalizadas();
  const mes = todayISO().slice(0, 7);
  const delMes = apps.filter(a => a.fecha.startsWith(mes));
  const ahora = new Date();
  const cerrados = apps.filter(a => a.reingreso_hasta && new Date(a.reingreso_hasta.replace(' ', 'T')) > ahora);
  if ($('kAplicaciones')) $('kAplicaciones').textContent = fmtInt(apps.length);
  if ($('kAplicacionesNota')) $('kAplicacionesNota').textContent = apps.length
    ? `La ultima el ${apps[0].fecha}` : 'Registradas';
  if ($('kMes')) $('kMes').textContent = fmtInt(delMes.length);
  if ($('kAgua')) $('kAgua').textContent = `${fmtInt(delMes.reduce((a, x) => a + x.litros_agua, 0))} l`;
  if ($('kCosto')) $('kCosto').textContent = fmtMoney(delMes.reduce((a, x) => a + x.costo_total, 0));
  if ($('kReingreso')) $('kReingreso').textContent = fmtInt(cerrados.length);
  if ($('kReingresoNota')) $('kReingresoNota').textContent = cerrados.length
    ? `Hasta ${cerrados.map(c => c.reingreso_hasta).sort().pop()}` : 'Ningun bloque cerrado';
}

function pintarFichaImprimible(aplicacion, lineas) {
  const destino = $('fichaPrintReport');
  if (!destino) return;
  const filas = (lineas || []).map(l => `<tr>
      <td>${l.articulo}</td><td>${l.ingrediente_activo || ''}</td><td>${l.categoria}</td>
      <td>${l.dosis}</td><td>${fmtInt(l.cantidad)} ${l.unidad}</td><td>${l.lote || ''}</td></tr>`).join('');
  destino.innerHTML = `
    <h2>Ficha de aplicacion fitosanitaria N° ${fmtInt(aplicacion.numero_aplicacion)}</h2>
    <table class="guia-datos"><tbody>
      <tr><th>Fecha</th><td>${aplicacion.fecha}</td><th>Horario</th><td>${aplicacion.hora_inicio || '-'} a ${aplicacion.hora_fin || '-'}</td></tr>
      <tr><th>Siembras</th><td colspan="3">${[aplicacion.siembra, aplicacion.camas].filter(Boolean).join(' · ') || '-'}</td></tr>
      <tr><th>Variedad</th><td>${aplicacion.variedad || 'Todas'}</td><th>Objetivo</th><td>${aplicacion.objetivo}</td></tr>
      <tr><th>Agua</th><td>${fmtInt(aplicacion.litros_agua)} litros</td><th>Equipo</th><td>${aplicacion.equipo || '-'}</td></tr>
      <tr><th>Aplicador</th><td>${aplicacion.aplicador || '-'}</td><th>Clima</th><td>${aplicacion.clima || '-'}</td></tr>
    </tbody></table>
    <h3>Mezcla</h3>
    <table><thead><tr><th>Producto</th><th>Ingrediente activo</th><th>Categoria</th><th>Dosis</th><th>Consumo</th><th>Lote</th></tr></thead>
    <tbody>${filas}</tbody></table>
    <p><strong>Reingreso:</strong> ${aplicacion.reingreso_horas
      ? `${aplicacion.reingreso_horas} horas. No entrar al bloque hasta ${aplicacion.reingreso_hasta}.`
      : 'Sin periodo de reingreso definido en el catalogo.'}</p>
    ${aplicacion.observaciones ? `<p><strong>Observaciones:</strong> ${aplicacion.observaciones}</p>` : ''}
    <div class="guia-firmas">
      <div><span>Aplicador</span></div><div><span>Supervisa</span></div>
    </div>`;
}

function reimprimirFicha(idAplicacion) {
  const aplicacion = aplicacionesNormalizadas().find(a => a.id_aplicacion === text(idAplicacion));
  if (!aplicacion) return;
  pintarFichaImprimible(aplicacion, lineasDeAplicacion(idAplicacion));
  window.print();
}

async function cargarDatosAplicaciones() {
  const [articulos, movimientos, aplicaciones, detalle] = await Promise.all([
    loadSheet(ALTITUD.sheets.articulos).catch(() => []),
    loadSheet(ALTITUD.sheets.movimientosInventario).catch(() => []),
    loadSheet(ALTITUD.sheets.aplicaciones).catch(() => []),
    loadSheet(ALTITUD.sheets.aplicacionesDetalle).catch(() => [])
  ]);
  AP_ARTICULOS = articulos || [];
  AP_MOVIMIENTOS = movimientos || [];
  APLICACIONES_ROWS = aplicaciones || [];
  APLICACIONES_DETALLE_ROWS = detalle || [];
  AP_SALDOS = saldosInventario(AP_ARTICULOS, AP_MOVIMIENTOS);
  pintarSelectoresAp();
  renderKpisAp();
  renderAplicaciones();
  renderMezcla();
}

async function initAplicaciones() {
  if (!(await ALTITUD_PERMISOS.enforcePagePermission())) return;
  if ($('apFecha')) $('apFecha').value = todayISO();
  if ($('apHoraInicio')) $('apHoraInicio').value = '06:00';
  pintarSiembrasAp();
  $('apTodasSiembrasBtn')?.addEventListener('click', () => marcarSiembrasAp(true));
  $('apNingunaSiembraBtn')?.addEventListener('click', () => marcarSiembrasAp(false));

  $('logoutBtn')?.addEventListener('click', () => ALTITUD_AUTH.cerrarSesion());
  $('mezclaArticulo')?.addEventListener('change', pintarDosisSugerida);
  $('mezclaDosis')?.addEventListener('input', calcularConsumoLinea);
  $('apLitros')?.addEventListener('input', () => { calcularConsumoLinea(); renderMezcla(); });
  $('apFecha')?.addEventListener('change', renderMezcla);
  $('apHoraFin')?.addEventListener('change', renderMezcla);
  $('agregarMezclaBtn')?.addEventListener('click', agregarAMezcla);
  $('guardarAplicacionBtn')?.addEventListener('click', guardarAplicacion);
  $('limpiarAplicacionBtn')?.addEventListener('click', limpiarAplicacion);
  $('imprimirFichaBtn')?.addEventListener('click', () => {
    const apps = aplicacionesNormalizadas();
    if (apps.length) reimprimirFicha(apps[0].id_aplicacion);
    else setStatus('Todavia no hay ninguna ficha para imprimir.');
  });
  ['filtroDesde', 'filtroHasta', 'filtroObjetivo'].forEach(id =>
    $(id)?.addEventListener('input', renderAplicaciones));

  document.addEventListener('click', event => {
    const quitar = event.target.closest('[data-quitar-mezcla]');
    if (quitar) { quitarDeMezcla(quitar.dataset.quitarMezcla); return; }
    const reimprimir = event.target.closest('[data-reimprimir-ficha]');
    if (reimprimir) reimprimirFicha(reimprimir.dataset.reimprimirFicha);
  });

  setStatus('Cargando aplicaciones...');
  try {
    await cargarDatosAplicaciones();
    const apps = aplicacionesNormalizadas();
    const conSaldo = AP_SALDOS.filter(a => a.saldo > 0).length;
    setStatus(`${fmtInt(apps.length)} aplicaciones · ${fmtInt(conSaldo)} productos con saldo en bodega`);
  } catch (err) {
    setStatus(`No se pudieron cargar las aplicaciones: ${err.message}`);
  }
}

document.addEventListener('DOMContentLoaded', initAplicaciones);
