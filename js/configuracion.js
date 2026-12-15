async function initConfiguracion(){
  setStatus('Cargando configuracion...');
  const sheets=['VARIEDADES','PRECIOS','VENDEDORES','RENDIMIENTO_PROCESADORAS','CONFIGURACION'];
  const rows=[];
  for(const sheet of sheets){
    try{const data=await loadSheet(sheet);rows.push({catalogo:sheet,registros:data.filter(r=>Object.values(r).some(Boolean)).length,estado:'Conectado'})}
    catch(err){rows.push({catalogo:sheet,registros:0,estado:'Pendiente'})}
  }
  renderRows($('configBody'),rows,[r=>r.catalogo,r=>fmtInt(r.registros),r=>r.estado,r=>'Google Sheets']);
  setStatus('Configuracion lista');
}
document.addEventListener('DOMContentLoaded',initConfiguracion);

// ---------------------------------------------------------------------------
// Trabajadores y claves
//
// El front nunca ve una clave guardada: manda la nueva y el Apps Script guarda
// su huella. Por eso al editar se deja el campo vacio para no cambiarla.
// ---------------------------------------------------------------------------
const ROLES_ASIGNABLES = [
  ['OPERADORA_PRODUCCION', 'Poscosecha, campo y calidad'],
  ['VENDEDOR', 'Ventas y clientes'],
  ['ADMINISTRACION', 'Cartera, facturas y pagos'],
  ['CLIENTE_STOCK', 'Solo ver cuarto frio'],
  ['GERENCIA', 'Todo el sistema']
];

let usuariosCargados = [];
let usuarioEditando = '';

function avisoUsuarios(texto, error) {
  const caja = $('usuariosAviso');
  if (!caja) return;
  if (!texto) { caja.hidden = true; return; }
  caja.innerHTML = texto;
  caja.style.color = error ? '#8d2929' : '';
  caja.hidden = false;
}

function pintarRolesUsuario() {
  const select = $('usuarioRol');
  if (!select) return;
  select.innerHTML = ROLES_ASIGNABLES
    .map(([valor, detalle]) => `<option value="${valor}">${valor} - ${detalle}</option>`).join('');
}

function limpiarFormUsuario() {
  usuarioEditando = '';
  ['usuarioLogin', 'usuarioNombre', 'usuarioClave', 'usuarioCorreo'].forEach(id => { if ($(id)) $(id).value = ''; });
  if ($('usuarioLogin')) $('usuarioLogin').readOnly = false;
  if ($('usuarioEstado')) $('usuarioEstado').value = 'ACTIVO';
  if ($('usuarioGuardar')) $('usuarioGuardar').textContent = 'Guardar trabajador';
  if ($('usuarioCancelar')) $('usuarioCancelar').hidden = true;
  if ($('usuarioMsg')) $('usuarioMsg').textContent = 'Las cuentas nuevas necesitan clave.';
}

function cargarUsuarioEnForm(usuario) {
  const fila = usuariosCargados.find(row => text(row.usuario) === usuario);
  if (!fila) return;
  usuarioEditando = usuario;
  $('usuarioLogin').value = text(fila.usuario);
  $('usuarioLogin').readOnly = true;
  $('usuarioNombre').value = text(fila.nombre);
  $('usuarioRol').value = text(fila.rol).toUpperCase() || 'OPERADORA_PRODUCCION';
  $('usuarioEstado').value = text(fila.estado).toUpperCase() === 'INACTIVO' ? 'INACTIVO' : 'ACTIVO';
  $('usuarioCorreo').value = text(fila.correo);
  $('usuarioClave').value = '';
  $('usuarioGuardar').textContent = 'Guardar cambios';
  $('usuarioCancelar').hidden = false;
  $('usuarioMsg').textContent = 'Deja la clave vacia para no cambiarla.';
  $('panelUsuarios').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderUsuarios() {
  const cuerpo = $('usuariosBody');
  if (!cuerpo) return;
  renderRows(cuerpo, usuariosCargados, [
    row => text(row.usuario),
    row => text(row.nombre) || '-',
    row => text(row.rol).toUpperCase(),
    row => `<span class="pill ${text(row.estado).toUpperCase() === 'INACTIVO' ? 'bad' : ''}">${text(row.estado).toUpperCase() || 'ACTIVO'}</span>`,
    row => text(row.ultimo_acceso) ? text(row.ultimo_acceso).slice(0, 16).replace('T', ' ') : 'nunca',
    row => `<button class="btn secondary small" type="button" data-editar-usuario="${text(row.usuario)}">Editar</button>`
  ]);
}

async function cargarUsuarios() {
  try {
    const filas = await loadSheet(ALTITUD.sheets.usuarios);
    usuariosCargados = (filas || [])
      .filter(row => text(row.usuario))
      .sort((a, b) => text(a.usuario).localeCompare(text(b.usuario)));
  } catch (err) {
    usuariosCargados = [];
  }
  renderUsuarios();
}

async function guardarTrabajador(event) {
  event.preventDefault();
  const boton = $('usuarioGuardar');
  const record = {
    usuario: text($('usuarioLogin').value).toLowerCase(),
    nombre: text($('usuarioNombre').value),
    rol: text($('usuarioRol').value).toUpperCase(),
    estado: text($('usuarioEstado').value).toUpperCase(),
    correo: text($('usuarioCorreo').value)
  };
  const clave = $('usuarioClave').value;
  if (clave) record.clave = clave;
  if (!usuarioEditando && !clave) {
    avisoUsuarios('Una cuenta nueva necesita clave.', true);
    return;
  }
  boton.disabled = true;
  avisoUsuarios('Guardando...');
  try {
    const respuesta = await fetch(ALTITUD.appsScriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'guardarUsuario', record, user: usuarioParaApi() })
    });
    const datos = await respuesta.json();
    if (!datos || datos.ok === false) throw new Error(text(datos && datos.error).replace(/^Error:\s*/i, ''));
    avisoUsuarios(datos.creado
      ? `Cuenta <strong>${record.usuario}</strong> creada. Pasale el usuario y la clave.`
      : `Cuenta <strong>${record.usuario}</strong> actualizada.`);
    limpiarFormUsuario();
    await cargarUsuarios();
  } catch (err) {
    avisoUsuarios(err.message || 'No se pudo guardar', true);
  }
  boton.disabled = false;
}

function initUsuarios() {
  if (!$('usuarioForm')) return;
  pintarRolesUsuario();
  limpiarFormUsuario();
  cargarUsuarios();
  $('usuarioForm').addEventListener('submit', guardarTrabajador);
  $('usuarioCancelar').addEventListener('click', limpiarFormUsuario);
  $('usuariosBody').addEventListener('click', event => {
    const boton = event.target.closest('[data-editar-usuario]');
    if (boton) cargarUsuarioEnForm(boton.dataset.editarUsuario);
  });
}

document.addEventListener('DOMContentLoaded', initUsuarios);
