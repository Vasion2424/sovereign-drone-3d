# Métricas de olvido, BWT y FWT recalculadas desde la matriz R

Tarea `experimento interno` · operación `experimento interno`. Script: `analisis/metricas_R.py` (`py -3.13 analisis/metricas_R.py`).

## 1. Resultado en una frase

- Comparación: **58 coinciden**, **0 se corrigen**, 0 sin dato, de 58 valores (tolerancia 1e-9 tras redondear como el experimento).
- Los valores guardados en `resumen.json` son correctos: olvido, BWT y FWT se reproducen desde R con la fórmula del código.
- La FWT guardada (61,18 pp acoplado; 64,39 pp control) está **inflada**: la referencia es una política que solo "mantiene" (acción 0), no un modelo sin entrenar. Con la referencia P0 propuesta, la FWT de acoplado es -1,78 pp y la de control +1,43 pp.
- En los datos actuales no hay baterías sin datos. Sí hay tres latentes de código en `experimento.js` que se activan con n=0 o con null (secciones 5 y 6).

## 2. Consistencia de entradas

- R de `resumen.json` frente a `pasada_k.json`: acoplado P0 coincide, acoplado P1 coincide, acoplado P2 coincide, acoplado P3 coincide, acoplado P4 coincide, control P0 coincide, control P1 coincide, control P2 coincide, control P3 coincide, control P4 coincide.
- Olvido de `resumen.json` frente a `olvidoTrasPasada` de cada pasada: todas coinciden.
- P0 acoplado igual a P0 control: **True**.
- Baterías sin datos (n=0): **0**. R con nulos: **0** modelos.

## 3. Tabla de métricas: resumen.json frente a recalculada

`diferencia` = recalculada (4 dec.) − resumen. Estado con tolerancia 1e-9.

