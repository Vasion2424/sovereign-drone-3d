# evolutivo/ · acople de un pool crecible sobre la red entrenada del dron

## 1. Qué es y qué contiene

Esta carpeta prueba si las reglas de crecimiento y degradación de `sovereign_growing_subword.py` sirven para
añadir capacidad a la red ya entrenada del dron (`modelo/red.json`) sin borrar lo que sabe. La red original
no se reentrena fuera de este experimento y no se modifica ningún archivo de `sim/`, `modelo/`, `web/`,
`tools/` ni `resultados/` original.

Estructura de `evolutivo/`:

| Archivo / carpeta | Función |
|---|---|
| `red_soberana.js` | Pool crecible sobre las 24 neuronas originales. Reglas de vida, poda, conservación, mutación, creación, `consider_growth`, fases de plasticidad. UMD (Node y navegador). |
| `config.json` | Todas las constantes: límites, reglas, crecimiento, fases, tasas, semillas, parámetros de ES, baterías y `modo_rapido`. |
| `escenarios_ext.js` | Escenarios A (carga útil), B (motor degradado) y C (sensores con retardo y ruido), baterías fijas y simulación. |
| `fisica_ext.js` | Copia de `sim/fisica.js` con 4 ganchos opcionales. Sin perturbación es bit a bit igual al original. |
| `experimento.js` | Arnés de pasadas P0–P4 con matriz R, olvido, BWT/FWT y control sin acople. |
| `test_red_soberana.js` | 15 pruebas de `red_soberana.js`. |
| `test_escenarios.js` | Pruebas de `escenarios_ext.js` y `fisica_ext.js`. |
| `LEYES_CRECIMIENTO.md` | Equivalencia de las reglas de `sovereign_growing_subword.py` con el código. |
| `NOTAS_red.md` | API y verificación de `red_soberana.js`. |
| `NOTAS_escenarios.md` | API, supuestos y resultados de las baterías A, B y C. |
| `BITACORA.md` | Bitácora del experimento completo (modo con replay). Se escribe al ejecutar `experimento.js` sin `--rapido`. |
| `resultados/` | Salidas. `rapido/` para el modo rápido, `rapido/sin_replay/` para el rápido sin replay, `completo.log` para el log del completo. |
| `modelos/` | Modelos guardados por pasada (`rapido/`, `sin_replay/` según el modo). |

## 2. Comandos

Todos se ejecutan desde la raíz del proyecto (`<PROYECTO>`) con el Node incluido:

```
tools/node/node.exe evolutivo/test_red_soberana.js
tools/node/node.exe evolutivo/test_escenarios.js
tools/node/node.exe evolutivo/experimento.js --rapido
tools/node/node.exe evolutivo/experimento.js --rapido --sin-replay
tools/node/node.exe evolutivo/experimento.js
tools/node/node.exe evolutivo/experimento.js --sin-replay
```

| Comando | Modo | Replay | Salida |
|---|---|---|---|
| `... --rapido` | rápido | sí (50 %) | `resultados/rapido/`, `modelos/rapido/`, `resultados/rapido/BITACORA.md` |
| `... --rapido --sin-replay` | rápido | no | `resultados/rapido/sin_replay/`, `modelos/rapido/sin_replay/` |
| `...` (sin flags) | completo | sí (50 %) | `resultados/`, `modelos/`, `evolutivo/BITACORA.md` |
| `... --sin-replay` | completo | no | `resultados/sin_replay/`, `modelos/sin_replay/` |

Cualquier argumento distinto de `--rapido` y `--sin-replay` hace que el script falle.

Advertencia: el modo rápido escribe en `resultados/rapido/` y el completo en `resultados/` y `evolutivo/BITACORA.md`.
No ejecutar dos experimentos a la vez sobre las mismas carpetas de salida. El log `resultados/completo.log` de la
ejecución en segundo plano lo genera el lanzador, no el script.

## 3. Tiempos

Medidos en esta máquina (Windows 10, Node incluido en `tools/node/`):

| Modo | Con replay | Sin replay |
|---|---|---|
| Rápido (`--rapido`) | 39,6 s | 42,4 s |
| Completo | ≈ 50,6 min (estimado) | ≈ 56 min (estimado) |

Los tiempos del completo son estimaciones a partir de la ejecución en segundo plano en curso. Los del rápido
son medidos.

## 4. Salida de los tests (ejecutados el 2026-12-04)

`test_red_soberana.js`: **15 de 15 pruebas pasan** (código de salida 0). Cubre equivalencia bit a bit con
`sim/red.js` sin entrenar, crecimiento con salida idéntica, límite +24 (total ≤ 48), `consider_growth`,
tope de poda (6 de 24), protección de originales en fases 0 y 1, determinismo, snapshot, vector plástico de
581 parámetros, distancia L2 relativa y validación de config.

`test_escenarios.js`: **18 comprobaciones OK** impresas, código de salida 0. Cubre física extendida igual a
`sim/fisica.js` en 30 escenarios, batería original con la red (99,84 %), tamaño y semillas de A/B/C,
retardo de 2 decisiones, ruido, efectos de masa, motor degradado y CM, ausencia de `Math.random` y
determinismo. Con la red original, sin entrenar:

