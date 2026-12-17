/* Armado de cajas
   Una caja puede llevar bunches de varias medidas. La ocupacion se calcula con
   las capacidades en tallos del catalogo (hoja TIPOS_CAJA, con la lista base de
   config.js como respaldo): cada medida ocupa tallos/capacidad y la caja esta
   llena cuando la suma llega al 100%.

   La caja NO descuenta el cuarto frio: la flor empacada sigue estando en la
   finca hasta que se vende. El descuento lo sigue haciendo la venta. Lo que si
   hace esta pantalla es avisar cuando lo empacado supera lo que hay en camara,
   para no armar cajas con flor que no existe. */

const CAJAS_ESTADOS = ['ARMADA', 'DESPACHADA', 'ANULADA'];
let CAJAS_ROWS = [];
let CAJAS_DETALLE_ROWS = [];
let CAJAS_STOCK = null;
let CAJA_LINEAS = [];
// El id se fija cuando empieza el borrador, no en cada intento de guardado. Si
// el POST llega al servidor pero la respuesta se pierde ("Failed to fetch"), el
// reintento pisa la misma fila en vez de crear una caja duplicada. Paso de
// verdad en la prueba del 16/12: dos filas con el numero 3.
let CAJA_BORRADOR_ID = '';

function idBorradorCaja() {
  if (!CAJA_BORRADOR_ID) CAJA_BORRADOR_ID = `CJ-${Date.now()}`;
  return CAJA_BORRADOR_ID;
}

/* ---------- normalizacion ---------- */

function normalizarCaja(row = {}) {
  return {
    id_caja: text(row.id_caja),
    numero_caja: asNumber(row.numero_caja),
    fecha: normalizarFecha(row.fecha),
    tipo_caja: text(row.tipo_caja).toUpperCase(),
    cliente: text(row.cliente),
    destino: text(row.destino),
    tallos_total: asNumber(row.tallos_total),
    bunches_total: asNumber(row.bunches_total),
    ocupacion_pct: asNumber(row.ocupacion_pct),
    detalle: text(row.detalle),
    id_despacho: text(row.id_despacho),
    guia_remision: text(row.guia_remision),
    estado: (CAJAS_ESTADOS.includes(text(row.estado).toUpperCase()) ? text(row.estado).toUpperCase() : 'ARMADA'),
    responsable: text(row.responsable).toUpperCase(),
    observaciones: text(row.observaciones),
    creado_en: text(row.creado_en),
    origen: text(row.origen)
  };
}

function normalizarLineaCaja(row = {}) {
  const tallos = asNumber(row.tallos);
  const bunches = asNumber(row.bunches);
  return {
    id_linea_caja: text(row.id_linea_caja),
    id_caja: text(row.id_caja),
    numero_caja: asNumber(row.numero_caja),
    fecha: normalizarFecha(row.fecha),
    tipo_caja: text(row.tipo_caja).toUpperCase(),
    cliente: text(row.cliente),
    variedad: normalizarVariedad(row.variedad),
    medida_cm: normalizarMedida(row.medida_cm),
    categoria: normalizarCategoria(row.categoria),
    bunches: bunches || Math.ceil(tallos / (ALTITUD.tallosPorBunch || 10)),
    tallos: tallos || bunches * (ALTITUD.tallosPorBunch || 10),
    estado: text(row.estado).toUpperCase() || 'ARMADA',
    creado_en: text(row.creado_en),
    origen: text(row.origen)
  };
}

function cajasVivas() {
  return CAJAS_ROWS.filter(row => row.estado !== 'ANULADA' && row.id_caja);
}

// Solo las cajas armadas comprometen flor de la camara. Una caja despachada ya
// salio por una guia, y esa guia escribio la salida en VENTAS, asi que el
// cuarto frio ya la descontO. Si se siguiera contando aqui se restaria dos
// veces y el "sin empacar" iria quedando corto despacho tras despacho.
function cajasQueComprometenStock() {
  return CAJAS_ROWS.filter(row => row.estado === 'ARMADA' && row.id_caja);
}

