# CLAUDE.md

Guía para Claude Code (y para cualquiera) al trabajar en este repo.

## Qué es

Japón Tools: herramientas personales para el viaje a Japón, pensadas para usarse **en el celular**, instalables en la pantalla de inicio y usables sin señal. Todo gratis: sin APIs pagas, sin claves, sin backend.

Diseño: `docs/superpowers/specs/2026-12-12-japon-tools-design.md`.

## Correr el proyecto

Prototipo estático **sin build**: no hay bundler ni dependencias. `package.json` existe solo para `"type": "module"` y el script de tests.

```bash
python3 -m http.server 8080
```

Abrir `http://localhost:8080/`.

## Tests

Node 24, `node:test`, sin dependencias. Solo se testea la lógica pura (sin DOM).

```bash
node --test "tests/*.test.js"
```

## Arquitectura

Misma estructura que `inspo/howdy-prototype-web` (solo la estructura, nada de su contenido):

```
index.html                       → home: una línea azul por tool, abajo-izquierda
src/main.js                      → única entrada de JS (ES modules)
src/styles.css                   → única entrada de CSS, en capas:
  src/styles/tokens/             → colores, spacing, tipografía, radius
  src/styles/base/               → reset, base, typography, utilities
  src/styles/semantic/           → links/acciones
  src/layout/screen/             → layout de pantalla
  src/components/<tool>/         → <tool>.css, <tool>.js (UI) + módulos de lógica pura
src/pages/<tool>/<tool>.html     → una página por tool
src/vendor/three/                → Three.js 0.188.0 minificado (solo lo carga Trenes)
scripts/build-trenes.mjs         → regenera src/components/trenes/data/ desde OpenStreetMap (a mano)
sw.js, manifest.webmanifest      → instalable + offline
tests/                           → tests de la lógica
```

Cada módulo de UI arranca solo si existe su raíz (`[data-conversor]`, `[data-traductor]`, `[data-trenes]`), así `main.js` puede importar todo en todas las páginas.

### Agregar una tool

1. `src/pages/<tool>/<tool>.html` (copiar la estructura `.screen` de otra página).
2. `src/components/<tool>/<tool>.css` + `<tool>.js`; importarlos en `src/styles.css` y `src/main.js`.
3. Una línea `.link` en `index.html`.
4. Agregar los archivos nuevos a `PRECACHE` en `sw.js` y subir `CACHE` (`japon-tools-v2`, …). `tests/precache.test.js` falla si falta alguno.

## Reglas de estilo

- **Mobile es la fuente de verdad.** Estilos base = celular (probar a 375×812). Desktop solo con `@media (min-width: 1024px)` al final del archivo. (Invierte la regla de la inspo.)
- **Desktop** (≥1024px, probar a 1280×720): ancho completo, tipografía que escala con `vw` (tokens), las acciones de `.screen__bottom` en una sola fila repartida de borde a borde, y la última palabra del título del home en negativo (`.highlight`).
- Fondo blanco, texto negro, links/acciones azul `#0000ff` sin subrayado. Helvetica. Sin cards, sombras, bordes redondeados ni íconos decorativos. Excepciones, solo en Trenes: el color de las líneas y el pin de "Dónde estoy".
- Pantalla `.screen` de alto completo: título arriba-izquierda, contenido al medio, **acciones y navegación apiladas abajo-izquierda**, una por línea.
- Fuentes solo del sistema (nada que descargar → funciona offline).

## Reglas de rutas

Todas las rutas son **relativas** (`./src/...`, `../../...`), nunca `/src/...`: el sitio se publica en GitHub Pages bajo `/<repo>/`.
