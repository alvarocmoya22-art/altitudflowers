/* Guia de remision
   Agrupa cajas ya armadas en un despacho y arma el documento imprimible con el
   detalle de que lleva cada caja.

   Esto NO es el documento electronico del SRI: la guia de remision electronica
   se emite desde el sistema de facturacion. Esta sirve para el chofer, para el
   cliente que recibe y para el control interno, y lleva los mismos datos para
   poder transcribirla sin inventar nada.

   Los datos fijos de la finca viven en la hoja CONFIGURACION, no en el codigo,
   para poder corregirlos sin tocar nada. */

const GUIA_CONFIG_CLAVES = [
  ['empresa_razon_social', 'Razon social'],
  ['empresa_ruc', 'RUC'],
  ['empresa_direccion', 'Direccion matriz'],
  ['empresa_establecimiento', 'Establecimiento'],
  ['guia_punto_partida', 'Punto de partida'],
  ['transportista_nombre', 'Transportista habitual'],
  ['transportista_ruc', 'RUC / cedula transportista'],
  ['transportista_placa', 'Placa']
];
const MOTIVOS_TRASLADO = ['VENTA', 'TRASLADO ENTRE ESTABLECIMIENTOS', 'CONSIGNACION', 'DEVOLUCION', 'OTRO'];

let GUIA_CONFIG = {};
let GUIAS_ROWS = [];
let GUIA_SELECCION = new Set();

/* ---------- datos fijos de la finca ---------- */

async function cargarConfigEmpresa() {
  GUIA_CONFIG = {};
  try {
    (await loadSheet(ALTITUD.sheets.configuracion)).forEach(row => {
      const clave = text(row.clave);
      if (clave) GUIA_CONFIG[clave] = text(row.valor);
    });
  } catch (err) {
    /* la hoja puede no existir todavia: se trabaja con los campos vacios */
  }
  return GUIA_CONFIG;
}

function pintarConfigEmpresa() {
  const grid = $('empresaGrid');
  if (!grid) return;
  grid.innerHTML = GUIA_CONFIG_CLAVES.map(([clave, etiqueta]) =>
    `<div class="field"><label for="cfg_${clave}">${etiqueta}</label><input id="cfg_${clave}" value="${(GUIA_CONFIG[clave] || '').replace(/"/g, '&quot;')}"></div>`
  ).join('');
}

async function guardarConfigEmpresa() {
  const aviso = $('empresaAviso');
  aviso.textContent = 'Guardando...';
  try {
    for (const [clave, etiqueta] of GUIA_CONFIG_CLAVES) {
      const valor = text($(`cfg_${clave}`).value);
      GUIA_CONFIG[clave] = valor;
      await submitRecord(ALTITUD.sheets.configuracion, {
        clave, valor, grupo: 'GUIA_REMISION', descripcion: etiqueta,
        estado: 'ACTIVO', actualizado_en: new Date().toISOString(), origen: 'ARMADO_CAJAS_WEB'
      });
    }
    aviso.textContent = 'Datos guardados. Ya salen solos en cada guia.';
    precargarGuiaDesdeConfig();
  } catch (err) {
    aviso.textContent = `No se pudo guardar: ${err.message}`;
  }
}

function precargarGuiaDesdeConfig() {
  if (!text($('guiaPartida').value)) $('guiaPartida').value = GUIA_CONFIG.guia_punto_partida || '';
  if (!text($('guiaTransportista').value)) $('guiaTransportista').value = GUIA_CONFIG.transportista_nombre || '';
  if (!text($('guiaTransportistaRuc').value)) $('guiaTransportistaRuc').value = GUIA_CONFIG.transportista_ruc || '';
  if (!text($('guiaPlaca').value)) $('guiaPlaca').value = GUIA_CONFIG.transportista_placa || '';
}

/* ---------- cajas que se pueden despachar ---------- */

// Solo cajas armadas que todavia no entraron en ninguna guia.
function cajasSinDespachar() {
  return CAJAS_ROWS
    .filter(row => row.estado === 'ARMADA' && !row.id_despacho)
    .sort((a, b) => a.numero_caja - b.numero_caja);
}

function cajasDeLaGuia() {
  return cajasSinDespachar().filter(row => GUIA_SELECCION.has(row.id_caja));
}

function clientesConCajas() {
  return Array.from(new Set(cajasSinDespachar().map(row => row.cliente).filter(Boolean))).sort();
}

