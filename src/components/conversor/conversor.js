/* UI del conversor: conecta el DOM con convert.js y rates.js. */
import { parseAmount, convert, formatJpy, formatUsd } from "./convert.js";
import { getUsdJpyRate, getCachedRate } from "./rates.js";

const root = document.querySelector("[data-conversor]");

if (root) {
    const DIRECTION_KEY = "japon-tools:direction";
    const QUICK = {
        JPY_USD: [100, 500, 1000, 5000, 10000],
        USD_JPY: [1, 5, 10, 20, 50],
    };

    const input = root.querySelector("[data-conversor-input]");
    const result = root.querySelector("[data-conversor-result]");
    const status = root.querySelector("[data-conversor-status]");
    const fromSymbol = root.querySelector("[data-conversor-from]");
    const quick = root.querySelector("[data-conversor-quick]");
    const swap = root.querySelector("[data-conversor-swap]");

    let rate = null;
    let direction = localStorage.getItem(DIRECTION_KEY) === "USD_JPY" ? "USD_JPY" : "JPY_USD";

    const rateFormat = new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY", maximumFractionDigits: 1 });
    const formatDate = (iso) => iso.split("-").reverse().join("/");

    function render() {
        const amount = parseAmount(input.value);
        if (rate === null || amount === null) {
            result.textContent = "";
            return;
        }
        const value = convert(amount, rate, direction);
        result.textContent = direction === "JPY_USD" ? formatUsd(value) : formatJpy(value);
    }

    function renderDirection() {
        fromSymbol.textContent = direction === "JPY_USD" ? "¥" : "$";
        quick.replaceChildren(
            ...QUICK[direction].map((n) => {
                const b = document.createElement("button");
                b.type = "button";
                b.className = "link";
                b.textContent = direction === "JPY_USD" ? `¥${n.toLocaleString("en-US")}` : `$${n}`;
                b.disabled = rate === null;
                b.addEventListener("click", () => {
                    input.value = String(n);
                    render();
                });
                return b;
            }),
        );
        render();
    }

    input.addEventListener("input", render);

    swap.addEventListener("click", () => {
        const amount = parseAmount(input.value);
        // Mantener el monto convertido al invertir: lo que era resultado pasa a ser el monto.
        if (rate !== null && amount !== null) {
            const value = convert(amount, rate, direction);
            input.value = direction === "JPY_USD" ? value.toFixed(2) : String(Math.round(value));
        }
        direction = direction === "JPY_USD" ? "USD_JPY" : "JPY_USD";
        localStorage.setItem(DIRECTION_KEY, direction);
        renderDirection();
    });

    function useRate(r) {
        rate = r.rate;
        input.disabled = false;
        renderDirection();
    }

    // 1) Al instante: la cotización guardada (la app sirve aunque la señal sea mala).
    let cached = null;
    try {
        cached = getCachedRate();
    } catch {
        /* storage bloqueado */
    }
    if (cached) {
        useRate(cached);
        status.textContent = `Cotización del ${formatDate(cached.date)} · actualizando…`;
    } else {
        renderDirection();
    }

    // 2) En segundo plano: la cotización del día (con timeout, ver rates.js).
    getUsdJpyRate()
        .then((r) => {
            useRate(r);
            status.textContent =
                r.source === "live"
                    ? `1 USD = ${rateFormat.format(r.rate)}`
                    : `Sin conexión · cotización del ${formatDate(r.date)}`;
        })
        .catch(() => {
            status.textContent = "Necesitás conexión una vez para bajar la cotización";
        });
}
