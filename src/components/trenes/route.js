/* "Cómo llego": qué líneas tomar entre dos puntos (lógica pura, sin DOM ni horarios).
   Punto = { net, station } o { lon, lat }. El costo solo sirve para comparar rutas: no es una duración. */
import { metersBetween } from "./network.js";

const BOARD = 8; // cada tren que se toma (esperar y cambiar)
const LIMITED_BOARD = 16; // trenes con suplemento
const WALK_MAX = 500; // trasbordo a pie entre estaciones, en metros
const WALK_ONLY = 1500; // de lugar a lugar sin tomar trenes, en metros
const walkCost = (meters) => 2 + meters / 55;

/* Trenes con suplemento: solo si la ruta los necesita. */
const LIMITED = new Set(["skyliner", "nex", "tokaido"]);
/* Casi sin paradas intermedias: rinden más por km. */
const FAST = { skyliner: 0.6, nex: 0.7, access: 0.8, airport: 0.9, tokaido: 0.28 };
/* Yamanote y Loop Line dan la vuelta completa. */
const RINGS = new Set(["yamanote", "loop"]);
/* El mismo tren sigue de un mapa al otro; faltan las paradas del medio. */
const JOINED = [
    { kioto: "jrkyoto", osaka: "jrkyoto", name: "JR Kyoto" },
    { kioto: "keihan", osaka: "keihan", name: "Keihan", flip: true },
    { kioto: "hankyu", osaka: "hkkyoto", name: "Hankyu Kyoto" },
];

const key = (net, id) => `${net.id}:${id}`;
/* "Skyliner a Narita" no sirve cuando se viene de Narita. */
const NAMES = { airport: "JR Kansai Airport Rapid" };
const nameOf = (line) => NAMES[line.id] ?? line.name.replace(/\s*\(.*\)$/, "").replace(/ a (Haneda|Narita|Kansai)$/, "");

/* Recorridos reales: el orden en que para cada tren. */
function buildRuns(nets) {
    const byId = Object.fromEntries(nets.map((n) => [n.id, n]));
    const runs = [];
    const joined = new Set(JOINED.flatMap((j) => [`kioto:${j.kioto}`, `osaka:${j.osaka}`]));
    const run = (net, line, stops, more = {}) => ({
        name: nameOf(line),
        color: line.color,
        id: line.id,
        lines: [{ net, line }],
        stops: stops.map((id) => ({ net, id })),
        gap: -1,
        ...more,
    });
    for (const net of nets) {
        const idOf = (ja) => net.stations.find((s) => s.ja === ja).id;
        for (const line of net.lines) {
            if (joined.has(`${net.id}:${line.id}`)) continue;
            if (net.id === "tokio" && line.id === "oedo") {
                runs.push(run(net, line, [...line.stops, idOf("都庁前")], { loopFrom: line.stops.indexOf(idOf("都庁前")) }));
            } else if (net.id === "tokio" && line.id === "marunouchi") {
                // El ramal a Honancho sale de Nakano-sakaue.
                const end = line.stops.indexOf(idOf("池袋")) + 1;
                runs.push(run(net, line, line.stops.slice(0, end)));
                runs.push(run(net, line, [idOf("中野坂上"), ...line.stops.slice(end)]));
            } else if (net.id === "tokio" && line.id === "keikyu") {
                // Los trenes de Haneda siguen de Keikyu-Kamata a Shinagawa; el mapa no dibuja ese tramo.
                runs.push(run(net, line, [idOf("品川"), ...line.stops], { gap: 0 }));
            } else if (net.id === "kioto" && line.id === "kurama") {
                // Los trenes a Kurama salen de Demachiyanagi por la línea Eizan.
                const eizan = net.lines.find((l) => l.id === "eizan");
                const shared = eizan.stops.slice(0, eizan.stops.indexOf(line.stops.at(-1)));
                runs.push(run(net, line, [...shared, ...line.stops.toReversed()], { lines: [{ net, line: eizan }, { net, line }] }));
            } else {
                runs.push(run(net, line, line.stops, { ring: RINGS.has(line.id) }));
            }
        }
    }
    if (byId.kioto && byId.osaka) {
        for (const j of JOINED) {
            const a = byId.kioto.lines.find((l) => l.id === j.kioto);
            const b = byId.osaka.lines.find((l) => l.id === j.osaka);
            const rest = j.flip ? b.stops.toReversed() : b.stops;
            runs.push({
                ...run(byId.kioto, a, a.stops),
                name: j.name,
                lines: [{ net: byId.kioto, line: a }, { net: byId.osaka, line: b }],
                stops: [...a.stops.map((id) => ({ net: byId.kioto, id })), ...rest.map((id) => ({ net: byId.osaka, id }))],
                gap: a.stops.length - 1,
            });
        }
    }
    return runs;
}

