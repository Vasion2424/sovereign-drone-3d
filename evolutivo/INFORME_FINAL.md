# INFORME FINAL · experimento interno · Acople de un pool crecible sobre la red entrenada del dron

- **Tarea:** experimento interno · **Fecha:** 2026-12-04
- **Proyecto:** `<PROYECTO>` · carpeta `evolutivo/`
- **Estado:** proyecto cerrado con los resultados disponibles. **VALIDACIÓN CON 5 SEMILLAS PENDIENTE.** Las corridas largas de la Ola 3 se cancelaron por orden del Operador. Los directorios `sem*/` y `deg*/` no están verificados y no se usan para ninguna conclusión.

**Convenciones**

- *Acoplado* = `modelo/red.json` con el pool crecible de `red_soberana.js` encima.
- *Control* = los mismos 24 pesos originales en fine-tune directo, sin pool.
- P0 = red original sin entrenar en tarea. P1 = entrena A, P2 = entrena B, P3 = entrena C, P4 = vuelve a la original.
- Rendimiento = % del tiempo a ≤ 1,5 m del objetivo, media por batería. La diferencia entre modelos se da en puntos porcentuales (pp).
- Fuente prioritaria en caso de discrepancia: `analisis/ANALISIS_RED.md` (verificado por Matemáticas). Después, `resultados/resumen.json` y `BITACORA.md`. Las discrepancias están en la sección 6.
- Los valores marcados **(calculado)** son operaciones aritméticas sobre cifras de las fuentes; el Anexo A indica de dónde sale cada una.

---

## 1. Resumen ejecutivo

- **La red original se conserva.** En P0 el acoplado y el control dan lo mismo, y el pool vacío reproduce `red.json` bit a bit en 148 282 entradas. En P4 la batería original queda en 99,68 % (acoplado) y 99,69 % (control), frente a 99,84 % de partida.
- **No hay olvido catastrófico en la original.** Su cambio neto entre P0 y P4 es de −0,16 pp (acoplado) y −0,14 pp (control). Por pasada, la caída máxima es de 0,20 pp.
- **El olvido se concentra en la tarea A.** Tras P3 y P4, A pierde entre 3,5 y 4,2 pp en ambos modelos. No hay una diferencia consistente entre acoplado y control.
- **Experimento de aterrizaje suave (sin replay, 3 semillas, modo rápido).** El control olvida 32,28 ± 13,91 pp de la batería original y el acoplado 0,80 ± 0,94 pp. El acoplado olvida menos en 3/3 semillas, pero p = 0,052 (no significativo al 5 %) y aprende menos aterrizaje, así que el menor olvido no se atribuye solo a las leyes de crecimiento.
- **C es la única tarea con aprendizaje claro y con diferencias significativas.** En P4, el acoplado alcanza 56,03 % y el control 70,98 %. La diferencia es significativa en P3 y P4 tras corrección de Holm (p = 0,016 en ambas). El control aprende C mejor que el acoplado.
- **La FWT guardada está inflada.** Su valor (61,18 pp acoplado, 64,39 pp control) mide la ventaja sobre una política que no hace nada. Con referencia P0 es −1,78 pp (acoplado) y +1,43 pp (control).
- **El resultado en C no es robusto.** La corrida rápida con replay da el orden contrario en P4 (acoplado 34,67 %, control 32,27 %). La corrida rápida sin replay vuelve a dar ventaja al control (19,80 % frente a 45,03 %).
- **El límite de crecimiento no es el 24→32 propuesto.** Lo implementado es crecer de 4 en 4 hasta 24 neuronas nuevas (tope 48). En la corrida completa el pool llegó a 8 neuronas habilitadas (total 32) con dos expansiones.
- **Lo que no está verificado:** la validación con 5 semillas (pendiente), la función `ciclo()` (no cubierta por las pruebas de preservación), y la degradación programada (solo en la corrida rápida).

---

## 2. Leyes de `sovereign_growing_subword` y su acople al MLP 6→24→5

### 2.1 Qué se tomó de `sovereign_growing_subword.py`

Fuente: `LEYES_CRECIMIENTO.md` §3 y §4.2; implementación en `red_soberana.js` según `NOTAS_red.md`.

| Ley (id en LEYES) | Regla en sgs | Traducción en `red_soberana.js` |
|---|---|---|
| V1–V2 · uso por tick y conservación | Uso > 10 % del máximo del tick. Conservación cada 10 ticks con ≥ 8 usos → vida +1 | `ciclo()`: 1 ciclo = 1 actualización. Conservación cada 10 ciclos, ≥ 8 usos |
| V6–V8 · poda | Probabilidad 0,25 por evento sin uso; mínimo 4 activos | Igual. Las rutas de las originales no se podan; los nodos originales tienen tope de 6 |
| V10–V12 · mutación | Uso ≥ 120 en ventana de 200 → +30 (nodo) / +60 (ruta) | Implementada. **0 mutaciones** en todas las pasadas |
| V13–V16 · creación | Cada 50 ticks, reviven nodos inactivos | Revive un nodo del pool **ya habilitado**; no abre capacidad. Pesos nuevos a **0** (sgs usa N(0; 0,18); diferencia deliberada, `NOTAS_red.md`) |
| G1 · presión de capacidad | Activas/capacidad ≥ 0,85 y uso reciente ≥ 0,70 | Igual, sobre las neuronas del MLP |
| G2–G8 · crecimiento | Historial ≥ 4; posponer si mejora de validación < −0,02 o de entrenamiento < −0,05; estancamiento o meseta de 8 evaluaciones; gracia de 8 evaluaciones | `consider_growth()` con las mismas constantes (`config.json`) |
| G12 · escalones de anchura | 48, 64, luego ×1,5 | **Sustituido**: +4 neuronas por expansión, hasta +24 |
| R1 · replay | Mezcla 50/50 fija | Igual: 5 de la tarea actual + 5 de replay (`loteEntrenamiento` en `pasada_k.json`) |
| S3 · tolerancia de retención | Penaliza una caída > 10 % frente al mejor | No implementada como penalización. El olvido se mide con la matriz R (sección 3.b) |
| S5–S11 · parada | 30 evaluaciones sin mejora; 6 expansiones sin éxito | No hay parada automática: cada pasada tiene 50 generaciones fijas |

**No aplicables al MLP** (`LEYES_CRECIMIENTO.md` §4.2): contexto, atención, cabezas, vocabulario BPE, embeddings, LayerNorm, conexiones residuales, `d_model` y profundidad.

