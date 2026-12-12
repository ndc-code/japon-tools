/* Lógica pura del conversor (sin DOM). `rate` = yenes por 1 USD. */

export function parseAmount(text) {
    let clean = String(text ?? "").replace(/\s+/g, "");
    // "1,000" / "10.000" / "1,000,000" = separadores de miles (así vienen los precios en Japón).
    // Si no, la coma es decimal: "1,5" = 1.5.
    clean = /^\d{1,3}([.,]\d{3})+$/.test(clean) ? clean.replace(/[.,]/g, "") : clean.replace(",", ".");
    if (!/^\d+(\.\d+)?$/.test(clean) && !/^\d*\.\d+$/.test(clean)) return null;
    return Number(clean);
}

export function convert(amount, rate, direction) {
    return direction === "JPY_USD" ? amount / rate : amount * rate;
}

const jpy = new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY" });
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function formatJpy(n) {
    return jpy.format(n);
}

export function formatUsd(n) {
    return usd.format(n);
}
