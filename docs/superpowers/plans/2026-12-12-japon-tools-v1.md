# Japón Tools v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sitio estático instalable en el celular con dos tools para el viaje: conversor JPY ↔ USD y traductor ES ↔ JA con frases offline.

**Architecture:** Misma arquitectura que `inspo/howdy-prototype-web`: HTML/CSS/JS vanilla sin build, una página por tool en `src/pages/`, JS por ES modules desde `src/main.js`, CSS en capas desde `src/styles.css`. La lógica pura (conversión, cotización, traducción) vive en módulos sin DOM testeados con `node --test`; los módulos de UI solo conectan DOM ↔ lógica. Un service worker precachea todo para uso offline.

**Tech Stack:** HTML, CSS, JavaScript ES modules, Node 24 `node:test` (sin dependencias), Frankfurter API, MyMemory API, `speechSynthesis`, Service Worker + Web App Manifest.

**Spec:** `docs/superpowers/specs/2026-12-12-japon-tools-design.md`

## Global Constraints

- Todo gratis: ninguna API paga, ninguna clave, sin npm install ni dependencias (`package.json` solo con `"type": "module"` y `"private": true`).
- Sin contenido, marca, assets ni textos de Howdy. Solo la estructura.
- Todas las rutas en HTML/CSS/JS/manifest/sw son **relativas** (`./src/...`, `../../...`), nunca `/src/...` — el sitio se sirve en GitHub Pages bajo `/<repo>/`.
- Mobile-first: los estilos base son para celular (probar a 375×812). Desktop solo con `@media (min-width: ...)` al final de cada CSS, si hace falta. Esto reemplaza la regla `max-width` de la inspo.
- Estilo visual (spec, sección "Estilo visual"): fondo `#fff`, texto `#000`, links/acciones `#0000ff` sin subrayado; `font-family: "Helvetica Neue", Helvetica, Arial, sans-serif`; tamaño base ~32px (`--text-l: 2rem`); sin cards, sombras, bordes redondeados ni íconos decorativos; padding lateral ~10px. Cada pantalla ocupa `100dvh`: título arriba-izquierda, contenido al medio, **acciones y navegación apiladas abajo-izquierda**, una por línea.
- Cotización: `https://api.frankfurter.dev/v1/latest?base=USD&symbols=JPY` → `{"amount":1.0,"base":"USD","date":"2026-12-11","rates":{"JPY":161.2}}`.
- Traducción: `https://api.mymemory.translated.net/get?q=<texto>&langpair=es|ja` → `{"responseData":{"translatedText":"..."},"responseStatus":200,"quotaFinished":false,...}`.
- UI en español. Sin Google Fonts: solo fuentes del sistema (japonés: `"Hiragino Sans", "Noto Sans JP", sans-serif` como fallback).
- El proyecto no es repo git: los pasos de verificación reemplazan a los commits.
- Servidor local: `python3 -m http.server 8080` desde la raíz del proyecto.

## Review Focus

1. **Montos escritos con coma o vacíos** (`"1,5"`, `""`, `"abc"`): coma = decimal; vacío/ inválido → no mostrar `NaN`, mostrar resultado vacío. → test en Task 2.
2. **Primera apertura sin internet y sin cotización guardada**: mensaje claro "Necesitás conexión una vez para bajar la cotización", nunca `NaN`. → test `NO_RATE` en Task 3.
3. **API de cotización caída / respuesta rara** (HTTP 500, JSON sin `rates.JPY`): usar cache y avisar fecha. → test en Task 3.
4. **Cuota de MyMemory agotada**: responde HTTP 200 con `responseStatus` ≠ 200 o `quotaFinished: true` o texto `"MYMEMORY WARNING..."` → no mostrarlo como traducción; mensaje "Límite diario del traductor alcanzado, usá las frases". → test en Task 5.
5. **Service worker sin algún archivo** → la página rota offline. → test de precache en Task 8.

---

### Task 1: Esqueleto con la estructura de la inspo

**Files:**
- Create: `package.json`, `.gitignore`, `CLAUDE.md`, `index.html`
- Create: `src/main.js`, `src/styles.css`
- Create: `src/styles/tokens/tokens-colors.css`, `tokens-spacing.css`, `tokens-typography.css`, `tokens-radius.css`
- Create: `src/styles/base/reset.css`, `base.css`, `typography.css`, `utilities.css`
- Create: `src/styles/semantic/semantic-links.css`
- Create: `src/layout/screen/screen.css`, `src/layout/home-rate.js` (línea azul del home con la cotización guardada)
- Create: `tests/smoke.test.js`