function lineasDeCaja(idCaja) {
  return CAJAS_DETALLE_ROWS.filter(row => row.id_caja === idCaja);
}

/* ---------- cruce con el cuarto frio ---------- */

// Tallos ya comprometidos en cajas que todavia no se venden, por variedad+medida.
function empacadoPorKey() {
  const vivas = new Set(cajasQueComprometenStock().map(row => row.id_caja));
  const map = {};
  CAJAS_DETALLE_ROWS.forEach(row => {
    if (!vivas.has(row.id_caja)) return;
    const key = stockKey(row.variedad, row.medida_cm);
    map[key] = (map[key] || 0) + row.tallos;
  });
  return map;
}

function disponibleParaEmpacar(variedad, medida, excluirCaja = '') {
  const stock = CAJAS_STOCK ? getStockForSale(CAJAS_STOCK, variedad, medida).stockDisponible : 0;
  const key = stockKey(variedad, medida);
  const vivas = new Set(cajasQueComprometenStock().filter(row => row.id_caja !== excluirCaja).map(row => row.id_caja));
  let empacado = 0;
  CAJAS_DETALLE_ROWS.forEach(row => {
    if (!vivas.has(row.id_caja)) return;
    if (stockKey(row.variedad, row.medida_cm) !== key) return;
    empacado += row.tallos;
  });
  // Lo que ya esta en una caja armada sigue contando en el cuarto frio, pero no
  // se puede volver a empacar. Por eso se resta aqui y no del stock general.
  const enBorrador = CAJA_LINEAS
    .filter(l => stockKey(l.variedad, l.medida_cm) === key)
    .reduce((a, l) => a + l.tallos, 0);
  return { stock, empacado, enBorrador, libre: stock - empacado - enBorrador };
}

/* ---------- formulario ---------- */

function tipoCajaActual() {
  return text($('cajaTipo')?.value).toUpperCase();
}

function pintarTiposCaja() {
  const select = $('cajaTipo');
  if (!select) return;
  const previo = select.value;
  select.innerHTML = tiposCaja()
    .map(t => `<option value="${t.tipo}">${t.tipo} - ${t.nombre} (${dimensionesCaja(t.tipo)} cm)</option>`)
    .join('');
  if (previo && tipoCaja(previo)) select.value = previo;
  pintarTablaCapacidades();
}

function pintarTablaCapacidades() {
  const body = $('capacidadesBody');
  if (!body) return;
  const medidas = ALTITUD.medidasComerciales;
  renderRows(body, tiposCaja(), [
    t => `<strong>${t.tipo}</strong>`,
    t => t.nombre,
    t => `${dimensionesCaja(t.tipo)} cm`,
    ...medidas.map(m => t => (asNumber(t.caps[m]) ? fmtInt(t.caps[m]) : '<span class="celda-nota">no aplica</span>'))
  ], 'Sin tipos de caja cargados.');
}

function pintarSelectoresLinea() {
  const variedad = $('lineaVariedad');
  if (variedad) variedad.innerHTML = '<option value="">Variedad</option>' + ALTITUD.variedades.map(v => `<option value="${v}">${v}</option>`).join('');
  const medida = $('lineaMedida');
  if (medida) medida.innerHTML = '<option value="">Medida</option>' + ALTITUD.medidasComerciales.map(m => `<option value="${m}">${medidaLabel(m)}</option>`).join('');
}

function pintarClientes(clientes) {
  const lista = $('listaClientes');
  if (!lista) return;
  const previos = Array.from(new Set(cajasVivas().map(row => row.cliente).filter(Boolean)));
  const todos = Array.from(new Set([...clientes, ...previos])).sort();
  lista.innerHTML = todos.map(c => `<option value="${c}"></option>`).join('');
}

/* ---------- lineas en memoria ---------- */

