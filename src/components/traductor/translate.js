/* Traducción con MyMemory (gratis, sin clave). Sin DOM; fetch inyectable. */

/* MyMemory limita a 500 bytes (UTF-8): el japonés ocupa 3 bytes por carácter. */
export const MAX_CHARS = 500;

export function byteLength(text) {
    return new TextEncoder().encode(String(text ?? "")).length;
}
const API = "https://api.mymemory.translated.net/get";

export function buildTranslateUrl(text, from, to) {
    const params = new URLSearchParams({ q: text, langpair: `${from}|${to}` });
    return `${API}?${params}`;
}

export function parseTranslateResponse(json) {
    const text = json?.responseData?.translatedText;
    if (typeof text !== "string") throw new Error("BAD_RESPONSE");
    if (json.quotaFinished === true || Number(json.responseStatus) !== 200 || /^MYMEMORY WARNING/i.test(text)) {
        throw new Error("QUOTA");
    }
    return text;
}

export async function translate(text, from, to, { fetchFn = globalThis.fetch, timeoutMs = 10000 } = {}) {
    const q = String(text ?? "").trim();
    if (!q) throw new Error("EMPTY");
    if (byteLength(q) > MAX_CHARS) throw new Error("TOO_LONG");

    let res;
    try {
        res = await fetchFn(buildTranslateUrl(q, from, to), { signal: AbortSignal.timeout(timeoutMs) });
    } catch {
        throw new Error("OFFLINE");
    }
    if (!res.ok) throw new Error("BAD_RESPONSE");

    let json;
    try {
        json = await res.json();
    } catch {
        throw new Error("BAD_RESPONSE");
    }
    return parseTranslateResponse(json);
}
