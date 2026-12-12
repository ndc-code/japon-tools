# Japón Tools — diseño v1

## Intención
Un set de herramientas personales para usar durante el viaje a Japón, abiertas desde el celular en la calle, tiendas y restaurantes. Primera tanda: conversor JPY ↔ USD y traductor. Después se suman más tools sobre la misma base.

## Objetivos
- Conversor yen ↔ dólar rápido de usar con una mano.
- Traductor español ↔ japonés de texto libre (con internet) + frases clave que funcionen sin internet.
- Agregar una tool nueva = agregar una página y un componente, sin tocar las demás.

## No-objetivos
- Cuentas, login, backend, base de datos.
- App nativa / tiendas de apps.

## Anti-objetivos (fallaría aunque "funcione")
- Que cueste plata: nada de APIs pagas ni claves.
- Que quede inútil sin señal: el conversor tiene que seguir andando con la última cotización guardada.

## Restricciones
- Todo gratis. Sin build, sin npm (igual que la inspo).
- Misma estructura que `inspo/howdy-prototype-web`, sin su contenido ni marca.

## Enfoques considerados (traductor)
- **A) API gratuita sin clave (MyMemory)** — gratis, calidad aceptable, necesita internet.
- **B) DeepL/Google con clave** — mejor calidad; descartado: no es gratis a largo plazo y expone la clave.
- **C) Frases preparadas** — offline, sin texto libre.
- **Elegido: A + C** (decisión del usuario: "todo gratis").

## Estructura (copiada de la inspo)
```
index.html                       → menú con las tools
CLAUDE.md                        → mismas reglas, adaptadas
src/main.js                      → entrada única de JS (ES modules)
src/styles.css                   → entrada única de CSS, en capas:
src/styles/tokens/               → colores, spacing, tipografía, radius…
src/styles/base/                 → reset, base, typography, responsive, utilities
src/styles/semantic/             → links
src/layout/screen/               → layout de pantalla (arriba / medio / abajo-izquierda)
src/components/<tool>/           → <tool>.css + <tool>.js
src/pages/<tool>/<tool>.html     → una página por tool
```
Responsive: **mobile es la fuente de verdad** (decisión del usuario: "prioricemos la vista en mobile"). Esto invierte la regla de la inspo: estilos base = celular; si desktop necesita algo, va en `@media (min-width: ...)`.

## Estilo visual (decisión del usuario, según referencia enviada)
Minimalista/brutalista, sin decoración:
- Fondo blanco, texto negro, links y acciones en azul puro (`#0000ff`), sin subrayado.
- Helvetica (`"Helvetica Neue", Helvetica, Arial, sans-serif`), un solo tamaño grande (~32px) para casi todo; sin cards, sombras, bordes redondeados ni íconos decorativos.
- Layout de pantalla completa (`100dvh`): título negro arriba a la izquierda, debajo una línea azul; espacio vacío en el medio; **la navegación / acciones apiladas abajo a la izquierda**, una por línea (al alcance del pulgar).
- Home: título "Japón Tools"; abajo a la izquierda, una línea por tool ("Conversor", "Traductor"). Cada tool nueva = una línea más.
- Pantallas de tools: mismo lenguaje — título arriba a la izquierda, contenido en el medio, acciones y "← Tools" abajo a la izquierda.

```
┌───────────────────────┐   ┌───────────────────────┐   ┌───────────────────────┐
│Japón Tools            │   │Conversor              │   │Traductor              │
│1 USD = ¥161.2 (azul)  │   │1 USD = ¥161.2 · hoy   │   │ES → JA (azul, invierte│
│                       │   │                       │   │                       │
│                       │   │¥ 1000▌                │   │¿dónde está el baño?▌  │
│                       │   │$6.20                  │   │トイレはどこですか      │
│                       │   │                       │   │                       │
│Conversor   (azul)     │   │¥100 ¥500 ¥1000 ¥5000  │   │Traducir               │
│Traductor   (azul)     │   │⇅ Invertir             │   │Escuchar · Mostrar     │
│                       │   │← Tools                │   │Frases                 │
│                       │   │                       │   │← Tools                │
└───────────────────────┘   └───────────────────────┘   └───────────────────────┘
```

## Tools v1
**Conversor JPY ↔ USD** (`src/pages/conversor/`)
- Un campo de monto, botón para invertir dirección, resultado grande.
- Cotización de Frankfurter (`api.frankfurter.app`, gratis, sin clave, datos del BCE).
- Guarda la última cotización y su fecha en `localStorage`; sin internet usa esa y muestra "cotización del <fecha>".
- Atajos de montos típicos (¥100, ¥500, ¥1000, ¥5000, ¥10000).

**Traductor** (`src/pages/traductor/`)
- Texto libre ES ↔ JA vía MyMemory (`api.mymemory.translated.net`, gratis, sin clave). Si no hay internet, lo dice y sugiere las frases.
- Frases clave por categoría (básicos, restaurante, transporte, compras, emergencia), en español + japonés + rōmaji, guardadas en un archivo JS local → funcionan offline.
- Botón "mostrar" que pone el japonés en grande para enseñárselo a alguien.
- Botón para escucharlo en voz alta con la voz japonesa del navegador (gratis, `speechSynthesis`).

## Cómo llega al celular y funciona offline
- Se publica gratis en GitHub Pages (igual que la inspo, que tiene `CNAME`).
- Un `manifest.webmanifest` + `sw.js` (service worker) en la raíz: se puede "Agregar a pantalla de inicio" y todas las páginas, estilos y frases quedan guardadas para abrirse sin señal.
- Lo único que necesita internet: actualizar la cotización y el traductor de texto libre.

## Decisiones mías (corregibles)
- Sin Google Fonts: Helvetica del sistema y la fuente japonesa del sistema (Hiragino en iPhone) → nada que descargar, mejor offline.
- La línea azul bajo el título del home muestra la cotización guardada y lleva al conversor.
- Sin GSAP por ahora (no hace falta para estas tools).
- El proyecto no es repo git; queda como carpeta suelta salvo que se pida `git init`.

## Queda para quien construye
- Detalles visuales de cada pantalla, textos de las frases, manejo fino de errores de red.

## Ideas para después (fuera de v1)
Calculadora de tax-free, dividir gastos, hora Japón vs casa, checklist de viaje.
