# NOTAS · evolutivo/red_soberana.js (pool crecible sobre modelo/red.json)

Estado: tests en `evolutivo/test_red_soberana.js` → 15/15 pasan con `tools/node/node.exe`.
Ejecutar desde la carpeta del proyecto:

```
tools/node/node.exe evolutivo/test_red_soberana.js
```

Archivos de esta tarea: `evolutivo/red_soberana.js`, `evolutivo/config.json`, `evolutivo/test_red_soberana.js`, `evolutivo/NOTAS_red.md`.
No se ha tocado `sim/`, `modelo/`, `web/`, `tools/` ni `resultados/`.

## Estructura

| Bloque | Neuronas | Entrada | Salida | Vida |
|---|---|---|---|---|
| Original | 24 de `modelo/red.json` | 6 | 5 | nodo 5, ruta 10 (no se podan rutas) |
| Pool | 0 → 24 (de 4 en 4) | 6 (máscara por ruta) | 5 (máscara por ruta) | nodo 6, ruta 11 al nacer |

Total ≤ 48. Todo peso nuevo nace en 0 (y sesgo 0). Con pesos 0, `activar(0) = +0` y la suma no cambia.

## Equivalencia de ciclo con sovereign_growing_subword.py

1 ciclo = 1 llamada a `ciclo()` = 1 actualización de entrenamiento.

| Regla | Valor | Origen en la py |
|---|---|---|
| Ventana de uso | 200 | `WINDOW` |
| Conservación | cada 10 ciclos, uso ≥ 8 → vida +1 | `CONSERVE_INTERVAL`, conservación |
| Poda | p = 0,25 por cada ruta/nodo sin uso en esos 10 ciclos → vida −1 | `PRUNE_PROBABILITY` |
| Mutación | cada 200 ciclos, uso ≥ 120 → nodo +30, ruta +60 (una vez) | regla de mutación |
| Creación periódica | cada 50 ciclos, revive un nodo del pool habilitado | `CREATE_INTERVAL` |
| min_active | 4 (no se poda si quedan ≤ 4 activos) | `min_active` |
| Umbral de uso | 0,10 × máximo del ciclo | `tx = max(x.max()*0.10, 1e-12)` |

Diferencias deliberadas:
- Pesos nuevos = 0 (la py usa `normal(0, 0.18)`).
- La creación periódica revive un nodo ya habilitado y no abre capacidad. La capacidad solo crece con `crecer()`.
- Las rutas de las originales no se podan. Solo se podan nodos originales, con tope.
- En `crecer()` la neurona nueva tiene las 6 rutas de entrada y las 5 de salida con vida 11. La creación periódica usa la ruta de entrada y la de salida de mayor uso, como en la py.

## Crecimiento (`consider_growth`)

Reglas de `consider_growth` de la py (1394-1520), con constantes de `config.json`:
- Historial mínimo 4 (`estancamientoEvals`).
- Posponer si la validación mejora < −0,02 o el entrenamiento < −0,05.
- Estancado: mejora de validación < 0,01 y de entrenamiento < 0,01 en las últimas 4 evaluaciones, con presión de capacidad (activas ≥ 0,85 y usadas ≥ 0,70).
- O plateau persistente en 8 evaluaciones.
- Gracia de 8 evaluaciones tras cada crecimiento.

`val` es una pérdida: menor = mejor. Para un fitness ES que se maximiza, pasar por ejemplo `val = 1 − pctMedio`.

## Degradación gradual

Tasa por fase (`tasas.pool × tasas.originalesPorFase[fase]`):

| Fase | Factor | Tasa originales | Poda de originales |
|---|---|---|---|
| 0 | 0 | 0 | no |
| 1 | 0,1 | 0,1 | no |
| 2 | 0,25 | 0,25 | sí, tope 6 (25 % de 24) |
| 3 | 0,5 | 0,5 | sí, tope 6 |

Tasa del pool = 1,0. Pool vivo = 1,0. Pool muerto = 0.

## API exacta

```js
const RS = require('./evolutivo/red_soberana.js');   // Node
// Navegador: <script src="evolutivo/red_soberana.js"></script> → window.DronRedSoberana
const cfg = require('./evolutivo/config.json');
const red = require('./modelo/red.json');

RS.ENTRADAS            // 6
RS.SALIDAS             // 5
RS.activar(x)          // tanh racional de sim/red.js (recorte en ±3)

const p = RS.crear(red, cfg, semilla?);   // semilla opcional; por defecto cfg.semillas.red
```

Métodos de `p`:

| Método | Devuelve | Descripción |
|---|---|---|
| `forward(obs)` | `{ logits: number[5], accion: 0..4 }` | obs = 6 valores. Acumula el uso para `ciclo()`. Empates: el índice menor. |
| `ciclo(usos?)` | número de ciclo | Una actualización de vidas, poda, conservación, mutación y creación. `usos` = `{ entrada: N*6, salida: 5*N, nodo: N }` (uso medio por ciclo). Sin argumento usa la media de los `forward()` desde el último ciclo. |
| `crecer(historial?)` | `{ crecio, creadas, total, motivo }` | Añade 4 neuronas del pool solo si `consider_growth` lo permite y no se pasa de +24. Sin historial usa el último. |
| `consider_growth(historial)` | `{ permitido, motivo, diagnostico }` | `historial = [{ train, val }, ...]` en orden de evaluación. Guarda el historial para `crecer()`. |
| `avanzarFase()` | `{ fase, avanzo, tasaOriginales }` | Sube una fase (0 → 1 → 2 → 3). |
| `pesosPlasticos()` | `number[581]` | Orden: W1 (48×6), b1 (48), W2 (5×48), b2 (5). Índices de W1: `k*6+i`. Índices de W2: `j*48+k`. |
| `tasasPlasticas()` | `number[581]` | Tasa por parámetro (según fase y vida de la neurona). Para ES: multiplicar el ruido por esto. |
| `setPesosPlasticos(vec)` | número de parámetros aplicados | Solo aplica los que tienen tasa > 0. Las originales en fase 0 no cambian. |
| `distanciaOriginales()` | número | Distancia L2 relativa de los pesos originales frente a `red.json`. |
| `originalesVivas()` | número | Neuronas originales con vida de nodo > 0 (de 24). |
| `estado()` | objeto | Ciclo, fase, tasas, habilitadas, activas, originales vivas, podas, crecimientos, distancia y contadores. |
| `snapshot()` | objeto JSON | Estado completo, incluido el RNG. |
| `cargar(snap)` | — | Restaura un snapshot. Valida dimensiones. |
| `reiniciarUso()` | — | Vacía los acumuladores de `forward()`. |
| `dimensiones` | `{ entradas, salidas, originales, maxNuevas, totalMax }` | Propiedad, no método. |
| `longitudPlasticos` | `581` | Propiedad. |

Contadores de `estado().contadores`:
`conservados_nodos`, `conservados_rutas`, `podadas_nodos`, `podadas_rutas`, `creados_nodos`, `creados_rutas`, `mutados_nodos`, `mutados_rutas`.

## config.json

Secciones:
- `red`: originales (24), pool inicial (0).
- `limites`: máximo nuevas (24), paso (4).
- `reglas`: ventana, umbral de uso, min_active, conservación, poda, creación, vidas iniciales, mutación.
- `crecimiento`: constantes de `consider_growth`.
- `fases`: fase inicial, tope de poda (0,25).
- `tasas`: tasa del pool, factores por fase.
- `semillas`: red (42), offset de reglas (77777, como la py), ES (7), baterías (20261204 entreno, 20261205 validación).
- `es`: población 64, σ 0,1, lr 0,02, escenarios, penalización, etc. Igual que `sim/entrenar.js` (DEF).
- `baterias`: rangos de `generarEscenarios()` de `sim/entrenar.js`.
- `modo_rapido`: propuesta para pruebas (no existe todavía en el proyecto; no calibrada). `activo: false`.

El módulo valida todas las claves al crear y rechaza config incompleta.

## Verificación

- Sin entrenar: 10 000 logits comparados con `sim/red.js` → 0 diferencias bit a bit (`Object.is`).
- Crecer 4 → 24 neuronas: salida idéntica bit a bit tras cada etapa.
- Poda del pool (1200 ciclos sin uso) tras crecer: salida idéntica bit a bit.
- Límite +24: 6 crecimientos de 4, total 48, y un séptimo crecimiento rechazado.
- Tope de poda: fase 2, 3000 ciclos sin uso → 6 originales podadas (tope exacto), 18 vivas. Nunca más de 6.
- Fases 0 y 1: 0 originales podadas (24 vivas tras 3000 ciclos sin uso).
- Poda y creación del pool activas: 1200 ciclos sin uso con 8 neuronas de pool → 26 nodos podados y 30 revividos.
- Determinismo: dos ejecuciones con la misma semilla dan el mismo snapshot y la misma salida.
- Snapshot/cargar: evolución posterior idéntica.
- Solo `+ − × ÷ sqrt` y la tanh racional. Sin `Math.random`, `exp` ni `log`.

## Métodos añadidos para la degradación programada (experimento interno)

Aditivos: no cambian `forward()`, `ciclo()` ni el comportamiento por defecto. Los usa `experimento.js --degradacion`.

| Método | Devuelve | Descripción |
|---|---|---|
| `activaciones(obs)` | `number[48]` | Activación h de todas las neuronas para una observación. No acumula uso. |
| `originalViva(k)` | boolean | Original `k` (0..23) con vida de nodo > 0. |
| `normaSalidaOriginal(k)` | número | Norma L2 de la columna de salida de la original `k` (W2). |
| `normaRelativaOriginal(k)` | número | Esa norma dividida por la inicial de `red.json`. |
| `atenuarOriginal(k, factor)` | número | Multiplica por `factor` los pesos de salida de la original viva `k`. Devuelve la norma relativa. |
| `podarOriginal(k)` | boolean | Poda la original `k` con el mismo contador (`podasOrig`) y tope que `ciclo()`. Devuelve false si ya está podada, si se alcanzó el tope o si quedan ≤ `minActive` activos. |

Parámetros en `config.json` → `degradacion`: `desdePasada` 2, `factor` 0,5, `umbralNormaRelativa` 0,05, `maxOriginalesPorPasada` 2. El tope total sale de `fases.topeOriginalesPodadasFrac` (6).

Con el factor 0,5 y el umbral 0,05, una original se poda en la quinta atenuación (0,5⁵ = 0,031 < 0,05; 0,5⁴ = 0,0625 > 0,05).

Flags de `experimento.js`: `--degradacion`, `--semilla N` (desplaza `semillas.red` y `semillas.es` en N; 0 por defecto) y `--salida <dir>` (relativo a `resultados/`; rechaza rutas absolutas, `..`, la raíz, los nombres `rapido` y `sin_replay`, y los destinos con `resumen.json` existente).
