/* Convierte recorridos de OpenStreetMap (Overpass) en src/components/trenes/data/*.js.
   Se corre a mano, solo para actualizar los datos:

     node scripts/build-trenes.mjs <carpeta con los .json de Overpass> [ciudad…]

   Cada .json sale de https://overpass-api.de/api/interpreter con esta consulta
   (los ids son los de `osm` acá abajo; se pueden repartir en varios archivos):

     [out:json][timeout:60];relation(id:443281,443282)->.r;.r out body geom;node(r.r);out body;

   Datos © colaboradores de OpenStreetMap, licencia ODbL. */
import fs from "node:fs";
import path from "node:path";
import { CITIES, NAMES, NODE_NAMES, SAME } from "./trenes-lineas.mjs";

const input = process.argv[2];
if (!input) throw new Error("Falta la carpeta con los .json de Overpass");

const relations = new Map();
const nodes = new Map();
for (const file of fs.readdirSync(input).filter((f) => f.endsWith(".json"))) {
    for (const el of JSON.parse(fs.readFileSync(path.join(input, file), "utf8")).elements) {
        (el.type === "relation" ? relations : nodes).set(el.id, el);
    }
}

const M_PER_DEG = 111195;
const meters = (a, b) => Math.hypot((a[0] - b[0]) * Math.cos((a[1] * Math.PI) / 180), a[1] - b[1]) * M_PER_DEG;
const inside = ([lon, lat], [w, s, e, n]) => lon >= w && lon <= e && lat >= s && lat <= n;
const round = (n) => Math.round(n * 1e5) / 1e5;
/* "宝ヶ池駅2番線" → "宝ヶ池": saca "estación" y el andén. */
const cleanJa = (name) => name.replace(/駅(\d+番|[^駅]*(のりば|番線)).*$|駅$/, "").trim();
const jaKey = (name) => {
    const key = cleanJa(name.normalize("NFKC")).replace(/\s|・/g, "").replace(/ヶ/g, "ケ");
    return SAME[key] ?? key;
};
/* Sin macrones (OSM mezcla "Shijō" con "Kujo") y con signos fáciles de leer. */
const plain = (name) =>
    name
        .split(";")
        .at(-1)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .normalize("NFC")
        .replace(/ '(.+)'$/, " ($1)")
        .replace(/[・·]/g, "/");

/* Une tramos consecutivos en trazados largos. */
function stitch(ways) {
    const paths = [];
    for (const way of ways) {
        const last = paths.at(-1);
        const same = (p, q) => p && q && p[0] === q[0] && p[1] === q[1];
        if (last && same(last.at(-1), way[0])) last.push(...way.slice(1));
        else if (last && same(last.at(-1), way.at(-1))) last.push(...way.toReversed().slice(1));
        else if (last && last.ways === 1 && same(last[0], way[0])) last.reverse().push(...way.slice(1));
        else if (last && last.ways === 1 && same(last[0], way.at(-1))) last.reverse().push(...way.toReversed().slice(1));
        else {
            paths.push(Object.assign([...way], { ways: 1 }));
            continue;
        }
        last.ways++;
    }
    return paths;
}

/* Corta un trazado en los pedazos que caen dentro de la zona. */
function clip(points, box) {
    const out = [];
    let open = null;
    for (const p of points) {
        if (inside(p, box)) (open ??= (out.push([]), out.at(-1))).push(p);
        else open = null;
    }
    return out.filter((p) => p.length > 1);
}

/* Douglas-Peucker: saca puntos que se desvían menos de `tolerance` metros. */
function simplify(points, tolerance) {
    if (points.length < 3) return points;
    const [a, b] = [points[0], points.at(-1)];
    const k = Math.cos((a[1] * Math.PI) / 180);
    const dx = (b[0] - a[0]) * k;
    const dy = b[1] - a[1];
    let far = 0;
    let max = 0;
    for (let i = 1; i < points.length - 1; i++) {
        const px = (points[i][0] - a[0]) * k;
        const py = points[i][1] - a[1];
        const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
        const d = Math.hypot(px - dx * t, py - dy * t) * M_PER_DEG;
        if (d > max) [max, far] = [d, i];
    }
    if (max < tolerance) return [a, b];
    return [...simplify(points.slice(0, far + 1), tolerance).slice(0, -1), ...simplify(points.slice(far), tolerance)];
}

/* Paradas de un recorrido. Las relaciones de vías (route=railway) no las listan:
   ahí se usan los nodos railway=stop que caen sobre las vías. */
function stopsOf(rel) {
    if (rel.tags.route !== "railway") {
        return rel.members.filter((m) => m.type === "node" && m.role.startsWith("stop")).map((m) => nodes.get(m.ref));
    }
    const onTrack = new Set(rel.members.flatMap((m) => (m.geometry ?? []).filter(Boolean).map((p) => `${p.lon},${p.lat}`)));
    return [...nodes.values()].filter((n) => n.tags?.railway === "stop" && onTrack.has(`${n.lon},${n.lat}`));
}

