/* Línea azul del home: muestra la cotización guardada y la actualiza en segundo plano,
   así con solo abrir la app con internet ya queda guardada para usar sin señal. */
import { getUsdJpyRate, getCachedRate } from "../components/conversor/rates.js";

const el = document.querySelector("[data-home-rate]");

if (el) {
    const yen = new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY", maximumFractionDigits: 1 });
    const show = (r) => {
        if (r) el.textContent = `1 USD = ${yen.format(r.rate)}`;
    };

    try {
        show(getCachedRate());
    } catch {
        /* storage bloqueado: queda el texto por defecto */
    }
    getUsdJpyRate().then(show, () => {});
}