**Interfaces:**
- Produces: tokens CSS `--color-bg: #fff`, `--color-text: #000`, `--color-link: #0000ff`, `--color-muted: #767676`, `--space-1..6`, `--font-body` (Helvetica stack), `--font-jp`, `--text-s: 1rem`, `--text-m: 1.5rem`, `--text-l: 2rem`, `--text-xl: 3rem`. Clases: `.screen` (layout `100dvh`, flex column: `.screen__top` / `.screen__middle` (flex 1) / `.screen__bottom`), `.link` (azul, sin subrayado, bloque de una línea, área de toque ≥ 44px), `.muted`. `button.link` se ve idéntico a `a.link` (reset de estilos de botón). El "← Tools" de cada tool es la última línea de `.screen__bottom` (no hay header separado; `src/layout/header/` se reemplaza por `src/layout/screen/screen.css`).
- Produces: `src/main.js` importa cada módulo de UI; cada módulo de UI arranca solo si existe su elemento raíz (`document.querySelector("[data-conversor]")`, `[data-traductor]`) — mismo patrón que la inspo.

- [ ] **Step 1:** `package.json` = `{"private": true, "type": "module", "scripts": {"test": "node --test tests/"}}`. `.gitignore` con `.DS_Store`.
- [ ] **Step 2:** `tests/smoke.test.js`: `test("estructura base existe")` que asserta con `fs.existsSync` que existen `index.html`, `src/main.js`, `src/styles.css` y que `index.html` contiene `href="./src/pages/conversor/conversor.html"` y `href="./src/pages/traductor/traductor.html"`.
- [ ] **Step 3:** Run `node --test tests/` → FAIL.
- [ ] **Step 4:** Crear los CSS en capas (orden de `@import` en `src/styles.css`: tokens → base → semantic → layout → components; dejar comentarios de sección como en la inspo). `index.html` con `.screen`: arriba "Japón Tools" (negro) y debajo una línea azul `data-home-rate` que linkea al conversor; abajo-izquierda, una línea `.link` por tool: "Conversor", "Traductor". `home-rate.js`: lee `localStorage["japon-tools:usdjpy"]` (formato de Task 3) y muestra `1 USD = ￥161.2`; sin dato muestra "Conversor de yenes". Viewport meta con `viewport-fit=cover`, `<meta name="theme-color" content="#ffffff">`, `<script type="module" src="./src/main.js">`. Respetar `env(safe-area-inset-bottom)` en `.screen__bottom`.
- [ ] **Step 5:** `CLAUDE.md` adaptado del de la inspo: cómo correr, arquitectura, capas CSS, responsive, regla de rutas relativas, "cada tool = `src/pages/<tool>/` + `src/components/<tool>/` + import en `main.js` + entrada en `sw.js`", cómo correr tests.
- [ ] **Step 6:** Run `node --test tests/` → PASS. Servir y abrir `http://localhost:8080/` en el navegador a 375×812: título arriba-izquierda, "Conversor" y "Traductor" en azul abajo-izquierda, sin scroll, sin errores en consola (los links pueden dar 404 todavía).

### Task 2: Lógica de conversión

**Files:**
- Create: `src/components/conversor/convert.js`
- Test: `tests/convert.test.js`

**Interfaces:**
- Produces:
  - `parseAmount(text: string) -> number | null` — quita espacios, `,` → `.`; `null` si vacío, no numérico o negativo.
  - `convert(amount: number, rate: number, direction: "JPY_USD" | "USD_JPY") -> number` — `rate` = yenes por 1 USD.
  - `formatJpy(n: number) -> string` — `Intl.NumberFormat("ja-JP", {style:"currency", currency:"JPY"})` → `"￥1,000"`.
  - `formatUsd(n: number) -> string` — `Intl.NumberFormat("en-US", {style:"currency", currency:"USD"})` → `"$6.20"`.

- [ ] **Step 1: Tests**
```js
assert.equal(parseAmount("1000"), 1000);
assert.equal(parseAmount(" 1,5 "), 1.5);
assert.equal(parseAmount("2.75"), 2.75);
assert.equal(parseAmount(""), null);
assert.equal(parseAmount("abc"), null);
assert.equal(parseAmount("-5"), null);
assert.equal(convert(1612, 161.2, "JPY_USD"), 10);
assert.equal(convert(10, 161.2, "USD_JPY"), 1612);
assert.equal(formatJpy(1000), "￥1,000");
assert.equal(formatUsd(6.2), "$6.20");
```
- [ ] **Step 2:** Run `node --test tests/convert.test.js` → FAIL (módulo no existe).
- [ ] **Step 3:** Implementar `convert.js`.
- [ ] **Step 4:** Run → PASS.

