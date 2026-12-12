/* Cotización USD→JPY con cache offline (sin DOM; fetch/storage inyectables). */

export const RATE_URL = "https://api.frankfurter.dev/v1/latest?base=USD&symbols=JPY";
export const RATE_KEY = "japon-tools:usdjpy";

export function parseRateResponse(json) {
    const rate = json?.rates?.JPY;
    const date = json?.date;
    if (typeof rate !== "number" || !(rate > 0) || typeof date !== "string" || !date) {
        throw new Error("BAD_RESPONSE");
    }
    return { rate, date };
}

export function getCachedRate(storage = globalThis.localStorage) {
    try {
        const saved = JSON.parse(storage.getItem(RATE_KEY));
        return parseRateResponse({ rates: { JPY: saved?.rate }, date: saved?.date });
    } catch {
        return null;
    }
}

export async function getUsdJpyRate({
    fetchFn = globalThis.fetch,
    storage = globalThis.localStorage,
    timeoutMs = 6000,
} = {}) {
    try {
        // Con señal débil fetch puede colgarse un minuto: cortamos y usamos el cache.
        const res = await fetchFn(RATE_URL, { signal: AbortSignal.timeout(timeoutMs) });
        if (!res.ok) throw new Error("BAD_RESPONSE");
        const { rate, date } = parseRateResponse(await res.json());
        try {
            storage.setItem(RATE_KEY, JSON.stringify({ rate, date }));
        } catch {
            /* storage lleno o bloqueado: igual devolvemos el dato vivo */
        }
        return { rate, date, source: "live" };
    } catch {
        const cached = getCachedRate(storage);
        if (cached) return { ...cached, source: "cache" };
        throw new Error("NO_RATE");
    }
}
