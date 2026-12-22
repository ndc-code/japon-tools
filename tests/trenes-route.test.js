import { test } from "node:test";
import assert from "node:assert/strict";
import tokio from "../src/components/trenes/data/tokio.js";
import kioto from "../src/components/trenes/data/kioto.js";
import osaka from "../src/components/trenes/data/osaka.js";
import shinkansen from "../src/components/trenes/data/shinkansen.js";
import places from "../src/components/trenes/places.js";
import { createRouter } from "../src/components/trenes/route.js";
import { metersBetween, nearestStation, searchPlaces, slicePath } from "../src/components/trenes/network.js";

const NETS = [tokio, kioto, osaka, shinkansen];
const router = createRouter(NETS);
const at = (net, name) => {
  const station = net.stations.find((s) => s.name === name);
  assert.ok(station, name);
  return { net, station };
};
const place = (name) => {
  const p = places.find((x) => x.name === name);
  assert.ok(p, name);
  return p;
};
const rides = (route) => route.legs.filter((l) => l.type === "ride");
const lines = (route) => rides(route).map((l) => l.run.id);
const best = (a, b) => router.routes(a, b)[0];

test("directo: Shibuya → Senso-ji por la Ginza, 18 paradas", () => {
  const [ride] = rides(best(at(tokio, "Shibuya"), place("Senso-ji")));
  assert.equal(ride.run.id, "ginza");
  assert.equal(ride.toward.station.name, "Asakusa");
  assert.equal(ride.next.station.name, "Omote-sando");
  assert.equal(ride.to.station.name, "Asakusa");
  assert.equal(ride.count, 18);
});

test("Yamanote y Loop Line cierran la vuelta", () => {
  const y = rides(best(at(tokio, "Osaki"), at(tokio, "Tamachi")));
  assert.deepEqual([y[0].run.id, y[0].count, y[0].next.station.name], ["yamanote", 3, "Shinagawa"]);
  const l = rides(best(at(osaka, "Teradacho"), at(osaka, "Shin-Imaimiya")));
  assert.deepEqual([l[0].run.id, l[0].count], ["loop", 2]);
});

test("el ramal de Marunouchi sale de Nakano-sakaue, no de Ikebukuro", () => {
  const last = rides(best(at(tokio, "Ikebukuro"), at(tokio, "Honancho"))).at(-1);
  assert.equal(last.from.station.name, "Nakano-sakaue");
  assert.equal(last.count, 3);
});

test("Oedo: hay que cambiar en Tochomae para ir a Hikarigaoka", () => {
  const r = rides(best(at(tokio, "Higashi-shinjuku"), at(tokio, "Hikarigaoka")));
  assert.equal(r.at(-1).from.station.name, "Tochomae");
});

test("Kioto y Osaka: mismo tren entre los dos mapas, sin inventar la cantidad de paradas", () => {
  const [ride, ...more] = rides(best(at(kioto, "Kyoto"), at(osaka, "Osaka")));
  assert.equal(more.length, 0);
  assert.equal(ride.name, "JR Kyoto");
  assert.equal(ride.count, null);
});

test("Tokio → Kioto usa el Shinkansen; Kioto → Osaka y Tokyo → Shinagawa, no", () => {
  const r = best(at(tokio, "Shinjuku"), place("Fushimi Inari"));
  assert.ok(lines(r).includes("tokaido"));
  assert.equal(rides(r).at(-1).to.station.name, "Inari");
  for (const [a, b] of [[at(kioto, "Kyoto"), at(osaka, "Shin-Osaka")], [at(tokio, "Tokyo"), at(tokio, "Shinagawa")]]) {
    for (const route of router.routes(a, b)) assert.ok(!lines(route).includes("tokaido"));
  }
});

test("los trenes con suplemento a Narita solo aparecen si se va o viene de Narita", () => {
  for (const route of router.routes(at(tokio, "Tokyo"), at(tokio, "Ueno"))) {
    assert.ok(rides(route).every((l) => !l.limited));
  }
  assert.ok(rides(best(at(tokio, "Narita Airport Terminal 1"), at(tokio, "Ueno"))).some((l) => l.limited));
});

