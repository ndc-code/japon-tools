# Trenes — diseño

## Intención
Ubicarse en los trenes de Tokio, Kioto y Osaka desde el celular: en qué estación estamos, qué líneas pasan y cómo se conectan. Es muy importante para el viaje (dicho por el usuario).

## Objetivos
- Encontrar una estación en segundos: por nombre, tocándola o por GPS.
- Ver sus líneas y seguir el recorrido de cada una.
- Entender la red en 3D.
- Que funcione sin señal después de la primera carga.

## No-objetivos
- Horarios, demoras, precios o andenes.
- Calcular la ruta de A a B (se sumó después: ver [Cómo llego](2026-12-22-como-llego-design.md)).
- Calles, edificios u otras ciudades.

## Anti-objetivos (fallaría aunque "funcione")
- Que sea lindo pero ilegible en 375 px o lento al moverlo.
- Que muestre conexiones o nombres equivocados.
- Que cueste plata o necesite claves.

## Enfoques considerados
- **A) Un mapa Three.js con dos vistas** (elegido por el usuario): el estado se comparte y se mantiene una sola vez. Depende de WebGL.
- **B) SVG 2D + Three.js 3D**: el 2D es más liviano y compatible, pero duplica trabajo y mantenimiento.
- **Blender**: descartado; sirve para modelar o renderizar, no para un mapa interactivo de datos.

## Pantalla
```
┌───────────────────────┐
│Trenes        [2D|3D]  │
│Tokio · Kioto · Osaka  │
│Buscar estación…       │
│                       │
│     ╲   ●━━━━●        │
│  ●━━━●━━╱    ┃        │
│       ◎ acá  ●        │
│                       │
│Shibuya 渋谷 · G01     │
│Ginza · Hanzomon · JR… │
│                       │
│Shinkansen             │
│← Tools              ⚲ │
└───────────────────────┘
```
- Mismo estilo que las otras tools. Los colores de las líneas son la única excepción a negro/blanco/azul, porque son información.
- Abre en 2D, con la última ciudad usada (la primera vez, Tokio).

## Comportamiento
- **2D:** cámara desde arriba, norte arriba; arrastrar y pellizcar.
- **3D:** la misma escena inclinada; además se puede girar. Subte abajo, trenes de superficie arriba. La altura es ilustrativa, no metros reales.
- Cambiar de vista conserva la ciudad, la estación y la línea elegidas.
- **Estación:** muestra el nombre en letras latinas y japonés, los códigos si están en los datos, y sus líneas. Tocar una línea la resalta y atenúa el resto.
- **Nombres en el mapa:** pocos de lejos (estaciones con más líneas), más al acercarse, sin superponerse.
- **Buscar:** acepta letras latinas con o sin tildes/macrones ("Kyoto" = "Kyōto"), japonés y código. Busca en las tres ciudades y cambia de ciudad si hace falta.
- **Dónde estoy:** pide permiso recién al tocarlo. Muestra la estación más cercana y la distancia en línea recta. Fuera de las tres ciudades lo dice; sin permiso, sugiere buscar. La ubicación no se guarda ni se envía.
- **Shinkansen:** mapa simple del Tokaido Shinkansen: Tokyo, Shinagawa, Shin-Yokohama, Nagoya, Kyoto y Shin-Osaka, con las paradas intermedias atenuadas.
- **Sin WebGL:** se oculta el mapa; siguen la búsqueda, el GPS y la lista de líneas y estaciones.

## Líneas incluidas
- **Tokio:** Tokyo Metro y Toei; JR Yamanote, Chuo rápida, Chuo-Sobu, Keihin-Tohoku y Saikyo; Rinkai, Yurikamome y accesos a Haneda y Narita.
- **Kioto:** Karasuma, Tozai, JR Nara (Fushimi Inari), JR Sagano (Arashiyama), Keihan, Hankyu, Randen y Eizan.
- **Osaka:** Osaka Metro, JR Loop Line, JR Yumesaki (Universal), JR a Kioto, Hankyu, Keihan, Hanshin, Kintetsu Nara y accesos a Kansai (Nankai y JR).

Las líneas largas se recortan a la zona útil de cada ciudad; las que van a los aeropuertos llegan completas.

## Datos
- OpenStreetMap vía Overpass, descargado una sola vez al construir. La app nunca consulta Overpass.
- Un script `scripts/build-trenes.mjs` convierte los datos en un archivo chico por ciudad: elige las líneas de una lista curada, une sentidos y servicios repetidos, y agrupa los andenes de una misma estación.
- Los colores que falten se completan a mano con el color oficial. Los códigos que falten se omiten: no se inventan.
- Crédito visible "© OpenStreetMap", con link a su licencia (ODbL).

## Estructura
```
scripts/build-trenes.mjs          → genera los datos (no se publica como parte de la app)
src/vendor/three/                 → Three.js con versión fija y su licencia
src/pages/trenes/trenes.html
src/components/trenes/
  trenes.css
  trenes.js                       → UI; carga el mapa solo si existe [data-trenes]
  map.js                          → escena, cámaras y gestos (Three.js)
  network.js                      → búsqueda, cercanía y líneas (lógica pura)
  data/{tokio,kioto,osaka,shinkansen}.js
```
- `Trenes` se suma a `index.html`; los archivos, a `PRECACHE`, subiendo `CACHE`.
- Three.js se importa de forma dinámica: las otras páginas no lo ejecutan.
- Se redibuja solo cuando algo cambia, para cuidar la batería.

## Verificación
- Tests de la lógica pura: búsqueda, estación más cercana y normalización de nombres.
- Tests de datos: toda línea tiene color y al menos dos estaciones, no hay referencias rotas y ciertas estaciones conocidas tienen sus líneas (Shibuya, Kyoto, Umeda, Namba).
- Prueba en navegador a 375×812 y 1280×720: ambas vistas, búsqueda, selección, GPS denegado, sin WebGL y sin red.
- Falta una prueba en un celular real: rendimiento y gestos.

## Decisiones de Claude (corregibles)
Abrir en 2D, la lista de líneas, altura ilustrativa, Shinkansen como mapa aparte y dejar fuera el cálculo de rutas.

## Queda para quien construye
Grosor de líneas, ángulo y animación de cámara, umbrales de zoom y simplificación de los trazados.