| Modelo | Métrica | Pasada | Tarea | Medio | resumen.json | Recalculada (4 dec.) | Diferencia | Recalculada sin redondeo | Estado |
|---|---|---|---|---|---|---|---|---|---|
| acoplado | olvido (pp) | P0 | original | bateria original (n=30) | 0.0000 | 0.0000 | +0.00e+00 | 0.000000 | **coincide** |
| acoplado | olvido (pp) | P0 | A | bateria A (n=10) | 0.0000 | 0.0000 | +0.00e+00 | 0.000000 | **coincide** |
| acoplado | olvido (pp) | P0 | B | bateria B (n=10) | 0.0000 | 0.0000 | +0.00e+00 | 0.000000 | **coincide** |
| acoplado | olvido (pp) | P0 | C | bateria C (n=10) | 0.0000 | 0.0000 | +0.00e+00 | 0.000000 | **coincide** |
| acoplado | olvido (pp) | P1 | original | bateria original (n=30) | -0.0389 | -0.0389 | +0.00e+00 | -0.038900 | **coincide** |
| acoplado | olvido (pp) | P1 | A | bateria A (n=10) | -2.0333 | -2.0333 | +0.00e+00 | -2.033300 | **coincide** |
| acoplado | olvido (pp) | P1 | B | bateria B (n=10) | -0.0500 | -0.0500 | +0.00e+00 | -0.050000 | **coincide** |
| acoplado | olvido (pp) | P1 | C | bateria C (n=10) | -1.6667 | -1.6667 | +0.00e+00 | -1.666700 | **coincide** |
| acoplado | olvido (pp) | P2 | original | bateria original (n=30) | 0.0834 | 0.0834 | +0.00e+00 | 0.083400 | **coincide** |
| acoplado | olvido (pp) | P2 | A | bateria A (n=10) | -1.0000 | -1.0000 | +0.00e+00 | -1.000000 | **coincide** |
| acoplado | olvido (pp) | P2 | B | bateria B (n=10) | -0.1667 | -0.1667 | +0.00e+00 | -0.166700 | **coincide** |
| acoplado | olvido (pp) | P2 | C | bateria C (n=10) | 7.0500 | 7.0500 | +0.00e+00 | 7.050000 | **coincide** |
| acoplado | olvido (pp) | P3 | original | bateria original (n=30) | 0.1445 | 0.1445 | +0.00e+00 | 0.144500 | **coincide** |
| acoplado | olvido (pp) | P3 | A | bateria A (n=10) | 3.5333 | 3.5333 | +0.00e+00 | 3.533300 | **coincide** |
| acoplado | olvido (pp) | P3 | B | bateria B (n=10) | 0.5500 | 0.5500 | +0.00e+00 | 0.550000 | **coincide** |
| acoplado | olvido (pp) | P3 | C | bateria C (n=10) | -20.6666 | -20.6666 | +0.00e+00 | -20.666600 | **coincide** |
| acoplado | olvido (pp) | P4 | original | bateria original (n=30) | 0.2000 | 0.2000 | +0.00e+00 | 0.200000 | **coincide** |
| acoplado | olvido (pp) | P4 | A | bateria A (n=10) | 4.1500 | 4.1500 | +0.00e+00 | 4.150000 | **coincide** |
| acoplado | olvido (pp) | P4 | B | bateria B (n=10) | 0.7000 | 0.7000 | +0.00e+00 | 0.700000 | **coincide** |
| acoplado | olvido (pp) | P4 | C | bateria C (n=10) | -7.9500 | -7.9500 | +0.00e+00 | -7.950000 | **coincide** |
| acoplado | BWT total (media A,B,C) | — | A,B,C | — | 1.3667 | 1.3667 | +0.00e+00 | 1.366667 | **coincide** |
| acoplado | BWT por tarea | P1 | A | bateria A | -3.1500 | -3.1500 | +0.00e+00 | -3.150000 | **coincide** |
| acoplado | BWT por tarea | P2 | B | bateria B | -0.7000 | -0.7000 | +0.00e+00 | -0.700000 | **coincide** |
| acoplado | BWT por tarea | P3 | C | bateria C | 7.9500 | 7.9500 | +0.00e+00 | 7.950000 | **coincide** |
| acoplado | BWT original (recuperación) | P4 | original | bateria original | -0.1611 | -0.1611 | +0.00e+00 | -0.161100 | **coincide** |
| acoplado | FWT total (ref. sin control) | — | A,B,C | — | 61.1833 | 61.1833 | +0.00e+00 | 61.183333 | **coincide** |
| acoplado | FWT por tarea (ref. sin control) | P0 | A | bateria A | 68.6333 | 68.6333 | +0.00e+00 | 68.633300 | **coincide** |
| acoplado | FWT por tarea (ref. sin control) | P1 | B | bateria B | 97.0333 | 97.0333 | +0.00e+00 | 97.033300 | **coincide** |
| acoplado | FWT por tarea (ref. sin control) | P2 | C | bateria C | 17.8834 | 17.8834 | +0.00e+00 | 17.883400 | **coincide** |
| control | olvido (pp) | P0 | original | bateria original (n=30) | 0.0000 | 0.0000 | +0.00e+00 | 0.000000 | **coincide** |
| control | olvido (pp) | P0 | A | bateria A (n=10) | 0.0000 | 0.0000 | +0.00e+00 | 0.000000 | **coincide** |
| control | olvido (pp) | P0 | B | bateria B (n=10) | 0.0000 | 0.0000 | +0.00e+00 | 0.000000 | **coincide** |
| control | olvido (pp) | P0 | C | bateria C (n=10) | 0.0000 | 0.0000 | +0.00e+00 | 0.000000 | **coincide** |
| control | olvido (pp) | P1 | original | bateria original (n=30) | -0.0055 | -0.0055 | +0.00e+00 | -0.005500 | **coincide** |
| control | olvido (pp) | P1 | A | bateria A (n=10) | -4.1333 | -4.1333 | +0.00e+00 | -4.133300 | **coincide** |
| control | olvido (pp) | P1 | B | bateria B (n=10) | -0.1000 | -0.1000 | +0.00e+00 | -0.100000 | **coincide** |
| control | olvido (pp) | P1 | C | bateria C (n=10) | -1.7333 | -1.7333 | +0.00e+00 | -1.733300 | **coincide** |
| control | olvido (pp) | P2 | original | bateria original (n=30) | 0.0222 | 0.0222 | +0.00e+00 | 0.022200 | **coincide** |
| control | olvido (pp) | P2 | A | bateria A (n=10) | -0.4834 | -0.4834 | +0.00e+00 | -0.483400 | **coincide** |
| control | olvido (pp) | P2 | B | bateria B (n=10) | -0.0333 | -0.0333 | +0.00e+00 | -0.033300 | **coincide** |
| control | olvido (pp) | P2 | C | bateria C (n=10) | -2.4500 | -2.4500 | +0.00e+00 | -2.450000 | **coincide** |
| control | olvido (pp) | P3 | original | bateria original (n=30) | 0.1277 | 0.1277 | +0.00e+00 | 0.127700 | **coincide** |
| control | olvido (pp) | P3 | A | bateria A (n=10) | 4.1167 | 4.1167 | +0.00e+00 | 4.116700 | **coincide** |
| control | olvido (pp) | P3 | B | bateria B (n=10) | 0.5833 | 0.5833 | +0.00e+00 | 0.583300 | **coincide** |
| control | olvido (pp) | P3 | C | bateria C (n=10) | -45.9500 | -45.9500 | +0.00e+00 | -45.950000 | **coincide** |
| control | olvido (pp) | P4 | original | bateria original (n=30) | 0.1500 | 0.1500 | +0.00e+00 | 0.150000 | **coincide** |
| control | olvido (pp) | P4 | A | bateria A (n=10) | 3.6167 | 3.6167 | +0.00e+00 | 3.616700 | **coincide** |
| control | olvido (pp) | P4 | B | bateria B (n=10) | 0.0333 | 0.0333 | +0.00e+00 | 0.033300 | **coincide** |
| control | olvido (pp) | P4 | C | bateria C (n=10) | 4.9000 | 4.9000 | +0.00e+00 | 4.900000 | **coincide** |
| control | BWT total (media A,B,C) | — | A,B,C | — | -2.6889 | -2.6889 | +0.00e+00 | -2.688867 | **coincide** |
| control | BWT por tarea | P1 | A | bateria A | -3.1333 | -3.1333 | +0.00e+00 | -3.133300 | **coincide** |
| control | BWT por tarea | P2 | B | bateria B | -0.0333 | -0.0333 | +0.00e+00 | -0.033300 | **coincide** |
| control | BWT por tarea | P3 | C | bateria C | -4.9000 | -4.9000 | +0.00e+00 | -4.900000 | **coincide** |
| control | BWT original (recuperación) | P4 | original | bateria original | -0.1445 | -0.1445 | +0.00e+00 | -0.144500 | **coincide** |
| control | FWT total (ref. sin control) | — | A,B,C | — | 64.3889 | 64.3889 | +0.00e+00 | 64.388867 | **coincide** |
| control | FWT por tarea (ref. sin control) | P0 | A | bateria A | 68.6333 | 68.6333 | +0.00e+00 | 68.633300 | **coincide** |
| control | FWT por tarea (ref. sin control) | P1 | B | bateria B | 97.0833 | 97.0833 | +0.00e+00 | 97.083300 | **coincide** |
| control | FWT por tarea (ref. sin control) | P2 | C | bateria C | 27.4500 | 27.4500 | +0.00e+00 | 27.450000 | **coincide** |