function agregarLinea() {
  const aviso = $('lineaAviso');
  const variedad = normalizarVariedad($('lineaVariedad').value);
  const medida = normalizarMedida($('lineaMedida').value);
  const categoria = normalizarCategoria($('lineaCategoria').value);
  const bunches = asNumber($('lineaBunches').value);
  const tallos = asNumber($('lineaTallos').value) || bunches * (ALTITUD.tallosPorBunch || 10);

  if (!variedad || !medida) { aviso.textContent = 'Elige variedad y medida.'; return; }
  if (!capacidadCaja(tipoCajaActual(), medida)) {
    aviso.textContent = `La caja ${tipoCajaActual()} no tiene capacidad cargada para ${medidaLabel(medida)}. Agregala en la hoja TIPOS_CAJA.`;
    return;
  }
  if (tallos <= 0) { aviso.textContent = 'Escribe cuantos bunches o tallos entran.'; return; }

  const existente = CAJA_LINEAS.find(l => l.variedad === variedad && l.medida_cm === medida && l.categoria === categoria);
  if (existente) {
    existente.tallos += tallos;
    existente.bunches = Math.ceil(existente.tallos / (ALTITUD.tallosPorBunch || 10));
  } else {
    CAJA_LINEAS.push({ variedad, medida_cm: medida, categoria, tallos, bunches: Math.ceil(tallos / (ALTITUD.tallosPorBunch || 10)) });
  }

  $('lineaBunches').value = '';
  $('lineaTallos').value = '';
  aviso.textContent = '';
  pintarCajaEnArmado();
}

function quitarLinea(indice) {
  CAJA_LINEAS.splice(indice, 1);
  pintarCajaEnArmado();
}

function limpiarCaja() {
  CAJA_LINEAS = [];
  CAJA_BORRADOR_ID = '';
  $('cajaObservaciones').value = '';
  $('lineaAviso').textContent = '';
  pintarCajaEnArmado();
}

/* ---------- pintado de la caja en armado ---------- */

function barraOcupacion(fraccion, excede) {
  const ancho = Math.min(100, Math.round(fraccion * 1000) / 10);
  const clase = excede ? 'excede' : (fraccion >= 0.999 ? 'llena' : '');
  return `<div class="caja-barra ${clase}"><span style="width:${ancho}%"></span></div>`;
}

function pintarCajaEnArmado() {
  const tipo = tipoCajaActual();
  const ocupacion = ocupacionCaja(tipo, CAJA_LINEAS);
  const body = $('lineasBody');

  renderRows(body, ocupacion.detalle.map((l, i) => ({ ...l, _i: i })), [
    l => l.variedad,
    l => medidaLabel(l.medida),
    l => l.categoria || '-',
    l => fmtInt(l.bunches),
    l => fmtInt(l.tallos),
    l => `${fmtInt(l.capacidad)} tallos`,
    l => `<strong>${(l.fraccion * 100).toFixed(1).replace('.', ',')}%</strong>`,
    l => `<button class="btn danger small" type="button" data-quitar-linea="${l._i}">Quitar</button>`
  ], 'Todavia no agregaste nada a esta caja.');

  $('cajaOcupacion').innerHTML = barraOcupacion(ocupacion.fraccion, ocupacion.excede);
  $('cajaOcupacionTexto').textContent = `${(ocupacion.fraccion * 100).toFixed(1).replace('.', ',')}% de una ${tipo || 'caja'}`;
  $('cajaTallos').textContent = fmtInt(ocupacion.tallos);
  $('cajaBunches').textContent = fmtInt(ocupacion.bunches);

  // Que mas cabe en el espacio libre, medida por medida.
  const cupos = ALTITUD.medidasComerciales
    .filter(m => capacidadCaja(tipo, m))
    .map(m => `${medidaLabel(m)}: ${fmtInt(cupoRestanteCaja(tipo, CAJA_LINEAS, m))} tallos`);
  $('cajaCupo').textContent = ocupacion.excede
    ? 'La caja esta pasada.'
    : (ocupacion.libre <= 0.0001 ? 'Caja llena.' : `Todavia caben - ${cupos.join('  ·  ')}`);

  const avisos = [];
  if (ocupacion.excede) {
    avisos.push({ tipo: 'bad', mensaje: `Se paso de la caja: ${(ocupacion.fraccion * 100).toFixed(1).replace('.', ',')}% de una ${tipo}. Saca tallos o usa una caja mas grande.` });
  }
  CAJA_LINEAS.forEach(l => {
    const d = disponibleParaEmpacar(l.variedad, l.medida_cm);
    // enBorrador ya incluye esta linea, por eso se compara contra stock-empacado.
    const disponibleReal = d.stock - d.empacado;
    if (l.tallos > disponibleReal) {
      avisos.push({ tipo: 'bad', mensaje: `${l.variedad} ${medidaLabel(l.medida_cm)}: estas empacando ${fmtInt(l.tallos)} tallos y en camara quedan ${fmtInt(Math.max(0, disponibleReal))} sin empacar.` });
    }
  });
  pintarAvisos($('cajaAvisos'), avisos);

  const guardar = $('guardarCajaBtn');
  if (guardar) guardar.disabled = !CAJA_LINEAS.length || ocupacion.excede;
}

