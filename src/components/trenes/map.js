/* Mapa de trenes en Three.js. Una sola escena: en 2D está aplastada y se mira desde arriba;
   en 3D cada línea sube o baja a su nivel (subte abajo, superficie arriba) y se puede girar.
   Unidades: km. x = este, y = norte, z = arriba. */
import * as THREE from "../../vendor/three/three.module.js";
import { project, slicePath } from "./network.js";

// Los shaders de acá escriben el color tal cual: sin conversiones de Three.js.
THREE.ColorManagement.enabled = false;

const FOV = 35;
const TAN = Math.tan((FOV * Math.PI) / 360);
const VIEWS = {
    "2d": { tilt: 0, lift: 0, turn: 0 },
    "3d": { tilt: 1.02, lift: 1, turn: -0.35 },
};
const LEVEL = 0.014; // separación entre niveles, relativa a la distancia de la cámara
const FADED = new THREE.Color("#e4e4e4");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* Líneas de ancho fijo en píxeles, con puntas redondeadas (WebGL solo dibuja de 1 px). */
const LINE_VERTEX = `
    attribute vec3 a; attribute vec3 b;
    uniform vec2 res; uniform float width;
    varying vec2 vPos; varying float vLen;
    void main() {
        vec4 va = modelViewMatrix * vec4(a, 1.0);
        vec4 vb = modelViewMatrix * vec4(b, 1.0);
        float near = -0.01;
        if (va.z > near && vb.z > near) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        if (va.z > near) va = mix(vb, va, (near - vb.z) / (va.z - vb.z));
        if (vb.z > near) vb = mix(va, vb, (near - va.z) / (vb.z - va.z));
        vec4 ca = projectionMatrix * va; vec4 cb = projectionMatrix * vb;
        vec2 sa = ca.xy / ca.w * res * 0.5; vec2 sb = cb.xy / cb.w * res * 0.5;
        vec2 d = sb - sa; float len = length(d);
        vec2 dir = len > 0.0001 ? d / len : vec2(1.0, 0.0);
        vec2 nor = vec2(-dir.y, dir.x);
        float r = width * 0.5 + 1.0;
        float along = position.x < 0.5 ? -r : len + r;
        vPos = vec2(along, position.y * r); vLen = len;
        vec4 c = position.x < 0.5 ? ca : cb;
        gl_Position = vec4((sa + dir * along + nor * vPos.y) / (res * 0.5) * c.w, c.z, c.w);
    }`;
const LINE_FRAGMENT = `
    uniform vec3 color; uniform float width;
    varying vec2 vPos; varying float vLen;
    void main() {
        float d = length(vec2(vPos.x - clamp(vPos.x, 0.0, vLen), vPos.y));
        float alpha = 1.0 - smoothstep(width * 0.5 - 0.5, width * 0.5 + 0.5, d);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(color, alpha);
    }`;
const DOT_VERTEX = `
    uniform float size;
    void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = size; }`;
const DOT_FRAGMENT = `
    uniform vec3 color; uniform float size;
    void main() {
        float d = length(gl_PointCoord - 0.5) * size;
        float r = size * 0.5 - 1.0;
        float alpha = 1.0 - smoothstep(r - 0.5, r + 0.5, d);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(mix(vec3(1.0), color, smoothstep(r * 0.55 - 0.5, r * 0.55 + 0.5, d)), alpha);
    }`;

const QUAD = [0, -1, 0, 1, -1, 0, 1, 1, 0, 0, -1, 0, 1, 1, 0, 0, 1, 0];
const FLAT = { transparent: true, depthTest: false, depthWrite: false };

function closestOnPaths(paths, x, y) {
    let best = [x, y];
    let min = Infinity;
    for (const path of paths) {
        for (let i = 1; i < path.length; i++) {
            const [ax, ay] = path[i - 1];
            const dx = path[i][0] - ax;
            const dy = path[i][1] - ay;
            const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
            const d = (ax + dx * t - x) ** 2 + (ay + dy * t - y) ** 2;
            if (d < min) {
                min = d;
                best = [ax + dx * t, ay + dy * t];
            }
        }
    }
    return min < 0.7 ** 2 ? best : [x, y];
}