**Riesgo R1 de LEYES** (cambio de activación GELU → tanh racional): no se materializó. La red usa la tanh racional de `sim/red.js` y la salida es idéntica bit a bit (10 000 logits, `NOTAS_red.md`).

### 2.2 Arquitectura acoplada

| Elemento | Valor | Fuente |
|---|---|---|
| Entradas | 6: `[ex, ey, vx, vy, ax, ay]` | `LEYES_CRECIMIENTO.md` §4.1 |
| Ocultas originales | 24, tanh racional con recorte en ±3 | `LEYES_CRECIMIENTO.md` §4.1 |
| Salidas | 5 logits lineales (argmax) | `LEYES_CRECIMIENTO.md` §4.1 |
| Parámetros del MLP original | 293 (6·24+24 + 24·5+5) | `LEYES_CRECIMIENTO.md` §4.1 |
| Pool | hasta 24 neuronas nuevas (total ≤ 48) | `NOTAS_red.md`, `config.json` |
| Vector plástico | 581 parámetros (W1 48×6, b1 48, W2 5×48, b2 5) | `NOTAS_red.md` |

**Fases de plasticidad** (`NOTAS_red.md`; cada pasada usa una fase distinta):

| Fase | Pasada | Tasa de originales | Tasa del pool | Poda de originales |
|---|---|---|---|---|
| 0 | P1 (A) | 0 | 1,0 | no |
| 1 | P2 (B) | 0,1 | 1,0 | no |
| 2 | P3 (C) | 0,25 | 1,0 | sí, tope 6 (25 % de 24) |
| 3 | P4 (original) | 0,5 | 1,0 | sí, tope 6 |

### 2.3 Límite de crecimiento 24→32: propuesta frente a implementación

- **Propuesta** (`LEYES_CRECIMIENTO.md` §5.1): tope de 32 con un único escalón 24→32 (+8 neuronas). Con 8 neuronas, el MLP pasa de 293 a 389 parámetros (**calculado**: 293 + 8 · (6 + 1 + 5)).
- **Implementado** (`NOTAS_red.md`, `README.md` §6): +4 neuronas por expansión, hasta +24 (total 48). Una séptima expansión se rechaza.
- **Resultado en la corrida completa** (`resumen.json` › `verificaciones`): pool habilitado máximo 8, total máximo 32, límite 48, cumple.

| Pasada | Expansiones (`pasada_k.json` › `eventosCrecimiento`) | Decisiones de `consider_growth` relevantes | Total final |
|---|---|---|---|
| P1 (A) | gen 35: +4 | Gen 5, 10, 15: historial corto. Gen 20 y 30: mantener. Gen 25 y 45: posponer (métricas empeoraron). **Gen 35: permitido** ("estancamiento con presión de capacidad") | 28 |
| P2 (B) | ninguna | — | 28 |
| P3 (C) | gen 20: +4 | Gen 5, 10, 15, 30, 50: posponer (métricas empeoraron). Gen 25, 40, 45: mantener. Gen 35: gracia 3/8. **Gen 20: permitido** ("estancamiento con presión de capacidad", meseta persistente) | 32 |
| P4 (original) | ninguna | — | 32 |

El tope 32 **no se impuso**: el pool se detuvo en 8 neuronas porque `consider_growth` no permitió más expansiones. Las fuentes leídas no registran el motivo concreto de no crecer más.

### 2.4 Degradación gradual del original

**Mecanismo** (`NOTAS_red.md`, `README.md` §8): flag `--degradacion`, solo en el acoplado y desde P2. En cada evaluación atenúa ×0,5 la original viva de menor utilidad, medida como `|w_salida| · media |activación|` sobre las baterías de replay. Como máximo se atenúan 2 originales distintas por pasada. Si la norma relativa baja del 5 % de la inicial, la neurona se poda. El tope total es de 6 (25 %).

**Resultado de la corrida rápida con `--degradacion`** (`README.md` §8, fuente única):

- 15 atenuaciones en total.
- 3 podas: neuronas originales 7, 0 y 2.
- R de la red original entre 99,69 % y 99,81 %. El descenso máximo es de **0,12 pp** (**calculado**: 99,81 − 99,69).
- Con factor 0,5 y umbral 5 %, una original se poda en la quinta atenuación (0,5⁵ = 0,031 < 0,05; `NOTAS_red.md`).

**Lectura:** la degradación programada cumple lo previsto (atenuación gradual, poda con tope, original casi intacta), pero solo está documentada en la corrida rápida. La corrida principal (`BITACORA.md`, `resultados/`) no la usó: tiene 0 podas de originales en todas las pasadas. ANALISIS_RED no cubre esta corrida.

---

## 3. Resultados por criterio del Operador

### 3.a Cambios de la red en el entrenamiento y en la simulación

**Respuesta:** sí hay cambios, y se han anotado en pesos, pool, saturación, acciones y comportamiento. El acoplado cambia menos las originales que el control. El pool crece en dos momentos (P1 gen 35 y P3 gen 20) y no se poda nada.

**Distancia L2 relativa a `red.json`** (`ANALISIS_RED.md` §3.1):

| Pasada | Acoplado ΔL2 total | Acoplado L2 rel. | Control ΔL2 total | Control L2 rel. |
|---|---|---|---|---|
| P1 | 0,0000 | 0,0000 | 2,8356 | 0,0271 |
| P2 | 2,8301 | 0,0271 | 3,9736 | 0,0380 |
| P3 | 4,1317 | 0,0395 | 5,4941 | 0,0526 |
| P4 | 5,2061 | **0,0498** | 6,2895 | **0,0602** |

Desglose en P4 (`ANALISIS_RED.md` §3.1; L2 relativa entre paréntesis):

| Capa | Acoplado | Control |
|---|---|---|
| W1 (144) | 4,0085 (0,0398) | 4,6295 (0,0460) |
| b1 (24) | 1,2946 (0,4731) | 1,6140 (0,5898) |
| W2 (120) | 2,9919 (0,1077) | 3,9107 (0,1407) |
| b2 (5) | 0,6389 (0,2188) | 0,4760 (0,1631) |

En P1 el acoplado no toca las originales (ΔW = 0). El control sí las mueve desde P1. Las originales del acoplado empiezan a cambiar en P2, cuando la tasa sube a 0,1 → 0,25 → 0,5.