function pintarAvisos(contenedor, avisos) {
  if (!contenedor) return;
  contenedor.innerHTML = avisos.length
    ? avisos.map(a => `<div class="notice ${a.tipo === 'bad' ? 'bad' : 'warn'}">${a.mensaje}</div>`).join('')
    : '';
}

/* ---------- guardar ---------- */

function siguienteNumeroCaja() {
  const max = CAJAS_ROWS.reduce((a, row) => Math.max(a, asNumber(row.numero_caja)), 0);
  return max + 1;
}

// Guardar tarda unos segundos contra el Apps Script. Sin este cerrojo, un doble
// clic arranca la segunda caja antes de que la primera entre en CAJAS_ROWS, y
// las dos se llevan el mismo numero. Paso real: dos cajas numero 1 el 15/12.
let GUARDANDO_CAJA = false;

async function guardarCaja() {
  const tipo = tipoCajaActual();
  const ocupacion = ocupacionCaja(tipo, CAJA_LINEAS);
  if (GUARDANDO_CAJA) return;
  if (!CAJA_LINEAS.length) { setStatus('La caja esta vacia.'); return; }
  if (ocupacion.excede) { setStatus('No se guarda: la caja esta pasada de capacidad.'); return; }
  GUARDANDO_CAJA = true;
  const boton = $('guardarCajaBtn');
  if (boton) boton.disabled = true;

  const ahora = new Date();
  const idCaja = idBorradorCaja();
  const numero = siguienteNumeroCaja();
  const fecha = $('cajaFecha').value || todayISO();
  const cliente = text($('cajaCliente').value);
  const destino = text($('cajaDestino').value);
  const responsable = text($('cajaResponsable').value).toUpperCase();

  const caja = {
    id_caja: idCaja,
    numero_caja: numero,
    fecha,
    tipo_caja: tipo,
    cliente,
    destino,
    tallos_total: ocupacion.tallos,
    bunches_total: ocupacion.bunches,
    ocupacion_pct: Math.round(ocupacion.fraccion * 1000) / 10,
    detalle: resumenLineasCaja(CAJA_LINEAS),
    id_despacho: '',
    guia_remision: '',
    estado: 'ARMADA',
    responsable,
    observaciones: text($('cajaObservaciones').value),
    creado_en: ahora.toISOString(),
    origen: 'ARMADO_CAJAS_WEB'
  };

  // Las lineas cuelgan del id de la caja por la misma razon: un reintento tiene
  // que pisar las mismas filas, no agregar el contenido dos veces.
  const lineas = CAJA_LINEAS.map((l, i) => ({
    id_linea_caja: `${idCaja}-L${i + 1}`,
    id_caja: idCaja,
    numero_caja: numero,
    fecha,
    tipo_caja: tipo,
    cliente,
    variedad: l.variedad,
    medida_cm: l.medida_cm,
    categoria: l.categoria,
    bunches: l.bunches,
    tallos: l.tallos,
    estado: 'ARMADA',
    creado_en: ahora.toISOString(),
    origen: 'ARMADO_CAJAS_WEB'
  }));

  setStatus(`Guardando caja ${numero}...`);
  try {
    await submitRecord(ALTITUD.sheets.cajas, caja);
    // Las medidas van juntas. Una por una, una caja de cuatro medidas eran
    // cinco viajes al servidor y el que fallaba dejaba la caja con menos flor
    // de la que dice su cabecera.
    await submitRecords(ALTITUD.sheets.cajasDetalle, lineas);
    CAJAS_ROWS = [normalizarCaja(caja), ...CAJAS_ROWS];
    CAJAS_DETALLE_ROWS = [...lineas.map(normalizarLineaCaja), ...CAJAS_DETALLE_ROWS];
    limpiarCaja();
    renderCajas();
    document.dispatchEvent(new CustomEvent('altitud:caja-guardada'));
    setStatus(`Caja ${numero} guardada: ${fmtInt(caja.tallos_total)} tallos en una ${tipo}.`);
  } catch (err) {
    setStatus(`No se pudo guardar la caja: ${err.message}`);
  } finally {
    GUARDANDO_CAJA = false;
    pintarCajaEnArmado();
  }
}

