import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAmount, convert, formatJpy, formatUsd } from "../src/components/conversor/convert.js";

test("parseAmount acepta enteros y decimales con punto o coma", () => {
  assert.equal(parseAmount("1000"), 1000);
  assert.equal(parseAmount(" 1,5 "), 1.5);
  assert.equal(parseAmount("2.75"), 2.75);
});

test("parseAmount devuelve null para vacío, texto o negativos", () => {
  assert.equal(parseAmount(""), null);
  assert.equal(parseAmount("abc"), null);
  assert.equal(parseAmount("-5"), null);
});

test("convert usa yenes por dólar en ambas direcciones", () => {
  assert.equal(convert(1612, 161.2, "JPY_USD"), 10);
  assert.equal(convert(10, 161.2, "USD_JPY"), 1612);
});

test("formatJpy y formatUsd formatean moneda", () => {
  assert.equal(formatJpy(1000), "￥1,000");
  assert.equal(formatUsd(6.2), "$6.20");
});

test("parseAmount entiende separadores de miles (¥1,000 / 1.000)", () => {
  assert.equal(parseAmount("1,000"), 1000);
  assert.equal(parseAmount("10.000"), 10000);
  assert.equal(parseAmount("1,000,000"), 1000000);
  assert.equal(parseAmount("1,5"), 1.5);
  assert.equal(parseAmount("12,50"), 12.5);
});