| Batería | Promedio red | Mínimo | Choques (de 10) | Promedio sinControl |
|---|---|---|---|---|
| A — carga útil | 70,15 % | 5,83 % | 5 | 1,52 % |
| B — motor degradado | 99,75 % | 98,67 % | 0 | 2,77 % |
| C — sensores | 25,75 % | 3,17 % | 5 | 2,48 % |

## 5. Cómo leer la salida de `experimento.js`

Cada pasada (P0 evaluación inicial; P1 entrena en A; P2 en B; P3 en C; P4 vuelve a la original) imprime:

- **Matriz R**: % del tiempo a ≤ 1,5 m del objetivo (0, 10), media por batería (original, A, B, C), para
  el acoplado y para el control. P0 debe dar lo mismo en ambos.
- **Olvido (pp)**: caída de R de cada tarea tras la pasada, respecto a su valor anterior. Positivo = pierde;
  negativo = gana. Se muestra para acoplado y control.
- **BWT / FWT** (al final, en `Resumen BWT / FWT`): BWT = cambio medio de las tareas ya vistas al terminar
  todas las pasadas; FWT = rendimiento en una tarea antes de entrenarla, frente a la referencia. Ver límites.
- **Control sin acople**: los 24 pesos originales en fine-tune directo (sin pool, sin fases, sin poda). Sirve
  de comparación: si el acoplado no olvida menos que el control, el acople no aporta.
- **Crecimiento y poda**: eventos, neuronas originales vivas, neuronas del pool vivas, podas de originales
  (tope 6) y contadores de conservación/creación.
- **Distancia L2 relativa** a `red.json` (0 = sin cambio).
- **Choques, error medio, jitter, histograma de acciones** por pasada.

Archivos generados: `BITACORA.md` (narrativa con hipótesis, resultado y conclusión automática por pasada),
`resultados/` (salidas por pasada) y `modelos/` (snapshots de los modelos tras cada pasada).

Las conclusiones automáticas son descriptivas. Lo que se afirme sobre el efecto del acople debe contrastarse
con la matriz R y con el control.

## 6. Límites de diseño

- **+24 neuronas como máximo**: el pool puede crecer de 4 en 4 hasta 24 neuronas nuevas (total 48). Un séptimo
  crecimiento se rechaza.
- **Tope de poda del 25 %**: como máximo 6 de las 24 originales pueden podarse (`fases.topeOriginalesPodadasFrac`).
  Solo desde la fase 2.
- **Fases de plasticidad**: 0 (originales protegidas, tasa 0), 1 (originales al 0,1 del pool), 2 (0,25, con poda
  de originales permitida), 3 (0,5). La tasa del pool es 1,0.
- Los pesos nuevos nacen en 0, así que crecer no cambia la salida.

## 7. Limitaciones conocidas

- **Una sola semilla** (`semillas.red = 42`, `semillas.es = 7`). Los resultados no tienen barras de error.
- **10 escenarios por batería** (A, B, C) y 30 en la batería original. Las diferencias de pocos puntos no son
  concluyentes.
- **FWT con referencia inflada**: el FWT (≈ 65 pp en ambos modelos) está inflado por la referencia usada, así que
  no sirve para comparar transferencia entre acoplado y control.
- **`config.modo_rapido.activo` no se lee**. El modo rápido lo decide el flag `--rapido`, no el campo `activo`
  (que está en `false`). Los valores de `modo_rapido` sí se aplican cuando se usa el flag.
- **Motor degradado**: la red original ya aguanta casi sin pérdida la batería B (99,75 %). La causa no está comprobada.
- **Sensores**: retardo y ruido afectan solo a la política, no a la física.
- **Desplazamiento del CM** modelado como fuerza lateral constante (supuesto, no medido).
- Los tiempos del completo son estimaciones.

## 8. Flags

Flags que acepta `experimento.js` además de `--rapido` y `--sin-replay` (se combinan con ellos):

| Flag | Valor | Efecto |
|---|---|---|
| `--semilla N` | entero 0–1000000 | Desplaza `semillas.red` y `semillas.es` en N. Con `0` (por defecto) no cambia nada. |
| `--salida <dir>` | nombre relativo | Escribe en `evolutivo/resultados/<dir>/` (`BITACORA.md`, `resumen.json`, `pasada_*.json`, `control_pasada_*.json`) y `modelos/` dentro de esa carpeta. |
| `--degradacion` | — | Solo acoplado. Desde P2 atenúa (×0,5) en cada evaluación la original viva de menor utilidad (abs(w_salida) · media abs(activación) sobre las baterías de replay). Máximo 2 originales distintas por pasada. Si su norma baja del 5 % de la inicial, se poda. Tope total 6 (25 %). |

Reglas de `--salida`: rechaza rutas absolutas, `..`, `.` (la raíz de `resultados/`), los nombres reservados
`rapido` y `sin_replay`, y cualquier destino que ya tenga `resumen.json` (no sobrescribe).

