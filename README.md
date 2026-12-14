# Visitas de campo

App web para las visitas a fincas (acta MIRFE/MIPE), la lista de chequeo de aspersión (F-MP-070) y el **Comité MIPE**. Funciona sin internet en el celular y guarda en Google Sheets cuando hay conexión.

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `index.html` | La app completa. |
| `sw.js` | Guarda la app en el equipo para abrirla sin internet. Cambia `CACHE` (v2, v3…) cada vez que publiques una versión nueva. |
| `manifest.webmanifest`, `icon-*.png` | Permiten instalarla como app. |
| `apps-script/ComiteMipe.gs` | Parte del Apps Script que guarda el Comité MIPE en Google Sheets. |

## Comité MIPE en Google Sheets (una sola vez)

En el proyecto de Apps Script que ya usa la app (el de la URL que aparece en `SYNC_URL` dentro de `index.html`):

1. En **Código.gs** cambia solo el nombre de la función `function doPost(e)` por `function doPostVisitas(e)`. Nada más.
2. **Archivo → Nuevo → Secuencia de comandos**, nómbrala `ComiteMipe` y pega el contenido de `apps-script/ComiteMipe.gs`.
3. **Implementar → Administrar implementaciones → editar (lápiz) → Versión: Nueva → Implementar.** La URL no cambia.

Las pestañas se crean solas con el primer envío:

- **Incidencias**: una fila por año, semana, finca, cultivo y blanco biológico (columna A = llave). Si se sube otra vez la misma semana, se actualiza.
- **Umbrales_comite**: los umbrales que usa la app para citar.
- **Comite_json**: copia completa de cada acta del comité (la app la usa para "Traer de la nube").
- **Comite_citados**, **Comite_bloques**, **Comite_diagnostico**, **Comite_gestion**: las actas en tablas planas, listas para filtrar o graficar.

El código de acceso del comité es el mismo de la nube de visitas.

## Excel de incidencias

La app lee la hoja con más filas que tenga las columnas Semana, Año, Finca, Cultivo, Blanco Biológico y % Incidencia (por ejemplo, "Reportes Zona") y, si el libro trae una hoja "Umbrales" (Blanco Biológico | Umbral), toma esos umbrales.

- El año "26" se guarda como 2026.
- "% Incidencia" puede venir como texto ("53.05%") o número. Si falta, se usa "Num. Incidencia" (0,5305 = 53,05 %).
- "Rose", "ROSAS" y "Rosa" se tratan como el mismo cultivo para unir el historial.
- Se cita una finca y blanco cuando la incidencia es **mayor** que el umbral.
