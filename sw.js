// Lädt die App beim Start immer frisch aus dem Netz. Ohne Netz startet die zuletzt geladene Fassung.
'use strict';
const LAGER = 'assistent';
const TEILE = ['./', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(LAGER).then(function (l) {
    return Promise.all(TEILE.map(function (t) {
      return fetch(t, { cache: 'no-store' }).then(function (a) { if (a.ok) { return l.put(t, a); } }).catch(function () {});
    }));
  }));
});
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('fetch', function (e) {
  const url = new URL(e.request.url), start = new URL('./', self.registration.scope);
  if (e.request.method !== 'GET' || url.origin !== location.origin) { return; }
  const datei = url.pathname.slice(start.pathname.length);
  const name = datei === '' || datei === 'index.html' ? './' : './' + datei;
  if (url.searchParams.has('pruefen') || TEILE.indexOf(name) < 0) { return; }
  e.respondWith(frisch(name));
});

async function frisch(name) {
  const lager = await caches.open(LAGER);
  const stopp = new AbortController();
  const uhr = setTimeout(function () { stopp.abort(); }, 8000);
  try {
    const antwort = await fetch(name, { cache: 'no-store', signal: stopp.signal });
    if (!antwort.ok) { throw new Error('Code ' + antwort.status); }
    const inhalt = await antwort.blob(); // erst vollständig laden, dann ablegen
    // Nie eine fremde Seite (Fehler, WLAN-Anmeldung) als App speichern
    if (name === './' && (await inhalt.text()).indexOf('<title>Assistent</title>') < 0) { throw new Error('Fremde Seite'); }
    const kopf = { headers: { 'Content-Type': antwort.headers.get('Content-Type') || 'text/html; charset=utf-8' } };
    await lager.put(name, new Response(inhalt, kopf));
    return new Response(inhalt, kopf);
  } catch (e) {
    return (await lager.match(name)) || Response.error();
  } finally { clearTimeout(uhr); }
}
