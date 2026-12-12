# evolutivo/visor/ · visor 3D comparativo: original · acoplado · control

Tres drones lado a lado en la misma escena 3D (la de `web/escena.js`), con el mismo escenario y la misma semilla
de viento y de ruido de sensores. Para cada dron se ve la distancia al objetivo, la acción elegida y el tiempo dentro
del radio. Debajo, las activaciones ocultas de las 24 neuronas originales y del pool en la decisión actual.

Solo lee: no modifica `web/`, `sim/`, `modelo/` ni ningún `.js` de `evolutivo/`.

## 1. Cómo abrirlo

El visor carga los JSON con `fetch`, y el navegador no permite `fetch` desde `file://`. Hay que servir el proyecto:

```
tools/node/node.exe evolutivo/visor/servir.js
```

Después abre **http://localhost:8080/evolutivo/visor/** (puerto distinto: `servir.js 9000`). Ctrl+C para parar.
`servir.js` no tiene dependencias y solo sirve archivos dentro de la carpeta del proyecto.

Si abres `index.html` con doble clic, el visor muestra el error de carga y la indicación de usar `servir.js`.

## 2. Qué hay en pantalla

| Zona | Función |
|---|---|
| **Batería** | Original (30 escenarios de `sim/bateria.js`), A carga útil, B motor degradado, C sensores (10 cada una, de `escenarios_ext.js`). |
| **Escenario** | Lista de la batería seleccionada. |
| **Pasada k** | P0 = sin acople (igual a la original), P1–P4 = `evolutivo/modelos/pasada_k.json` y `control_pasada_k.json`. |
| **Reproducir / Reiniciar / x1 x2 x4** | Una decisión = 0,1 s de simulación; x1 es tiempo real. |
| **Tres paneles** | Original (`modelo/red.json`), Acoplado (`red_soberana.js` restaurado desde el snapshot de la pasada) y Control (24 pesos en fine-tune directo). |
| **HUD por dron** | Distancia al objetivo (m), acción elegida, % del tiempo dentro de 1,5 m y estado. |
| **Mapa de calor** | Activación tanh racional de cada neurona para la observación de la decisión actual: 24 de la original, 24 + 24 del acoplado (las 24 del pool muestran las 8 habilitadas en P4; las demás aparecen rayadas como «no vivas»), 24 del control. |
| **Comprobación de R** | Recalcula el R de cada escenario de las 4 baterías para los 3 drones y lo compara con `bateria.*.porEscenario` del JSON. Se ejecuta al cargar y al cambiar de pasada. |

Acciones: `mantener`, `subir`, `bajar`, `izquierda`, `derecha` (mismo orden que el histograma de `experimento.js`).

## 3. Archivos

| Archivo | Función |
|---|---|
| `index.html` | Página. Usa `../../web/estilo.css`, `visor.css` y `../../web/escena.js` (la escena 3D, una instancia por dron). |
| `app.js` | Carga de datos, bucle de animación, mapa de calor y comprobación de R. |
| `simulacion.js` | Episodio paso a paso (`crearEpisodio`). Replica el bucle de `escenarios_ext.js simular()`: mismo orden, retardo y ruido de sensores. UMD. |
| `modelos.js` | Políticas de los tres drones. El acoplado usa `RS.forward` para la acción y lee los arrays del snapshot para las activaciones. UMD. |
| `puente.js` | Ya no se carga desde `index.html` y queda en disco sin usar (ver sección 4). |
| `servir.js` | Servidor estático sin dependencias. |
| `verificar_nodo.js` | Comprobación de R en Node, sin navegador. |
| `verificar_consola.js` | Comprobación en Chrome headless: errores de consola, excepciones, R en P0–P4, reproducción y captura. |
| `evidencia_headless.json` | Informe de la última ejecución de `verificar_consola.js`. |
| `evidencia_visor.png` | Captura de la última ejecución (P4, batería C, escenario 1, x2). |

Scripts cargados por el visor, en este orden: `three.min.js`, `fisica_ext.js`, `escenarios_ext.js`,
`sim/bateria.js`, `sim/red.js`, `red_soberana.js`, `web/escena.js`, `simulacion.js`, `modelos.js`, `app.js`.

## 4. Problema encontrado en un módulo (no editado)

**`escenarios_ext.js` no cargaba en el navegador tal como estaba.** Error exacto, reproducido con un contexto de navegador simulado:

