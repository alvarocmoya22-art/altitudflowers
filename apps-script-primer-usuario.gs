/**
 * Un solo uso: crea la primera cuenta de gerencia.
 *
 * Hace falta porque el resto del sistema solo deja administrar usuarios a quien
 * ya tiene sesion de gerencia, y al principio no existe ninguna. Esta funcion
 * corre desde el editor, donde ya estas autenticado con tu cuenta de Google, asi
 * que no abre ninguna puerta hacia afuera.
 *
 * Como usarlo:
 *   1. Archivos -> + -> Script, nombre: primer-usuario
 *   2. Pegar este contenido
 *   3. Cambiar USUARIO y CLAVE por los tuyos (la clave NO se guarda en texto:
 *      se guarda su huella, y este archivo lo puedes borrar despues)
 *   4. Elegir crearPrimerUsuario en el selector y Ejecutar
 *   5. Entrar al sistema y cambiar la clave desde la pantalla de Configuracion
 */
function crearPrimerUsuario() {
  const USUARIO = 'alvaro';
  const CLAVE = 'CAMBIA_ESTA_CLAVE';
  const NOMBRE = 'Alvaro Carrera';
  const CORREO = '';

  if (CLAVE === 'CAMBIA_ESTA_CLAVE') {
    throw new Error('Cambia la constante CLAVE antes de ejecutar esta funcion.');
  }
  const u = hojaUsuarios_();
  const usuario = String(USUARIO).trim().toLowerCase();
  const yaExiste = u.values.some(function (fila) {
    return String(fila[u.col('usuario')] || '').trim().toLowerCase() === usuario;
  });
  if (yaExiste) throw new Error('El usuario ' + usuario + ' ya existe. Usa la pantalla de Configuracion.');

  const datos = new Array(u.headers.length).fill('');
  datos[u.col('id_usuario')] = 'U-' + Date.now();
  datos[u.col('usuario')] = usuario;
  datos[u.col('nombre')] = NOMBRE;
  datos[u.col('correo')] = CORREO;
  datos[u.col('rol')] = 'GERENCIA';
  datos[u.col('estado')] = 'ACTIVO';
  datos[u.col('clave_hash')] = hashClave_(usuario, CLAVE);
  datos[u.col('fecha_registro')] = new Date();
  u.sheet.appendRow(datos);
  Logger.log('Cuenta creada: ' + usuario + ' (GERENCIA). Entra al sistema y cambia la clave.');
}
