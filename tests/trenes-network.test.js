import { test } from "node:test";
import assert from "node:assert/strict";
import { linesOf, nearbyStations, nearestStation, normalize, project, searchStations } from "../src/components/trenes/network.js";

const net = {
  id: "x",
  name: "X",
  center: [139.7, 35.68],
  stations: [
    { id: "a", name: "Shin-Ōsaka", ja: "新大阪", codes: ["M13"], lon: 139.7, lat: 35.68 },
    { id: "b", name: "Ōsaka", ja: "大阪", codes: [], lon: 139.71, lat: 35.68 },
    { id: "c", name: "Kyōto", ja: "京都", codes: ["K11"], lon: 139.7, lat: 35.7 },
  ],
  lines: [
    { id: "m", stops: ["a", "b"] },
    { id: "k", stops: ["b", "c"] },
  ],
};
const ids = (q) => searchStations([net], q).map((r) => r.station.id);

test("normalize saca macrones, tildes, guiones, espacios y mayúsculas", () => {
  assert.equal(normalize("Kyōto"), "kyoto");
  assert.equal(normalize("Shin-Ōsaka"), "shinosaka");
  assert.equal(normalize(" shin osaka "), "shinosaka");
  assert.equal(normalize("渋谷"), "渋谷");
  assert.equal(normalize("ガ"), "ガ");
});

test("busca por nombre, japonés y código, con el exacto primero", () => {
  assert.deepEqual(ids("osaka"), ["b", "a"]);
  assert.deepEqual(ids("shin osaka"), ["a"]);
  assert.deepEqual(ids("京都"), ["c"]);
  assert.deepEqual(ids("京都駅"), ["c"]);
  assert.deepEqual(ids("m13"), ["a"]);
});

test("busca aunque se escriba la vocal larga (oosaka, kyouto)", () => {
  assert.deepEqual(ids("oosaka"), ["b", "a"]);
  assert.deepEqual(ids("Kyouto"), ["c"]);
});

test("vacío, solo signos o sin coincidencias → lista vacía", () => {
  for (const q of ["", "   ", "--", "zzz"]) assert.deepEqual(ids(q), []);
});

test("respeta el límite", () => {
  assert.equal(searchStations([net], "o", 1).length, 1);
});

test("estación más cercana, y null si está lejos", () => {
  const r = nearestStation([net], 139.7005, 35.68);
  assert.equal(r.station.id, "a");
  assert.ok(r.meters > 40 && r.meters < 50, String(r.meters));
  assert.equal(nearestStation([net], -58.38, -34.6), null);
});

test("estaciones cercanas, sin incluirse a sí misma", () => {
  assert.deepEqual(nearbyStations(net, "a", 1000).map((r) => r.station.id), ["b"]);
  assert.deepEqual(nearbyStations(net, "a", 400), []);
});

test("líneas de una estación", () => {
  assert.deepEqual(linesOf(net, "b").map((l) => l.id), ["m", "k"]);
});

test("project da km con el norte positivo", () => {
  const [x, y] = project(net, 139.7, 35.69);
  assert.ok(Math.abs(x) < 1e-9);
  assert.ok(Math.abs(y - 1.11) < 0.01);
});
