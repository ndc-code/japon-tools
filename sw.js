/* Service worker: guarda toda la app para abrirla sin señal.
   Al agregar o cambiar archivos: sumarlos a PRECACHE y subir CACHE (v2, v3…). */
const CACHE = "japon-tools-v10";

const PRECACHE = [
    "./",
    "./index.html",
    "./manifest.webmanifest",
    "./src/main.js",
    "./src/pwa.js",
    "./src/styles.css",
    "./src/styles/tokens/tokens-colors.css",
    "./src/styles/tokens/tokens-spacing.css",
    "./src/styles/tokens/tokens-typography.css",
    "./src/styles/tokens/tokens-radius.css",
    "./src/styles/base/reset.css",
    "./src/styles/base/base.css",
    "./src/styles/base/typography.css",
    "./src/styles/base/utilities.css",
    "./src/styles/semantic/semantic-links.css",
    "./src/layout/screen/screen.css",
    "./src/layout/home-rate.js",
    "./src/components/conversor/conversor.css",
    "./src/components/conversor/conversor.js",
    "./src/components/conversor/convert.js",
    "./src/components/conversor/rates.js",
    "./src/components/traductor/traductor.css",
    "./src/components/traductor/traductor.js",
    "./src/components/traductor/translate.js",
    "./src/components/traductor/phrases.js",
    "./src/components/trenes/trenes.css",
    "./src/components/trenes/trenes.js",
    "./src/components/trenes/network.js",
    "./src/components/trenes/map.js",
    "./src/components/trenes/route.js",
    "./src/components/trenes/places.js",
    "./src/components/trenes/data/tokio.js",
    "./src/components/trenes/data/kioto.js",
    "./src/components/trenes/data/osaka.js",
    "./src/components/trenes/data/shinkansen.js",
    "./src/vendor/three/three.module.js",
    "./src/vendor/three/three.core.js",
    "./src/pages/conversor/conversor.html",
    "./src/pages/traductor/traductor.html",
    "./src/pages/trenes/trenes.html",
    "./src/assets/icons/icon.svg",
    "./src/assets/icons/icon-192.png",
    "./src/assets/icons/icon-512.png",
    "./src/assets/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
    // cache: "reload" saltea el cache HTTP (GitHub Pages cachea 10 min) para no guardar copias viejas.
    event.waitUntil(
        caches
            .open(CACHE)
            .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: "reload" }))))
            .then(() => self.skipWaiting()),
    );
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
            .then(() => self.clients.claim()),
    );
});

self.addEventListener("fetch", (event) => {
    const { request } = event;
    // APIs (cotización, traductor) y todo lo de otro origen: directo a la red.
    if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

    // Stale-while-revalidate: responde al instante desde el cache y, si hay red,
    // lo actualiza en segundo plano (así un deploy llega aunque no se suba CACHE).
    event.respondWith(
        (async () => {
            const cache = await caches.open(CACHE);
            const cached = await cache.match(request, { ignoreSearch: true });
            const network = fetch(request, { cache: "no-cache" })
                .then((res) => {
                    if (res.ok) cache.put(request, res.clone());
                    return res;
                })
                .catch(() => null);

            if (cached) {
                event.waitUntil(network);
                return cached;
            }
            const res = await network;
            if (res) return res;
            if (request.mode === "navigate") {
                const home = await cache.match("./index.html");
                if (home) return home;
            }
            return Response.error();
        })(),
    );
});
