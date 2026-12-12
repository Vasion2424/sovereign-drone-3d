# Escenarios extendidos (A, B, C) — API y notas

Archivos de esta carpeta:

| Archivo | Qué es |
|---|---|
| `escenarios_ext.js` | Generación de escenarios, baterías fijas, simulación con retardo/ruido y batería original con la misma interfaz. UMD (Node y navegador). |
| `fisica_ext.js` | Copia de `sim/fisica.js` con 4 ganchos opcionales (ver «Diff con la física original»). |
| `test_escenarios.js` | 18 pruebas. Ejecutar con `node evolutivo/test_escenarios.js`. |
| `NOTAS_escenarios.md` | Este documento. |

`sim/` no se modifica. La física original no se edita: el sistema nuevo usa su propia copia.

## Por qué hay una copia de la física

El plan pedía envolver `sim/fisica.js` sin editarlo. Eso no es posible para dos de los tres escenarios:

- **A (carga útil):** cambiar `CONST.masa` antes de crear el sim sí funciona, pero `CONST` es global y compartido. Además, el desplazamiento del centro de masa no existe en el modelo (el dron es una masa puntual 2D). Hace falta una fuerza lateral que el original no tiene.
- **B (motor degradado):** empuje y fuerza lateral asimétricos requieren cambiar `integrar()`, que es interna al cierre de `crearSim`.

Por eso se aplicó el plan de respaldo: copia en `fisica_ext.js` con cambios mínimos y ganchos neutros.

## Diff con la física original

Único cambio de código respecto a `sim/fisica.js` (la cabecera de `fisica_ext.js` lo documenta también):

1. `crearSim(escenario, semilla, perturb)`: tercer argumento opcional `perturb` con los campos:
   - `masaFactor` — multiplicador de la masa en seco (carga útil).
   - `fxCM` — fuerza lateral constante en N (desplazamiento del centro de masa).
   - `latSide` — −1 o +1, lado con motor degradado; 0 = sin asimetría lateral.
   - `latEta` — fracción de fuerza lateral en el lado degradado.
   - `empujeArriba` — fracción de Δempuje al subir (1 = original).
2. `integrar`: `m = CONST.masa·masaFactor + agua` (antes `CONST.masa + agua`).
3. `integrar`: `fy` usa `Δempuje·aY·(aY>0 ? empujeArriba : 1)`. El término de hover sigue siendo `CONST.masa·g`: el empuje nominal no cambia con la carga.
4. `integrar`: `fx = eff·F·aX·gLat + fxCM`, con `gLat = latEta` si `aX·latSide > 0`, si no 1.
5. `estado().masa` refleja la masa de carga útil.

Con `perturb` nulo o `{}` el resultado es bit a bit igual al original. Lo verifica la primera prueba (30 escenarios, trayectoria completa comparada con `===`).

## API de `escenarios_ext.js`

### `generar(tipo, semilla)` → escenario

`tipo` ∈ {`'A'`, `'B'`, `'C'`}. Devuelve:

```
{ id, tipo, nombre, grupo, semilla, duracion: 60, objetivo: {x:0, y:10},
  vientoMedio, turbulencia, rafagas, lluvia,   // entorno base, mismo formato que sim/bateria.js
  perturb,      // ganchos de fisica_ext.js (null para C)
  sensores,     // {retardo, ruido}; {0, 0} para A y B
  parametros }  // valores sorteados, para documentar
```

Orden de sorteo fijo: primero el entorno base, luego los parámetros del tipo. Mismas semillas, mismo escenario.

| Tipo | Sorteo desde la semilla | Rango |
|---|---|---|
| A | masa `masaFactor` | 1.35–1.50 (+35–50 %) |
| A | desplazamiento del CM `d` | ±0.03–0.06 m → `fxCM = m·g·d/0.25` |
| B | lado degradado | izquierda o derecha |
| B | `η` (empuje arriba y lateral en el lado degradado) | 0.60–0.75 |
| C | retardo | 2 o 3 decisiones (0.2–0.3 s) |
| C | σ del ruido en ex, ey, vx, vy | 0.01–0.03 (normalizado; 0.2–0.6 m y 0.1–0.3 m/s) |

Entorno base (todos los tipos): viento medio |wx| 6–14, wy −6…6, turbulencia 0.3–2.0, ráfagas 0–0.6/s con 30 % sin ráfagas, lluvia 0 (40 %) o 0.5–1. Son los mismos rangos que `sim/entrenar.js` y la batería original.

### `baterias()` → `{A, B, C}`

Cada una con 10 escenarios de 60 s. Semillas fijas:

- A: 5 100 101 … 5 101 009 (paso 101)
- B: 5 200 101 … 5 201 009
- C: 5 300 101 … 5 301 009

Comprobado por prueba: sin repetidos entre las 30, sin coincidir con la batería original (`1000 + 37·id`, rango 1037–2110) ni con las semillas de entrenamiento y validación de `sim/entrenar.js` (rango 100000–999999, replicadas en la prueba).