/* Ordena las paradas saltando siempre a la más cercana. Sirve para líneas sin bucles. */
function sortFrom(stops, start) {
    let next = stops.findIndex((g) => g.key === start);
    if (next < 0) throw new Error(`No está la estación inicial ${start}`);
    for (let i = 0; i < stops.length - 1; i++) {
        [stops[i], stops[next]] = [stops[next], stops[i]];
        next = i + 1;
        for (let j = i + 2; j < stops.length; j++) {
            if (meters(stops[i].points[0], stops[j].points[0]) < meters(stops[i].points[0], stops[next].points[0])) next = j;
        }
    }
}

const mostCommon = (list) => {
    const count = new Map();
    for (const x of list) count.set(x, (count.get(x) ?? 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0]?.[0];
};

const only = process.argv.slice(3); // opcional: solo estas ciudades
for (const city of CITIES.filter((c) => !only.length || only.includes(c.id))) {
    const groups = [];
    const lines = city.lines.map((line) => {
        const stops = [];
        const paths = [];
        for (const item of line.osm) {
            const { id, box = line.full ? null : city.box } = typeof item === "number" ? { id: item } : item;
            const rel = relations.get(id);
            if (!rel) throw new Error(`Falta la relación ${id} (${line.name})`);
            for (const node of stopsOf(rel)) {
                const tags = { ...node?.tags };
                tags.name = NODE_NAMES[node?.id] ?? tags.name;
                if (!tags.name) {
                    console.warn(`  parada sin nombre en ${line.name}: nodo ${node?.id}`);
                    continue;
                }
                const at = [node.lon, node.lat];
                if (box && !inside(at, box)) continue;
                const key = jaKey(tags.name);
                let group = groups.find((g) => g.key === key && g.points.some((p) => meters(p, at) < 500));
                if (!group) groups.push((group = { key, points: [], ja: [], en: [], codes: new Set() }));
                group.points.push(at);
                group.ja.push(cleanJa(tags.name));
                const en = NAMES[key] ?? tags["name:en"] ?? tags["name:ja-Latn"] ?? tags["name:ja_rm"];
                if (en) group.en.push(plain(en).replace(/ (Station|Sta\.)$/i, "").trim());
                for (const c of (tags.ref ?? "").split(/[;,/ ]+/)) if (/^[A-Z]{1,3}-?\d{1,3}$/.test(c)) group.codes.add(c.replace("-", ""));
                if (!stops.includes(group)) stops.push(group);
            }
            const ways = rel.members
                .filter((x) => x.type === "way" && x.geometry && !/platform/.test(x.role))
                .map((x) => x.geometry.filter(Boolean).map((p) => [p.lon, p.lat]));
            for (const p of stitch(ways)) paths.push(...(box ? clip(p, box) : [p]));
        }
        if (line.start) sortFrom(stops, line.start);
        return { ...line, stops, paths: paths.map((p) => simplify(p, city.tolerance ?? 10).map((q) => q.map(round))) };
    });

    groups.forEach((g, i) => (g.id = `${city.id[0]}${i + 1}`));
    const data = {
        id: city.id,
        name: city.name,
        center: city.center,
        span: city.span,
        stations: groups.map((g) => {
            const name = mostCommon(g.en);
            if (!name) console.warn(`  sin nombre latino: ${g.key}`);
            const mean = (i) => round(g.points.reduce((t, p) => t + p[i], 0) / g.points.length);
            const major = city.major.includes(name?.toLowerCase()) ? { major: true } : {};
            return { id: g.id, name: name ?? g.key, ja: mostCommon(g.ja), codes: [...g.codes], lon: mean(0), lat: mean(1), ...major };
        }),
        lines: lines.map((l) => ({
            id: l.id,
            name: l.name,
            ref: l.ref ?? "",
            color: l.color,
            under: Boolean(l.under),
            stops: l.stops.map((g) => g.id),
            paths: l.paths,
        })),
    };
    const out = `src/components/trenes/data/${city.id}.js`;
    const list = (items) => items.map((x) => `    ${JSON.stringify(x)},\n`).join("");
    const { stations, lines: ls, ...head } = data;
    fs.writeFileSync(
        out,
        `/* Generado por scripts/build-trenes.mjs. No editar a mano.\n   Datos © colaboradores de OpenStreetMap (ODbL). */\n` +
            `export default {\n  ...${JSON.stringify(head)},\n  stations: [\n${list(stations)}  ],\n  lines: [\n${list(ls)}  ],\n};\n`,
    );
    console.log(`${city.name}: ${ls.length} líneas, ${stations.length} estaciones, ${Math.round(fs.statSync(out).size / 1024)} KB`);
}