**Pool y saturación** (`ANALISIS_RED.md` §3.2):

| Pasada | Nodos vivos del pool | Rutas vivas | Norma efectiva del pool | Saturación de originales | Saturación del pool |
|---|---|---|---|---|---|
| red.json | 0 | 0 | — | 0,2329 | — |
| P1 | 4 | 44 | 0,6779 | 0,2329 | 0 % |
| P2 | 4 | 44 | 1,3162 | 0,2345 | 0 % |
| P3 | 8 | 88 | 2,2717 | 0,2387 | 0 % |
| P4 | 8 | 88 | 2,9057 | 0,2355 | 0 % |

Saturación = fracción de activaciones con |h| > 0,95 (estados fijos). El pool no satura nunca. Las originales se mantienen entre 23,3 % y 24,1 %.

**Crecimiento y curvas de entrenamiento** (`pasada_1.json` y `pasada_3.json`; P2 y P4 se resumen desde `BITACORA.md`):

- **P1 (A, fase 0, lote 5 de A + 5 de replay original).** Al empezar, el pool tiene 0 neuronas habilitadas. La validación queda **constante en 60,5069 %** en las evaluaciones de las generaciones 5, 10, 15, 20, 25, 30 y 35. La expansión llega en la generación 35 (+4, total 28). Después, la validación sube a 60,5347 % (gen 40) y 61,8403 % (gen 50).
  - *Lectura (inferencia, no comprobada en el código):* sin neuronas habilitadas no hay parámetros plásticos con tasa > 0, así que la política no cambia hasta la expansión. La corrida rápida es coherente con ello: sin expansión en P1, la R de A del acoplado queda igual que en P0 (80,87 %).
- **P3 (C, fase 2, lote 5 de C + 5 de replay original/A/B).** Al empezar hay 4 neuronas habilitadas. La validación sube de forma casi continua: 35,70 % (gen 5), 37,01 % (gen 10), 42,84 % (gen 15), 42,24 % (gen 20), 45,32 % (gen 25), 47,40 % (gen 30), 51,07 % (gen 35), 50,69 % (gen 40), 56,76 % (gen 45) y 57,17 % (gen 50). La expansión llega en gen 20 (+4, total 32).
- **P2 (B) y P4 (original):** 0 expansiones y 0 podas. Las curvas por generación de P2 y P4 no se han revisado en este informe; sus datos se toman de `BITACORA.md`.

**Simulación** (`BITACORA.md`, 60 episodios por pasada):

| Pasada | Choques (acoplado / control) | Error medio, m (acoplado / control) | Jitter (acoplado / control) |
|---|---|---|---|
| P0 | 10 / 10 | 1,07 / 1,07 | 0,67 / 0,67 |
| P1 | 8 / 11 | 1,02 / 1,33 | 0,68 / 0,65 |
| P2 | 7 / 7 | 1,14 / 1,38 | 0,71 / 0,65 |
| P3 | 6 / 5 | 0,97 / 0,84 | 0,75 / 0,80 |
| P4 | 5 / 5 | 0,91 / 0,87 | 0,76 / 0,79 |

**Histograma de acciones** (orden: mantener, subir, bajar, izquierda, derecha). Hay dos métodos distintos y no son comparables entre sí:

- *Estados fijos* (`ANALISIS_RED.md` §3.4; las mismas entradas para todos los modelos):

| Modelo | mantener | subir | bajar | izquierda | derecha |
|---|---|---|---|---|---|
| red.json | 0,1447 | 0,3102 | 0,1032 | 0,2105 | 0,2313 |
| Acoplado P4 | 0,1101 | 0,2575 | 0,1549 | 0,2098 | 0,2676 |
| Control P1 | 0,0270 | 0,8278 | 0,0203 | 0,0309 | 0,0939 |
| Control P2 | 0,0112 | 0,8753 | 0,0155 | 0,0335 | 0,0644 |
| Control P4 | 0,0010 | 0,4779 | 0,1400 | 0,0626 | 0,3186 |

- *Episodios* (`BITACORA.md`, on-policy): acoplado P4 = 0,13 / 0,36 / 0,13 / 0,18 / 0,20.

**Lectura:** el control se concentra en "subir" (83–88 % en P1 y P2). Ese es el mayor cambio de comportamiento observado. El acoplado conserva una distribución más cercana a la de `red.json`.

**Cambios de neuronas** (`ANALISIS_RED.md` §3.3, P4):

- Acoplado: n.º 0 (ΔL2 1,3975; relativa 0,0786), n.º 13 (1,3353; 0,0577), n.º 20 (1,2907; 0,0623).
- Control: n.º 10 (1,8739; 0,0575), n.º 17 (1,6626; 0,0927), n.º 21 (1,6016; 0,0762).

### 3.b Olvido catastrófico entre pasadas

**Respuesta:** no hay olvido catastrófico en la red original. Por pasada, el original pierde como máximo 0,20 pp (acoplado) y 0,15 pp (control). El olvido real aparece en A, con 3,5–4,2 pp en P3 y P4 en ambos modelos. B pierde poco (≤ 0,70 pp).

**Definición de olvido** (`ANALISIS_RED.md` §2.2): olvido = máximo de R de esa tarea en pasadas anteriores − R tras la pasada actual. Positivo = pierde; negativo = gana.
*Comprobación:* C en P3 (acoplado) = 27,42 (máximo de P0–P2) − 48,08 = −20,66 (**calculado**), igual que `resumen.json` (−20,6666).

**Olvido en el acoplado** (`resumen.json` › `acoplado.olvido`, pp):

| Pasada (tarea) | Original | A | B | C |
|---|---|---|---|---|
| P1 (A) | −0,04 | −2,03 | −0,05 | −1,67 |
| P2 (B) | 0,08 | −1,00 | −0,17 | 7,05 |
| P3 (C) | 0,14 | 3,53 | 0,55 | −20,67 |
| P4 (original) | 0,20 | 4,15 | 0,70 | −7,95 |

**Olvido en el control** (`resumen.json` › `control.olvido`, pp):

| Pasada (tarea) | Original | A | B | C |
|---|---|---|---|---|
| P1 (A) | −0,01 | −4,13 | −0,10 | −1,73 |
| P2 (B) | 0,02 | −0,48 | −0,03 | −2,45 |
| P3 (C) | 0,13 | 4,12 | 0,58 | −45,95 |
| P4 (original) | 0,15 | 3,62 | 0,03 | 4,90 |

