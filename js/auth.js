// Sesion de trabajadores.
//
// La clave nunca viaja al front: se manda al Apps Script, que la compara contra
// la huella guardada en la hoja USUARIOS y devuelve un token firmado. El token
// lleva adentro el usuario, el rol y su vencimiento, y es lo que el backend usa
// para decidir permisos, en vez de creerle al navegador.
//
// Esto no convierte el sitio en algo blindado: sigue siendo estatico y quien
// lea el JavaScript puede llamar al API. Lo que si da es saber quien hizo cada
// registro y que cada quien vea solo sus pantallas.
const ALTITUD_SESION_KEY = 'altitudSesion';

function sesionGuardada() {
  try {
    const sesion = JSON.parse(localStorage.getItem(ALTITUD_SESION_KEY) || '{}');
    if (!sesion || !sesion.token) return null;
    if (!sesion.expira || Number(sesion.expira) < Date.now()) return null;
    return sesion;
  } catch (err) {
    return null;
  }
}

function guardarSesion(sesion) {
  try {
    localStorage.setItem(ALTITUD_SESION_KEY, JSON.stringify(sesion || {}));
  } catch (err) {
    /* navegador sin almacenamiento: la sesion dura lo que dure la pagina */
  }
}

function cerrarSesion() {
  try {
    localStorage.removeItem(ALTITUD_SESION_KEY);
  } catch (err) {
    /* nada que limpiar */
  }
  location.reload();
}

function tokenSesion() {
  const sesion = sesionGuardada();
  return sesion ? sesion.token : '';
}

function usuarioSesion() {
  const sesion = sesionGuardada();
  if (!sesion) return null;
  return {
    usuario: sesion.usuario || '',
    nombre: sesion.nombre || sesion.usuario || '',
    rol: sesion.rol || 'GERENCIA',
    correo: sesion.correo || '',
    estado: 'ACTIVO'
  };
}

async function pedirSesion(usuario, clave) {
  if (!ALTITUD.appsScriptUrl) throw new Error('Falta configurar el Apps Script');
  // text/plain evita el preflight de CORS, igual que el resto de llamadas.
  const respuesta = await fetch(ALTITUD.appsScriptUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'login', usuario, clave })
  });
  if (!respuesta.ok) throw new Error(`El servidor respondio ${respuesta.status}`);
  const datos = await respuesta.json();
  if (!datos || datos.ok === false) {
    throw new Error(text(datos && datos.error).replace(/^Error:\s*/i, '') || 'No se pudo entrar');
  }
  const horas = Number(datos.horas) || 12;
  const sesion = {
    token: datos.token,
    usuario: (datos.usuario && datos.usuario.usuario) || usuario,
    nombre: (datos.usuario && datos.usuario.nombre) || '',
    rol: (datos.usuario && datos.usuario.rol) || 'GERENCIA',
    correo: (datos.usuario && datos.usuario.correo) || '',
    // Se vence un minuto antes que el token del servidor, para que la pantalla
    // pida la clave en vez de dejar que falle una escritura a medias.
    expira: Date.now() + horas * 3600 * 1000 - 60000
  };
  guardarSesion(sesion);
  return sesion;
}

function pintarLogin(aviso) {
  if (document.getElementById('altitudLoginOverlay')) return;
  const overlay = document.createElement('div');
  overlay.id = 'altitudLoginOverlay';
  overlay.className = 'login-overlay';
  overlay.innerHTML = `
    <section class="login-card">
      <div class="brand">Altitud Flowers</div>
      <div class="brand-sub">Sistema interno</div>
      <form id="altitudLoginForm" autocomplete="off">
        <div class="field"><label for="altitudLoginUsuario">Usuario</label>
          <input id="altitudLoginUsuario" autocomplete="username" autocapitalize="none" spellcheck="false" required></div>
        <div class="field"><label for="altitudLoginClave">Clave</label>
          <input id="altitudLoginClave" type="password" autocomplete="current-password" required></div>
        <button class="btn primary" type="submit" id="altitudLoginBtn" style="width:100%;margin-top:14px">Entrar</button>
        <p class="message" id="altitudLoginMsg">${aviso || 'Entra con el usuario que te dieron.'}</p>
      </form>
    </section>`;
  document.body.appendChild(overlay);
  const form = document.getElementById('altitudLoginForm');
  const msg = document.getElementById('altitudLoginMsg');
  const boton = document.getElementById('altitudLoginBtn');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const usuario = document.getElementById('altitudLoginUsuario').value.trim();
    const clave = document.getElementById('altitudLoginClave').value;
    boton.disabled = true;
    msg.textContent = 'Comprobando...';
    msg.style.color = 'var(--muted)';
    try {
      await pedirSesion(usuario, clave);
      location.reload();
    } catch (err) {
      msg.textContent = err.message || 'No se pudo entrar';
      msg.style.color = '#8d2929';
      document.getElementById('altitudLoginClave').value = '';
      boton.disabled = false;
    }
  });
  document.getElementById('altitudLoginUsuario').focus();
}

function exigirSesion() {
  const sesion = sesionGuardada();
  if (sesion) return sesion;
  pintarLogin(localStorage.getItem(ALTITUD_SESION_KEY) ? 'Tu sesion se vencio. Entra otra vez.' : '');
  return null;
}

window.ALTITUD_AUTH = {
  sesion: sesionGuardada,
  usuario: usuarioSesion,
  token: tokenSesion,
  exigirSesion,
  cerrarSesion,
  pedirSesion
};
