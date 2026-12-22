/* Lógica pura de la red de trenes (sin DOM): búsqueda, cercanía y líneas. */
const KM_PER_DEG = 111.195;
const rad = (deg) => (deg * Math.PI) / 180;

/* "Shin-Ōsaka" → "shinosaka". Solo saca acentos latinos: el japonés queda intacto. */
export function normalize(text) {
    return text
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .normalize("NFC")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]/gu, "");
}

/* Vocales largas: "oosaka", "ousaka" y "osaka" son lo mismo. */
const shorten = (key) => key.replace(/o[ou]+/g, "o").replace(/uu+/g, "u");

export function linesOf(net, stationId) {
    return net.lines.filter((l) => l.stops.includes(stationId));
}

const queryKey = (query) => shorten(normalize(query)).replace(/(.)駅$/u, "$1");

/* 0: igual, 1: empieza así, 2: lo contiene, 3: no coincide. */
function rankOf(texts, q) {
    let rank = 3;
    for (const text of texts) {
        const k = shorten(normalize(text));
        if (k === q) rank = Math.min(rank, 0);
        else if (k.startsWith(q)) rank = Math.min(rank, 1);
        else if (k.includes(q)) rank = Math.min(rank, 2);
    }
    return rank;
}

export function searchPlaces(places, query, limit = 6) {
    const q = queryKey(query);
    if (!q) return [];
    return places
        .map((place) => ({ place, rank: rankOf([place.name, place.ja, ...place.alias], q) }))
        .filter((r) => r.rank < 3)
        .sort((a, b) => a.rank - b.rank || a.place.name.localeCompare(b.place.name))
        .slice(0, limit)
        .map((r) => r.place);
}

export function searchStations(nets, query, limit = 8) {
    const q = queryKey(query);
    if (!q) return [];
    const found = [];
    for (const net of nets) {
        for (const station of net.stations) {
            const rank = rankOf([station.name, station.ja, ...station.codes], q);
            if (rank < 3) found.push({ net, station, rank, lines: linesOf(net, station.id).length });
        }
    }
    return found
        .sort((a, b) => a.rank - b.rank || b.lines - a.lines || a.station.name.localeCompare(b.station.name))
        .slice(0, limit)
        .map(({ net, station }) => ({ net, station }));
}

export function metersBetween(lon1, lat1, lon2, lat2) {
    const h =
        Math.sin(rad(lat2 - lat1) / 2) ** 2 +
        Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

export function nearestStation(nets, lon, lat, maxKm = 15) {
    let best = null;
    for (const net of nets) {
        for (const station of net.stations) {
            const meters = metersBetween(lon, lat, station.lon, station.lat);
            if (!best || meters < best.meters) best = { net, station, meters };
        }
    }
    return best && best.meters <= maxKm * 1000 ? best : null;
}

/* Otras estaciones a pasos (ej: Umeda y Osaka), de la más cercana a la más lejana. */
export function nearbyStations(net, stationId, maxMeters = 400) {
    const from = net.stations.find((s) => s.id === stationId);
    return net.stations
        .filter((s) => s !== from)
        .map((station) => ({ station, meters: metersBetween(from.lon, from.lat, station.lon, station.lat) }))
        .filter((r) => r.meters <= maxMeters)
        .sort((a, b) => a.meters - b.meters);
}

/* Grados → km desde el centro de la red (x: este, y: norte). */
export function project(net, lon, lat) {
    const [lon0, lat0] = net.center;
    return [(lon - lon0) * KM_PER_DEG * Math.cos(rad(lat0)), (lat - lat0) * KM_PER_DEG];
}

/* Parte de un trazado entre dos puntos (en km). Si no hay un tramo creíble, una recta. */
export function slicePath(paths, a, b) {
    const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    const length = (path) => path.slice(1).reduce((t, p, i) => t + dist(path[i], p), 0);
    const locate = (path, [x, y]) => {
        let best = { d: Infinity };
        for (let i = 1; i < path.length; i++) {
            const [ax, ay] = path[i - 1];
            const dx = path[i][0] - ax;
            const dy = path[i][1] - ay;
            const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
            const at = [ax + dx * t, ay + dy * t];
            const d = dist(at, [x, y]);
            if (d < best.d) best = { d, i: i - 1 + t, at };
        }
        return best;
    };
    let result = [a, b];
    let shortest = dist(a, b) * 2.5 + 0.5;
    for (const path of paths) {
        let from = locate(path, a);
        let to = locate(path, b);
        if (from.d > 0.7 || to.d > 0.7) continue;
        const flip = from.i > to.i;
        if (flip) [from, to] = [to, from];
        const inner = path.filter((_, i) => i > from.i && i < to.i);
        const options = [[from.at, ...inner, to.at]];
        if (dist(path[0], path.at(-1)) < 0.3) {
            // Circular: también se puede ir por el otro lado.
            const around = [from.at, ...path.filter((_, i) => i < from.i).toReversed(), ...path.filter((_, i) => i > to.i).toReversed(), to.at];
            options.push(around);
        }
        for (const o of options) {
            const l = length(o) + (from.d + to.d) * 2;
            if (l < shortest) {
                shortest = l;
                result = flip ? o.toReversed() : o;
            }
        }
    }
    return result;
}