// El filtro es para ver menos cajas en pantalla; el destinatario de la guia se
// escribe aparte. Si no fueran dos cosas distintas, una caja guardada sin
// cliente nunca se podria despachar.
function renderCajasParaGuia() {
  const filtro = text($('guiaFiltroCajas')?.value);
  const disponibles = cajasSinDespachar().filter(row => {
    if (!filtro) return true;
    if (filtro === '__SIN__') return !row.cliente;
    return row.cliente.toUpperCase() === filtro.toUpperCase();
  });
  // Al cambiar el filtro se sueltan las cajas que ya no estan a la vista, para
  // no despachar sin querer cajas de otro cliente.
  const visibles = new Set(disponibles.map(row => row.id_caja));
  Array.from(GUIA_SELECCION).forEach(id => { if (!visibles.has(id)) GUIA_SELECCION.delete(id); });

  renderRows($('guiaCajasBody'), disponibles, [
    r => `<label class="checkline checkline-tabla"><input type="checkbox" data-guia-caja="${r.id_caja}" ${GUIA_SELECCION.has(r.id_caja) ? 'checked' : ''}> ${fmtInt(r.numero_caja)}</label>`,
    r => r.fecha,
    r => r.tipo_caja,
    r => r.cliente || '-',
    r => contenidoCaja(r.id_caja),
    r => fmtInt(r.bunches_total),
    r => fmtInt(r.tallos_total)
  ], 'No hay cajas armadas pendientes de despachar.');

  actualizarResumenGuia();
}

// Marcar una caja no vuelve a dibujar la tabla: si lo hiciera, cada clic
// saltaria el scroll al inicio y con muchas cajas es imposible trabajar.
function actualizarResumenGuia() {
  const elegidas = cajasDeLaGuia();
  $('guiaResumen').textContent = elegidas.length
    ? `${elegidas.length} ${elegidas.length === 1 ? 'caja' : 'cajas'} · ${fmtInt(elegidas.reduce((a, r) => a + r.bunches_total, 0))} bunches · ${fmtInt(elegidas.reduce((a, r) => a + r.tallos_total, 0))} tallos`
    : 'Marca las cajas que salen en este viaje.';
  const boton = $('generarGuiaBtn');
  if (boton) boton.disabled = !elegidas.length || GENERANDO_GUIA;
}

/* ---------- generar ---------- */

function datosDeLaGuia() {
  return {
    numero_guia: text($('guiaNumero').value),
    fecha_emision: $('guiaFechaEmision').value || todayISO(),
    fecha_inicio_traslado: $('guiaFechaInicio').value || todayISO(),
    fecha_fin_traslado: $('guiaFechaFin').value || '',
    cliente: text($('guiaCliente').value),
    destinatario_ruc: text($('guiaDestinatarioRuc').value),
    destinatario_direccion: text($('guiaDestinatarioDireccion').value),
    punto_partida: text($('guiaPartida').value),
    punto_llegada: text($('guiaLlegada').value),
    motivo_traslado: text($('guiaMotivo').value),
    transportista: text($('guiaTransportista').value),
    transportista_ruc: text($('guiaTransportistaRuc').value),
    placa: text($('guiaPlaca').value).toUpperCase(),
    documento_sustento: text($('guiaSustento').value),
    observaciones: text($('guiaObservaciones').value)
  };
}

