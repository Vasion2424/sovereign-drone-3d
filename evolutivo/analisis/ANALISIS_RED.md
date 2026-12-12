# ANALISIS_RED.md · Ola 2 · acoplado (pool + red.json) frente a control

Tarea `experimento interno` · operación `experimento interno` · carpeta de trabajo `evolutivo/analisis/`.
Fuentes leídas: `README.md`, `metricas_R.md`, `metricas_R.json`, `cambios_internos.json`, `ablacion.json`, `significancia.json`, `preservacion.md`, `preservacion_z3.json`. Cifras comprobadas con `comprobar_ANALISIS_RED.py` (43/43 coinciden con los JSON).

Convención: "acoplado" = red.json con pool de neuronas crecibles encima; "control" = mismo proceso sin pool (solo se mueven las originales). P1–P4 = pasadas 1–4. Cifras de rendimiento en % del tiempo a ≤ 1,5 m; diferencias en puntos porcentuales (pp).

---

## 1. Resumen ejecutivo y veredictos

| Tema | Veredicto | Cifra clave |
|---|---|---|
| Métricas de olvido, BWT y FWT | **Correctas, con una FWT guardada inflada** | 58 de 58 coinciden con `resumen.json`. FWT guardada acoplado 61,18 pp, control 64,39 pp. |
| FWT con referencia P0 (no inflada) | Acoplado **negativa**, control **positiva** | Acoplado −1,78 pp; control +1,43 pp. |
| Cambios internos de las originales | **Verificados**; el acoplado las cambia menos que el control | Distancia L2 relativa en P4: acoplado 0,0498; control 0,0602. |
| Pool | Crece sin saturarse | Norma efectiva 0,68 → 1,32 → 2,27 → 2,91 (P1→P4). Saturación del pool 0 %. |
| Ablación 2×2 en C, P4 | El pool **resta** 5,4 pp dado que las originales cambiaron | Completo 56,03; pool anulado 61,40; solo pool 26,62; red 25,75. |
| Significancia (A y C, 10 escenarios) | **Solo C·P3 y C·P4** sobreviven a Holm | C·P3 −27,80 pp (p_Holm 0,016); C·P4 −14,95 pp (p_Holm 0,016). A: ninguna. |
| Preservación funcional al crecer | **Correcta**, bit a bit | Pool vacío = red.json en 148 282 entradas; 0 de 72 pasos de crecimiento cambian la salida. |
| Errores de código | **3 errores latentes** (E1–E3) en `experimento.js` | No se activan con los datos actuales; sí con una batería vacía. |

Conclusión de la Ola 2: el acoplado **no preserva el rendimiento** en la batería C (la tarea nueva más difícil para red.json). La pérdida frente al control es significativa en P3 y P4, y su origen es sobre todo que las originales cambian de forma distinta a la del control, no el pool por sí solo (matiz en la sección 4). La preservación funcional del pool es correcta, pero solo cubre el forward; `ciclo()` no está verificado.

---

## 2. Métricas recalculadas desde R (olvido, BWT, FWT)

Script: `metricas_R.py` (recalcula desde la matriz R de `resultados/pasada_k.json`). Resultado: **58 coinciden, 0 se corrigen, 0 sin dato** (tolerancia 1e-9 tras redondeo a 4 decimales, como el código).

Comprobaciones de entrada: R de `resumen.json` = R de cada `pasada_k.json` (10/10 filas); olvido de `resumen.json` = `olvidoTrasPasada` (todas); P0 acoplado = P0 control (sí, mismo modelo original).

### 2.1 Métricas guardadas (recalculadas = guardadas)

| Métrica | Acoplado | Control |
|---|---|---|
| BWT total (media A, B, C) | 1,3667 | −2,6889 |
| FWT total guardado (ref. "sin control") | 61,1833 | 64,3889 |

### 2.2 Olvido por batería (pp, valor de la pasada 4)