export function createRouter(nets) {
    const info = new Map(); // "red:id" → { net, station, home, runs }
    const homes = []; // una por estación real, aunque esté en dos mapas (Kyoto y su Shinkansen)
    for (const net of nets) {
        for (const station of net.stations) {
            const same = homes.find((h) => h.net !== net && h.station.ja === station.ja && meters(h.station, station) < 400);
            const entry = { key: key(net, station.id), net, station, runs: new Set() };
            entry.home = same ?? entry;
            if (!same) homes.push(Object.assign(entry, { boards: [], walks: [] }));
            info.set(entry.key, entry);
        }
    }

    const runs = buildRuns(nets);
    for (const [index, run] of runs.entries()) {
        run.index = index;
        run.stops = run.stops.map((s) => info.get(key(s.net, s.id)));
        const speed = FAST[run.id] ?? 1.1;
        run.edges = run.stops.map((s, i) => {
            const next = run.stops[i + 1] ?? (run.ring ? run.stops[0] : null);
            if (!next) return null;
            return 0.8 + (meters(s.station, next.station) / 1000) * (i === run.gap ? 0.7 : speed);
        });
        run.stops.forEach((s, i) => {
            s.home.boards.push({ run, i });
            s.home.runs.add(run);
        });
    }
    for (const a of homes) {
        for (const b of homes) {
            const m = a === b ? Infinity : meters(a.station, b.station);
            if (m <= WALK_MAX) a.walks.push({ to: b, meters: m });
        }
    }

    function meters(a, b) {
        return metersBetween(a.lon, a.lat, b.lon, b.lat);
    }

    /* Estaciones por donde se puede entrar o salir de un punto. */
    function doors(point) {
        if (point.station) return [{ home: info.get(key(point.net, point.station.id)).home, meters: 0 }];
        const all = homes
            .filter((h) => !point.stations || point.stations.includes(h.station.name))
            .map((home) => ({ home, meters: meters(point, home.station) }))
            .sort((a, b) => a.meters - b.meters);
        const near = all.filter((d) => d.meters <= 1200).slice(0, 8);
        return near.length >= 3 ? near : all.slice(0, 3);
    }

    function allowed(run, from, to) {
        if (!LIMITED.has(run.id)) return true;
        const ends = [from, to];
        // La única forma de llegar (Yokohama en el Narita Express, Nagoya en Shinkansen).
        const only = (doors) => doors[0].meters === 0 && [...doors[0].home.runs].every((r) => LIMITED.has(r.id)) && doors[0].home.runs.has(run);
        if (ends.some(only)) return true;
        if (run.id === "tokaido") {
            const inTokio = ends.map((d) => d[0].home.net.id === "tokio");
            return inTokio[0] !== inTokio[1];
        }
        return ends.some((d) => d.some((x) => x.home.station.name.startsWith("Narita Airport")));
    }

    /* Dijkstra. Estados: parado en una estación, llegado a pie a una estación, o arriba de un tren. */
    function search(from, to, banned, direct) {
        const best = new Map();
        const queue = [];
        const usable = new Map(runs.map((r) => [r, !banned.has(r) && allowed(r, from, to)]));
        const push = (id, cost, prev, state) => {
            const old = best.get(id);
            if (old && old.cost <= cost) return;
            const node = { id, cost, prev, ...state };
            best.set(id, node);
            let i = queue.length;
            queue.push(node);
            while (i && queue[(i - 1) >> 1].cost > node.cost) {
                queue[i] = queue[(i - 1) >> 1];
                i = (i - 1) >> 1;
            }
            queue[i] = node;
        };
        const pop = () => {
            const top = queue[0];
            const last = queue.pop();
            if (queue.length) {
                let i = 0;
                for (;;) {
                    let c = 2 * i + 1;
                    if (c >= queue.length) break;
                    if (c + 1 < queue.length && queue[c + 1].cost < queue[c].cost) c++;
                    if (queue[c].cost >= last.cost) break;
                    queue[i] = queue[c];
                    i = c;
                }
                queue[i] = last;
            }
            return top;
        };

        const exits = new Map(to.map((d) => [d.home, d.meters]));
        for (const d of from) {
            const walked = d.meters > 0;
            push(`${walked ? "w" : "s"}|${d.home.key}`, walked ? walkCost(d.meters) : 0, null, { home: d.home, walked });
        }
        // Dos lugares cercanos: puede convenir ir a pie.
        if (direct <= WALK_ONLY) push("end", walkCost(direct), null, { end: true });
        while (queue.length) {
            const node = pop();
            if (best.get(node.id) !== node) continue;
            if (node.end) return node;
            if (node.run) {
                const { run, i } = node;
                const n = run.stops.length;
                if (node.step) push(`s|${run.stops[i].home.key}`, node.cost, node, { home: run.stops[i].home });
                for (const step of [1, -1]) {
                    if (node.step && node.step !== step) continue;
                    let j = i + step;
                    if (run.ring) j = (j + n) % n;
                    if (j < 0 || j >= n) continue;
                    push(`${run.index}|${j}|${step}`, node.cost + run.edges[step > 0 ? i : j], node, { run, i: j, step });
                }
                continue;
            }
            const out = exits.get(node.home);
            // Tras caminar hasta una estación no se sale caminando de nuevo.
            if (out === 0 || (out !== undefined && !node.walked)) {
                push("end", node.cost + (out ? walkCost(out) : 0), node, { end: true });
            }
            for (const { run, i } of node.home.boards) {
                if (!usable.get(run)) continue;
                push(`${run.index}|${i}|0`, node.cost + (LIMITED.has(run.id) ? LIMITED_BOARD : BOARD), node, { run, i, step: 0 });
            }
            if (!node.walked) {
                for (const w of node.home.walks) {
                    push(`w|${w.to.key}`, node.cost + walkCost(w.meters), node, { home: w.to, walked: true });
                }
            }
        }
        return null;
    }

    function describe(end, from, to, direct) {
        if (!end.prev) return { cost: end.cost, changes: -1, legs: [{ type: "walk", from: null, to: null, meters: direct }] };
        const nodes = [];
        for (let n = end; n; n = n.prev) nodes.unshift(n);
        const legs = [];
        const first = nodes[0].home;
        const enter = from.find((d) => d.home === first).meters;
        if (enter) legs.push({ type: "walk", from: null, to: first, meters: enter });
        for (let k = 1; k < nodes.length; k++) {
            const node = nodes[k];
            const prev = nodes[k - 1];
            if (node.run && !node.step) legs.push({ type: "ride", run: node.run, stops: [node.run.stops[node.i]], at: [node.i] });
            else if (node.run) {
                const leg = legs.at(-1);
                leg.step = node.step;
                leg.stops.push(node.run.stops[node.i]);
                leg.at.push(node.i);
            } else if (node.walked) legs.push({ type: "walk", from: prev.home, to: node.home, meters: meters(prev.home.station, node.home.station) });
        }
        const last = end.prev.home;
        const exit = to.find((d) => d.home === last).meters;
        if (exit) legs.push({ type: "walk", from: last, to: null, meters: exit });
        return { cost: end.cost, legs: legs.map((l) => (l.type === "ride" ? ride(l) : l)), changes: legs.filter((l) => l.type === "ride").length - 1 };
    }

    function ride({ run, stops, at, step }) {
        const terminal = step > 0 ? run.stops.at(-1) : run.stops[0];
        let toward = terminal;
        const n = run.stops.length;
        if (run.ring || (step > 0 && at[0] >= run.loopFrom)) {
            // Dando la vuelta no hay terminal que oriente: se nombra la próxima estación grande.
            for (let k = 2; k < (run.ring ? n : n - at[0]); k++) {
                const s = run.stops[(((at[0] + step * k) % n) + n) % n];
                if (s.station.major) {
                    toward = s;
                    break;
                }
            }
        }
        const crosses = run.gap >= 0 && at.includes(run.gap) && at.includes(run.gap + 1);
        return {
            type: "ride",
            run,
            name: run.name,
            color: run.color,
            stops,
            from: stops[0],
            to: stops.at(-1),
            next: stops[1],
            toward,
            count: crosses ? null : stops.length - 1,
            limited: LIMITED.has(run.id),
        };
    }

    /* Hasta dos rutas, la mejor primero. Lista vacía si origen y destino son el mismo lugar. */
    function routes(a, b) {
        const from = doors(a);
        const to = doors(b);
        if (a.station && b.station && from[0].home === to[0].home) return [];
        const direct = a.station || b.station ? Infinity : meters(a, b);
        const end = search(from, to, new Set(), direct);
        if (!end) return [];
        const first = describe(end, from, to, direct);
        const rides = first.legs.filter((l) => l.type === "ride");
        let second = null;
        for (const { run } of rides) {
            const other = search(from, to, new Set([run]), Infinity);
            if (other && (!second || other.cost < second.cost)) second = describe(other, from, to);
        }
        // La alternativa tiene que valer la pena.
        const worth = second && second.changes >= 0 && second.changes <= first.changes + 1 && second.cost <= first.cost * 1.35 + 5;
        return worth ? [first, second] : [first];
    }

    return { routes, runs };
}
