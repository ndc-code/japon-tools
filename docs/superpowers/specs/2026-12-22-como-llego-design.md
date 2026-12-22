# Cómo llego — diseño

Segunda etapa de [Trenes](2026-12-22-trenes-design.md). Aprobado por el usuario en la conversación (opción B).

## Intención
"Si quiero ir a X lugar, ¿qué líneas debo tomar?" Elegir un destino y ver qué línea tomar, hacia dónde, dónde cambiar y dónde bajar. Sin señal.

## No-objetivos
Horarios, demoras, duración, precios, último tren, colectivos y direcciones de calles.

## Anti-objetivos
- Indicar una conexión que no existe.
- Mandar a un tren con suplemento sin avisar.

## Enfoques considerados
- **A) Solo estaciones:** simple, pero hay que saber a qué estación ir.
- **B) Estaciones, unos 60 lugares conocidos y tu hotel** (elegido): sin señal.
- **C) Cualquier dirección:** necesita internet y falla con direcciones japonesas en español.

## Comportamiento
- **Entradas:** botón "Cómo llego" abajo (pregunta destino y después origen), o el mismo link en el panel de una estación o un lugar.
- **Origen:** mi ubicación (GPS), mi hotel o cualquier estación o lugar.
- **Resultado:** un paso por tramo: línea, "hacia" la terminal, próxima parada (es lo que dice el cartel del andén), cantidad de paradas y dónde bajar. Los trasbordos a pie muestran la distancia en línea recta.
- **Otra opción:** se ofrece una segunda ruta si es razonable y usa otras líneas.
- **Mapa:** se ve solo el recorrido; el resto se atenúa. Si la ruta cruza ciudades, tocar un paso muestra su mapa.
- **Hotel:** se guarda una estación por ciudad, solo en el celular.
- **Lugar a más de 1,3 km de una estación:** se avisa que conviene bus o taxi.

## Cómo elige
Camino más corto con un costo por parada, por distancia, por cada tren que se toma (evita cambios) y por caminar. El costo es interno: no se muestra como duración, porque no hay horarios.

- Shinkansen: solo entre Tokio y Kioto/Osaka, o hacia sus paradas intermedias.
- Narita Express y Skyliner: solo hacia o desde Narita, o si no hay otra línea.
- Los tres avisan que llevan suplemento.

## Correcciones a los datos
El mapa solo necesita dibujar; la ruta necesita el orden real de las paradas:
- Yamanote y Loop Line son circulares. Oedo termina en Tochomae.
- Marunouchi: el ramal a Honancho sale de Nakano-sakaue, no de Ikebukuro.
- JR Kyoto, Keihan y Hankyu Kyoto son un mismo tren entre los mapas de Kioto y Osaka. Faltan las paradas del medio, así que en esos tramos no se cuentan.
- Los trenes Keikyu de Haneda siguen hasta Shinagawa, aunque el mapa los corte en Keikyu-Kamata.
- Los trenes a Kurama salen de Demachiyanagi.

## Estructura
- `route.js`: rutas (lógica pura). `places.js`: lugares con coordenadas de OpenStreetMap.
- `network.js`: búsqueda de lugares y recorte del trazado. `map.js`: dibujo de la ruta. `trenes.js`: pantalla.

## Verificación
Tests con recorridos conocidos, todos los pares de estaciones conectados y ningún tramo entre paradas no consecutivas. En navegador: 375×812, 1280×720, sin GPS, sin WebGL y sin señal.
