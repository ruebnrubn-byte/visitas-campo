/* Visitas de campo: funcionamiento sin internet.
   La app se trae de la red cada vez que hay conexión (así llegan solas las actualizaciones)
   y, sin señal, se abre la última copia guardada en el equipo. */
const CACHE = 'visitas-campo-v26';
const ARCHIVOS = ['./', './index.html', './transcriptor.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './manifest-transcriptor.webmanifest', './icon-transcriptor-192.png', './icon-transcriptor-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  // Solo archivos de la propia app; los envíos a Google pasan directo
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  if (req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/')) {
    // Cada página se guarda con su propio nombre (la app en index.html, el transcriptor en transcriptor.html)
    const clave = url.pathname.endsWith('/') || url.pathname.endsWith('/index.html') ? './index.html' : './' + url.pathname.split('/').pop();
    // Primero la red (versión más reciente); si no hay señal, la copia guardada
    e.respondWith(
      fetch(req, { cache: 'no-store' })
        .then(r => { const copia = r.clone(); caches.open(CACHE).then(c => c.put(clave, copia)); return r; })
        .catch(() => caches.match(clave).then(r => r || caches.match('./index.html')).then(r => r || caches.match('./')))
    );
    return;
  }

  // Íconos y manifiesto: copia guardada, y se refresca en segundo plano
  e.respondWith(
    caches.match(req).then(guardado => {
      const red = fetch(req).then(r => { const copia = r.clone(); caches.open(CACHE).then(c => c.put(req, copia)); return r; }).catch(() => guardado);
      return guardado || red;
    })
  );
});