### Task 3: Cotización con cache offline

**Files:**
- Create: `src/components/conversor/rates.js`
- Test: `tests/rates.test.js`

**Interfaces:**
- Produces:
  - `RATE_URL = "https://api.frankfurter.dev/v1/latest?base=USD&symbols=JPY"`
  - `RATE_KEY = "japon-tools:usdjpy"`
  - `parseRateResponse(json: unknown) -> {rate: number, date: string}` — lanza `Error("BAD_RESPONSE")` si falta `rates.JPY` numérico > 0 o `date`.
  - `getUsdJpyRate({fetchFn = fetch, storage = localStorage} = {}) -> Promise<{rate: number, date: string, source: "live" | "cache"}>` — live OK → guarda `JSON.stringify({rate, date})` en `storage[RATE_KEY]` y devuelve `source:"live"`. Si fetch rechaza, `!res.ok` o parse falla → cache si existe (`source:"cache"`), si no `Error("NO_RATE")`.

- [ ] **Step 1: Tests** (fake `storage` = objeto con `getItem/setItem` sobre un `Map`; fake `fetchFn`):
  - `live guarda y devuelve`: fetch → `{ok:true, json:()=>({amount:1,base:"USD",date:"2026-12-11",rates:{JPY:161.2}})}` ⇒ `{rate:161.2, date:"2026-12-11", source:"live"}` y `storage.getItem(RATE_KEY)` parsea a `{rate:161.2,date:"2026-12-11"}`.
  - `sin red usa cache`: fetch rechaza, storage con `{rate:150,date:"2026-12-01"}` ⇒ `{rate:150,date:"2026-12-01",source:"cache"}`.
  - `HTTP 500 usa cache`: `{ok:false}` ⇒ cache.
  - `respuesta rara usa cache`: json `{rates:{}}` ⇒ cache.
  - `sin red y sin cache`: `await assert.rejects(..., {message:"NO_RATE"})`.
  - `parseRateResponse` con `{rates:{JPY:0}, date:"x"}` lanza `BAD_RESPONSE`.
- [ ] **Step 2:** Run `node --test tests/rates.test.js` → FAIL.
- [ ] **Step 3:** Implementar `rates.js`. Los defaults `fetch`/`localStorage` se resuelven dentro de la función (no al importar) para que el módulo cargue en Node.
- [ ] **Step 4:** Run → PASS.

### Task 4: Página del conversor

**Files:**
- Create: `src/pages/conversor/conversor.html`
- Create: `src/components/conversor/conversor.js`, `src/components/conversor/conversor.css`
- Modify: `src/main.js` (import), `src/styles.css` (import)

**Interfaces:**
- Consumes: `parseAmount`, `convert`, `formatJpy`, `formatUsd` (Task 2); `getUsdJpyRate` (Task 3).

- [ ] **Step 1:** HTML con `.screen` y raíz `data-conversor`. Arriba: "Conversor" (negro) y la línea de estado de cotización (muted). Medio: input `inputmode="decimal"` sin borde salvo línea inferior, con el símbolo de moneda de origen delante, tamaño `--text-xl`; debajo el resultado en `--text-xl` (`aria-live="polite"`). Abajo-izquierda (cada uno `.link`): una línea con los montos rápidos ¥100 ¥500 ¥1000 ¥5000 ¥10000 (en USD→JPY: $1 $5 $10 $20 $50), "⇅ Invertir", "← Tools".
- [ ] **Step 2:** `conversor.js`: al cargar pide `getUsdJpyRate()`; estado: `live` → "1 USD = ￥161.2 · hoy", `cache` → "Sin conexión · cotización del 11/12/2026", `NO_RATE` → "Necesitás conexión una vez para bajar la cotización" y deshabilita el input. Recalcula en cada `input`. Monto inválido → resultado vacío. Recuerda la dirección elegida en `localStorage` (`japon-tools:direction`).
- [ ] **Step 3:** Verificar en navegador (`http://localhost:8080/src/pages/conversor/conversor.html`): escribir `1612` → `$10.00` aprox según cotización del día; `1,5` en USD→JPY da yenes; ⇅ invierte; chips rellenan; "← Tools" vuelve al menú; sin errores en consola; se ve bien en viewport mobile (375px).
- [ ] **Step 4:** Verificar offline: en DevTools/JS borrar red simulando (`fetch` falla) con cache guardada → aparece "Sin conexión · cotización del ...". Run `node --test tests/` → todo PASS.

### Task 5: Lógica de traducción

**Files:**
- Create: `src/components/traductor/translate.js`
- Test: `tests/translate.test.js`