Lectura: el olvido de la fila P0 es 0 por definición (`experimento.js:441`). Un valor negativo de olvido es una ganancia: la fila actual supera el máximo de las pasadas anteriores.

## 4. Propuesta de FWT con referencia P0 (no inflada)

**Fórmula.** Sea `R[k][j]` la tasa de tiempo a ≤ 1,5 m (%) tras la pasada k en la tarea j, con `k_A=1`, `k_B=2`, `k_C=3`. Sea `b_j = R[0][j]` la fila P0: el modelo original sin entrenar en la tarea j. Entonces

`FWT_P0 = (1/3) · Σ_{j∈{A,B,C}} ( R[k_j − 1][j] − R[0][j] )`

Es decir, cuánto mejora (o empeora) la tarea j **antes** de entrenarla por las pasadas previas, frente al original. Para A, `k_A − 1 = 0`, así que el término de A es 0 por construcción: es el mismo modelo que P0.

| Modelo | b_j = R[0][j] (original, pp) | Término A | Término B | Término C | **FWT_P0** | FWT guardado (ref. sin control) |
|---|---|---|---|---|---|---|
| acoplado | A 70.15 · B 99.75 · C 25.75 | 0.0000 | 0.0500 | -5.3833 | **-1.7778** | 61.1833 |
| control | A 70.15 · B 99.75 · C 25.75 | 0.0000 | 0.1000 | 4.1833 | **1.4278** | 64.3889 |

Notas:
- El FWT guardado resta `b_j` de una política que solo mantiene la posición (acción 0 = `mantener`, `experimento.js:660`). Cualquier controlador supera ese suelo en 60–97 pp: por eso sale inflado. La referencia P0 mide solo la transferencia real.
- Con el término A forzado a 0, la media sobre tres términos diluye el efecto. Solo B y C informan. Sobre dos términos: acoplado -2.6667 pp. Se mantiene la media sobre tres para poder comparar con el FWT guardado.
- Hallazgo: el acoplado baja en C antes de entrenarla (P2 C = 20,37 frente a P0 C = 25,75). El control sube (29,93). La transferencia a C es negativa en el acoplado.

## 5. Casos borde

Entradas artificiales con las funciones reales de `experimento.js` (vía `casos_borde_js.js`) y con la especificación en Python.