**ADVERTENCIA:** sin `--salida`, `experimento.js` sobrescribe `evolutivo/resultados/`, `evolutivo/BITACORA.md` y
`evolutivo/modelos/` (o sus subcarpetas `rapido/` y `sin_replay/`). Usa siempre `--salida` para corridas nuevas.

Ejemplos (desde la raíz del proyecto):

```
tools/node/node.exe evolutivo/experimento.js --rapido --salida mi_rapido
tools/node/node.exe evolutivo/experimento.js --rapido --degradacion --salida mi_rapido_deg
tools/node/node.exe evolutivo/experimento.js --rapido --semilla 1 --salida mi_rapido_s1
```

Tiempos:

| Corrida | Tiempo |
|---|---|
| `--rapido` | 40 s (medido) |
| `--rapido --degradacion` | 62 s (medido) |
| Completo | ≈ 52 min (estimado) |

Resultado de la degradación en el rápido (`--rapido --degradacion`): 15 atenuaciones en total, 3 podas (neuronas
originales 7, 0 y 2) y R de la red original entre 99,69 % y 99,81 %.

**Métricas añadidas**

- `FWT_vsP0`: FWT con referencia no inflada. Compara R antes de entrenar cada tarea (fila P(k−1)) con R0, la R de la
  red original en P0 para la misma batería. Aparece en el resumen para acoplado y control (pp).
- `R_porEscenario`: R desglosada por escenario de cada batería (original, A, B, C), en `pasada_*.json` y
  `control_pasada_*.json`. Permite ver qué escenarios concretos fallan, no solo la media.

## Cambios ola 3

**Correcciones de errores E1–E3 en `experimento.js`**

- `matrizOlvido` devuelve `null` cuando faltan datos (antes daba valores sin sentido, p. ej. 70,15 o −72,18 con dato ausente).
- `BWT`, `FWT` y `FWT_vsP0` restan de forma tolerante a `null`: si falta un dato, el resultado es `null` y no un valor contaminado.
- `resumirTarea` con `n = 0` devuelve `null` en vez de `Infinity` o `NaN`.

**Nuevo flag `--tarea <ID>`.** Identifica la tarea en el resumen. Sin el flag, el campo `tarea` queda en `null`.

**Exports para pruebas.** `experimento.js` exporta `matrizOlvido`, `metricasModelo` y `resumirTarea`. `main()` solo se ejecuta si el archivo se lanza directamente (`require.main === module`), así que se puede hacer `require` sin lanzar el experimento.

**Test nuevo: `evolutivo/test_errores_e1_e3.js`.** Tiene 9 pruebas. Antes de los cambios fallaban 6; ahora pasan 9/9.

```
tools/node/node.exe evolutivo/test_errores_e1_e3.js
```

**Física para navegador.** `fisica_ext.js` publica `window.DronFisicaExt` y `window.DronFisica`. `escenarios_ext.js` no cambió. Con esto `visor/puente.js` ya no es necesario y se quitó de `evolutivo/visor/index.html`.

**Comparación con resultados anteriores.** `resultados/rapido` es anterior a los flags, así que no se puede comparar literalmente con la salida actual. La regresión se hizo como A/B entre el código previo y el nuevo: 0 diferencias de resultado y 8/8 snapshots iguales.

## Olvido catastrófico con aterrizaje suave (experimento interno)

Tarea nueva que contradice la original: descender desde el punto objetivo hasta el suelo y posarse sin golpe.
Entrena la red acoplada (`red_soberana.js`) y la de control (24 pesos originales en fine-tune directo) SOLO con
aterrizaje, sin replay de la tarea original, con las mismas semillas y la misma ES. Script: `olvido_aterrizaje.js`;
batería y métrica de aterrizaje: `tarea_aterrizaje.js`.

Comandos (desde la raíz del proyecto; `--salida` es obligatorio y debe ser un directorio nuevo):

```
tools/node/node.exe evolutivo/olvido_aterrizaje.js --rapido --pasadas 5 --generaciones 40 --semilla 0 --salida olvido_aterrizaje_s0
tools/node/node.exe evolutivo/olvido_aterrizaje.js --rapido --pasadas 5 --generaciones 40 --semilla 1 --salida olvido_aterrizaje_s1
tools/node/node.exe evolutivo/olvido_aterrizaje.js --rapido --pasadas 5 --generaciones 40 --semilla 2 --salida olvido_aterrizaje_s2
```

Tests:

```
tools/node/node.exe evolutivo/test_red_soberana.js      # 15/15
tools/node/node.exe evolutivo/test_escenarios.js        # 18 OK
tools/node/node.exe evolutivo/test_errores_e1_e3.js     # 9/9
```

Resultados en `evolutivo/resultados/olvido_aterrizaje_s0`, `_s1`, `_s2` (resumen y pasadas de ambas redes).
Bitácora de la confirmación del olvido y de los intentos: `evolutivo/resultados/olvido_aterrizaje_BITACORA.md`.