// La guia es la que descarga el cuarto frio, no la factura. Al despachar se
// escribe la salida en VENTAS_VENDEDORES con precio 0: asi la camara deja de
// contar esa flor el mismo dia que sale el camion, sin tener que inventar un
// precio que todavia no se conoce. El precio se pone despues, y la factura se
// engancha desde Estado de Cuenta como con cualquier otro despacho.
function salidasDeLaGuia(cajas, guia) {
  const porClave = new Map();
  cajas.forEach(caja => {
    lineasDeCaja(caja.id_caja).forEach(linea => {
      const clave = `${linea.variedad}|${linea.medida_cm}|${linea.categoria}`;
      if (!porClave.has(clave)) {
        porClave.set(clave, { variedad: linea.variedad, medida_cm: linea.medida_cm, categoria: linea.categoria, tallos: 0, bunches: 0 });
      }
      const acumulado = porClave.get(clave);
      acumulado.tallos += linea.tallos;
      acumulado.bunches += linea.bunches;
    });
  });
  const ahora = new Date().toISOString();
  const sustento = text(guia.documento_sustento);
  const cajasTexto = `${cajas.length} ${cajas.length === 1 ? 'caja' : 'cajas'}`;
  return Array.from(porClave.values()).map((linea, i) => ({
    id_venta: `${guia.id_guia}-V${i + 1}`,
    fecha: guia.fecha_inicio_traslado || guia.fecha_emision,
    hora: new Date().toTimeString().slice(0, 5),
    vendedor: guia.responsable || '',
    cliente: guia.cliente,
    variedad: linea.variedad,
    medida_cm: linea.medida_cm,
    tipo: 'COMERCIAL',
    bunches: linea.bunches,
    tallos: linea.tallos,
    precio_unitario: 0,
    total_venta: 0,
    tipo_caja: cajas[0] ? cajas[0].tipo_caja : '',
    bunches_por_caja: 0,
    // El numero real de cajas vive en la guia, que es donde corresponde. Aqui
    // se deja en 0 para no repartir cajas enteras entre medidas distintas.
    cajas_enviadas: 0,
    numero_factura: sustento,
    estado_facturacion: sustento ? 'FACTURADO' : 'PENDIENTE',
    facturado_en: sustento ? ahora : '',
    estado: 'VENDIDO',
    observaciones: `Salida por guia ${guia.numero_guia || 'sin numero'} · ${cajasTexto}`,
    creado_en: ahora,
    origen: 'GUIA_REMISION'
  }));
}

let GENERANDO_GUIA = false;
// Igual que con las cajas: el id se fija una vez y solo se suelta cuando la
// guia quedo guardada. Si el POST llega pero la respuesta se pierde, reintentar
// pisa las mismas filas en vez de emitir la guia dos veces.
let GUIA_BORRADOR_ID = '';

function idBorradorGuia() {
  if (!GUIA_BORRADOR_ID) GUIA_BORRADOR_ID = `GR-${Date.now()}`;
  return GUIA_BORRADOR_ID;
}

async function generarGuia() {
  if (GENERANDO_GUIA) return;
  const cajas = cajasDeLaGuia();
  if (!cajas.length) { setStatus('Marca al menos una caja.'); return; }
  const datos = datosDeLaGuia();
  const faltan = [];
  if (!datos.cliente) faltan.push('cliente');
  if (!datos.punto_llegada) faltan.push('punto de llegada');
  if (!datos.transportista) faltan.push('transportista');
  if (!datos.placa) faltan.push('placa');
  if (faltan.length) { $('guiaAviso').textContent = `Falta ${faltan.join(', ')}.`; return; }
  $('guiaAviso').textContent = '';

  GENERANDO_GUIA = true;
  const boton = $('generarGuiaBtn');
  if (boton) boton.disabled = true;

  const ahora = new Date();
  const idGuia = idBorradorGuia();
  const guia = {
    id_guia: idGuia,
    ...datos,
    ids_cajas: cajas.map(c => c.id_caja).join('|'),
    total_cajas: cajas.length,
    total_bunches: cajas.reduce((a, r) => a + r.bunches_total, 0),
    total_tallos: cajas.reduce((a, r) => a + r.tallos_total, 0),
    estado: 'EMITIDA',
    responsable: text(ALTITUD_PERMISOS.getCurrentUser().nombre || '').toUpperCase(),
    creado_en: ahora.toISOString(),
    origen: 'ARMADO_CAJAS_WEB'
  };

  setStatus('Generando guia...');
  try {
    // Orden a proposito: primero la descarga del cuarto frio, despues la guia y
    // al final marcar las cajas. Si algo se corta a mitad, las cajas siguen
    // ARMADA y se puede reintentar: los ids son estables, asi que lo ya escrito
    // se pisa en vez de duplicarse.
    const salidas = salidasDeLaGuia(cajas, guia);
    await submitRecords(ALTITUD.sheets.ventas, salidas);
    await submitRecord(ALTITUD.sheets.guias, guia);
    const marcas = cajas.map(caja => ({
      id_caja: caja.id_caja, estado: 'DESPACHADA',
      id_despacho: idGuia, guia_remision: datos.numero_guia
    }));
    // El servidor contesta fila por fila y submitRecords levanta el error con
    // los ids que no entraron. No se relee la hoja para comprobar: Google
    // cachea las lecturas y daria falsas alarmas justo despues de escribir.
    await submitRecords(ALTITUD.sheets.cajas, marcas);
    cajas.forEach(caja => {
      caja.estado = 'DESPACHADA';
      caja.id_despacho = idGuia;
      caja.guia_remision = datos.numero_guia;
    });
    GUIA_BORRADOR_ID = '';
    GUIAS_ROWS = [guia, ...GUIAS_ROWS];
    GUIA_SELECCION = new Set();
    pintarGuiaImprimible(guia, cajas);
    renderCajas();
    renderCajasParaGuia();
    renderGuias();
    const avisoPrecio = datos.documento_sustento
      ? `Quedan con la factura ${datos.documento_sustento}.`
      : 'Quedan sin precio: ponselo en Vendedores cuando tengas la factura.';
    setStatus(`Guia lista: ${cajas.length} ${cajas.length === 1 ? 'caja' : 'cajas'} para ${datos.cliente}. Se descargo el cuarto frio. ${avisoPrecio}`);
    window.print();
  } catch (err) {
    setStatus(`No se pudo generar la guia: ${err.message}`);
  } finally {
    GENERANDO_GUIA = false;
    renderCajasParaGuia();
  }
}