**Interfaces:**
- Produces:
  - `MAX_CHARS = 500`
  - `buildTranslateUrl(text: string, from: "es" | "ja", to: "es" | "ja") -> string` — usa `URLSearchParams` (`q`, `langpair=from|to`).
  - `parseTranslateResponse(json: unknown) -> string` — `Error("QUOTA")` si `quotaFinished === true` o `responseStatus` ≠ 200 o el texto empieza con `MYMEMORY WARNING`; `Error("BAD_RESPONSE")` si no hay `responseData.translatedText` string.
  - `translate(text, from, to, {fetchFn = fetch} = {}) -> Promise<string>` — `Error("EMPTY")` si `text.trim()` vacío; `Error("TOO_LONG")` si > `MAX_CHARS`; `Error("OFFLINE")` si fetch rechaza; HTTP no ok → `Error("BAD_RESPONSE")`.

- [ ] **Step 1: Tests**
```js
const url = new URL(buildTranslateUrl("hola amigo", "es", "ja"));
assert.equal(url.origin + url.pathname, "https://api.mymemory.translated.net/get");
assert.equal(url.searchParams.get("q"), "hola amigo");
assert.equal(url.searchParams.get("langpair"), "es|ja");
assert.equal(parseTranslateResponse({responseData:{translatedText:"こんにちは、友よ。"},responseStatus:200,quotaFinished:false}), "こんにちは、友よ。");
assert.throws(() => parseTranslateResponse({responseData:{translatedText:"MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS"},responseStatus:429}), {message:"QUOTA"});
assert.throws(() => parseTranslateResponse({responseData:{translatedText:"x"},responseStatus:200,quotaFinished:true}), {message:"QUOTA"});
assert.throws(() => parseTranslateResponse({}), {message:"BAD_RESPONSE"});
await assert.rejects(translate("   ", "es", "ja"), {message:"EMPTY"});
await assert.rejects(translate("a".repeat(501), "es", "ja"), {message:"TOO_LONG"});
await assert.rejects(translate("hola", "es", "ja", {fetchFn: () => Promise.reject(new TypeError())}), {message:"OFFLINE"});
```
- [ ] **Step 2:** Run `node --test tests/translate.test.js` → FAIL.
- [ ] **Step 3:** Implementar `translate.js`.
- [ ] **Step 4:** Run → PASS.

### Task 6: Frases offline

**Files:**
- Create: `src/components/traductor/phrases.js`
- Test: `tests/phrases.test.js`

**Interfaces:**
- Produces: `PHRASE_CATEGORIES: Array<{id: string, label: string, phrases: Array<{es: string, ja: string, romaji: string}>}>` con ids exactos y en orden: `basicos` ("Básicos"), `restaurante` ("Restaurante"), `transporte` ("Transporte"), `compras` ("Compras"), `emergencia` ("Emergencia").

- [ ] **Step 1: Tests:** ids en ese orden; cada categoría ≥ 6 frases; cada `es`/`ja`/`romaji` string no vacío; cada `ja` matchea `/[぀-ヿ一-龯]/`; no hay `es` duplicados.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Escribir las frases (japonés cortés y natural, estilo です/ます). Ejemplos obligatorios: "Gracias" / ありがとうございます, "¿Cuánto cuesta?" / いくらですか, "¿Dónde está la estación?" / 駅はどこですか, "La cuenta, por favor" / お会計お願いします, "¿Se puede pagar con tarjeta?" / カードで払えますか, "Llamen a una ambulancia" / 救急車を呼んでください, "Tengo alergia a…" / …アレルギーがあります.
- [ ] **Step 4:** Run → PASS.

### Task 7: Página del traductor

**Files:**
- Create: `src/pages/traductor/traductor.html`
- Create: `src/components/traductor/traductor.js`, `src/components/traductor/traductor.css`
- Modify: `src/main.js`, `src/styles.css`

**Interfaces:**
- Consumes: `translate`, `MAX_CHARS` (Task 5); `PHRASE_CATEGORIES` (Task 6).

- [ ] **Step 1:** HTML con `.screen` y raíz `data-traductor`. Dos vistas que se alternan en la misma pantalla: **Traducir** y **Frases** (Frases es la inicial si `navigator.onLine === false`).
  - Traducir — arriba: "Traductor" y debajo, en azul, la dirección "ES → JA" (tap invierte). Medio: `textarea` sin borde salvo línea inferior, contador `n/500` muted, resultado en `--text-l` (japonés con `--font-jp`). Abajo-izquierda: "Traducir", "Escuchar · Mostrar" (solo visibles con resultado), "Frases", "← Tools".
  - Frases — arriba: "Frases" y debajo la categoría actual en azul (tap = siguiente categoría; o una línea con las 5 categorías). Medio: lista scrolleable sin cards: por frase, español (muted, `--text-s`), japonés (`--text-l`), rōmaji (muted, `--text-s`); tap en la frase = Mostrar, link "Escuchar" a la derecha. Abajo-izquierda: "Traducir", "← Tools".