async function anularCaja(idCaja) {
  const caja = CAJAS_ROWS.find(row => row.id_caja === idCaja);
  if (!caja) return;
  if (!confirm(`Anular la caja ${caja.numero_caja}? La flor vuelve a quedar libre para empacar.`)) return;
  setStatus(`Anulando caja ${caja.numero_caja}...`);
  try {
    await submitRecord(ALTITUD.sheets.cajas, { id_caja: idCaja, estado: 'ANULADA' });
    caja.estado = 'ANULADA';
    renderCajas();
    document.dispatchEvent(new CustomEvent('altitud:caja-guardada'));
    setStatus(`Caja ${caja.numero_caja} anulada.`);
  } catch (err) {
    setStatus(`No se pudo anular: ${err.message}`);
  }
}

/* ---------- listado ---------- */

function filtrosCajas() {
  return {
    desde: $('filtroDesde')?.value || '',
    hasta: $('filtroHasta')?.value || '',
    cliente: text($('filtroCliente')?.value).toUpperCase(),
    tipo: text($('filtroTipo')?.value).toUpperCase(),
    verAnuladas: !!$('filtroAnuladas')?.checked
  };
}

function cajasFiltradas() {
  const f = filtrosCajas();
  return CAJAS_ROWS.filter(row => {
    if (!f.verAnuladas && row.estado === 'ANULADA') return false;
    if (f.desde && row.fecha < f.desde) return false;
    if (f.hasta && row.fecha > f.hasta) return false;
    if (f.cliente && !row.cliente.toUpperCase().includes(f.cliente)) return false;
    if (f.tipo && row.tipo_caja !== f.tipo) return false;
    return true;
  }).sort((a, b) => b.numero_caja - a.numero_caja);
}

function contenidoCaja(idCaja) {
  const lineas = lineasDeCaja(idCaja);
  if (!lineas.length) return '<span class="celda-nota">Sin detalle</span>';
  return lineas.map(l => `${l.variedad} ${medidaLabel(l.medida_cm)}${l.categoria ? ' ' + l.categoria : ''} · <strong>${fmtInt(l.bunches)}</strong> b. (${fmtInt(l.tallos)} tallos)`).join('<br>');
}

function estadoCajaPill(row) {
  if (row.estado === 'ANULADA') return '<span class="pill bad">ANULADA</span>';
  if (row.estado === 'DESPACHADA') return '<span class="pill">DESPACHADA</span>';
  return '<span class="pill warn">ARMADA</span>';
}

