import { test } from "node:test";
import assert from "node:assert/strict";
import { RATE_KEY, RATE_URL, parseRateResponse, getUsdJpyRate, getCachedRate } from "../src/components/conversor/rates.js";

function fakeStorage(initial) {
  const map = new Map(initial ? [[RATE_KEY, JSON.stringify(initial)]] : []);
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)) };
}
const ok = (json) => async () => ({ ok: true, json: async () => json });
const LIVE = { amount: 1, base: "USD", date: "2026-12-11", rates: { JPY: 161.2 } };

test("live guarda y devuelve", async () => {
  const storage = fakeStorage();
  let calledWith;
  const fetchFn = async (url) => { calledWith = url; return ok(LIVE)(); };
  const r = await getUsdJpyRate({ fetchFn, storage });
  assert.deepEqual(r, { rate: 161.2, date: "2026-12-11", source: "live" });
  assert.equal(calledWith, RATE_URL);
  assert.deepEqual(JSON.parse(storage.getItem(RATE_KEY)), { rate: 161.2, date: "2026-12-11" });
});

test("sin red usa cache", async () => {
  const storage = fakeStorage({ rate: 150, date: "2026-12-01" });
  const r = await getUsdJpyRate({ fetchFn: () => Promise.reject(new TypeError("offline")), storage });
  assert.deepEqual(r, { rate: 150, date: "2026-12-01", source: "cache" });
});

test("HTTP 500 usa cache", async () => {
  const storage = fakeStorage({ rate: 150, date: "2026-12-01" });
  const r = await getUsdJpyRate({ fetchFn: async () => ({ ok: false, json: async () => ({}) }), storage });
  assert.equal(r.source, "cache");
});

test("respuesta rara usa cache", async () => {
  const storage = fakeStorage({ rate: 150, date: "2026-12-01" });
  const r = await getUsdJpyRate({ fetchFn: ok({ rates: {} }), storage });
  assert.equal(r.source, "cache");
});

test("sin red y sin cache lanza NO_RATE", async () => {
  await assert.rejects(
    getUsdJpyRate({ fetchFn: () => Promise.reject(new TypeError()), storage: fakeStorage() }),
    { message: "NO_RATE" },
  );
});

test("cache corrupto sin red lanza NO_RATE", async () => {
  const storage = { getItem: () => "{no json", setItem: () => {} };
  await assert.rejects(getUsdJpyRate({ fetchFn: () => Promise.reject(new TypeError()), storage }), { message: "NO_RATE" });
});

test("parseRateResponse rechaza cotización inválida", () => {
  assert.throws(() => parseRateResponse({ rates: { JPY: 0 }, date: "x" }), { message: "BAD_RESPONSE" });
  assert.throws(() => parseRateResponse(null), { message: "BAD_RESPONSE" });
  assert.deepEqual(parseRateResponse(LIVE), { rate: 161.2, date: "2026-12-11" });
});

// fetch que nunca responde, salvo que lo aborten (señal débil en el subte).
const hangingFetch = (url, { signal } = {}) =>
  new Promise((_, reject) => signal?.addEventListener("abort", () => reject(signal.reason)));

test("señal colgada usa cache tras el timeout", async () => {
  const storage = fakeStorage({ rate: 150, date: "2026-12-01" });
  const r = await getUsdJpyRate({ fetchFn: hangingFetch, storage, timeoutMs: 20 });
  assert.equal(r.source, "cache");
});

test("getCachedRate lee el cache sin red", () => {
  assert.deepEqual(getCachedRate(fakeStorage({ rate: 150, date: "2026-12-01" })), { rate: 150, date: "2026-12-01" });
  assert.equal(getCachedRate(fakeStorage()), null);
});