```
TypeError: Cannot read properties of undefined (reading 'CONST')
```

Causa: `fisica_ext.js` en navegador publicaba solo `window.DronFisica`, pero `escenarios_ext.js` busca `raiz.DronFisicaExt` (línea 20). Esa variable no existía, así que `F` era `undefined`. En Node no pasaba, porque usa `require('./fisica_ext.js')`.

**Estado actual (corregido):** `fisica_ext.js` publica `window.DronFisicaExt` y `window.DronFisica` (líneas 40-41). `escenarios_ext.js` no cambió. `puente.js` ya no se carga desde `visor/index.html` y queda en disco sin usar: el visor carga sin él.

Otros avisos del entorno (no son errores del visor):
- `web/vendor/three.min.js` avisa de que los builds `build/three*.js` están obsoletos desde r150. Es el archivo compartido; no se toca.
- Chrome headless con SwiftShader muestra mensajes del driver «GPU stall due to ReadPixels». Son del driver, no del código.

## 5. Qué verifiqué y resultados

### 5.1 R calculado en el visor frente al JSON, sin navegador

```
tools/node/node.exe evolutivo/visor/verificar_nodo.js
```

Recalcula el R de los 60 escenarios (30 original + 3 × 10) para los 3 drones en P0–P4 y compara con
`resultados/pasada_k.json` (original: P0) y `resultados/control_pasada_k.json`, a 2 decimales.

- **900 / 900 escenarios coinciden** (5 pasadas × 3 drones × 60 escenarios).
- Ninguna combinación batería × dron sin coincidencias. Mínimo por combinación: 10 de 10.
- Diferencia máxima entre el R sin redondear y el JSON: 0,0033 pp (es el redondeo a 2 decimales del JSON).
- Acción del módulo `red_soberana` frente al cálculo propio de activaciones: **0 discrepancias en 137 600 decisiones** (P1–P4).

R medio por batería, visor = JSON (idénticos a 4 decimales) en P4:

| Batería | Original | Acoplado | Control |
|---|---|---|---|
| Original (30) | 99,8389 | 99,6778 | 99,6944 |
| A · carga útil | 70,1500 | 69,0333 | 71,1500 |
| B · motor degradado | 99,7500 | 99,2667 | 99,8500 |
| C · sensores | 25,7500 | 56,0333 | 70,9833 |

### 5.2 Chrome headless (sin errores de consola)

```
tools/node/node.exe evolutivo/visor/verificar_consola.js
```

Abre el visor, recorre P4, P0, P1, P2, P3 (cambiando el selector) y reproduce la batería C a x2.

- **Errores de consola: 0.** Excepciones no capturadas: 0.
- **Comprobación de R en pantalla: OK en P0, P1, P2, P3 y P4**, 180 / 180 escenarios en cada pasada (3 drones × 4 baterías × escenarios).
- Reproducción (batería C, escenario 1, x2), última ejecución: a los 3 s los tres drones han avanzado (original 1,07 m «subir»; acoplado 0,83 m «izquierda»; control 0,09 m «izquierda»). El mapa del acoplado tiene 32 de 48 celdas con color: las 24 originales y las 8 del pool habilitadas (P4). Las otras 16 son «no vivas» y quedan rayadas.
- Cifras de otra ejecución pueden variar en la reproducción (depende del tiempo real). La comprobación de R no varía: es determinista.
- Captura: `evidencia_visor.png`. Informe completo: `evidencia_headless.json`.

## 6. Límites

- **Dron acoplado y control en P0**: `evolutivo/modelos/` no tiene snapshot de P0. El visor usa `modelo/red.json`
  (pool vacío para el acoplado). Es equivalente porque el P0 de `resultados/` da las mismas cifras en ambos modelos.
- **Vista «superpuestos»**: no implementada. Los tres drones van lado a lado.
- **Comprobación de R**: compara el R por escenario y las medias. El JSON no guarda la secuencia de acciones, así
  que las acciones se comparan solo con el cálculo interno del acoplado (ver 5.1).
- **Activaciones**: son las de la observación que recibió la política. En la batería C es la observación retrasada
  y con ruido, no la real.
- **HUD antes de la primera decisión**: el % dentro aparece 0,0 % aunque el dron empiece en el objetivo, porque se
  cuenta por decisiones tomadas. El estado sí dice «dentro del radio».
- **Sin medida de olvido ni de crecimiento**: eso lo cubren `experimento.js` y los JSON de `resultados/`.
