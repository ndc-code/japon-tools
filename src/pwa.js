/* Registra el service worker (sw.js en la raíz) para instalar y usar sin señal. */
if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register(new URL("../sw.js", import.meta.url)).catch(() => {
            /* sin SW la app igual funciona con conexión */
        });
    });
}