**Comparación acoplado frente a control:**

- En A, tras P3 el acoplado pierde menos (3,53 frente a 4,12). Tras P4 pierde más (4,15 frente a 3,62). No hay una dirección consistente.
- En C, tras P4 el acoplado gana (−7,95) y el control pierde (4,90). El control llega a 70,98 % en C pero no conserva la mejora en P4.

**BWT, FWT y recuperación de la original** (`resumen.json`, `ANALISIS_RED.md` §2.3):

| Métrica | Acoplado | Control | Fuente |
|---|---|---|---|
| BWT total (media de A, B, C) | **+1,37** (1,3667) | **−2,69** (−2,6889) | `resumen.json` |
| BWT por tarea A / B / C | −3,15 / −0,70 / +7,95 | −3,13 / −0,03 / −4,90 | `resumen.json` |
| Recuperación de la original (P4 − P0) | −0,16 (−0,1611) | −0,14 (−0,1445) | `resumen.json` |
| FWT guardada (**inflada**) | 61,18 | 64,39 | `resumen.json` |
| **FWT_P0 corregida** | **−1,78** | **+1,43** | `ANALISIS_RED.md` §2.3 |

Términos de FWT_P0 (`ANALISIS_RED.md` §2.3): acoplado A 0,0000, B +0,05, C −5,38; control A 0,0000, B +0,10, C +4,18.

**Por qué la FWT guardada está inflada:** la referencia `b_j` es una política que solo mantiene la posición (acción 0). Cualquier controlador la supera en 60–97 pp. La FWT corregida usa R de la fila previa a cada tarea frente a R de P0 (`ANALISIS_RED.md` §2.3).

**Sobre la BWT positiva del acoplado:** procede casi toda de la tarea C (+7,95 frente a −4,90 del control). No hay test de significancia para BWT en las fuentes.

**Experimento de olvido con tarea contradictoria (aterrizaje suave, sin replay):** con 3 semillas en modo rápido, el control pierde 32,28 ± 13,91 pp de la batería original y el acoplado 0,80 ± 0,94 pp. El acoplado olvida menos en 3 de 3 semillas (diferencia media 31,48 pp), pero la diferencia no es significativa al 5 % (t pareada p = 0,052) y el acoplado también aprende menos la tarea nueva (aterrizaje P5 de 8–11 % frente a 16–25 %). Detalle en la sección «Experimento de olvido: aterrizaje suave (sin replay)».

### 3.c Adaptación a escenarios nuevos (además de lluvia y viento)

Además de la batería original (viento, ráfagas y combinados con lluvia; 30 escenarios), se añadieron tres escenarios (`NOTAS_escenarios.md`, 10 escenarios de 60 s por batería):

- **A · carga útil:** masa +35–50 % y desplazamiento del centro de masa de ±3–6 cm, modelado como fuerza lateral constante.
- **B · motor degradado:** lado degradado con η de 0,60 a 0,75, aplicado al empuje hacia arriba y a la fuerza lateral.
- **C · sensores:** retardo de 2 o 3 decisiones (0,2–0,3 s) y ruido gaussiano de σ 0,01–0,03 (normalizado) sobre ex, ey, vx, vy. El retardo y el ruido afectan a la política, no a la física.

**Rendimiento por batería** (`resumen.json`, % del tiempo a ≤ 1,5 m):

| Pasada | A acoplado | A control | B acoplado | B control | C acoplado | C control |
|---|---|---|---|---|---|---|
| P0 | 70,15 | 70,15 | 99,75 | 99,75 | 25,75 | 25,75 |
| P1 | 72,18 | 74,28 | 99,80 | 99,85 | 27,42 | 27,48 |
| P2 | 73,18 | 74,77 | 99,97 | 99,88 | 20,37 | 29,93 |
| P3 | 69,65 | 70,65 | 99,42 | 99,30 | 48,08 | 75,88 |
| P4 | 69,03 | 71,15 | 99,27 | 99,85 | 56,03 | 70,98 |

**Significancia acoplado − control** (`ANALISIS_RED.md` §5; bootstrap, permutación exacta, Holm sobre 8 pruebas; pareado por escenario):

| Batería · pasada | Diferencia (pp) | IC 95 % | p Holm | Significativa |
|---|---|---|---|---|
| A · P1 | −2,10 | [−5,56; +0,83] | 1,000 | no |
| A · P2 | −1,58 | [−3,89; +0,30] | 1,000 | no |
| A · P3 | −1,00 | [−5,19; +2,83] | 1,000 | no |
| A · P4 | −2,12 | [−6,47; +3,24] | 1,000 | no |
| C · P1 | −0,07 | [−5,72; +5,73] | 1,000 | no |
| C · P2 | −9,57 | [−16,55; −2,75] | 0,176 | no tras Holm (p sin ajustar 0,030) |
| C · P3 | −27,80 | [−36,70; −18,80] | 0,016 | **sí** |
| C · P4 | −14,95 | [−18,85; −11,04] | 0,016 | **sí** |

**Respuesta:**

- **C:** sí aprende, y ambos modelos mejoran desde 25,75 %. El acoplado llega a 56,03 % y el control a 70,98 %. La diferencia desfavorable al acoplado es significativa en P3 y P4. El acoplado baja en P2 (20,37 %) antes de entrenar C; esa caída es anterior a C y no se explica en las fuentes.
- **A:** no hay mejora significativa de ninguno de los dos modelos. Ambos quedan entre 69 % y 74 %.
- **B:** no es una prueba de adaptación. La red original ya está en 99,75 %, así que no hay margen.
- **Resultado no robusto:** la corrida rápida con replay da en P4 acoplado 34,67 % y control 32,27 % en C (orden contrario). La corrida rápida sin replay da acoplado 19,80 % y control 45,03 %. Ambas usan 10 generaciones y 4 escenarios por generación, así que no son comparables literalmente con la completa (`resultados/rapido/resumen.json`, `resultados/rapido/sin_replay/resumen.json`).
- **Corrida rápida, A:** sin expansión en P1, la R de A del acoplado queda en 80,87 % (igual que P0), mientras el control sube a 87,43 %. Esto es coherente con que el acoplado no entrena sin neuronas del pool habilitadas (inferencia, sección 3.a).

### 3.d Comparación con el original: dron y red

#### Dron 3D