- [ ] **Step 2:** `traductor.js`: mensajes por error — `EMPTY` "Escribí algo para traducir", `TOO_LONG` "Máximo 500 caracteres", `OFFLINE` "Sin conexión. Probá con las frases guardadas" + botón que cambia a Frases, `QUOTA` "Límite diario del traductor alcanzado, usá las frases", `BAD_RESPONSE` "El traductor no respondió bien, probá de nuevo". Botón deshabilitado y texto "Traduciendo…" mientras espera.
  - Escuchar: `speechSynthesis` con `lang` `ja-JP` (o `es-ES` si el texto es español), eligiendo una voz cuyo `lang` empiece con `ja` si existe; si `speechSynthesis` no existe, ocultar el botón.
  - Mostrar: overlay blanco a pantalla completa con el japonés enorme (negro, arriba-izquierda) y el rōmaji debajo; se cierra con tap o Escape.
- [ ] **Step 3:** Verificar en navegador: traducir "¿dónde está el baño?" ES→JA da japonés; JA→ES funciona; contador; frases por categoría; Escuchar suena (o al menos no tira error); Mostrar abre/cierra; a 375×812 las acciones quedan abajo-izquierda; sin errores en consola. Run `node --test tests/` → PASS.

### Task 8: Instalable y offline (PWA)

**Files:**
- Create: `manifest.webmanifest`, `sw.js`, `src/assets/icons/icon.svg`, `src/assets/icons/icon-192.png`, `icon-512.png`, `apple-touch-icon.png` (180)
- Create: `src/pwa.js` (registra el SW)
- Modify: `index.html`, `src/pages/*/*.html` (link manifest, apple-touch-icon, theme-color), `src/main.js` (import `./pwa.js`)
- Test: `tests/precache.test.js`

**Interfaces:**
- Produces: `sw.js` con `const CACHE = "japon-tools-v1";` y `const PRECACHE = [ ... ];` (rutas relativas a la raíz, ej. `"./"`, `"./index.html"`, `"./src/main.js"`, ...).

- [ ] **Step 1: Test `precache.test.js`:** lee `sw.js` como texto, extrae los strings de `PRECACHE` con regex; asserta (a) cada ruta (salvo `"./"`) existe en disco; (b) todo archivo bajo `src/` con extensión `.html/.css/.js/.svg/.png` y `index.html`, `manifest.webmanifest` está en `PRECACHE` (ignorar `.DS_Store`).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** `sw.js`: `install` → `cache.addAll(PRECACHE)` + `skipWaiting`; `activate` → borra caches distintos de `CACHE` + `clients.claim`; `fetch`: requests a otro origen (APIs) van a red sin cachear; mismo origen → cache-first con fallback a red. `manifest.webmanifest`: `name` "Japón Tools", `short_name` "Japón", `start_url` "./", `scope` "./", `display` "standalone", colores de los tokens, íconos 192/512. Íconos: `icon.svg` (fondo blanco, "日本" en negro Helvetica, alineado abajo-izquierda como el resto), PNGs con `sips -s format png -z 512 512 icon.svg --out icon-512.png` (ídem 192 y 180); verificar con `file` que son PNG del tamaño correcto (si `sips` no rasteriza el SVG, generarlos con Python stdlib escribiendo un PNG simple).
- [ ] **Step 4:** Run `node --test tests/` → todo PASS.
- [ ] **Step 5:** Verificar en navegador: DevTools/`navigator.serviceWorker.ready` resuelve; `caches.keys()` incluye `japon-tools-v1`; con el server **detenido**, recargar index, conversor (muestra cotización cacheada) y traductor (frases funcionan) → cargan.

### Task 9: README y publicación

**Files:**
- Create: `README.md`

- [ ] **Step 1:** README corto en español: qué es, tools, cómo correr local, cómo correr tests, cómo publicar gratis en GitHub Pages (crear repo, push, Settings → Pages → branch `main` / root), cómo instalar en el celular (iPhone: Safari → Compartir → Agregar a inicio; Android: Chrome → Instalar app), y "al agregar una tool: subir `CACHE` a `v2` en `sw.js`".
- [ ] **Step 2:** Verificación final: `node --test tests/` → PASS; recorrer las 3 páginas en viewport 375px sin errores de consola.