test("Haneda → Shinagawa: Keikyu directo", () => {
  const r = rides(best(at(tokio, "Haneda Airport Terminal 3"), at(tokio, "Shinagawa")));
  assert.deepEqual(r.map((l) => l.run.id), ["keikyu"]);
  assert.equal(r[0].count, null);
});

test("Kurama: directo desde Demachiyanagi", () => {
  assert.equal(rides(best(at(kioto, "Demachiyanagi"), at(kioto, "Kurama"))).length, 1);
});

test("lugares cercanos: a pie; mismo lugar: sin ruta", () => {
  const r = best(place("Dotonbori"), place("Shinsaibashi-suji"));
  assert.deepEqual(r.legs.map((l) => l.type), ["walk"]);
  assert.deepEqual(router.routes(at(tokio, "Ueno"), at(tokio, "Ueno")), []);
  assert.deepEqual(router.routes(at(kioto, "Kyoto"), at(shinkansen, "Kyoto")), []);
});

test("toda ruta es continua y cada tramo recorre paradas vecinas de un mismo tren", () => {
  const all = NETS.flatMap((net) => net.stations.map((station) => ({ net, station })));
  const hub = at(tokio, "Shibuya");
  const other = at(osaka, "Namba");
  for (const p of all) {
    for (const [a, b] of [[hub, p], [p, other]]) {
      const found = router.routes(a, b);
      for (const route of found) {
        let here = null;
        for (const leg of route.legs) {
          if (here) assert.equal((leg.from.home ?? leg.from).key, here, `${a.station.name} → ${b.station.name}`);
          here = (leg.to.home ?? leg.to).key;
          if (leg.type === "walk") continue;
          assert.ok(leg.stops.length >= 2);
          for (let i = 1; i < leg.stops.length; i++) {
            const n = leg.run.stops.length;
            const [x, y] = [leg.stops[i - 1], leg.stops[i]];
            const ok = leg.run.stops.some((s, k) => {
              const next = leg.run.stops[k + 1] ?? (leg.run.ring ? leg.run.stops[(k + 1) % n] : null);
              return (s === x && next === y) || (s === y && next === x);
            });
            assert.ok(ok, `${leg.name}: ${x.station.name} → ${y.station.name}`);
          }
        }
      }
      if (a.station.ja !== b.station.ja) assert.ok(found.length, `sin ruta: ${a.station.name} → ${b.station.name}`);
    }
  }
});

test("lugares: datos completos y a una distancia razonable de una estación", () => {
  assert.equal(new Set(places.map((p) => p.name)).size, places.length);
  for (const p of places) {
    const net = NETS.find((n) => n.id === p.city);
    const near = nearestStation([net], p.lon, p.lat);
    assert.ok(near && near.meters < 2000, `${p.name}: ${near?.meters}`);
    for (const s of p.stations ?? []) assert.ok(net.stations.some((x) => x.name === s), s);
    assert.ok(p.ja);
  }
});

test("busca lugares por nombre, apodo y japonés", () => {
  const names = (q) => searchPlaces(places, q).map((p) => p.name);
  assert.equal(names("fushimi inari")[0], "Fushimi Inari");
  assert.equal(names("usj")[0], "Universal Studios Japan");
  assert.equal(names("金閣寺")[0], "Kinkaku-ji");
  assert.equal(names("sensoji")[0], "Senso-ji");
  assert.equal(names("bambú")[0], "Bosque de bambu de Arashiyama");
  assert.deepEqual(names(""), []);
});

test("slicePath recorta, da la vuelta en circulares y cae a una recta", () => {
  assert.deepEqual(slicePath([[[0, 0], [1, 0], [2, 0], [3, 0]]], [2.5, 0], [0.5, 0]), [[2.5, 0], [2, 0], [1, 0], [0.5, 0]]);
  const ring = [[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]];
  assert.deepEqual(slicePath([ring], [1, 0], [0, 1]), [[1, 0], [0, 0], [0, 0], [0, 1]]);
  assert.deepEqual(slicePath([], [0, 0], [1, 1]), [[0, 0], [1, 1]]);
  assert.ok(metersBetween(139.7, 35.68, 139.7, 35.69) > 1000);
});