- **Archivos del dron que no se han modificado:** `sim/`, `modelo/`, `web/`, `tools/` y `resultados/` originales (`README.md` §1, `NOTAS_escenarios.md`).
- **Único cambio de física:** `evolutivo/fisica_ext.js`, copia de `sim/fisica.js` con 5 ganchos opcionales (`masaFactor`, `fxCM`, `latSide`, `latEta`, `empujeArriba`). Sin perturbación es bit a bit igual al original (30 escenarios, `NOTAS_escenarios.md`).
- **Batería original:** la red original da 99,84 %, 0 choques y mínimo 97,17 % (`NOTAS_escenarios.md`, `LEYES_CRECIMIENTO.md` §5.2).
- **Visor:** reproduce las cifras de los JSON (sección 4).

#### Red

| Batería | Red original (P0) | Acoplado (P4) | Control (P4) |
|---|---|---|---|
| Original (30 escenarios) | 99,84 | 99,68 | 99,69 |
| A · carga útil | 70,15 | 69,03 | 71,15 |
| B · motor degradado | 99,75 | 99,27 | 99,85 |
| C · sensores | 25,75 | 56,03 | 70,98 |

**Cambios de pesos:** distancia L2 relativa en P4 de 0,0498 (acoplado) y 0,0602 (control) (sección 3.a).

**Preservación funcional** (`ANALISIS_RED.md` §6):

- Pool vacío = `red.json`: bit a bit en 148 282 entradas (100 000 aleatorias en [−1, 1]⁶ y 48 282 casos borde). 0 logits distintos.
- Crecer de 4 en 4 hasta 24 neuronas: 0 de 72 pasos cambian la salida (12 modelos).
- **Invariancia por construcción:** los pesos de salida del pool empiezan en 0. No es una propiedad emergente del entrenamiento.
- Control de sensibilidad: con W2 = 1e-3, la salida cambia en 20 518 de 20 895 entradas. La prueba sí detecta cambios.
- **Límite:** solo cubre el forward. `ciclo()` (conservación, poda, mutación y creación) cambia pesos y vidas y **no está verificado**.

**Ablación 2×2 en C** (`ANALISIS_RED.md` §4.1; intervención en pesos, **no causal**):

| Condición | C (%) | Efecto |
|---|---|---|
| red.json (referencia) | 25,75 | — |
| Solo pool (originales congeladas) | 26,62 | pool aislado: +0,87 pp |
| Pool anulado (originales cambiadas) | 61,40 | originales cambiadas sin pool: +35,65 pp |
| Completo (acoplado P4) | 56,03 | pool dado originales cambiadas: **−5,37 pp**; originales dado pool: +29,42 pp; interacción: −6,23 pp |

**Lectura:** el pool aislado es casi neutro (+0,87 pp). Pero una vez las originales han cambiado, el pool resta 5,37 pp (el encargo lo redondea a 5,4 pp). Por tanto, el pool no es la causa principal de la pérdida en C, pero sí tiene un efecto negativo medible. Por pasada, el aporte del pool dado las originales cambiadas es −3,32 pp en P3 y −5,37 pp en P4 (`ANALISIS_RED.md` §4.2).

**Activación:** la red usa tanh racional, igual que `sim/red.js`. No se cambió la función al cargar los pesos (riesgo R1 de LEYES).

---

## Experimento de olvido: aterrizaje suave (sin replay)

### Diseño

- **Tarea nueva contradictoria:** aterrizaje suave. Descenso gradual desde la altura objetivo hasta el suelo, posado sin golpe. Contradice la tarea original, que pide mantenerse en el punto objetivo.
- **Entrenamiento:** solo con aterrizaje, sin replay de la tarea original. Ambas redes parten de `modelo/red.json`.
- **Configuración:** modo rápido, 5 pasadas, 40 generaciones por pasada, ES con población 16, σ 0,1, lr 0,02 y K 4. Semillas 0, 1 y 2 para acoplado y control.
- **Salida:** carpetas nuevas `olvido_aterrizaje_s0`, `s1` y `s2`, una por semilla. No se sobrescribió ningún resultado anterior.
- **Endurecimiento de la tarea:** con la configuración inicial el control no olvidaba. Se endureció hasta cumplir el criterio de al menos 10 pp de pérdida en la batería original (semilla 0):

| Intento | Cambio | Olvido control (pp) | Olvido acoplado (pp) | Cumple |
|---|---|---|---|---|
| 1 | Línea base: 10 generaciones, métrica v1 | 0,04 | 0,00 | no |
| 2 | Métrica de aterrizaje revisada, 10 generaciones | 0,21 | 0,12 | no |
| 3 | 40 generaciones por pasada | 25,17 | 0,27 | sí |

La configuración final es idéntica para ambas redes, y ningún intento usó replay. Las cifras de los intentos 1 y 2 vienen de `resultados/olvido_aterrizaje_BITACORA.md`. El intento 3 coincide con la corrida s0 final.

### Resultados por semilla

Olvido = R original en P0 − R original en P5, en pp. Diferencia = control − acoplado (positiva = el acoplado olvida menos).

| Semilla | R orig P0 | R orig P5 acoplado | Olvido acoplado | R orig P5 control | Olvido control | Diferencia |
|---|---|---|---|---|---|---|
| 0 | 99,81 % | 99,54 % | 0,27 pp | 74,65 % | 25,17 pp | 24,90 pp |
| 1 | 99,81 % | 99,57 % | 0,24 pp | 76,44 % | 23,37 pp | 23,12 pp |
| 2 | 99,81 % | 97,93 % | 1,88 pp | 51,50 % | 48,31 pp | 46,43 pp |

**Aterrizaje y pool en P5:**

| Semilla | R aterrizaje P5 acoplado | R aterrizaje P5 control | Pool vivas P5 (acoplado) | Pool habilitado | Neuronas totales P5 |
|---|---|---|---|---|---|
| 0 | 8,53 % | 17,83 % | 24 | 24 | 48 |
| 1 | 8,17 % | 15,83 % | 24 | 24 | 48 |
| 2 | 10,80 % | 25,40 % | 24 | 24 | 48 |

El pool crece de 4 en 4 (P1 → total 36, P2 → 44, P3 → 48, tope) y no crece en P4 ni P5. Las 24 originales siguen vivas en todas las corridas.

**Olvido por pasada (pp):**

