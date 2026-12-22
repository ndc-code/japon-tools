/* UI de trenes: ciudades, búsqueda, panel, listas y GPS. El dibujo está en map.js. */
import { linesOf, nearbyStations, nearestStation, normalize, searchPlaces, searchStations } from "./network.js";
import places from "./places.js";
import { createRouter } from "./route.js";

const root = document.querySelector("[data-trenes]");
const STORAGE_KEY = "japon-tools:trenes-ciudad";
const HOTELS_KEY = "japon-tools:trenes-hoteles";
const FAR = 1300; // desde acá conviene bus o taxi, en metros
/* Líneas con trenes rápidos que saltean paradas. */
const WITH_RAPIDS = new Set(["jrkyoto", "nara", "keihan", "hankyu", "kintetsu", "nankai", "hanshin", "hsnamba", "hkkobe", "hktakarazuka", "keikyu", "airport", "jrkobe"]);

if (root) start();

async function start() {
    const $ = (sel) => root.querySelector(sel);
    const search = $("[data-tn-search]");
    const list = $("[data-tn-list]");
    const panel = $("[data-tn-panel]");
    const viewBtns = root.querySelectorAll("[data-tn-view]");
    const hereBtn = $("[data-tn-here]");
    const linesBtn = $("[data-tn-lines]");
    const railBtn = $("[data-tn-shinkansen]");
    const tripBtn = $("[data-tn-trip]");
    const PLACEHOLDER = search.placeholder;

    panel.textContent = "Cargando mapa…";
    let nets;
    let createMap;
    try {
        // Solo esta página carga los datos y Three.js.
        const data = ["tokio", "kioto", "osaka", "shinkansen"].map((id) => import(`./data/${id}.js`));
        nets = (await Promise.all(data)).map((m) => m.default);
        ({ createMap } = await import("./map.js").catch(() => ({ createMap: () => null })));
    } catch {
        panel.textContent = "No se pudo cargar el mapa. Abrilo una vez con internet.";
        return;
    }
    const cities = nets.filter((n) => n.id !== "shinkansen");

    let net = null;
    let stationId = null;
    let lineId = null;
    let here = null;
    let listing = null; // null | "search" | "lines" | "stops" | "pick"
    let place = null; // lugar elegido en el buscador
    let picking = null; // qué se está eligiendo para "Cómo llego": null | "to" | "from"
    let goal = null; // destino, mientras se elige el origen
    let trip = null; // { from, to, options, index }
    let router = null;
    const map = createMap($("[data-tn-map]"), {
        onStation: (id) => chooseStation(id),
        pin: $(".trenes__pin").cloneNode(true),
    });

    /* ---------- Piezas ---------- */
    function button(text, onClick, color) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "link";
        if (color) {
            const swatch = document.createElement("span");
            swatch.className = "trenes__swatch";
            swatch.style.background = color;
            b.append(swatch);
        }
        b.append(text);
        b.addEventListener("click", onClick);
        return b;
    }

    function element(tag, className, ...children) {
        const el = document.createElement(tag);
        el.className = className;
        el.append(...children);
        return el;
    }

    function japanese(text) {
        const el = element("span", "jp muted", text);
        el.lang = "ja";
        return el;
    }

    const cityBtns = cities.map((c) => {
        const b = button(c.name, () => openCity(c));
        b.dataset.city = c.id;
        return b;
    });
    $("[data-tn-cities]").replaceChildren(...cityBtns);

    /* ---------- Estado ---------- */
    function setNet(next) {
        if (next === net) return;
        net = next;
        stationId = lineId = place = null;
        map?.setNetwork(net);
        if (here) map?.setHere(...(here.net === net ? here.at : [null]));
        cityBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.city === net.id)));
        railBtn.setAttribute("aria-pressed", String(net.id === "shinkansen"));
        try {
            if (cities.includes(net)) localStorage.setItem(STORAGE_KEY, net.id);
        } catch {
            /* sin almacenamiento: se abre en Tokio */
        }
    }

    function openCity(next) {
        const same = next === net;
        setNet(next);
        search.value = "";
        stationId = lineId = place = trip = null;
        if (same) map?.fit();
        close();
        refresh();
    }

    function chooseStation(id, focus = false) {
        // Con una ruta en pantalla, un toque en el mapa no la cierra.
        if (trip && !focus) return;
        trip = place = null;
        stationId = id;
        // Si la estación está en la línea resaltada, se sigue viendo esa línea.
        if (!id || !linesOf(net, id).some((l) => l.id === lineId)) lineId = null;
        if (focus && id) map?.focus(id);
        refresh();
    }

    function chooseLine(id) {
        trip = place = null;
        lineId = id;
        close();
        refresh();
    }

    function refresh() {
        map?.select({ stationId, lineId, trip: trip?.options[trip.index].legs });
        renderPanel();
    }

    /* ---------- Panel ---------- */
    function renderPanel(message) {
        panel.classList.toggle("is-trip", Boolean(trip));
        if (trip) {
            panel.replaceChildren(...(message ? [element("p", "muted text-s", message)] : []), ...tripParts());
            panel.scrollTop = 0;
            return;
        }
        const station = net.stations.find((s) => s.id === stationId);
        const line = net.lines.find((l) => l.id === lineId);
        const parts = [];
        if (message) parts.push(element("p", "muted text-s", message));
        if (place) {
            const near = nearestTo(place);
            parts.push(
                element("p", "", `${place.name} `, japanese(place.ja)),
                element("div", "link-row", button("Cómo llego", () => goTo(place)), button(`Estación ${near.station.name}`, () => chooseStation(near.station.id, true))),
                element("p", "muted text-s", `Es la más cercana, a ${distance(near.meters)} en línea recta`),
            );
            panel.replaceChildren(...parts);
            panel.scrollTop = 0;
            return;
        }
        if (station) {
            const codes = element("span", "text-s", ` ${station.codes.join(" ")}`);
            parts.push(element("p", "", `${station.name} `, japanese(station.ja), codes));
        }
        if (line) {
            const row = element("div", "link-row", button("Estaciones", () => openList("stops")), button("Ver todas las líneas", () => chooseLine(null)));
            const swatch = element("span", "trenes__swatch");
            swatch.style.cssText = `display:inline-block;background:${line.color}`;
            parts.push(element("p", "", swatch, ` ${line.name} · ${line.stops.length} estaciones`), row);
        } else if (station) {
            const point = { net, station };
            const row = [button("Cómo llego", () => goTo(point))];
            if (cities.includes(net)) row.push(button(isHotel(point) ? "Ya no es mi hotel" : "Es la de mi hotel", () => toggleHotel(point)));
            parts.push(element("div", "link-row", ...row));
            parts.push(element("div", "link-row", ...linesOf(net, station.id).map((l) => button(l.name, () => chooseLine(l.id), l.color))));
            const near = nearbyStations(net, station.id);
            if (near.length) {
                const buttons = near.map((n) => button(`${n.station.name} ${Math.round(n.meters / 10) * 10} m`, () => chooseStation(n.station.id, true)));
                parts.push(element("p", "muted text-s", "Cerca, en línea recta:"), element("div", "link-row", ...buttons));
            }
        } else if (!message) {
            parts.push(element("p", "muted", map ? "Tocá una estación o buscá un lugar" : "Este celular no puede mostrar el mapa. Buscá una estación o elegí una línea."));
        }
        panel.replaceChildren(...parts);
        panel.scrollTop = 0;
    }

    /* ---------- Cómo llego ---------- */
    const distance = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`);
    const label = (p) => p.label ?? p.name ?? p.station.name;

    function nearestTo(p) {
        const city = cities.find((c) => c.id === p.city);
        const stations = p.stations ? city.stations.filter((s) => p.stations.includes(s.name)) : city.stations;
        return nearestStation([{ ...city, stations }], p.lon, p.lat);
    }

    function choosePlace(p) {
        setNet(cities.find((c) => c.id === p.city));
        chooseStation(nearestTo(p).station.id, true);
        place = p;
        renderPanel();
    }

    /* Un hotel por ciudad, guardado por nombre japonés: los ids cambian si se regeneran los datos. */
    let hotels = {};
    try {
        hotels = JSON.parse(localStorage.getItem(HOTELS_KEY)) ?? {};
    } catch {
        /* sin almacenamiento */
    }
    const isHotel = (p) => hotels[p.net.id] === p.station.ja;
    const hotelPoints = () =>
        cities.flatMap((c) => {
            const station = c.stations.find((s) => s.ja === hotels[c.id]);
            return station ? [{ net: c, station, label: `Hotel (${station.name})` }] : [];
        });

    function toggleHotel(p) {
        if (isHotel(p)) delete hotels[p.net.id];
        else hotels[p.net.id] = p.station.ja;
        try {
            localStorage.setItem(HOTELS_KEY, JSON.stringify(hotels));
        } catch {
            /* sin almacenamiento: dura hasta cerrar */
        }
        renderPanel();
    }

    function goTo(point) {
        goal = point;
        openPick("from");
    }

    function openPick(kind) {
        search.value = "";
        close();
        picking = kind;
        search.placeholder = kind === "to" ? "¿A dónde vas?" : "¿Desde dónde?";
        openList("pick");
    }

    function pick(point) {
        const kind = picking;
        search.value = "";
        search.blur();
        close();
        if (kind === "to") goTo(point);
        else plan(point, goal);
    }

    async function pickHere() {
        close();
        renderPanel("Buscando tu ubicación…");
        const { near, error } = await whereAmI();
        if (near) plan({ lon: here.at[0], lat: here.at[1], label: "Tu ubicación" }, goal);
        else {
            openPick("from");
            renderPanel(error);
        }
    }

    function plan(from, to) {
        router ??= createRouter(nets);
        const options = router.routes(from, to);
        if (!options.length) {
            trip = null;
            refresh();
            renderPanel("El origen y el destino son la misma estación");
            return;
        }
        trip = { from, to, options, index: 0 };
        showOption(0);
    }

    function showOption(index) {
        const { legs } = trip.options[index];
        trip.index = index;
        showLegs(legs);
    }

    /* Muestra el mapa donde empieza el tramo y lo encuadra. */
    function showLegs(legs) {
        const start = legs.find((l) => l.type === "ride")?.from.net;
        if (start) setNet(start);
        stationId = lineId = place = null;
        refresh();
        map?.frame(legs);
    }

    function codeOf(leg) {
        const refs = leg.run.lines.map((l) => l.line.ref).filter(Boolean);
        return leg.to.station.codes.find((c) => refs.some((r) => c.startsWith(r) && /^\d/.test(c.slice(r.length)))) ?? "";
    }

    /* "Ginza" también es una estación: se aclara que es la línea. */
    const lineName = (leg) => (leg.limited || /Line|Rapid|Access|Monorail/.test(leg.name) ? leg.name : `Línea ${leg.name}`);

    function rideNote(leg) {
        const end = leg.to.station.name;
        if (leg.run.id === "tokaido") {
            const nozomi = leg.from.station.major && leg.to.station.major;
            return `Lleva suplemento. ${nozomi ? "Sirven el Nozomi y el Hikari" : `El Nozomi no sirve: fijate que pare en ${leg.to.station.major ? leg.from.station.name : end}`}.`;
        }
        if (leg.limited) return "Lleva suplemento y asiento reservado.";
        if (WITH_RAPIDS.has(leg.run.id) && (leg.count === null || leg.count > 5)) return `Hay trenes rápidos que saltean paradas: fijate que pare en ${end}.`;
        return "";
    }

    function tripParts() {
        const { legs } = trip.options[trip.index];
        const steps = legs.map((leg) => {
            if (leg.type === "walk") {
                const where = leg.to ? `la estación ${leg.to.station.name}` : label(trip.to);
                const step = element("li", "", `Caminá ${distance(leg.meters)} hasta ${where}`);
                if (leg.meters >= FAR) step.append(element("p", "muted text-s", "Es en línea recta: conviene bus o taxi."));
                return step;
            }
            const count = leg.count && leg.run.id !== "tokaido" ? ` · ${leg.count} ${leg.count === 1 ? "parada" : "paradas"}` : "";
            const next = leg.next === leg.to ? "" : ` · próxima: ${leg.next.station.name}`;
            const step = element(
                "li",
                "",
                button(lineName(leg), () => showLegs([leg]), leg.color),
                element("p", "text-s", `Desde ${leg.from.station.name}, hacia ${leg.toward.station.name}${next}`),
                element("p", "", `Bajás en ${leg.to.station.name} `, japanese(leg.to.station.ja), element("span", "text-s", ` ${codeOf(leg)}${count}`)),
            );
            const note = rideNote(leg);
            if (note) step.append(element("p", "muted text-s", note));
            return step;
        });
        const row = [button("Desde otro lugar", () => goTo(trip.to)), button("Cerrar", () => openCity(net))];
        if (trip.options.length > 1) row.unshift(button("Otra opción", () => showOption(1 - trip.index)));
        const parts = [element("p", "", `${label(trip.from)} → ${label(trip.to)}`), element("div", "link-row", ...row), element("ol", "trenes__steps", ...steps)];
        const inKioto = [trip.from, trip.to].some((p) => (p.net?.id ?? p.city) === "kioto");
        if (inKioto && [trip.from, trip.to].some((p) => p.station?.ja === "関西空港")) {
            parts.push(element("p", "muted text-s", "También está el Haruka, directo entre Kyoto y el aeropuerto. Lleva suplemento."));
        }
        return parts;
    }

    /* ---------- Listas ---------- */
    function openList(kind) {
        listing = kind;
        let items = [];
        if (kind === "search") {
            const found = searchPlaces(places, search.value).map((p) =>
                [button(p.name, () => {
                    if (picking) {
                        pick(p);
                        return;
                    }
                    search.value = "";
                    search.blur();
                    close();
                    choosePlace(p);
                }), japanese(p.ja), element("span", "muted text-s", "lugar")],
            );
            const stationsFound = searchStations(nets, search.value, 20);
            items = stationsFound.map((r) =>
                [button(r.station.name, () => {
                    if (picking) {
                        pick(r);
                        return;
                    }
                    setNet(r.net);
                    search.value = "";
                    search.blur();
                    close();
                    chooseStation(r.station.id, true);
                }), japanese(r.station.ja), element("span", "muted text-s", r.net.name)],
            );
            // "Shinjuku" es primero la estación; "Shinjuku Gyoen" viene después.
            const exact = stationsFound.filter((r) => normalize(r.station.name) === normalize(search.value)).length;
            items = [...items.slice(0, exact), ...found, ...items.slice(exact)];
        } else if (kind === "pick") {
            const point = (p) => [button(label(p), () => pick(p)), ...(p.ja ? [japanese(p.ja)] : [])];
            const current = net.stations.find((s) => s.id === stationId);
            if (picking === "to") {
                items = [...hotelPoints().map(point), ...places.filter((p) => net.id === "shinkansen" || p.city === net.id).map(point)];
            } else {
                items = [[button("Mi ubicación", pickHere)], ...hotelPoints().filter((h) => h.station !== goal.station).map(point)];
                if (current && current !== goal.station && !place) items.push(point({ net, station: current }));
            }
        } else if (kind === "lines") {
            items = net.lines.map((l) => [button(l.name, () => {
                stationId = null;
                chooseLine(l.id);
                if (!map) openList("stops");
            }, l.color)]);
        } else {
            const line = net.lines.find((l) => l.id === lineId);
            items = line.stops.map((id) => {
                const s = net.stations.find((x) => x.id === id);
                return [button(s.name, () => {
                    close();
                    chooseStation(id, true);
                }), japanese(s.ja)];
            });
        }
        list.replaceChildren(
            ...items.map(([b, ...extra]) => {
                b.append(...extra);
                return element("li", "", b);
            }),
        );
        if (kind === "pick") {
            const text = picking === "to" ? "Elegí o escribí una estación o lugar" : `Hasta ${label(goal)}. Elegí o escribí desde dónde`;
            list.prepend(element("li", "muted text-s", text));
        }
        if (!items.length) list.append(element("li", "muted", "No encontré esa estación ni ese lugar"));
        list.hidden = false;
        list.scrollTop = 0;
        linesBtn.setAttribute("aria-pressed", String(kind === "lines"));
        tripBtn.setAttribute("aria-pressed", String(Boolean(picking)));
    }

    function close() {
        listing = picking = null;
        search.placeholder = PLACEHOLDER;
        tripBtn.setAttribute("aria-pressed", "false");
        list.hidden = true;
        linesBtn.setAttribute("aria-pressed", "false");
    }

    search.addEventListener("input", () => (search.value.trim() ? openList("search") : picking ? openList("pick") : close()));
    search.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && listing === "search") list.querySelector("button")?.click();
    });
    document.addEventListener("keydown", (e) => {
        if (e.key !== "Escape" || !listing) return;
        search.value = "";
        close();
    });
    linesBtn.addEventListener("click", () => {
        search.value = "";
        const open = listing === "lines";
        close();
        if (!open) openList("lines");
    });
    tripBtn.addEventListener("click", () => {
        if (picking) {
            search.value = "";
            close();
        } else openPick("to");
    });
    railBtn.addEventListener("click", () => openCity(nets.find((n) => n.id === "shinkansen")));

    /* ---------- Vista ---------- */
    if (!map) $("[data-tn-views]").hidden = true;
    viewBtns.forEach((btn) =>
        btn.addEventListener("click", () => {
            viewBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
            search.value = "";
            close();
            map.setView(btn.dataset.tnView);
        }),
    );

    /* ---------- Dónde estoy: la ubicación no se guarda ni se envía ---------- */
    function locate() {
        return new Promise((resolve, reject) => {
            if (!navigator.geolocation) reject(new Error("NO_GPS"));
            else navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
        });
    }

    async function whereAmI() {
        try {
            const { coords } = await locate();
            const near = nearestStation(cities, coords.longitude, coords.latitude);
            if (!near) return { error: "Estás lejos de Tokio, Kioto y Osaka" };
            here = { net: near.net, at: [coords.longitude, coords.latitude] };
            if (near.net === net) map?.setHere(...here.at);
            return { near };
        } catch (e) {
            return { error: e.code === 1 ? "Sin permiso de ubicación. Buscá la estación por nombre" : "No pude ubicarte. Buscá la estación por nombre" };
        }
    }

    hereBtn.addEventListener("click", async () => {
        hereBtn.disabled = true;
        search.value = "";
        close();
        renderPanel("Buscando tu ubicación…");
        const { near, error } = await whereAmI();
        hereBtn.disabled = false;
        if (error || trip) {
            // Con una ruta en pantalla solo se agrega el pin.
            renderPanel(error ?? `Estás a ${distance(near.meters)} de ${near.station.name}`);
            return;
        }
        setNet(near.net);
        chooseStation(near.station.id, true);
        renderPanel(`La más cercana, a ${distance(near.meters)} en línea recta:`);
    });

    /* ---------- Inicio ---------- */
    let saved = null;
    try {
        saved = localStorage.getItem(STORAGE_KEY);
    } catch {
        /* sin almacenamiento */
    }
    openCity(cities.find((c) => c.id === saved) ?? cities[0]);
    if (!map) openList("lines");
}