function renderCajas() {
  const rows = cajasFiltradas();
  renderRows($('cajasBody'), rows, [
    r => `<strong>${fmtInt(r.numero_caja)}</strong>`,
    r => r.fecha,
    r => `${r.tipo_caja}<span class="celda-nota">${dimensionesCaja(r.tipo_caja)} cm</span>`,
    r => r.cliente || '-',
    r => r.destino || '-',
    r => contenidoCaja(r.id_caja),
    r => fmtInt(r.bunches_total),
    r => fmtInt(r.tallos_total),
    r => `${String(r.ocupacion_pct).replace('.', ',')}%`,
    r => estadoCajaPill(r),
    r => r.estado === 'ANULADA' ? '' : `<button class="btn danger small" type="button" data-anular-caja="${r.id_caja}">Anular</button>`
  ], 'Sin cajas armadas todavia.');

  const vivas = rows.filter(r => r.estado !== 'ANULADA');
  $('kCajas').textContent = fmtInt(vivas.length);
  $('kTallosEmpacados').textContent = fmtInt(vivas.reduce((a, r) => a + r.tallos_total, 0));
  $('kBunchesEmpacados').textContent = fmtInt(vivas.reduce((a, r) => a + r.bunches_total, 0));
  const porTipo = {};
  vivas.forEach(r => { porTipo[r.tipo_caja] = (porTipo[r.tipo_caja] || 0) + 1; });
  $('kPorTipo').textContent = Object.keys(porTipo).length
    ? Object.entries(porTipo).map(([t, n]) => `${n} ${t}`).join(' · ')
    : '-';
  const ocupacionMedia = vivas.length ? vivas.reduce((a, r) => a + r.ocupacion_pct, 0) / vivas.length : 0;
  $('kOcupacion').textContent = `${ocupacionMedia.toFixed(1).replace('.', ',')}%`;

  renderDisponibilidad();
}

// Cuanto queda sin empacar en camara, que es lo que se puede meter en una caja.
function renderDisponibilidad() {
  if (!CAJAS_STOCK) return;
  const empacado = empacadoPorKey();
  const filas = (CAJAS_STOCK.porVariedadMedida || [])
    .filter(row => esMedidaComercial(row.medida))
    .map(row => {
      const key = stockKey(row.variedad, row.medida);
      const yaEmpacado = empacado[key] || 0;
      return { ...row, yaEmpacado, sinEmpacar: row.stockDisponible - yaEmpacado };
    })
    .filter(row => row.stockDisponible > 0 || row.yaEmpacado > 0);

  renderRows($('disponibleBody'), filas, [
    r => r.variedad,
    r => medidaLabel(r.medida),
    r => fmtInt(r.stockDisponible),
    r => fmtInt(r.yaEmpacado),
    r => `<strong>${fmtInt(Math.max(0, r.sinEmpacar))}</strong>${r.sinEmpacar < 0 ? '<span class="falta"> empacaste de mas</span>' : ''}`,
    r => tiposCaja().map(t => {
      const n = cajasNecesarias(t.tipo, r.medida, Math.max(0, r.sinEmpacar));
      return n ? `${n} ${t.tipo}` : '';
    }).filter(Boolean).join(' · ') || '-'
  ], 'El cuarto frio no tiene flor de exportacion disponible.');
}

/* ---------- impresion ---------- */

function imprimirCajas() {
  const rows = cajasFiltradas().filter(r => r.estado !== 'ANULADA');
  const reporte = $('cajasPrintReport');
  if (!reporte) return;
  // Las dos hojas imprimibles comparten la misma regla de @media print: si las
  // dos tienen contenido, salen las dos. Se vacia la otra antes de imprimir.
  const guia = $('guiaPrintReport');
  if (guia) guia.innerHTML = '';
  const total = rows.reduce((a, r) => a + r.tallos_total, 0);
  const porTipo = {};
  rows.forEach(r => { porTipo[r.tipo_caja] = (porTipo[r.tipo_caja] || 0) + 1; });
  reporte.innerHTML = `
    <h2>Altitud Flowers - Detalle de cajas</h2>
    <p>${rows.length} cajas · ${fmtInt(total)} tallos · ${Object.entries(porTipo).map(([t, n]) => `${n} ${t}`).join(', ') || '-'}</p>
    <table>
      <thead><tr><th>Caja</th><th>Fecha</th><th>Tipo</th><th>Cliente</th><th>Destino</th><th>Contenido</th><th>Bunches</th><th>Tallos</th></tr></thead>
      <tbody>${rows.map(r => `<tr><td>${fmtInt(r.numero_caja)}</td><td>${r.fecha}</td><td>${r.tipo_caja}</td><td>${r.cliente || '-'}</td><td>${r.destino || '-'}</td><td>${contenidoCaja(r.id_caja)}</td><td>${fmtInt(r.bunches_total)}</td><td>${fmtInt(r.tallos_total)}</td></tr>`).join('')}</tbody>
    </table>`;
  window.print();
}