| Modelo | Original | A | B | C |
|---|---|---|---|---|
| Acoplado P4 | 0,2000 | 4,1500 | 0,7000 | −7,9500 |
| Control P4 | 0,1500 | 3,6167 | 0,0333 | 4,9000 |

Un olvido negativo es una ganancia: la pasada actual supera el máximo de las pasadas anteriores. El acoplado gana en C (−7,95) y el control la pierde (+4,90).

### 2.3 FWT inflada y FWT con referencia P0

El FWT guardado resta `b_j` de una política que solo mantiene la posición (acción 0, `experimento.js:826`, `evaluarBaterias(() => 0)`). Cualquier controlador supera ese suelo en 60–97 pp. Por eso **la FWT guardada está inflada y no mide transferencia**.

Propuesta: `FWT_P0 = (1/3) · Σ_j ( R[k_j − 1][j] − R[0][j] )`, con R[0][j] = modelo original sin entrenar en la tarea j.

| Modelo | Término A | Término B | Término C | **FWT_P0** |
|---|---|---|---|---|
| Acoplado | 0,0000 | 0,0500 | −5,3833 | **−1,7778** |
| Control | 0,0000 | 0,1000 | 4,1833 | **+1,4278** |

- Término A = 0 por construcción (k_A − 1 = 0).
- Lectura: el acoplado baja en C antes de entrenarla (P2 C = 20,37 frente a P0 C = 25,75); el control sube (29,93).
- Sobre dos términos (B y C), el acoplado da −2,67 pp. Se mantiene la media sobre tres para comparar con el FWT guardado.

---

## 3. Cambios internos por pasada

Referencia: `modelo/red.json` (293 parámetros; layout W1 24×6 | b1 24 | W2 5×24 | b2 5). Comprobación: ΔW de la red frente a sí misma = 0 (`maxDiferenciaW0VsRedJson = 0`). Estados fijos: 33 960 observaciones de la batería de red.json.

### 3.1 ΔW y distancia relativa por pasada

| Pasada | Acoplado ΔL2 total | Acoplado L2 rel. | Control ΔL2 total | Control L2 rel. |
|---|---|---|---|---|
| P1 | 0,0000 | 0,0000 | 2,8356 | 0,0271 |
| P2 | 2,8301 | 0,0271 | 3,9736 | 0,0380 |
| P3 | 4,1317 | 0,0395 | 5,4941 | 0,0526 |
| P4 | **5,2061** | **0,0498** | **6,2895** | **0,0602** |

Desglose en P4:

| Capa | Acoplado ΔL2 (rel.) | Control ΔL2 (rel.) |
|---|---|---|
| W1 (144) | 4,0085 (0,0398) | 4,6295 (0,0460) |
| b1 (24) | 1,2946 (0,4731) | 1,6140 (0,5898) |
| W2 (120) | 2,9919 (0,1077) | 3,9107 (0,1407) |
| b2 (5) | 0,6389 (0,2188) | 0,4760 (0,1631) |

- En P1 el acoplado no toca las originales (ΔW = 0 en todas las capas, `tasaOriginales = 0`). El control sí las cambia desde P1. Las originales solo empiezan a cambiar en P2 (`tasaOriginales` 0,1 → 0,25 → 0,5).
- En P4 el acoplado cambia las originales un 17 % menos que el control en L2 relativa (0,0498 frente a 0,0602).

### 3.2 Norma del pool y saturación

| Pasada | Nodos vivos pool | Rutas vivas | Norma efectiva pool | Saturación originales (estados fijos) | Saturación pool |
|---|---|---|---|---|---|
| red.json | 0 | 0 | — | 0,2329 | — |
| P1 | 4 | 44 | 0,6779 | 0,2329 | 0 |
| P2 | 4 | 44 | 1,3162 | 0,2345 | 0 |
| P3 | 8 | 88 | 2,2717 | 0,2387 | 0 |
| P4 | 8 | 88 | 2,9057 | 0,2355 | 0 |

