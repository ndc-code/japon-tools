# Japón Tools

Herramientas para el viaje a Japón, pensadas para el celular. Gratis, sin cuentas y funcionan sin señal.

- **Conversor** yen ↔ dólar. La cotización viene de [Frankfurter](https://frankfurter.dev) (BCE) y queda guardada: sin señal usa la última.
- **Traductor** español ↔ japonés con [MyMemory](https://mymemory.translated.net) (necesita internet) y **frases** clave por categoría con rōmaji que funcionan siempre. "Mostrar" pone el japonés en grande para enseñarlo; "Escuchar" lo lee en voz alta.
- **Trenes** de Tokio, Kioto y Osaka (y el Shinkansen que las une): mapa en 2D y 3D, buscador de estaciones, líneas, "Dónde estoy" y "Cómo llego" (qué líneas tomar entre estaciones, 75 lugares conocidos y tu hotel). Funciona sin señal. No tiene horarios. Datos © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL); el dibujo usa [Three.js](https://threejs.org) (MIT), incluido en el repo.

## Correr local

```bash
python3 -m http.server 8080
```

Abrir <http://localhost:8080/>.

## Tests

```bash
node --test "tests/*.test.js"
```

## Publicar gratis (GitHub Pages)

1. Crear un repo en GitHub y subir esta carpeta (sin `inspo/` si no querés publicarla).
2. En el repo: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)`**.
3. En un par de minutos queda en `https://<usuario>.github.io/<repo>/`.

## Instalar en el celular

- **iPhone:** Safari → Compartir → *Agregar a pantalla de inicio*.
- **Android:** Chrome → menú ⋮ → *Instalar app*.

Después **abrila una vez desde el ícono, con internet**: ahí guarda todo y baja la cotización (en iPhone la app instalada tiene su propio almacenamiento, separado de Safari). Desde entonces funciona sin señal, menos la traducción de texto libre y la actualización de la cotización.

## Agregar una tool

Ver `CLAUDE.md` → "Agregar una tool". Importante: sumar los archivos nuevos a `PRECACHE` en `sw.js` y subir `CACHE` (`japon-tools-v2`, …) para que los celulares instalados se actualicen.