/* ---------- arranque ---------- */

async function initArmadoCajas() {
  if (!(await ALTITUD_PERMISOS.enforcePagePermission())) return;
  renderAltitudNav();
  setStatus('Cargando...');

  pintarSelectoresLinea();
  $('cajaFecha').value = $('cajaFecha').value || todayISO();
  const usuario = ALTITUD_PERMISOS.getCurrentUser();
  $('cajaResponsable').value = text(usuario.nombre || usuario.usuario || '').toUpperCase();

  await cargarTiposCaja();
  pintarTiposCaja();

  let clientes = [];
  try { clientes = (await loadSheet(ALTITUD.sheets.clientes)).map(row => text(row.cliente)).filter(Boolean); } catch (err) { clientes = []; }

  try { CAJAS_ROWS = (await loadSheet(ALTITUD.sheets.cajas)).map(normalizarCaja).filter(row => row.id_caja); } catch (err) { CAJAS_ROWS = []; }
  try { CAJAS_DETALLE_ROWS = (await loadSheet(ALTITUD.sheets.cajasDetalle)).map(normalizarLineaCaja).filter(row => row.id_caja); } catch (err) { CAJAS_DETALLE_ROWS = []; }

  await loadSaldoAperturaCuartoFrio();
  try {
    const { quality, sales } = await loadProcessedAndSales();
    CAJAS_STOCK = calculateColdRoomStock(quality, sales);
  } catch (err) {
    CAJAS_STOCK = null;
  }

  pintarClientes(clientes);
  const filtroTipo = $('filtroTipo');
  if (filtroTipo) filtroTipo.innerHTML = '<option value="">Todas</option>' + tiposCaja().map(t => `<option value="${t.tipo}">${t.tipo}</option>`).join('');

  pintarCajaEnArmado();
  renderCajas();
  setStatus(`${cajasVivas().length} cajas armadas · ${tiposCaja().length} tipos de caja en catalogo`);

  $('cajaTipo')?.addEventListener('change', () => { pintarTablaCapacidades(); pintarCajaEnArmado(); });
  $('agregarLineaBtn')?.addEventListener('click', agregarLinea);
  $('limpiarCajaBtn')?.addEventListener('click', limpiarCaja);
  $('guardarCajaBtn')?.addEventListener('click', guardarCaja);
  $('imprimirCajasBtn')?.addEventListener('click', imprimirCajas);
  $('lineasBody')?.addEventListener('click', e => {
    const boton = e.target.closest('[data-quitar-linea]');
    if (boton) quitarLinea(Number(boton.dataset.quitarLinea));
  });
  $('cajasBody')?.addEventListener('click', e => {
    const boton = e.target.closest('[data-anular-caja]');
    if (boton) anularCaja(boton.dataset.anularCaja);
  });
  ['filtroDesde', 'filtroHasta', 'filtroCliente', 'filtroTipo', 'filtroAnuladas'].forEach(id => {
    $(id)?.addEventListener('input', renderCajas);
    $(id)?.addEventListener('change', renderCajas);
  });
  $('lineaBunches')?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); agregarLinea(); } });
  $('lineaTallos')?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); agregarLinea(); } });

  if (typeof initGuiaRemision === 'function') {
    try { await initGuiaRemision(); } catch (err) { setStatus(`Cajas listas, pero la guia no cargo: ${err.message}`); }
  }
}

document.addEventListener('DOMContentLoaded', initArmadoCajas);