- Saturación = fracción de activaciones con |h| > 0,95. Las originales saturan entre 21,8 % (on-policy, acoplado P4) y 24,3 % (on-policy, control P2) en todos los modelos; en estados fijos, entre 23,3 % y 24,1 %.
- El pool nunca satura (0 %). Su activación media en estados fijos es 0,0106 (P1) → 0,1056 (P4).
- Las podas de originales son 0 en todas las pasadas.

### 3.3 Neuronas originales que más cambiaron (top 3, P4)

| Modelo | Rango 1 | Rango 2 | Rango 3 |
|---|---|---|---|
| Acoplado | n.º 0 (ΔL2 1,3975; rel. 0,0786) | n.º 13 (1,3353; 0,0577) | n.º 20 (1,2907; 0,0623) |
| Control | n.º 10 (1,8739; 0,0575) | n.º 17 (1,6626; 0,0927) | n.º 21 (1,6016; 0,0762) |

### 3.4 Histogramas de acciones (estados fijos, argmax)

Orden: mantener, subir, bajar, izquierda, derecha.

| Modelo | mantener | subir | bajar | izquierda | derecha |
|---|---|---|---|---|---|
| red.json | 0,1447 | 0,3102 | 0,1032 | 0,2105 | 0,2313 |
| Acoplado P1 | 0,1429 | 0,3090 | 0,1046 | 0,2094 | 0,2340 |
| Acoplado P2 | 0,0749 | 0,4051 | 0,2356 | 0,2163 | 0,0681 |
| Acoplado P3 | 0,1517 | 0,2338 | 0,1930 | 0,2499 | 0,1716 |
| Acoplado P4 | 0,1101 | 0,2575 | 0,1549 | 0,2098 | 0,2676 |
| Control P1 | 0,0270 | 0,8278 | 0,0203 | 0,0309 | 0,0939 |
| Control P2 | 0,0112 | 0,8753 | 0,0155 | 0,0335 | 0,0644 |
| Control P3 | 0,0100 | 0,4428 | 0,1507 | 0,0522 | 0,3442 |
| Control P4 | 0,0010 | 0,4779 | 0,1400 | 0,0626 | 0,3186 |

Lectura: el control concentra la política en "subir" (83–88 % en P1–P2) y luego se reparte. El acoplado mantiene una distribución más parecida a red.json. En la batería C de P4, el acoplado baja la acción "bajar" de 0,1452 (red.json) a 0,1072 y sube "mantener" de 0,0134 a 0,0483 (medias por episodio de `bateriasMediaPorEpisodio`).

---

## 4. Ablación 2×2 pool / originales (baterías A, B, C, D)

Definiciones (`ablacion.json`):
- **completo**: pool cambiado + originales cambiadas (acoplado Pk).
- **pool anulado**: pool a cero + originales cambiadas.
- **solo pool**: pool cambiado + originales congeladas a red.json.
- **referencia**: red.json (pool vacío, originales de red.json).

Los efectos son por intervención en los pesos, no causales sobre el entrenamiento.

### 4.1 Batería C, P4 (la de atención especial)

| Condición | C (%) | Efecto |
|---|---|---|
| red.json (referencia) | 25,75 | |
| solo pool | 26,62 | pool aislado: +0,87 pp |
| pool anulado | 61,40 | originales cambiadas sin pool: +35,65 pp |
| completo (acoplado P4) | 56,03 | pool dado originales cambiadas: −5,37 pp; originales dado pool: +29,42 pp; interacción: −6,23 pp |

Cifras de 2×2 con las cuatro condiciones completas: `ablacion.json › pasadas.P4`.

### 4.2 Efectos por batería y pasada (pp)

Aporte del pool dado las originales cambiadas / aporte de las originales dado el pool:

| Pasada | A | B | C | Batería original |
|---|---|---|---|---|
| P1 | 2,03 / 0 | 0,05 / 0 | 1,67 / 0 | 0,04 / 0 |
| P2 | −0,13 / 3,03 | 0,07 / 0,13 | −1,55 / −3,70 | −0,04 / −0,01 |
| P3 | 0,60 / −1,77 | 0,35 / −0,25 | −3,32 / 25,40 | −0,01 / −0,09 |
| P4 | 0,02 / −0,27 | −0,40 / −0,45 | −5,37 / 29,42 | −0,06 / −0,16 |

Notas:
- En P1 el pool no cambia nada más allá de la ablación: las originales están sin tocar, así que el aporte de las originales es 0 por construcción.
- En P3 y P4, en C, las originales explican casi todo el efecto (+25,4 y +29,4 pp dado el pool). El pool resta en ambas (−3,3 y −5,4 pp).
- **Matiz al README:** el README concluye que "el pool no es el responsable de la pérdida de C frente al control". Eso es cierto en el sentido de que el pool aislado es casi neutro (+0,87 pp) y la mayor parte del efecto viene de las originales. Pero dado que las originales cambiaron, **el pool sí resta 5,4 pp** en P4. Debe leerse como "no es la causa principal", no como "no tiene efecto".

---

## 5. Significancia en A y C (acoplado − control, 10 escenarios por batería)

Bootstrap: 10 000 remuestreos, semilla 20261204, IC 95 %. Permutación de signo exacta (1024 combinaciones). Holm sobre 8 pruebas (A y C × P1–P4). Pareado por escenario.

| Batería · paso | Dif. (pp) | IC 95 % bootstrap | p t pareada | p permutación exacta | p Holm (8) | Significativa |
|---|---|---|---|---|---|---|
| A · P1 | −2,10 | [−5,56; +0,83] | 0,249 | 0,266 | 1,000 | no |
| A · P2 | −1,58 | [−3,89; +0,30] | 0,197 | 0,219 | 1,000 | no |
| A · P3 | −1,00 | [−5,19; +2,83] | 0,654 | 0,609 | 1,000 | no |
| A · P4 | −2,12 | [−6,47; +3,24] | 0,434 | 0,455 | 1,000 | no |
| C · P1 | −0,07 | [−5,72; +5,73] | 0,983 | 0,986 | 1,000 | no |
| C · P2 | −9,57 | [−16,55; −2,75] | 0,030 | 0,029 | 0,176 | no tras Holm |
| C · P3 | −27,80 | [−36,70; −18,80] | 0,0003 | 0,002 | 0,016 | **sí** |
| C · P4 | −14,95 | [−18,85; −11,04] | 0,0001 | 0,002 | 0,016 | **sí** |

- Solo C·P3 y C·P4 son significativas tras Holm: el IC no cruza 0 y el p de permutación ajustado es < 0,05.
- C·P2 es significativa sin corregir (p = 0,029) pero no tras Holm (0,176).
- A no es significativa en ninguna pasada. Las diferencias de 1–3 pp de A no son concluyentes.

---

## 6. Preservación funcional al crecer

Fuente: `preservacion.md` (verificación independiente), `preservacion_z3.json`.

**6.1 Pool vacío = red.json.** Bit a bit idéntico en las cinco comparaciones: 100 000 entradas aleatorias en [−1,1]⁶ (semilla 12345) y 48 282 casos borde. 0 logits con bits distintos, 0 acciones distintas. Error máximo 0.

**6.2 Tras crecer, la salida no cambia.** 20 895 entradas, 6 pasos de 4 neuronas (hasta 24 en el pool), 12 modelos (red.json, control P1–P4, acoplado P1–P4, 3 sintéticos):

| Modelo | Pasos que cambian la salida | Neuronas al final | Distancia L2 rel. a red.json |
|---|---|---|---|
| red.json | 0/6 | 48 | 0 |
| Acoplado P2 (snapshot) | 0/6 | 48 | 0,02709 |
| Acoplado P4 (snapshot) | 0/6 | 48 | 0,04983 |

