/**
 * Comité MIPE · receptor en Google Sheets
 * ----------------------------------------------------------------
 * Guarda lo que envía el apartado "Comité MIPE" de la app Visitas de campo:
 * incidencias semanales, umbrales y actas del comité.
 *
 * CÓMO SE INSTALA (una sola vez, en el mismo proyecto de Apps Script de la app):
 *  1. En tu archivo Código.gs cambia SOLO el nombre de la función:
 *        function doPost(e) {        →        function doPostVisitas(e) {
 *     (no cambies nada más; todo lo de visitas sigue igual).
 *  2. Archivo → Nuevo → Secuencia de comandos, llámalo ComiteMipe y pega este código.
 *  3. Implementar → Administrar implementaciones → editar (lápiz) → Versión: Nueva → Implementar.
 *     Así la URL de la app NO cambia.
 *
 * Este doPost recibe todo: lo que empieza por "mipe_" lo atiende aquí, y lo demás
 * lo pasa sin tocar a doPostVisitas (tu código actual). El código de acceso se
 * valida con tu propia acción "validar".
 */

var MIPE_HOJAS = {
  json: 'Comite_json',
  inc: 'Incidencias',
  umb: 'Umbrales_comite',
  tablas: ['Comite_citados', 'Comite_bloques', 'Comite_diagnostico', 'Comite_gestion']
};
var MIPE_TROZO = 45000; // una celda admite ~50 000 caracteres

function doPost(e) {
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) {}
  if (String(body.accion || '').indexOf('mipe_') === 0) return mipeSalida_(mipeAccion_(body));
  return doPostVisitas(e);
}

function mipeSalida_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function mipeAccion_(body) {
  // 1) código de acceso: se usa la validación que ya tiene la app de visitas
  try {
    var v = JSON.parse(doPostVisitas({ postData: { contents: JSON.stringify({ accion: 'validar', codigo: body.codigo }) } }).getContent());
    if (!v.ok) return { ok: false, error: v.error || 'Código no válido' };
  } catch (err) {
    return { ok: false, error: 'No se pudo validar el código: ' + err };
  }
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (body.accion === 'mipe_guardar') return mipeGuardar_(ss, body);
    if (body.accion === 'mipe_traer') return mipeTraer_(ss);
    return { ok: false, error: 'Acción desconocida: ' + body.accion };
  } catch (err) {
    return { ok: false, error: String(err) };
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

/* ---------- utilidades de hojas ---------- */
function mipeHoja_(ss, nombre, encabezados) {
  var sh = ss.getSheetByName(nombre) || ss.insertSheet(nombre);
  if (encabezados && encabezados.length) {
    var actual = sh.getLastColumn() ? sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), encabezados.length)).getValues()[0] : [];
    if (String(actual.slice(0, encabezados.length)) !== String(encabezados)) {
      sh.getRange(1, 1, 1, encabezados.length).setValues([encabezados]).setFontWeight('bold').setBackground('#e3ece6');
      sh.setFrozenRows(1);
    }
  }
  return sh;
}
function mipeDatos_(sh) {
  var n = sh.getLastRow() - 1, m = sh.getLastColumn();
  return n > 0 && m > 0 ? sh.getRange(2, 1, n, m).getValues() : [];
}
function mipeReescribir_(sh, ncol, filas) {
  var n = sh.getLastRow() - 1;
  if (n > 0) sh.getRange(2, 1, n, Math.max(sh.getLastColumn(), ncol)).clearContent();
  if (filas.length) sh.getRange(2, 1, filas.length, ncol).setValues(filas.map(function (f) {
    var r = f.slice(0, ncol).map(mipeCelda_); while (r.length < ncol) r.push(''); return r;
  }));
}

// Un texto que empieza por = + - @ se guardaría como fórmula: se marca como texto
function mipeCelda_(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string' && /^[=+\-@]/.test(v)) return "'" + v;
  return v;
}

/* ---------- guardar ---------- */
function mipeGuardar_(ss, b) {
  var H = b.headers || {};

  // Incidencias: una fila por año + semana + finca + cultivo + blanco (columna A = llave)
  if (b.incidencias && b.incidencias.length) {
    var hi = H.Incidencias, sh = mipeHoja_(ss, MIPE_HOJAS.inc, hi), datos = mipeDatos_(sh), pos = {};
    datos.forEach(function (r, i) { pos[r[0]] = i; });
    b.incidencias.forEach(function (f) {
      if (pos.hasOwnProperty(f[0])) datos[pos[f[0]]] = f; else { pos[f[0]] = datos.length; datos.push(f); }
    });
    mipeReescribir_(sh, hi.length, datos);
  }

  // Umbrales (se reemplazan completos)
  if (b.umbrales && b.umbrales.length) {
    var su = mipeHoja_(ss, MIPE_HOJAS.umb, H.Umbrales || ['Blanco Biológico', 'Umbral %']);
    mipeReescribir_(su, 2, b.umbrales);
  }

  // Actas del comité: copia completa (JSON) + tablas planas para consultar y graficar
  var sj = mipeHoja_(ss, MIPE_HOJAS.json, ['ID comité', 'Semana', 'Año', 'Actualizado', 'JSON (partes)']);
  var js = mipeDatos_(sj), quitar = {};
  (b.borrar || []).forEach(function (id) { quitar[id] = true; });
  (b.comites || []).forEach(function (c) { quitar[c.id] = true; });
  js = js.filter(function (r) { return !quitar[r[0]]; });
  (b.comites || []).forEach(function (c) {
    var fila = [c.id, c.semana, c.anio, c.upd];
    for (var i = 0; i < c.json.length; i += MIPE_TROZO) fila.push(c.json.substr(i, MIPE_TROZO));
    js.push(fila);
  });
  var ancho = js.reduce(function (m, r) { return Math.max(m, r.length); }, 5);
  mipeReescribir_(sj, ancho, js);

  MIPE_HOJAS.tablas.forEach(function (t) {
    var ht = H[t]; if (!ht) return;
    var sh = mipeHoja_(ss, t, ht);
    var filas = mipeDatos_(sh).filter(function (r) { return !quitar[r[0]]; });
    (b.comites || []).forEach(function (c) { (c.tablas[t] || []).forEach(function (f) { filas.push(f); }); });
    mipeReescribir_(sh, ht.length, filas);
  });

  return { ok: true, guardados: (b.comites || []).length, incidencias: (b.incidencias || []).length };
}

/* ---------- traer ---------- */
function mipeTraer_(ss) {
  var si = ss.getSheetByName(MIPE_HOJAS.inc), su = ss.getSheetByName(MIPE_HOJAS.umb), sj = ss.getSheetByName(MIPE_HOJAS.json);
  return {
    ok: true,
    incidencias: si ? mipeDatos_(si) : [],
    umbrales: su ? mipeDatos_(su) : [],
    comites: sj ? mipeDatos_(sj).map(function (r) { return { id: r[0], upd: r[3], json: r.slice(4).join('') }; }) : []
  };
}