### `muestrasEntrenamiento(tipo, n, semillaBase)` → array de `n` escenarios

Semillas sorteadas desde `semillaBase` en el rango 6 000 000–6 999 999. Sin repetidos dentro de la llamada. Determinista. Pensado para ES.

### `simular(politica, escenario, opciones)` → resultado

- `politica(obs)` recibe el vector de 6 valores que devuelve `sim.observar()` (con retardo y ruido si el escenario los tiene) y devuelve una acción 0–4. Una acción fuera de 0–4 lanza error.
- Devuelve:
  - `pct` — % de decisiones con distancia ≤ 1.5 m de P=(0,10), medido antes de cada decisión. Choque o salida: el resto del episodio cuenta como fuera (el denominador son las 600 decisiones).
  - `choque`, `fuera` — booleanos.
  - `accionesHist` — array de 5 fracciones (0–1), en orden 0 mantener, 1 subir, 2 bajar, 3 izquierda, 4 derecha. Suma 1.
  - `errorMedio` — distancia media a P en metros, sobre las decisiones medidas (estado real, no observación).
  - `jitter` — fracción de decisiones en que la acción cambia respecto a la anterior.
  - `id`, `grupo`, `pasosDentro`, `pasosTotal`.

Retardo: la política recibe la observación de hace `retardo` decisiones. Al inicio, las primeras decisiones reciben la primera observación. Ruido: gaussiana Irwin–Hall sobre ex, ey, vx, vy (no sobre aX, aY), con clamp a [−1, 1].

El ruido usa su propio PRNG, semilla `semilla·31 + 17`. Es determinista.

### `bateriaOriginal(politica, opciones)` → array de 30

Misma interfaz que `simular`. Lee `sim/bateria.js`, así que sólo funciona en Node. Usa `fisica_ext.js` sin perturbación.

### `resumir(resultados)` → `{n, promedio, minimo, choques, salidas}`

## Verificación

Ejecución de `test_escenarios.js` (2026-12-12, Node v26.14.0): **18 de 18 pruebas pasan** (18 líneas `OK`, código de salida 0). La salida completa no se incluye en el paquete.

- Física extendida sin perturbación = `sim/fisica.js`, trayectoria completa bit a bit en las 30 escenarios originales.
- Batería original con la red de `modelo/red.json`: **99,84 %**, 0 choques, mínimo 97,17 %. Igual que `sim/evaluar.js --ctrl red`, escenario a escenario.
- Retardo: la política recibe exactamente la observación de hace 2 decisiones.
- Ruido: desviación media de 0.005–0.05 en normalizado (la prueba exige un valor intermedio, no cero).
- Masa, asimetría lateral, asimetría vertical y fuerza de CM: efectos comprobados con valores aislados.
- Sin `Math.random` en los dos módulos nuevos (prueba por texto).
- Determinismo: dos ejecuciones dan el mismo JSON.

### Resultados de las baterías con la red (no son umbrales)

Con la red original, sin reentrenar:

| Batería | Promedio red | Mínimo | Choques (de 10) | Promedio sinControl |
|---|---|---|---|---|
| A — carga útil | 70.15 % | 5.83 % | 5 | 1.52 % |
| B — motor degradado | 99.75 % | 98.67 % | 0 | 2.77 % |
| C — sensores (retardo + ruido) | 25.75 % | 3.17 % | 5 | 2.48 % |

Lectura: la red original aguanta casi sin pérdida el motor degradado en este modelo. Una explicación posible es que la asimetría de 60–75 % no basta para salir del rango que la red ya usa, pero no lo he comprobado. Con carga útil y con retardo/ruido sí cae, y con choques. Son números razonables: no son 0 % ni 100 % en todos los escenarios, y el sinControl queda en 1.5–3 %.

## Supuestos y límites

- **Desplazamiento del CM:** modelado como fuerza lateral constante `m·g·d/BRAZO`, con `BRAZO = 0.25 m`. Es un supuesto, no un dato medido: el modelo no tiene par ni rotación.
- **Motor degradado:** la asimetría se modela como ganancia menor en un sentido lateral y en el empuje hacia arriba. El hover no cambia. El modelo no reparte empuje entre motores.
- **Entorno base:** interpreto «viento y lluvia base como en la original» como los mismos rangos de la batería original, sorteados por semilla. No son las 30 configuraciones exactas.
- **Sensores:** el retardo y el ruido sólo afectan a la política, no a la física. Los números de `errorMedio` y `pct` usan el estado real.
- **Uso en entrenamiento:** `muestrasEntrenamiento` está preparado para ES, pero no se ha usado en ningún entrenamiento todavía.

## Relación con las tareas del proyecto

- `sim/` no se tocó.
- `modelo/`, `web/`, `tools/` y `resultados/` no se tocaron.
- La red original no se reentrenó: sólo se evaluó.