| Pasada | s0 acoplado | s0 control | s1 acoplado | s1 control | s2 acoplado | s2 control |
|---|---|---|---|---|---|---|
| P1 | 0,04 | 0,14 | -0,01 | 0,00 | 0,00 | 0,31 |
| P2 | 0,04 | 0,26 | 0,50 | 0,11 | 0,16 | 5,64 |
| P3 | 0,06 | 1,69 | 0,41 | 5,94 | 0,16 | 19,75 |
| P4 | 0,07 | 15,63 | 0,08 | 13,88 | -0,02 | 37,12 |
| P5 | 0,27 | 25,17 | 0,24 | 23,37 | 1,88 | 48,31 |

### Media ± desviación típica (n = 3)

| Magnitud | Media ± desv. | s0 / s1 / s2 |
|---|---|---|
| Olvido acoplado | 0,80 ± 0,94 pp | 0,27 / 0,24 / 1,88 |
| Olvido control | 32,28 ± 13,91 pp | 25,17 / 23,37 / 48,31 |
| Diferencia (control − acoplado) | 31,48 ± 12,98 pp | 24,90 / 23,12 / 46,43 |

Desviación típica muestral (n − 1).

### Significancia (dos colas)

- **t pareada** sobre las diferencias por semilla (2 g.l.): t = 4,203, **p = 0,052**, IC95 % [-0,75; 63,72] pp.
- **Wilcoxon signed-rank exacto:** W+ = 6, W− = 0, **p = 0,250**. Con n = 3 es el p mínimo posible, así que este test no puede llegar a significancia.
- **Bootstrap pareado por escenarios** (30 escenarios por semilla, 10 000 remuestreos), IC95 % de la diferencia: s0 [14,04; 36,64] pp; s1 [12,63; 34,67] pp; s2 [33,89; 58,79] pp; combinado [24,80; 38,32] pp. El IC excluye 0 en cada semilla, pero mide la variabilidad entre escenarios, no entre entrenamientos.

**Resultado:** no es significativo al 5 % con n = 3. La potencia estadística es baja, y una p no significativa no demuestra ausencia de efecto.

### Conclusión

¿La red acoplada olvida menos que el control? **En 3 de 3 semillas, sí**, con una diferencia media de 31,48 pp. Pero no hay significancia formal (p = 0,052). Además, el acoplado aprende menos la tarea nueva: aterrizaje en P5 de 8–11 % frente a 16–25 % del control. Por eso **el menor olvido no se puede atribuir solo a las leyes de crecimiento**: una red que aprende menos también tiene menos que olvidar.

### Limitaciones de este experimento

- Solo 3 semillas, en modo rápido y con 5 pasadas. **Validación con 5 semillas: PENDIENTE.**
- Los flags finales de la configuración se reconstruyeron a partir de los overrides de `resumen.json`.
- El cambio de métrica entre los intentos 1 y 2 no quedó registrado con exactitud. El intento 2 se infirió comparando resultados, así que conviene verificar el diff antes de citar la métrica final.
- Algunas cifras de la bitácora difieren en 0,01 pp por redondeo (por ejemplo, R orig P5 control s0: 74,64 en la bitácora y 74,65 en la tabla; R control P3 s2: 19,76 frente a 19,75). Aquí se usan las de la tabla.
- Fuentes: `resultados/olvido_aterrizaje_tabla.md` (cifras, significancia y verificación frente a `resumen.json`) y `resultados/olvido_aterrizaje_BITACORA.md` (intentos, configuración y tiempos).

---

## 4. Visor y gráficos

### 4.1 Visor 3D comparativo (original · acoplado · control)

**Cómo abrirlo** (`visor/LEEME.md` §1). Desde la raíz del proyecto:

```
tools/node/node.exe evolutivo/visor/servir.js
```

Después abre **http://localhost:8080/evolutivo/visor/**. Para otro puerto: `servir.js 9000`. Abrir `index.html` con doble clic no funciona, porque el navegador bloquea `fetch` desde `file://`.

**Qué muestra:** tres drones lado a lado en la escena de `web/escena.js`, con batería original, A, B o C; pasadas P0–P4; HUD con distancia, acción y % dentro del radio; mapa de calor de activaciones (24 originales + 24 del pool, con las 8 habilitadas en P4, y 24 del control).

**Verificaciones** (`visor/LEEME.md` §5):

```
tools/node/node.exe evolutivo/visor/verificar_nodo.js
tools/node/node.exe evolutivo/visor/verificar_consola.js
```

- `verificar_nodo.js`: **900 / 900** escenarios coinciden con los JSON (5 pasadas × 3 drones × 60 escenarios). Acción del módulo frente al cálculo propio: 0 discrepancias en 137 600 decisiones.
- `verificar_consola.js` (Chrome headless): **0 errores** de consola y 0 excepciones; R en pantalla correcta en P0–P4.

**Cifras del visor en P4** (`visor/LEEME.md` §5.1; coinciden con `resumen.json`):

| Batería | Original | Acoplado | Control |
|---|---|---|---|
| Original (30) | 99,8389 | 99,6778 | 99,6944 |
| A | 70,1500 | 69,0333 | 71,1500 |
| B | 99,7500 | 99,2667 | 99,8500 |
| C | 25,7500 | 56,0333 | 70,9833 |

En esta tabla "Original" es `red.json` (P0) y las otras dos columnas son las de P4.

### 4.2 Gráficos

**Cómo regenerarlos** (`graficos/LEEME.md`). Desde la raíz del proyecto:

```
py -3.13 evolutivo/graficos/graficos.py
```

Por defecto lee `evolutivo/resultados/resumen.json` y escribe PNG a 130 dpi en `evolutivo/graficos/`. Los gráficos de las corridas rápidas no se han generado; el comando admite `--resumen` y `--salida` para ellas.

| Archivo | Contenido |
|---|---|
| `graficos/1_heatmap_R.png` | Matriz R por pasada y batería, acoplado y control lado a lado (escala 0–100 %) |
| `graficos/2_olvido_por_pasada_y_tarea.png` | Olvido en pp por pasada y tarea, acoplado y control (+ pierde, − gana) |
| `graficos/3_crecimiento_pool.png` | Neuronas totales (originales + pool) por generación dentro de cada pasada; solo acoplado; línea en el límite de 48 |
| `graficos/4_distancia_L2_por_pasada.png` | Distancia L2 relativa a `red.json`, acoplado frente a control |
| `graficos/5_histogramas_acciones.png` | Histogramas de acciones por pasada, acoplado frente a control |