export function createMap(container, { onStation, pin }) {
    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
        return null;
    }
    const canvas = renderer.domElement;
    const labels = document.createElement("div");
    labels.className = "trenes__labels";
    container.append(canvas, labels);

    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const ruler = document.createElement("canvas").getContext("2d");
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 5000);
    camera.up.set(0, 0, 1);
    const res = { value: new THREE.Vector2(1, 1) };

    let net = null;
    let world = null;
    let lines = [];
    let stations = [];
    let grid = null;
    let stems = null;
    let here = null;
    let selection = {};
    let trip = []; // dibujo de la ruta elegida
    let view = "2d";
    let width = 1;
    let height = 1;
    let ratio = 1;
    let frame = 0;
    let anim = null;
    // lift: 0 = plano (2D), 1 = niveles separados (3D)
    const cam = { x: 0, y: 0, dist: 30, turn: 0, tilt: 0, lift: 0 };

    /* ---------- Escena ---------- */
    function segments(pairs, color, px) {
        const g = new THREE.InstancedBufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(QUAD, 3));
        g.setAttribute("a", new THREE.InstancedBufferAttribute(new Float32Array(pairs.flatMap((p) => p[0])), 3));
        g.setAttribute("b", new THREE.InstancedBufferAttribute(new Float32Array(pairs.flatMap((p) => p[1])), 3));
        g.instanceCount = pairs.length;
        const uniforms = { res, width: { value: px }, color: { value: new THREE.Color(color) } };
        const mesh = new THREE.Mesh(
            g,
            new THREE.ShaderMaterial({ vertexShader: LINE_VERTEX, fragmentShader: LINE_FRAGMENT, uniforms, side: THREE.DoubleSide, ...FLAT }),
        );
        mesh.frustumCulled = false;
        world.add(mesh);
        return mesh;
    }

    function dots(points, color) {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(points.flat(), 3));
        const uniforms = { size: { value: 8 }, color: { value: new THREE.Color(color) } };
        const mesh = new THREE.Points(
            g,
            new THREE.ShaderMaterial({ vertexShader: DOT_VERTEX, fragmentShader: DOT_FRAGMENT, uniforms, ...FLAT }),
        );
        mesh.frustumCulled = false;
        world.add(mesh);
        return mesh;
    }

    function clear() {
        world?.traverse((o) => {
            o.geometry?.dispose();
            o.material?.dispose();
        });
        if (world) scene.remove(world);
    }

    function setNetwork(next) {
        clear();
        net = next;
        selection = {};
        trip = [];
        world = new THREE.Group();
        scene.add(world);

        const byId = new Map(
            net.stations.map((s) => {
                const [x, y] = project(net, s.lon, s.lat);
                return [s.id, { ...s, x, y, count: 0, points: [], textWidth: 0 }];
            }),
        );

        // Cuadrícula de referencia en el nivel de la calle (solo se ve en 3D).
        const step = net.span > 100 ? 50 : 2;
        const half = step * 10;
        const cells = [];
        for (let i = -10; i <= 10; i++) {
            cells.push([[i * step, -half, 0], [i * step, half, 0]], [[-half, i * step, 0], [half, i * step, 0]]);
        }
        grid = segments(cells, "#ececec", 1);
        grid.renderOrder = -9000;

        // Las primeras de la lista van más arriba dentro de su grupo (superficie o subte).
        const levelOf = (l) => {
            const group = net.lines.filter((x) => x.under === l.under);
            const place = 1 - group.indexOf(l) / group.length;
            return l.under ? -8 + Math.ceil(place * 5) : 2 + Math.ceil(place * 4);
        };
        lines = net.lines.map((l, i) => {
            const z = levelOf(l);
            const paths = l.paths.map((p) => p.map(([lon, lat]) => project(net, lon, lat)));
            const pairs = paths.flatMap((p) => p.slice(1).map((q, i) => [[...p[i], z], [...q, z]]));
            const points = l.stops.map((id) => {
                const s = byId.get(id);
                const p = [...closestOnPaths(paths, s.x, s.y), z];
                s.count++;
                s.points.push(Object.assign(p, { line: l.id }));
                return p;
            });
            return { ...l, z, km: paths, order: z * 100 - i, mesh: segments(pairs, l.color, 4), dots: dots(points, l.color) };
        });

        // Combinaciones: une los puntos de una misma estación en cada línea.
        stations = [...byId.values()];
        const joins = [];
        for (const s of stations) {
            s.points.sort((a, b) => a[2] - b[2]);
            for (let i = 1; i < s.points.length; i++) joins.push([s.points[i - 1], s.points[i]]);
            const n = s.points.length || 1;
            s.x = s.points.reduce((t, p) => t + p[0], 0) / n;
            s.y = s.points.reduce((t, p) => t + p[1], 0) / n;
        }
        stems = segments(joins, "#000000", 2);

        anim = null;
        Object.assign(cam, { x: 0, y: 0, dist: fitDistance(net.span), ...VIEWS[view] });
        paint();
    }

    function fitDistance(km) {
        return km / (2 * TAN * Math.min(1, width / height));
    }

    /* Ruta: solo los tramos que pasan por el mapa que se está viendo. */
    const inNet = (legs) => legs.flatMap((l) => (l.type === "ride" ? l.stops : [l.from, l.to])).filter((s) => s?.net === net);
    const pointOn = (id, lineId) => {
        const { points } = stations.find((s) => s.id === id);
        return points.find((p) => p.line === lineId) ?? points.at(-1);
    };

    function drawTrip(legs) {
        for (const m of trip) {
            world.remove(m);
            m.geometry.dispose();
            m.material.dispose();
        }
        trip = [];
        for (const leg of legs ?? []) {
            if (leg.type === "walk") {
                if (leg.from?.net !== net || leg.to?.net !== net) continue;
                const mesh = segments([[pointOn(leg.from.station.id), pointOn(leg.to.station.id)]], "#000000", 3 * ratio);
                mesh.renderOrder = 8000;
                trip.push(mesh);
                continue;
            }
            const pairs = [];
            const points = [];
            for (let i = 1; i < leg.stops.length; i++) {
                const [a, b] = [leg.stops[i - 1], leg.stops[i]];
                if (a.net !== net || b.net !== net) continue;
                const ids = leg.run.lines.filter((l) => l.net === net).map((l) => l.line.id);
                const line = lines.find((l) => ids.includes(l.id) && l.stops.includes(a.station.id) && l.stops.includes(b.station.id));
                const [pa, pb] = [pointOn(a.station.id, line?.id), pointOn(b.station.id, line?.id)];
                if (line) {
                    const path = slicePath(line.km, pa, pb);
                    path.slice(1).forEach((q, k) => pairs.push([[path[k][0], path[k][1], line.z], [q[0], q[1], line.z]]));
                } else {
                    pairs.push([pa, pb]);
                }
                points.push([...pa], [...pb]);
            }
            if (!pairs.length) continue;
            const mesh = segments(pairs, leg.color, 6 * ratio);
            const marks = dots(points, leg.color);
            mesh.renderOrder = 9000;
            marks.renderOrder = 9001;
            marks.material.uniforms.size.value = 11 * ratio;
            trip.push(mesh, marks);
        }
    }

    /* Colores y orden según lo elegido. */
    function paint() {
        drawTrip(selection.trip);
        const active = selection.lineId;
        const station = selection.stationId;
        for (const l of lines) {
            const on = selection.trip ? false : active ? l.id === active : !station || l.stops.includes(station);
            const front = on && (active || station) ? 5000 : 0;
            l.on = on;
            for (const m of [l.mesh, l.dots]) m.material.uniforms.color.value.set(on ? l.color : FADED);
            l.mesh.renderOrder = front + l.order * 2;
            l.dots.renderOrder = front + l.order * 2 + 1;
        }
        if (stems) {
            stems.renderOrder = -5000;
            stems.material.uniforms.color.value.set(active || station || selection.trip ? "#dddddd" : "#8a8a8a");
            stems.material.uniforms.width.value = 2 * ratio;
        }
        draw();
    }

    /* ---------- Dibujo (solo cuando algo cambia) ---------- */
    function draw() {
        if (!frame) frame = requestAnimationFrame(render);
    }

    function render(now) {
        frame = 0;
        if (!net) return;
        if (anim) {
            const t = clamp((now - anim.start) / anim.ms, 0, 1);
            const e = 1 - (1 - t) ** 3;
            for (const k of Object.keys(anim.to)) cam[k] = anim.from[k] + (anim.to[k] - anim.from[k]) * e;
            if (t === 1) anim = null;
            else draw();
        }
        world.scale.z = Math.max(1e-5, cam.lift * cam.dist * LEVEL);
        grid.visible = cam.lift > 0.02;
        const flat = Math.sin(cam.tilt) * cam.dist;
        camera.position.set(cam.x - Math.sin(cam.turn) * flat, cam.y - Math.cos(cam.turn) * flat, Math.cos(cam.tilt) * cam.dist);
        camera.up.set(Math.sin(cam.turn), Math.cos(cam.turn), 0);
        camera.near = cam.dist / 100;
        camera.far = cam.dist * 60;
        camera.lookAt(cam.x, cam.y, 0);
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        const perKm = height / (2 * TAN * cam.dist);
        const line = clamp(perKm * 0.09, 2.5, 5);
        for (const l of lines) {
            l.mesh.material.uniforms.width.value = (l.id === selection.lineId ? line + 2.5 : line) * ratio;
            l.dots.material.uniforms.size.value = clamp(perKm * 0.16, 5, 13) * ratio;
        }
        renderer.render(scene, camera);
        placeLabels();
    }

    const v = new THREE.Vector3();
    function toScreen(x, y, z) {
        v.set(x, y, z * world.scale.z).project(camera);
        return v.z > 1 ? null : [((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height];
    }

    /* ---------- Nombres ---------- */
    const pool = [];
    function placeLabels() {
        const line = lines.find((l) => l.id === selection.lineId);
        const lit = lines.filter((l) => l.on);
        const candidates = [];
        const visited = selection.trip && new Set(inNet(selection.trip).map((s) => s.station.id));
        const ends = selection.trip && new Set(inNet(selection.trip.flatMap((l) => ({ type: "walk", from: l.from, to: l.to }))).map((s) => s.station.id));
        for (const s of stations) {
            const chosen = ends ? ends.has(s.id) : s.id === selection.stationId;
            if (visited && !visited.has(s.id)) continue;
            const onLine = line?.stops.includes(s.id);
            const sharesLine = lit.some((l) => l.stops.includes(s.id));
            if (!visited && !chosen && (line ? !onLine : selection.stationId && !sharesLine)) continue;
            // El nombre va pegado al punto de la línea elegida o, si no hay, al de más arriba.
            const p = toScreen(...(s.points.find((q) => q.line === line?.id) ?? s.points.at(-1)));
            if (!p || p[0] < -20 || p[1] < 0 || p[0] > width || p[1] > height) continue;
            candidates.push({ s, p, chosen, rank: chosen ? 1000 : s.count + (s.major ? 50 : 0) });
        }
        candidates.sort((a, b) => b.rank - a.rank);
        const at = here && toScreen(...here);
        hereMark.hidden = !at;
        if (at) hereMark.style.transform = `translate(${at[0]}px, ${at[1]}px)`;
        // Los nombres esquivan al pin y se esquivan entre sí.
        const boxes = at ? [[at[0] - 12, at[1] - 32, at[0] + 12, at[1]]] : [];
        const free = (box) => box[0] >= 0 && box[2] <= width && !boxes.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]);
        // Pocos nombres de lejos; al acercarse entran menos estaciones y se nombran casi todas.
        const max = line ? 60 : (width * height) / 7000;
        let used = 0;
        for (const { s, p, chosen } of candidates) {
            if (used >= max) break;
            s.textWidth ||= ruler.measureText(s.name).width;
            const w = s.textWidth * (chosen ? 1.25 : 1) + 6;
            const sides = [p[0] + 9, p[0] - 9 - w].map((x) => [x, p[1] - 9, x + w, p[1] + 9]);
            if (sides[0][2] > width) sides.reverse();
            if (chosen) {
                // Los elegidos prueban también abajo y arriba del punto, sin salirse del mapa.
                const x = clamp(p[0] - w / 2, 0, Math.max(0, width - w));
                sides.push([x, p[1] + 9, x + w, p[1] + 27], [x, p[1] - 27, x + w, p[1] - 9]);
            }
            const box = sides.find(free) ?? (chosen && !visited ? sides[0] : null);
            if (!box) continue;
            const left = box[0];
            boxes.push(box);
            const el = (pool[used] ??= labels.appendChild(document.createElement("span")));
            used++;
            el.hidden = false;
            el.textContent = s.name;
            el.classList.toggle("is-chosen", chosen);
            el.classList.toggle("is-minor", net.span > 100 && !s.major);
            el.style.transform = `translate(${Math.round(left)}px, ${Math.round(box[1])}px)`;
        }
        for (let i = used; i < pool.length; i++) pool[i].hidden = true;
    }
    const hereMark = document.createElement("b");
    hereMark.className = "trenes__here";
    hereMark.hidden = true;
    hereMark.append(pin);
    labels.append(hereMark);

    /* ---------- Cámara ---------- */
    function animate(to, ms = 650) {
        if (reduced.matches) {
            anim = null;
            Object.assign(cam, to);
        } else {
            anim = { from: { ...cam }, to, start: performance.now(), ms };
        }
        draw();
    }

    function setView(next) {
        view = next;
        // Por el camino corto, aunque se haya girado varias vueltas.
        cam.turn = Math.atan2(Math.sin(cam.turn), Math.cos(cam.turn));
        animate({ ...anim?.to, ...VIEWS[next] });
    }

    function pan(dx, dy) {
        const km = (2 * TAN * cam.dist) / height;
        const sx = -dx * km;
        const sy = (dy * km) / Math.max(0.35, Math.cos(cam.tilt));
        const reach = net.span * 3;
        cam.x = clamp(cam.x + sx * Math.cos(cam.turn) + sy * Math.sin(cam.turn), -reach, reach);
        cam.y = clamp(cam.y - sx * Math.sin(cam.turn) + sy * Math.cos(cam.turn), -reach, reach);
    }

    /* Acerca manteniendo quieto el punto que está bajo el dedo o el mouse. */
    function zoom(factor, px, py) {
        const before = cam.dist;
        cam.dist = clamp(cam.dist * factor, 1.5, fitDistance(net.span) * 5);
        const k = 1 - cam.dist / before;
        const dx = (px - width / 2) * k;
        const dy = (py - height / 2) * k;
        const dist = cam.dist;
        cam.dist = before;
        pan(-dx, -dy);
        cam.dist = dist;
    }

    /* ---------- Gestos: 1 dedo mueve (2D) o gira (3D); 2 dedos acercan y mueven ---------- */
    const pointers = new Map();
    let moved = 0;
    const local = (e) => {
        const r = canvas.getBoundingClientRect();
        return [e.clientX - r.left, e.clientY - r.top];
    };

    canvas.addEventListener("pointerdown", (e) => {
        if (!net) return;
        canvas.setPointerCapture(e.pointerId);
        if (!pointers.size) moved = 0;
        pointers.set(e.pointerId, local(e));
        if (pointers.size > 1) moved = 100;
        if (anim) {
            // Un toque no corta el cambio de vista; solo frena el desplazamiento.
            const { tilt, lift, turn } = anim.to;
            if (tilt !== undefined) Object.assign(cam, { tilt, lift, turn });
            anim = null;
        }
    });

    canvas.addEventListener("pointermove", (e) => {
        const prev = pointers.get(e.pointerId);
        if (!prev) return;
        const next = local(e);
        const dx = next[0] - prev[0];
        const dy = next[1] - prev[1];
        if (pointers.size === 1) {
            moved += Math.hypot(dx, dy);
            if (moved < 8) {
                pointers.set(e.pointerId, next);
                return;
            }
            if (view === "3d" && !e.shiftKey && !(e.buttons & 2)) {
                cam.turn += dx * 0.006;
                cam.tilt = clamp(cam.tilt - dy * 0.005, 0.15, 1.3);
            } else {
                pan(dx, dy);
            }
        } else if (pointers.size === 2) {
            const other = [...pointers].find(([id]) => id !== e.pointerId)[1];
            const was = Math.hypot(prev[0] - other[0], prev[1] - other[1]);
            const is = Math.hypot(next[0] - other[0], next[1] - other[1]);
            zoom(was / Math.max(1, is), (next[0] + other[0]) / 2, (next[1] + other[1]) / 2);
            pan(dx / 2, dy / 2);
        }
        pointers.set(e.pointerId, next);
        draw();
    });

    function release(e) {
        const at = pointers.get(e.pointerId);
        pointers.delete(e.pointerId);
        if (at && e.type === "pointerup" && moved < 8 && e.button === 0) pick(at);
    }
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener(
        "wheel",
        (e) => {
            if (!net) return;
            e.preventDefault();
            anim = anim?.to.tilt === undefined ? null : anim;
            const pixels = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
            zoom(Math.exp(clamp(pixels, -120, 120) * (e.ctrlKey ? 0.01 : 0.002)), ...local(e));
            draw();
        },
        { passive: false },
    );

    function pick([px, py]) {
        let best = null;
        let min = 28;
        for (const s of stations) {
            // Lo atenuado solo se elige si no hay nada resaltado cerca.
            const faded = !lines.some((l) => l.on && l.stops.includes(s.id));
            for (const p of s.points) {
                const at = toScreen(...p);
                if (!at) continue;
                const d = Math.hypot(at[0] - px, at[1] - py) + (faded ? 12 : 0) - Math.min(s.count, 4);
                if (d < min) {
                    min = d;
                    best = s;
                }
            }
        }
        onStation(best?.id ?? null);
    }

    /* ---------- Tamaño ---------- */
    function resize() {
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (!w || !h) return;
        const fit = net && fitDistance(1);
        width = w;
        height = h;
        if (net) cam.dist *= fitDistance(1) / fit;
        ratio = Math.min(window.devicePixelRatio || 1, 2);
        renderer.setPixelRatio(ratio);
        renderer.setSize(width, height);
        res.value.set(width * ratio, height * ratio);
        camera.aspect = width / height;
        ruler.font = `13px ${getComputedStyle(container).fontFamily}`;
        paint();
    }
    new ResizeObserver(resize).observe(container);
    canvas.addEventListener("webglcontextrestored", draw);
    resize();

    return {
        setNetwork,
        setView,
        select(next) {
            selection = next;
            paint();
        },
        focus(id) {
            const s = stations.find((st) => st.id === id);
            if (s) animate({ ...anim?.to, x: s.x, y: s.y, dist: Math.min(cam.dist, fitDistance(net.span / 3)) });
        },
        /* Encuadra una ruta o uno de sus tramos. */
        frame(legs) {
            const ids = new Set(inNet(legs).map((s) => s.station.id));
            const at = stations.filter((s) => ids.has(s.id));
            if (!at.length) return;
            resize();
            const [xs, ys] = [at.map((s) => s.x), at.map((s) => s.y)];
            const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
            const km = Math.max(((x1 - x0) * height) / width, y1 - y0, 1.5) * 1.45;
            animate({ ...anim?.to, x: (x0 + x1) / 2, y: (y0 + y1) / 2, dist: km / (2 * TAN) });
        },
        fit() {
            animate({ ...anim?.to, x: 0, y: 0, dist: fitDistance(net.span) });
        },
        setHere(lon, lat) {
            here = null;
            if (lon !== null) {
                // Al nivel de la estación más cercana: en otro nivel, en 3D parecería estar en otro lado.
                const [x, y] = project(net, lon, lat);
                const near = stations.reduce((a, b) => (Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a));
                here = [x, y, near.points.at(-1)[2]];
            }
            draw();
        },
    };
}