- Control de sensibilidad: neurona del pool con W2 = 1e-3 cambia la salida en 20 518 de 20 895 entradas. La prueba sí detecta cambios.
- **Nota:** la invariancia es **por construcción**. Los pesos de salida del pool empiezan en 0 (`red_soberana.js`), así que la neurona nueva no altera la salida hasta que su peso de salida cambie. No es una propiedad emergente del entrenamiento.

**6.3 Z3 / FP64.** `preservacion_z3.json`: 7 de 7 comprobaciones no informativas dan el resultado esperado (ninguna `unknown`). Hay una octava comprobación informativa (C7: −0 + +0 = +0, sat) que es la única diferencia bit a bit posible: un logit exactamente −0 pasa a +0. El argmax no cambia porque usa `>`.

**Límites de lo comprobado:** solo forward (logits y acción). `ciclo()` (conservación, poda, mutación, creación) cambia pesos y vidas y **no está cubierto**. Entradas finitas (NaN e Infinity quedan fuera). No se ejerce el camino de presión de capacidad por uso ni los rechazos reales por caída de métricas.

---

## 7. Errores latentes E1–E3 en `experimento.js` (para Programación)

Los números de línea de `metricas_R.md` están desactualizados. Las líneas de esta tabla son las actuales de `experimento.js`. Los errores se comprobaron leyendo el código y el comportamiento de JavaScript (`null` se convierte en 0 en la resta, `null > −Infinity` es verdadero); no se volvieron a ejecutar en esta sesión.

| Id | Archivo:línea | Entrada (contraejemplo) | Salida real | Esperado | Causa |
|---|---|---|---|---|---|
| **E1** | `experimento.js:579-586` (`matrizOlvido`, resta en l. 584) | R acoplado con R[1][A] = null (batería A sin datos en P1) | olvido[1][A] = 70,15 | sin dato | `fila[j]` = null se resta como 0: 70,15 − null = 70,15. Sin validar n > 0 ni null. |
| **E1b** | `experimento.js:579-586` (`matrizOlvido`, l. 582–584) | R acoplado con R[0][A] = null (P0 sin dato en A) | olvido[1][A] = −72,18 | sin dato | `mx` pasa a null al cumplirse `null > −Infinity`; luego null − 72,18 = −72,18: se reporta una "ganancia" inventada. |
| **E2** | `experimento.js:592` (BWT) y `:601` (BWT_porTarea) | R acoplado con R[1][A] = null | BWT_porTarea A = 69,03 | sin dato | Resta directa sin comprobar null; BWT y FWT medios se contaminan en silencio. |
| **E3** | `experimento.js:264-278` (`resumirTarea`, l. 273 y 278) | lista de episodios vacía (n = 0) | pctMinimo = Infinity; acciones = NaN (×5) | sin dato | `Math.min()` de lista vacía = Infinity; 0/0 = NaN. En JSON quedan como `null`/"NaN". |

- Los cuatro son **latentes**: con los datos actuales (todas las baterías con n > 0 y R sin nulos) no se activan. `resumen.json` no se altera.
- No se han modificado: corregirlos es trabajo de Programación.

---

## 8. Límites

- **Una sola semilla** de red (42) y una de entorno (7). El IC mide variabilidad entre escenarios, no entre entrenamientos.
- **10 escenarios por batería:** poca potencia. Las diferencias de 1–3 pp de A no son concluyentes.
- **Ablación no causal:** la descomposición pool/originales es por intervención en los pesos, no un análisis del entrenamiento. Los efectos de interacción son grandes (−6,23 pp en C·P4).
- **Bloque de originales:** la ablación trata como originales las 24 neuronas + b2 (no solo W1, b1, W2).
- **Activación fija vs on-policy:** los estados fijos son los que vio red.json. Comparan las mismas entradas, no la distribución que visita cada modelo.
- **`ciclo()` sin verificar:** la preservación funcional solo cubre forward (sección 6).
- **FWT baseline no recalculable:** `b_j` (la política sin control) se toma de `resumen.json`. Requiere simular la política sin control.
- **Errores E1–E3** latentes: no afectan a los valores actuales, pero cualquier ejecución con una batería vacía los activa.
- **Cifras con 4 decimales:** las tablas de `resumen.json` vienen redondeadas; la comparación de metricas_R usa redondeo a 4 decimales.