**Nota de lectura** (`graficos/LEEME.md`): el pool persiste entre pasadas. P2 arranca con 28 neuronas, no con 24. El gráfico 3 toma el total final de la pasada anterior como punto de partida. Los escalones coinciden con los eventos de crecimiento (P3: 28 → 32 en la generación 20).

---

## 5. Limitaciones y estado de la validación

- **VALIDACIÓN CON 5 SEMILLAS: PENDIENTE.** Las corridas de la Ola 3 se interrumpieron por orden del Operador. Los directorios `sem*/` y `deg*/` no están verificados y no se usan en ninguna conclusión. Todo el informe usa una semilla de red (42) y una de entorno ES (7).
- **Una sola semilla.** Los resultados no tienen barras de error de entrenamiento. El IC de ANALISIS_RED mide variabilidad entre escenarios, no entre entrenamientos.
- **10 escenarios por batería** (A, B, C). Las diferencias de 1–3 pp de A no son concluyentes.
- **Ablación no causal.** Es una intervención en pesos, no un análisis del entrenamiento. La interacción en C·P4 es de −6,23 pp.
- **`ciclo()` sin verificar.** La preservación funcional solo cubre el forward.
- **FWT guardada inflada.** Hay que usar la FWT_P0 corregida.
- **Degradación programada** solo documentada en la corrida rápida (`README.md` §8). ANALISIS_RED no la cubre.
- **Corridas rápidas** (10 generaciones, 4 escenarios, 30 s) no son comparables literalmente con la completa, y el signo en C cambia entre ambas (sección 3.c).
- **Errores latentes E1–E3** en `experimento.js` (`ANALISIS_RED.md` §7): `matrizOlvido` y `resumirTarea` dan valores sin sentido si falta un dato o una batería está vacía. No afectan a los datos actuales. No se han corregido, por ser trabajo de Programación.
- **Informe experimento interno no encontrado** (`LEYES_CRECIMIENTO.md` §0). La conclusión "el crecimiento no demostró mejorar la validación" no está verificada aquí.
- **Tiempo de la corrida completa:** 2 861,8 s (**47,7 min**, calculado desde `resumen.json` › `tiempos.totalSeg`), frente a ≈ 50,6 min estimados en `README.md` §3.
- **Experimento de aterrizaje suave:** solo 3 semillas en modo rápido (5 pasadas, 40 generaciones). Con n = 3 no hay significancia al 5 %, y el olvido medido se confunde con la capacidad de aprendizaje (sección «Experimento de olvido: aterrizaje suave (sin replay)»).

---

## 6. Discrepancias entre fuentes

| Tema | Fuente A | Fuente B | Criterio aplicado |
|---|---|---|---|
| Límite de crecimiento | `LEYES_CRECIMIENTO.md` §5.1 propone tope 32 (+8, 24→32) | `NOTAS_red.md` y `README.md` §6: +4 hasta +24 (total 48) | Se informa lo implementado. El tope 32 se propuso, no se aplicó |
| FWT_vsP0 | `README.md` §8: aparece en `resumen.json` | `resultados/resumen.json` no contiene el campo | Se usan los valores de `ANALISIS_RED.md` §2.3 |
| Histograma de acciones | `BITACORA.md`: episodios (on-policy) | `ANALISIS_RED.md` §3.4: estados fijos | Son métodos distintos. Se citan ambos con su etiqueta |
| Tests de `test_escenarios.js` | `README.md` §4: 18 comprobaciones | `NOTAS_escenarios.md`: 18 de 18 pruebas (corregido el 2026-12-12) | Resuelto; no afecta a cifras |
| Ruta de `test_escenarios.js` | `NOTAS_escenarios.md`: `evolutivo/` | Carpeta real: `evolutivo/` | Dato corregido; no afecta a cifras |
| Pesos de las neuronas nuevas | `LEYES_CRECIMIENTO.md` §4.2: sgs usa N(0; 0,18) | `NOTAS_red.md`: red_soberana usa 0 | Diferencia deliberada y documentada |
| Rendimiento del original | 99,84 % (batería de 30 escenarios, P0) | 99,7222 % (`red.json` › `metadatos.fitnessValidacion`, según `LEYES_CRECIMIENTO.md` §4.1) | Son baterías distintas. Se usa 99,84 % para comparar con P0 |
| Valor de R_P4 en el visor | `visor/LEEME.md` §5.1 | `resumen.json` | Coinciden a 4 decimales |

---

## 7. Conclusiones honestas y siguientes pasos

### 7.1 Conclusiones

1. **El acople es técnicamente correcto.** Preserva la función al crecer (bit a bit) y mantiene la red original casi intacta (99,68 % frente a 99,84 %).
2. **No hay ventaja demostrada frente al control.** En C, el acoplado es peor de forma significativa en P3 y P4. En A no hay diferencia significativa. El pool aislado es casi neutro, pero resta 5,37 pp una vez las originales han cambiado.
3. **El olvido es pequeño en la original y en B. A es la tarea que más se pierde** (3,5–4,2 pp tras P3–P4) en ambos modelos.
4. **El crecimiento depende de que se dispare.** Sin expansión (P1 en la corrida rápida) el acoplado no aprende. En la corrida completa, según la curva de validación, P1 no cambia hasta la expansión de la generación 35 (inferencia, sección 3.a).
5. **El resultado en C no es robusto.** Cambia de signo entre la corrida completa y la rápida con replay, y vuelve a cambiar en la rápida sin replay. Todas las conclusiones son provisionales hasta la validación con 5 semillas.
6. **El olvido aparece con una tarea contradictoria, pero el acople no se demuestra como causa.** Con aterrizaje suave y sin replay, el control olvida 32,28 ± 13,91 pp de la batería original y el acoplado 0,80 ± 0,94 pp (3 semillas, modo rápido). El acoplado olvida menos en 3/3 semillas, pero p = 0,052 y aprende menos aterrizaje (8–11 % frente a 16–25 %). Hace falta la validación con 5 semillas.

### 7.2 Siguientes pasos (propuestos, no ejecutados)

1. **Validación con 5 semillas** cuando el Operador lo autorice. Usar `--semilla` y `--salida` para no sobrescribir resultados. Una corrida completa tarda ≈ 48 min (**calculado**: 5 · 47,7 min ≈ 4 h en serie).
2. **Verificar `ciclo()`** (conservación, poda, mutación y creación) con pruebas dedicadas.
3. **Corregir E1–E3** en `experimento.js`. Es trabajo de Programación.
4. **Repetir la comparación en C** con más generaciones, con y sin replay, para resolver el cambio de signo.
5. **Ejecutar la degradación programada en la corrida completa** (`--degradacion`) y contrastarla con ANALISIS_RED.
6. **Revisar las curvas por generación de P2 y P4**, que no se han analizado en este informe.
7. **Localizar el informe experimento interno** para contrastar la conclusión sobre el crecimiento.

