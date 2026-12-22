import { test } from "node:test";
import assert from "node:assert/strict";
import tokio from "../src/components/trenes/data/tokio.js";
import kioto from "../src/components/trenes/data/kioto.js";
import osaka from "../src/components/trenes/data/osaka.js";
import shinkansen from "../src/components/trenes/data/shinkansen.js";
import { linesOf, nearestStation, normalize, searchStations } from "../src/components/trenes/network.js";

const NETS = [tokio, kioto, osaka, shinkansen];
const linesAt = (net, name) => {
  const s = net.stations.filter((x) => normalize(x.name) === normalize(name));
  assert.ok(s.length, `${net.id}: falta ${name}`);
  return new Set(s.flatMap((x) => linesOf(net, x.id).map((l) => l.id)));
};
const includes = (net, name, ids) => {
  const at = linesAt(net, name);
  for (const id of ids) assert.ok(at.has(id), `${name} no tiene ${id} (tiene ${[...at]})`);
};

for (const net of NETS) {
  test(`${net.id}: datos consistentes`, () => {
    const ids = new Set(net.stations.map((s) => s.id));
    assert.equal(ids.size, net.stations.length);
    assert.equal(new Set(net.lines.map((l) => l.id)).size, net.lines.length);
    for (const l of net.lines) {
      assert.match(l.color, /^#[0-9a-f]{6}$/, l.id);
      assert.ok(l.stops.length >= 2, `${l.id}: pocas paradas`);
      assert.ok(l.paths.length && l.paths.every((p) => p.length >= 2), `${l.id}: trazado vacío`);
      for (const s of l.stops) assert.ok(ids.has(s), `${l.id}: parada inexistente ${s}`);
    }
    for (const s of net.stations) {
      assert.ok(linesOf(net, s.id).length, `${s.name}: sin líneas`);
      assert.match(s.name, /^[\p{Script=Latin}]/u, `sin nombre latino: ${s.name}`);
      assert.ok(s.ja, s.name);
    }
  });

  test(`${net.id}: ninguna estación partida en dos`, () => {
    for (const s of net.stations) {
      const others = net.stations.filter((x) => x !== s && x.ja === s.ja);
      const near = others.length && nearestStation([{ stations: others }], s.lon, s.lat, 0.5);
      assert.ok(!near, `${s.name} (${s.ja}) está repetida`);
    }
  });
}

test("combinaciones conocidas", () => {
  includes(tokio, "Shibuya", ["ginza", "hanzomon", "fukutoshin", "yamanote", "saikyo"]);
  includes(tokio, "Shinjuku", ["marunouchi", "shinjuku", "oedo", "yamanote", "chuo", "sobu", "saikyo"]);
  includes(tokio, "Tokyo", ["marunouchi", "yamanote", "chuo", "keihin", "nex"]);
  includes(tokio, "Asakusa", ["ginza", "asakusa"]);
  includes(kioto, "Kyoto", ["karasuma", "nara", "jrkyoto", "sagano", "kintetsu"]);
  includes(kioto, "Inari", ["nara"]);
  includes(kioto, "Gion-Shijo", ["keihan"]);
  includes(kioto, "Fushimi-Inari", ["keihan"]);
  includes(osaka, "Namba", ["midosuji", "yotsubashi", "sennichimae", "nankai"]);
  includes(osaka, "Umeda", ["midosuji"]);
  includes(osaka, "Osaka", ["loop", "jrkyoto"]);
  includes(osaka, "Kintetsu-Nara", ["kintetsu"]);
  includes(osaka, "Kansai Airport", ["airport", "nankai"]);
  includes(shinkansen, "Tokyo", ["tokaido"]);
  includes(shinkansen, "Kyoto", ["tokaido"]);
  includes(shinkansen, "Shin-Osaka", ["tokaido"]);
});

test("cantidad de estaciones de líneas conocidas", () => {
  const count = (net, id) => net.lines.find((l) => l.id === id).stops.length;
  assert.equal(count(tokio, "yamanote"), 30);
  assert.equal(count(tokio, "ginza"), 19);
  assert.equal(count(tokio, "oedo"), 38);
  assert.equal(count(kioto, "karasuma"), 15);
  assert.equal(count(osaka, "midosuji"), 20);
  assert.equal(count(osaka, "loop"), 19);
  assert.equal(count(shinkansen, "tokaido"), 17);
});

test("la búsqueda encuentra lugares del viaje", () => {
  for (const q of ["shibuya", "Kyoto", "京都", "渋谷", "G01", "namba", "arashiyama", "haneda", "shin osaka"]) {
    assert.ok(searchStations(NETS, q).length, q);
  }
});
