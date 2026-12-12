import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_CHARS, buildTranslateUrl, parseTranslateResponse, translate, byteLength } from "../src/components/traductor/translate.js";

test("buildTranslateUrl arma la URL de MyMemory", () => {
  const url = new URL(buildTranslateUrl("hola amigo", "es", "ja"));
  assert.equal(url.origin + url.pathname, "https://api.mymemory.translated.net/get");
  assert.equal(url.searchParams.get("q"), "hola amigo");
  assert.equal(url.searchParams.get("langpair"), "es|ja");
});

test("parseTranslateResponse devuelve la traducción", () => {
  assert.equal(
    parseTranslateResponse({ responseData: { translatedText: "こんにちは、友よ。" }, responseStatus: 200, quotaFinished: false }),
    "こんにちは、友よ。",
  );
});

test("parseTranslateResponse detecta cuota agotada", () => {
  assert.throws(
    () => parseTranslateResponse({ responseData: { translatedText: "MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS" }, responseStatus: 429 }),
    { message: "QUOTA" },
  );
  assert.throws(() => parseTranslateResponse({ responseData: { translatedText: "x" }, responseStatus: 200, quotaFinished: true }), { message: "QUOTA" });
  assert.throws(() => parseTranslateResponse({ responseData: { translatedText: "MYMEMORY WARNING: algo" }, responseStatus: 200 }), { message: "QUOTA" });
});

test("parseTranslateResponse rechaza respuestas sin texto", () => {
  assert.throws(() => parseTranslateResponse({}), { message: "BAD_RESPONSE" });
  assert.throws(() => parseTranslateResponse(null), { message: "BAD_RESPONSE" });
});

test("translate valida vacío y largo", async () => {
  assert.equal(MAX_CHARS, 500);
  await assert.rejects(translate("   ", "es", "ja"), { message: "EMPTY" });
  await assert.rejects(translate("a".repeat(501), "es", "ja"), { message: "TOO_LONG" });
});

test("translate sin red lanza OFFLINE", async () => {
  await assert.rejects(translate("hola", "es", "ja", { fetchFn: () => Promise.reject(new TypeError()) }), { message: "OFFLINE" });
});

test("translate con HTTP no ok lanza BAD_RESPONSE", async () => {
  await assert.rejects(translate("hola", "es", "ja", { fetchFn: async () => ({ ok: false, json: async () => ({}) }) }), { message: "BAD_RESPONSE" });
});

test("translate devuelve el texto traducido", async () => {
  let url;
  const fetchFn = async (u) => { url = u; return { ok: true, json: async () => ({ responseData: { translatedText: "トイレはどこですか" }, responseStatus: 200 }) }; };
  assert.equal(await translate(" ¿dónde está el baño? ", "es", "ja", { fetchFn }), "トイレはどこですか");
  assert.equal(new URL(url).searchParams.get("q"), "¿dónde está el baño?");
});

test("translate mide el límite en bytes (japonés ocupa 3 por carácter)", async () => {
  await assert.rejects(translate("駅".repeat(200), "ja", "es", { fetchFn: async () => { throw new Error("no debería llamar"); } }), { message: "TOO_LONG" });
  assert.equal(byteLength("駅"), 3);
});

test("translate con señal colgada lanza OFFLINE tras el timeout", async () => {
  const hangingFetch = (url, { signal } = {}) => new Promise((_, reject) => signal?.addEventListener("abort", () => reject(signal.reason)));
  await assert.rejects(translate("hola", "es", "ja", { fetchFn: hangingFetch, timeoutMs: 20 }), { message: "OFFLINE" });
});