---

## Anexo A · Cifras y archivo de origen

| Cifra | Valor | Archivo y sección |
|---|---|---|
| Original P0 (acoplado = control) | 99,84 % | `resultados/resumen.json` › `acoplado.R[0][0]`; `BITACORA.md` P0 |
| A, B, C en P0 | 70,15 / 99,75 / 25,75 % | `resultados/resumen.json` › `acoplado.R[0]` |
| R acoplado P4 (original / A / B / C) | 99,68 / 69,03 / 99,27 / 56,03 % | `resultados/resumen.json` › `acoplado.R[4]` |
| R control P4 (original / A / B / C) | 99,69 / 71,15 / 99,85 / 70,98 % | `resultados/resumen.json` › `control.R[4]` |
| R acoplado P3 (C) | 48,08 % | `resultados/resumen.json` › `acoplado.R[3][3]`; `pasada_3.json` › `R` |
| R control P3 (C) | 75,88 % | `resultados/resumen.json` › `control.R[3][3]` |
| R acoplado / control P2 (C) | 20,37 / 29,93 % | `resultados/resumen.json` › `R[2][3]` |
| Olvido acoplado P4 (orig / A / B / C) | 0,20 / 4,15 / 0,70 / −7,95 pp | `resultados/resumen.json` › `acoplado.olvido[4]` |
| Olvido control P4 (orig / A / B / C) | 0,15 / 3,62 / 0,03 / 4,90 pp | `resultados/resumen.json` › `control.olvido[4]` |
| Olvido acoplado P3 (orig / A / B / C) | 0,14 / 3,53 / 0,55 / −20,67 pp | `resultados/resumen.json` › `acoplado.olvido[3]` |
| Olvido control P3 (orig / A / B / C) | 0,13 / 4,12 / 0,58 / −45,95 pp | `resultados/resumen.json` › `control.olvido[3]` |
| BWT acoplado / control | 1,3667 / −2,6889 | `resultados/resumen.json`; `ANALISIS_RED.md` §2.1 |
| BWT por tarea acoplado (A / B / C) | −3,15 / −0,70 / +7,95 | `resultados/resumen.json` › `acoplado.BWT_porTarea` |
| Recuperación de la original acoplado / control | −0,1611 / −0,1445 | `resultados/resumen.json` › `BWT_original_recuperacion` |
| FWT guardada acoplado / control | 61,1833 / 64,3889 | `resultados/resumen.json`; `ANALISIS_RED.md` §2.1 |
| FWT_P0 acoplado / control | −1,7778 / +1,4278 | `ANALISIS_RED.md` §2.3 |
| Términos FWT_P0 acoplado (A / B / C) | 0,0000 / 0,0500 / −5,3833 | `ANALISIS_RED.md` §2.3 |
| Términos FWT_P0 control (A / B / C) | 0,0000 / 0,1000 / 4,1833 | `ANALISIS_RED.md` §2.3 |
| L2 relativa P4 acoplado / control | 0,0498 / 0,0602 | `ANALISIS_RED.md` §3.1 |
| ΔL2 total P4 acoplado / control | 5,2061 / 6,2895 | `ANALISIS_RED.md` §3.1 |
| Norma efectiva del pool P1 → P4 | 0,6779 → 2,9057 | `ANALISIS_RED.md` §3.2 |
| Saturación de originales (red.json) | 0,2329 | `ANALISIS_RED.md` §3.2 |
| Nodos y rutas vivas del pool P4 | 8 / 88 | `ANALISIS_RED.md` §3.2 |
| Podas de originales (todas las pasadas) | 0 de 6 | `ANALISIS_RED.md` §3.2; `BITACORA.md` |
| Expansión P1 (gen 35) / P3 (gen 20) | +4 cada una; totales 28 y 32 | `pasada_1.json` / `pasada_3.json` › `eventosCrecimiento` |
| Validación P1 constante gens 5–35 | 60,5069 % | `pasada_1.json` › `curvaEntrenamiento` |
| Validación P3 gen 5 → gen 50 | 35,70 % → 57,17 % | `pasada_3.json` › `curvaEntrenamiento` |
| Límite de crecimiento (propuesta) | tope 32, +8 | `LEYES_CRECIMIENTO.md` §5.1 |
| Límite de crecimiento (implementado) | +4 hasta +24 (tope 48) | `NOTAS_red.md`; `resumen.json` › `verificaciones.limiteNuevas` |
| Degradación (corrida rápida) | 15 atenuaciones; 3 podas (7, 0, 2); R 99,69–99,81 % | `README.md` §8 |
| Ablación C·P4 (red / solo pool / pool anulado / completo) | 25,75 / 26,62 / 61,40 / 56,03 % | `ANALISIS_RED.md` §4.1 |
| Efecto del pool en C·P4 | −5,37 pp | `ANALISIS_RED.md` §4.1 |
| Significancia C·P3 / C·P4 | −27,80 / −14,95 pp; p Holm 0,016 | `ANALISIS_RED.md` §5 |
| Significancia A (P1–P4) | ninguna significativa | `ANALISIS_RED.md` §5 |
| Preservación: entradas / pasos | 148 282 / 0 de 72 | `ANALISIS_RED.md` §6 |
| Visor: coincidencias / decisiones | 900 / 900; 137 600 | `visor/LEEME.md` §5.1 |
| Corrida rápida, C en P4 (acoplado / control) | 34,67 / 32,27 % | `resultados/rapido/resumen.json` |
| Corrida rápida sin replay, C en P4 (acoplado / control) | 19,80 / 45,03 % | `resultados/rapido/sin_replay/resumen.json` |
| Corrida rápida, A en P1 (acoplado = P0) | 80,87 % | `resultados/rapido/resumen.json` |
| Tiempo de la corrida completa | 2 861,8 s (47,7 min) | `resultados/resumen.json` › `tiempos.totalSeg` |
| Parámetros del MLP y del vector plástico | 293 / 581 | `LEYES_CRECIMIENTO.md` §4.1; `NOTAS_red.md` |