/* ---------- documento imprimible ---------- */

function pintarGuiaImprimible(guia, cajas) {
  const destino = $('guiaPrintReport');
  if (!destino) return;
  const otro = $('cajasPrintReport');
  if (otro) otro.innerHTML = '';
  const fila = (etiqueta, valor) => `<tr><th>${etiqueta}</th><td>${valor || '-'}</td></tr>`;
  const detalle = cajas.map(caja => {
    const lineas = lineasDeCaja(caja.id_caja);
    const contenido = lineas.length
      ? lineas.map(l => `${l.variedad} ${medidaLabel(l.medida_cm)}${l.categoria ? ' ' + l.categoria : ''} - ${fmtInt(l.bunches)} bunches (${fmtInt(l.tallos)} tallos)`).join('<br>')
      : caja.detalle || '-';
    return `<tr><td>${fmtInt(caja.numero_caja)}</td><td>${caja.tipo_caja}<br><span class="guia-nota">${dimensionesCaja(caja.tipo_caja)} cm</span></td><td>${contenido}</td><td class="num">${fmtInt(caja.bunches_total)}</td><td class="num">${fmtInt(caja.tallos_total)}</td></tr>`;
  }).join('');

  destino.innerHTML = `
    <div class="guia-doc">
      <div class="guia-head">
        <div class="guia-emisor">
          <img class="guia-logo" src="img/logo-altitud.png" alt="Altitud Flowers">
          <h1>${GUIA_CONFIG.empresa_razon_social || 'Altitud Flowers'}</h1>
          <p>RUC: ${GUIA_CONFIG.empresa_ruc || '-'}</p>
          <p>${GUIA_CONFIG.empresa_direccion || ''}</p>
          <p>${GUIA_CONFIG.empresa_establecimiento || ''}</p>
        </div>
        <div class="guia-numero">
          <div class="guia-titulo">GUIA DE REMISION</div>
          <div class="guia-serie">${guia.numero_guia || 'SIN NUMERO'}</div>
          <div class="guia-nota">Emision: ${guia.fecha_emision}</div>
        </div>
      </div>

      <div class="guia-bloques">
        <table class="guia-datos">
          <tbody>
            ${fila('Destinatario', guia.cliente)}
            ${fila('RUC / Cedula', guia.destinatario_ruc)}
            ${fila('Direccion', guia.destinatario_direccion)}
            ${fila('Motivo del traslado', guia.motivo_traslado)}
            ${fila('Documento de sustento', guia.documento_sustento)}
          </tbody>
        </table>
        <table class="guia-datos">
          <tbody>
            ${fila('Transportista', guia.transportista)}
            ${fila('RUC / Cedula', guia.transportista_ruc)}
            ${fila('Placa', guia.placa)}
            ${fila('Inicio del traslado', guia.fecha_inicio_traslado)}
            ${fila('Fin del traslado', guia.fecha_fin_traslado)}
          </tbody>
        </table>
      </div>

      <table class="guia-datos guia-ruta">
        <tbody>
          ${fila('Punto de partida', guia.punto_partida)}
          ${fila('Punto de llegada', guia.punto_llegada)}
        </tbody>
      </table>

      <h2>Detalle por caja</h2>
      <table class="guia-detalle">
        <thead><tr><th>Caja</th><th>Tipo</th><th>Contenido</th><th class="num">Bunches</th><th class="num">Tallos</th></tr></thead>
        <tbody>${detalle}</tbody>
        <tfoot><tr><th colspan="3">${fmtInt(guia.total_cajas)} ${guia.total_cajas === 1 ? 'caja' : 'cajas'}</th><th class="num">${fmtInt(guia.total_bunches)}</th><th class="num">${fmtInt(guia.total_tallos)}</th></tr></tfoot>
      </table>

      ${guia.observaciones ? `<p class="guia-obs"><strong>Observaciones:</strong> ${guia.observaciones}</p>` : ''}

      <div class="guia-firmas">
        <div><span></span>Entregue conforme</div>
        <div><span></span>Recibi conforme</div>
        <div><span></span>Transportista</div>
      </div>
      <p class="guia-pie">Documento interno de control. La guia de remision electronica se emite desde el sistema de facturacion autorizado por el SRI.</p>
    </div>`;
}

