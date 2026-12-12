import { test } from "node:test";
import assert from "node:assert/strict";
import { PHRASE_CATEGORIES } from "../src/components/traductor/phrases.js";

test("categorías en orden", () => {
  assert.deepEqual(PHRASE_CATEGORIES.map((c) => c.id), ["basicos", "palabras", "restaurante", "transporte", "compras", "emergencia"]);
  assert.deepEqual(PHRASE_CATEGORIES.map((c) => c.label), ["Básicos", "Palabras", "Restaurante", "Transporte", "Compras", "Emergencia"]);
});

test("cada categoría tiene al menos 6 frases completas en japonés", () => {
  for (const c of PHRASE_CATEGORIES) {
    assert.ok(c.phrases.length >= 6, `${c.id} tiene ${c.phrases.length}`);
    for (const p of c.phrases) {
      for (const k of ["es", "ja", "romaji"]) assert.ok(typeof p[k] === "string" && p[k].trim(), `${c.id}: falta ${k}`);
      assert.match(p.ja, /[぀-ヿ一-龯]/, `${p.es}: ja no es japonés`);
    }
  }
});

test("no hay frases en español duplicadas", () => {
  const all = PHRASE_CATEGORIES.flatMap((c) => c.phrases.map((p) => p.es));
  assert.equal(new Set(all).size, all.length);
});

test("frases obligatorias presentes", () => {
  const all = Object.fromEntries(PHRASE_CATEGORIES.flatMap((c) => c.phrases.map((p) => [p.es, p.ja])));
  assert.equal(all["Gracias"], "ありがとうございます");
  assert.equal(all["¿Cuánto cuesta?"], "いくらですか");
  assert.equal(all["¿Dónde está la estación?"], "駅はどこですか");
  assert.equal(all["La cuenta, por favor"], "お会計お願いします");
  assert.equal(all["¿Se puede pagar con tarjeta?"], "カードで払えますか");
  assert.equal(all["Llamen a una ambulancia"], "救急車を呼んでください");
  assert.ok(Object.keys(all).some((es) => es.startsWith("Tengo alergia")));
});

test("ninguna frase en japonés tiene huecos (…) imposibles de completar", () => {
  for (const c of PHRASE_CATEGORIES) for (const p of c.phrases) assert.ok(!p.ja.includes("…"), `${p.es}: tiene hueco`);
});

test("alergias concretas en restaurante", () => {
  const ja = PHRASE_CATEGORIES.find((c) => c.id === "restaurante").phrases.map((p) => p.ja);
  for (const a of ["ピーナッツ", "甲殻類", "卵", "小麦", "乳製品"]) assert.ok(ja.includes(`${a}アレルギーがあります`), a);
});

test("cada frase explica para qué sirve", () => {
  for (const c of PHRASE_CATEGORIES)
    for (const p of c.phrases) assert.ok(typeof p.note === "string" && p.note.trim().length > 5, `${p.es}: falta note`);
});

test("palabras clave incluye tarjeta y efectivo", () => {
  const words = Object.fromEntries(PHRASE_CATEGORIES.find((c) => c.id === "palabras").phrases.map((p) => [p.romaji, p.ja]));
  assert.equal(words["kādo"], "カード");
  assert.equal(words["genkin"], "現金");
});