| Caso | Descripción | Especificación (Python) | experimento.js (salida real) | Estado |
|---|---|---|---|---|
| CB1a | Batería A sin datos (n=0) en pasada 1: R[1][A] = null. Olvido de A en pasada 1. | `[-0.0389, null, -0.05, -1.6667]` | `[-0.0389, 70.15, -0.05, -1.6667]` | **DIFIERE** |
| CB1b | Misma entrada: BWT por tarea de A (debe ser sin dato). | `null` | `69.0333` | **DIFIERE** |
| CB2 | Batería A sin datos en P0: R[0][A] = null. Olvido de A en pasada 1 (máximo previo). | `[-0.0389, null, -0.05, -1.6667]` | `[-0.0389, -72.1833, -0.05, -1.6667]` | **DIFIERE** |
| CB3 | resumirTarea([]) (n=0): media, mínimo y acciones sin división por cero. | `{"pctMedio": null, "pctMinimo": null, "acciones": null, "errorMedio": null}` | `{"pctMedio": null, "pctMinimo": "Infinity", "acciones": ["NaN", "NaN", "NaN", "NaN", "NaN"], "errorMedio": null}` | **DIFIERE** |
| CB4a | Filas degeneradas (todas 50) y baseline 0: olvido debe ser 0. | `[[0, 0, 0, 0], [0.0, 0.0, 0.0, 0.0], [0.0, 0.0, 0.0, 0.0], [0.0, 0.0, 0.0, 0.0], [0.0, 0.0, 0.0, 0.0]]` | `[[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]` | **igual** |
| CB4b | Filas degeneradas: BWT debe ser 0. | `0.0` | `0` | **igual** |
| CB4c | Filas degeneradas, baseline 0: FWT = 50 (sin división). | `50.0` | `50` | **igual** |
| CB5 | FWT relativo (R-b)/b con b_j = 0: división por cero. | `"no definido (sin dato)"` | `"no aplica: experimento.js calcula FWT como diferencia, sin dividir"` | **no ejecutado en JS** |
| CB6 | Olvido negativo (ganancia: la fila actual supera el máximo previo). | `"valor negativo válido"` | `"valor negativo, p.ej. acoplado C pasada 3 = -20.6666"` | **observado en datos** |
| CB7 | Batería sin datos en el archivo real (n=0 en alguna pasada). | `"ninguna"` | `"n=0 encontrado: 0"` | **no ocurre en los datos actuales** |

Sin división por cero en el cálculo real: BWT y FWT son sumas y medias de 3 términos fijos; `mediaArr` devuelve `null` con lista vacía (`experimento.js:89`). El cociente sí aparece en `msPorEpisodio`, que usa `Math.max(1, …)` como guarda.

## 6. Errores detectados en experimento.js (no corregidos; para Programación)

| Id | Archivo:línea | Entrada | Salida real | Causa |
|---|---|---|---|---|
| E1 | `experimento.js:443-444 (matrizOlvido)` | R_acoplado con R[1][A] = null (batería A sin datos en pasada 1) | olvido[1] = [-0.0389, 70.15, -0.05, -1.6667] (col. A = 70.15, debería ser sin dato) | null se compara y resta como 0 (null > mx, mx - fila[j]). Sin validar n>0 ni null. |
| E1b | `experimento.js:443-444 (matrizOlvido)` | R_acoplado con R[0][A] = null (P0 sin dato en A) | olvido[1][A] = -72.1833 (debería ser sin dato) | mx pasa a null y null - 72.1833 = -72.1833: se reporta una 'ganancia' inventada. |
| E2 | `experimento.js:452 y 454 (metricasModelo)` | R_acoplado con R[1][A] = null | BWT_porTarea A = 69.0333 (debería ser sin dato; 69.0333 = R[4][A] - 0) | resta directa sin comprobar null; BWT y FWT medios se contaminan en silencio. |
| E3 | `experimento.js:209-223 (resumirTarea)` | lista de episodios vacía (n = 0) | pctMinimo = Infinity (l.218), acciones = ['NaN', 'NaN', 'NaN', 'NaN', 'NaN'] (l.223, 0/0) | Math.min([]) = Infinity y 0/0 = NaN; en JSON quedan como null. No ocurre con n=30 y n=10. |

Los errores E1–E3 son latentes: con los datos actuales (todas las baterías con n>0 y R sin nulos) no se activan. Afectan a cualquier ejecución que deje una batería vacía. Ninguno altera los valores de `resumen.json`.

## 7. Límites

- `baselineSinControl` (b_j) no se puede recalcular desde R; se toma de `resumen.json`. Requiere simular la política sin control.
- Tolerancia: los valores guardados tienen 4 decimales. Una comparación de 1e-9 sin redondear fallaría en todo; por eso la recalculación se redondea igual que el código.
- Solo se analiza `resultados/` (ejecución completa). No se miran `rapido/` ni `sin_replay/`.

## 8. Reproducción

```
cd evolutivo   # desde la raíz del paquete
py -3.13 analisis/metricas_R.py
```