---

## 9. Lista de archivos y orden de ejecución

### 9.1 Archivos de `evolutivo/analisis/`

| Archivo | Contenido |
|---|---|
| `README.md` | Descripción de la parte A/B/C y comandos de reproducción. |
| `comun.js` | Carga de snapshots, ablaciones, baterías, activaciones. |
| `evaluar_todo.js` | Evalúa red.json, acoplado P1–P4, control P1–P4 y ablaciones; escribe `cache/`. |
| `cache/` | Resultados por episodio y activaciones por neurona (`eval_*.json`, `estados_red.json`). |
| `cambios_internos.js` → `.json`, `.csv` | Parte A: ΔW, norma del pool, saturación, histogramas, top neuronas. |
| `ablacion.js` → `.json`, `.csv` | Parte B: diseño 2×2 y referencia. |
| `significancia.py` → `significancia.json` | Parte C: bootstrap, t pareada, permutación, Wilcoxon, Holm. |
| `metricas_R.py` → `metricas_R.json`, `metricas_R.md` | Olvido, BWT, FWT recalculados desde R. |
| `preservacion.js` → `preservacion.json`, `preservacion.md` | Preservación funcional al crecer. |
| `preservacion_z3.py` → `preservacion_z3.json` | Comprobaciones Z3 / FP64. |
| `casos_borde_js.js` | Casos borde ejecutados sobre `experimento.js`. Lo creó otro agente; no lo he leído en esta sesión. |
| `comprobar_ANALISIS_RED.py` | Comprobación de 43 cifras de este documento contra los JSON. |
| `ANALISIS_RED.md` | Este documento. |

Nota: `metricas_R.md`, `preservacion*` y `casos_borde_js.js` los creó otro agente (11:27–11:44). Este documento usa sus resultados tal como están en los JSON, verificados como se indica.

### 9.2 Orden de ejecución (desde la raíz del proyecto)

1. `tools/node/node.exe evolutivo/analisis/evaluar_todo.js` (~40 s). **Primero**: las partes A, B y C leen `cache/`.
2. `tools/node/node.exe evolutivo/analisis/cambios_internos.js` (parte A).
3. `tools/node/node.exe evolutivo/analisis/ablacion.js` (parte B).
4. `py -3.13 evolutivo/analisis/significancia.py` (parte C). Usa NumPy 2.5.2 y SciPy 1.15.3; SciPy avisa de que pide NumPy < 2.5 (comprobado con `comprobacion_con_cache`).
5. `py -3.13 evolutivo/analisis/metricas_R.py` (lee `resultados/`; independiente de los pasos 1–4).
6. `tools/node/node.exe evolutivo/analisis/preservacion.js` y `py -3.13 evolutivo/analisis/preservacion_z3.py` (independientes de los pasos 1–4).
7. `python -I evolutivo/analisis/comprobar_ANALISIS_RED.py` (comprobación final de este documento; sale con 0 si las 43 cifras coinciden).

Sobre el entorno de esta sesión: el `python` del PATH es 3.12 y no tiene NumPy, así que `significancia.py`, `metricas_R.py` y `preservacion_z3.py` no se volvieron a ejecutar aquí. Las cifras se comprobaron contra los JSON guardados, no re-ejecutando los scripts. El script `comprobar_ANALISIS_RED.py` usa solo biblioteca estándar.