/* ---------- guias emitidas ---------- */

function renderGuias() {
  renderRows($('guiasBody'), GUIAS_ROWS, [
    g => `<strong>${text(g.numero_guia) || 'sin numero'}</strong>`,
    g => text(g.fecha_emision),
    g => text(g.cliente),
    g => text(g.punto_llegada),
    g => `${text(g.transportista)}<span class="celda-nota">${text(g.placa)}</span>`,
    g => fmtInt(g.total_cajas),
    g => fmtInt(g.total_bunches),
    g => fmtInt(g.total_tallos),
    g => `<button class="btn small" type="button" data-reimprimir="${text(g.id_guia)}">Reimprimir</button>`
  ], 'Todavia no se emite ninguna guia.');
}

function reimprimirGuia(idGuia) {
  const guia = GUIAS_ROWS.find(g => text(g.id_guia) === idGuia);
  if (!guia) return;
  const ids = text(guia.ids_cajas).split('|').filter(Boolean);
  const cajas = ids.map(id => CAJAS_ROWS.find(c => c.id_caja === id)).filter(Boolean);
  pintarGuiaImprimible(guia, cajas);
  window.print();
}

/* ---------- arranque (lo llama armado-cajas.js) ---------- */

async function initGuiaRemision() {
  await cargarConfigEmpresa();
  pintarConfigEmpresa();

  try {
    GUIAS_ROWS = (await loadSheet(ALTITUD.sheets.guias)).filter(row => text(row.id_guia))
      .sort((a, b) => text(b.creado_en).localeCompare(text(a.creado_en)));
  } catch (err) {
    GUIAS_ROWS = [];
  }

  $('guiaFechaEmision').value = $('guiaFechaEmision').value || todayISO();
  $('guiaFechaInicio').value = $('guiaFechaInicio').value || todayISO();
  $('guiaMotivo').innerHTML = MOTIVOS_TRASLADO.map(m => `<option value="${m}">${m}</option>`).join('');
  precargarGuiaDesdeConfig();

  const filtro = $('guiaFiltroCajas');
  const repintarClientes = () => {
    const clientes = clientesConCajas();
    const previo = filtro.value;
    const haySinCliente = cajasSinDespachar().some(row => !row.cliente);
    filtro.innerHTML = '<option value="">Todas</option>'
      + (haySinCliente ? '<option value="__SIN__">Sin cliente</option>' : '')
      + clientes.map(c => `<option value="${c}">${c}</option>`).join('');
    if (previo) filtro.value = previo;
    $('guiaClientesLista').innerHTML = clientes.map(c => `<option value="${c}"></option>`).join('');
  };
  repintarClientes();

  renderCajasParaGuia();
  renderGuias();

  $('guardarEmpresaBtn')?.addEventListener('click', guardarConfigEmpresa);
  $('generarGuiaBtn')?.addEventListener('click', generarGuia);
  filtro?.addEventListener('change', renderCajasParaGuia);
  $('guiaCajasBody')?.addEventListener('change', e => {
    const caja = e.target.closest('[data-guia-caja]');
    if (!caja) return;
    if (caja.checked) GUIA_SELECCION.add(caja.dataset.guiaCaja);
    else GUIA_SELECCION.delete(caja.dataset.guiaCaja);
    actualizarResumenGuia();
  });
  $('guiasBody')?.addEventListener('click', e => {
    const boton = e.target.closest('[data-reimprimir]');
    if (boton) reimprimirGuia(boton.dataset.reimprimir);
  });
  // Cuando se guarda una caja nueva hay que refrescar la lista de candidatas.
  document.addEventListener('altitud:caja-guardada', () => { repintarClientes(); renderCajasParaGuia(); });
}
