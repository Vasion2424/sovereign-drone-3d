# LEYES_CRECIMIENTO — leyes de `sovereign_growing_subword` y su traducción al MLP del dron

Tarea: experimento interno · Operación experimento interno · 2026-12-04
Fuentes leídas (solo lectura, ningún archivo fuera de `evolutivo/` modificado, sin código):

- `<INVESTIGACION>/sovereign_growing_subword.py` — 3051 líneas, leídas completas. Todos los números son los del archivo.
- `sim/red.js` — 176 líneas, completo.
- `modelo/red.json` — 380 líneas, completo. Pesos en las líneas 11–303.

Las referencias `Lnnn` indican línea. `sgs:` = `sovereign_growing_subword.py`.

---

## 0. Fuentes y limitaciones (leer antes de usar este documento)

| Fuente | Estado |
|---|---|
| Informe **experimento interno** (conclusión a verificar: "el crecimiento no demostró mejorar la validación") | **No encontrado** en el espacio de trabajo interno. El listado de la carpeta no contiene esa operación y la búsqueda por patrón agotó el tiempo. **Esa conclusión queda sin verificar** en este documento. |
| Informe sustituto **experimento interno** (ruta interna no publicada) | Leído solo como referencia de la batería del dron (30 escenarios de 60 s: viento, ráfagas, viento+ráfagas+lluvia; criterio = % del tiempo a ≤1,5 m de P). **No es un informe de crecimiento**: no confirma ni refuta la conclusión de experimento interno. |
| Cifras de referencia del dron | Tomadas de experimento interno (red neuronal: 99,84 % promedio, 97,17 % peor escenario, 0 choques) y de `modelo/red.json` `metadatos.fitnessValidacion` (L372–377: 99,7222 % medio, 93,3333 % mínimo, 0 choques). |

Si aparece el informe de experimento interno, hay que contrastar sus cifras con la sección 4 antes de dar por buena la conclusión.

---

## 1. Constantes globales (sgs: L24–L54)

| Constante | Valor | Línea | Efecto en el cultivo |
|---|---|---|---|
| `D_MODEL` | 32 | 24 | Dimensión interna por defecto (Transformer). No aplica al MLP. |
| `HEADS` | 2 | 25 | Cabezas de atención por defecto. No aplica al MLP. |
| `CONTEXT` | 256 | 26 | Contexto en tokens por defecto. No aplica al MLP. |
| `BASE_VOCAB_SIZE` | 256 | 27 | Bytes base del tokenizador. No aplica al MLP. |
| `DEFAULT_TARGET_VOCAB_SIZE` | 1024 | 28 | Vocabulario BPE objetivo. No aplica al MLP. |
| `TOKENIZER_VERSION` | 1 | 29 | Versión del tokenizador. No aplica al MLP. |
| `LEARNING_RATE` | 0,0002 | 32 | Tasa de AdamW (`make_optimizer`, L1257) y restaurada al reanudar (L2120). |
| `REPLAY_RATIO` | 0,50 | 33 | Solo se **imprime y guarda** (L1179, L2247). **No controla la mezcla** de replay (ver sección 3.3, R1). |
| `BATCH_SIZE` | 2 | 34 | Tamaño de lote; en modo replay se usan 1 + 1 secuencias (L1032–1033). |
| `WEIGHT_DECAY` | 0,01 | 35 | Decaimiento de AdamW (L1258). |
| `GRAD_CLIP` | 1,0 | 36 | Recorte de norma de gradiente (L2314). |
| `SEED` | 42 | 37 | Semilla global (L1888) y base de semillas de reglas (L2006, L2060). |
| `EVAL_INTERVAL` | 200 | 39 | Cada cuántos pasos se evalúan todos los corpus (L2353). |
| `STAGNATION_EVALS` | 4 | 40 | Evaluaciones mínimas para medir estancamiento (L1420, L2456). |
| `PLATEAU_TOLERANCE` | 0,01 | 41 | Mejora relativa por debajo de la cual se considera meseta (L1445, L1453, L2463). |
| `MAX_GENERALIZATION_GAP` | 0,30 | 42 | Brecha que solo genera aviso en `consider_growth` (L1477–1478) y que bloquea la recomendación final de ampliar (L1575). |
| `ACTIVE_THRESHOLD` | 0,85 | 43 | Fracción mínima de neuronas activas en **todos** los bloques para presión de capacidad (L1269). |
| `USED_THRESHOLD` | 0,70 | 44 | Fracción mínima de neuronas activas **y usadas recientemente** (L1270). |
| `CREATE_INTERVAL` | 50 | 46 | Creación de neuronas cada 50 ticks (L858). |
| `CONSERVE_INTERVAL` | 10 | 47 | Conservación y poda cada 10 ticks; ventana de uso = 10 ticks (L747). |
| `WINDOW` | 200 | 48 | Tamaño de la ventana circular de uso y periodo de mutación (L686–692, L820). |
| `PRUNE_PROBABILITY` | 0,25 | 49 | Probabilidad de restar 1 de vida a una ruta o nodo sin uso (L780, L791, L805). |
| `MODEL_FAMILY` | "sovereign_growing_subword_v5" | 51 | Identificador de checkpoint (sin efecto numérico). |
| `FORMAT_VERSION` | 5 | 53 | Versión de formato de checkpoint (L1184, L1132). |
| `SUPPORTED_FORMAT_VERSIONS` | {5} | 54 | Versiones de checkpoint aceptadas (L1132). |

Globales no numéricas: `ACTIVE_TOKENIZER`, `DASHBOARD_HISTORY`, `LIVE_DASHBOARD` (L58–60).

---

## 2. Literales numéricos y valores por defecto dentro de las secciones

### 2.1 Reglas de vida y FFN

| Lugar | Valor | Línea | Significado |
|---|---|---|---|
| Defaults de `SovereignFFN` | `d_model=32`, `capacity=32`, `initial_active=24` | 217 | Anchura máxima por defecto 32; neuronas activas al inicio 24 (`min(24, capacity)`, L222). |
| Máscara inicial | `active[:initial_active] = True` | 231 | Las neuronas de reserva (25–32) empiezan inactivas. |
| `F.gelu` en la capa oculta | GELU | 251 | **Activación de la FFN de sgs.** Distinta de la del dron (ver sección 4.2). |
| Pesos nuevos de expansión de dimensiones | `zero_()` | 291–294 | Conexiones nuevas en cero (única parte del código que inicia en cero). |
| Defaults de `SovereignRules` | `seed=42`, `prune_probability=0.25`, `conserve_interval=10`, `create_interval=50`, `window=200`, `min_active=4` | 652–657 | Valores por defecto de reglas. |
| Semilla de reglas | `seed + 77777` | 660 | Generador de poda. |
| Vida inicial de conexiones de entrada | 10 | 677 | Columnas de entrada activas al inicio. |
| Vida inicial de conexiones de salida | 10 | 678 | Filas de salida activas al inicio. |
| Vida inicial de nodos | 5 | 679 | Neuronas activas al inicio. |
| Ventanas de uso | `uint8`, forma `(WINDOW, …)` | 685–692 | Historial de uso por tick. |
| Suelo de activos | `min(4, capacity)` | 657, 669 | Mínimo de neuronas que la poda no puede rebasar. |

### 2.2 Umbrales de uso, conservación, creación y mutación

| Lugar | Valor | Línea | Significado |
|---|---|---|---|
| Umbral de uso | `0.10 · max(batch)`, epsilon `1e-12` | 734–736 | Una ruta/nodo cuenta como "usado" si supera el 10 % del máximo de ese tick. **Relativo al máximo**, no absoluto. |
| Conteo para conservar | `>= 8` usos en los últimos 10 ticks | 757–759 | Umbral de conservación. |
| Incremento de vida por conservación | `+1` | 761–763 | Por evento de conservación. |
| Decremento de poda | `−1` (con p = 0,25) | 781–783, 792–794, 806–808 | Por evento de conservación en el que la ruta no tuvo uso. |
| Mutación: umbral de uso intenso | `>= 120` usos en la ventana de 200 | 826, 837, 842 | Activa la mutación una sola vez por elemento (flags, L831, L847–848). |
| Mutación: incremento de nodo | `+30` | 832 | Vida adicional del nodo. |
| Mutación: incremento de ruta | `+60` | 850–851 | Vida adicional de entradas y salidas. |
| Vida de nodo recién creado | 6 | 866 | Neurona nueva. |
| Vida de rutas recién creadas | 11 y 11 | 867–868 | Entrada y salida de la neurona nueva. |
| Pesos de la neurona nueva | `N(0, 0.18)` | 874–875 | **No es cero** (ver sección 4.2, corrección). |
| Vida de canales nuevos al ampliar `d_model` | `1` (activo) | 918–919 | Solo ampliación de dimensiones. |

### 2.3 Crecimiento

| Lugar | Valor | Línea | Significado |
|---|---|---|---|
| Anchura siguiente, escalón 1 | 48 | 1280–1281 | Si `actual < 48`, el destino es 48. |
| Anchura siguiente, escalón 2 | 64 | 1282–1283 | Si `actual < 64`, el destino es 64. |
| Anchura siguiente, resto | `max(actual+1, ⌊(3·actual+1)/2⌋)` | 1285 | Factor ≈ 1,5. |
| Contexto siguiente | `⌊(3·actual+1)/2⌋`, acotado por datos | 1294–1299 | Factor ≈ 1,5. |
| Gracia por defecto | `post_growth_grace_evals=8` | 1411; CLI 2912 | Evaluaciones antes de otra expansión. |
| Parada por expansiones infructuosas | `max_unproductive_growths=6` | CLI 2924, L2480–2484 | Parada tras 6 expansiones sin mejora útil. |
| Optimizador tras crecer | `make_optimizer` | 1514 | El estado de AdamW se reinicia. |

### 2.4 Replay, puntuación y diagnóstico

| Lugar | Valor | Línea | Significado |
|---|---|---|---|
| Replay: secuencias por lote | `get_batch(..., 1)` + `get_batch(..., 1)` | 1032–1033 | Mezcla 50/50 **fija**. |
| Sin replay | lote de 2 nuevas | 1029–1030 | 100 % nuevo. |
| Tolerancia de retención | `retention_tolerance=0.10` | 1074; CLI 2920 | Regresión tolerada frente al mejor resultado por corpus. |
| Factor de penalización | `· 0.25` | 1098 | Escala la penalización de retención. |
| Epsilon de división | `1e-8` | 1087, 1095, 1428–1451 | Protección contra división por cero. |
| Umbral de aviso por empeoramiento | `val_gain < -0.02` o `train_gain < -0.05` | 1441 | Pospone crecimiento una evaluación. |
| Meseta larga | `n >= 8`, `validation_history[-8]` | 1449–1450 | Ventana de 8 evaluaciones. |
| Umbral de dominio en diagnóstico | `±0.05` | 1618–1619 | Mejora o empeoramiento por corpus para el informe de especialización. |
| Historial de validación guardado | `[-16:]` | 2533–2534, 2715–2716 | Últimas 16 evaluaciones. |
| Historial de evaluación | 250 | 2416–2417 | Registro de evaluación. |
| Umbral de mínimo de texto | 20 caracteres | 985, 1001 | Validación de corpus. |
| Corte de holdout | `int(len·0.95)` | 1003 | 5 % para validación. |
| Sonda de entrenamiento | `min(8192, len)` | 2125 | Tokens de sonda. |
| Autoguardado periódico | 100 | 2596; CLI 2904 | Cada 100 pasos. |
| Reporte de consola | cada 100 pasos | 2340 | Solo información. |
| Hilos de torch | 2 | 1890 | Solo rendimiento. |
| Tokenizador: frecuencia mínima | 2 | 96, 121–122 | Parada de merges BPE. |

### 2.5 Parámetros de la CLI (valor por defecto)

| Parámetro | Valor | Línea | Notas |
|---|---|---|---|
| `--steps` | 1000 | 2901 | Pasos totales. |
| `--autosave-interval` | 100 | 2904 | |
| `--early-stop-patience-evals` | 30 | 2908 | Evaluaciones sin mejora útil antes de parar (`0` lo desactiva). |
| `--post-growth-grace-evals` | 8 | 2912 | |
| `--min-improvement` | 0,001 | 2916 | Mejora relativa mínima de score. |
| `--retention-tolerance` | 0,10 | 2920 | |
| `--max-unproductive-growths` | 6 | 2924 | |
| `--capacity` (si no se indica) | 32 | 2033 (help en 2931) | Anchura FFN inicial. |
| `--depth` | 1 | 2034 | |
| `--d-model` | 32 | 2035 | |
| `--heads` | 2 | 2036 | |
| `--context` | 256 | 2037 | |
| `--vocab-size` | 1024 (mín. 256) | 2885–2886 | |
| `--dashboard-interval` | 20 | 2889 | |
| `--visual-port` | 8765 | 2893 | |
| `--max-new-tokens` (chat) | 160 | 2958 | |
| `--temperature` (chat) | 0,8 | 2960 | |
| `--top-k` (chat) | 40 | 2961 | |

Límites `--max-*` (capacidad, profundidad, d_model, heads, contexto): `None` = sin tope (L3004–3019).

### 2.6 Literales de visualización y monitor (no afectan al entrenamiento)

`build_network_snapshot` (L1786–1840): `max_nodes_per_kind=90`, `max_edges=1800`, proporciones de posición 0,06 / 0,88 / 0,50 / 0,94, filtro de peso `1e-7` (L1830, L1834). Servidor local en el puerto 8765 (L1734). Límite de 2000 métricas y 100 etapas guardadas (L2330, L2091), 500 eventos (L2536), 250 evaluaciones (L2416). Estos valores solo cambian lo que se muestra.

### 2.7 Literales del tokenizador BPE (no aplican al MLP)

Base 256 (L27), objetivo 1024 (L28), patrón de pretokenización (L30), `max_merges = target - 256` (L110), frecuencia mínima 2 (L96), IDs de merge `256 + k` (L125, L158).

---

## 3. Leyes de crecimiento y de vida: tabla

Las leyes se agrupan en: vida de conexiones y nodos (V), crecimiento (G), replay (R) y puntuación/parada (S). Cada una tiene su condición exacta y la línea donde está.

### 3.1 Vida de conexiones y nodos (`SovereignRules`, L648–979)

| Ley | Condición exacta | Constante (valor) | Efecto | Línea |
|---|---|---|---|---|
| V1 · Uso por tick | `use_in = (x > 0.10·max(x)) & máscara_in`; igual para `use_out` y `use_node = (act > 0.10·max(act)) & activo` | 0,10; ε=1e-12 | Registra qué rutas y nodos participaron en el tick. | 720–744 |
| V2 · Conservación | `c % 10 == 0` | `CONSERVE_INTERVAL`=10 | Cada 10 ticks evalúa la ventana de los últimos 10. | 747–753 |
| V3 · Conservación de nodo | `count_nodo ≥ 8` y `vida_nodo > 0` | 8 | `vida_nodo += 1`. | 757, 761 |
| V4 · Conservación de entrada | `count_in ≥ 8` y `máscara_in` | 8 | `vida_in += 1`. | 758, 762 |
| V5 · Conservación de salida | `count_out ≥ 8` y `máscara_out` | 8 | `vida_out += 1`. | 759, 763 |
| V6 · Poda de entrada | `vida_in > 0` y `uso_in = 0` en la ventana de 10 ticks; con probabilidad p | p=0,25 (`PRUNE_PROBABILITY`) | `vida_in −= 1`. | 774–783 |
| V7 · Poda de salida | `vida_out > 0` y `uso_out = 0` en la ventana; con probabilidad p | p=0,25 | `vida_out −= 1`. | 785–794 |
| V8 · Poda de nodo | `vida_nodo > 0` y `uso_nodo = 0` en la ventana; `activos > min_active`; con probabilidad p | p=0,25; `min_active`=4 | `vida_nodo −= 1`; corta si ya hay 4 activos. | 796–808 |
| V9 · Mutación (uso intenso) | `c % 200 == 0` | `WINDOW`=200 | Ver V10–V12. | 820 |
| V10 · Mutación de nodo | `uso_nodo_ventana ≥ 120` y `vida_nodo > 0` y no mutado | 120 | `vida_nodo += 30`; marca `node_mutated`. | 825–834 |
| V11 · Mutación de entrada | `uso_in_ventana ≥ 120` y `vida_in > 0` y no mutada | 120 | `vida_in += 60`; marca `in_mutated`. | 836–851 |
| V12 · Mutación de salida | `uso_out_ventana ≥ 120` y `vida_out > 0` y no mutada | 120 | `vida_out += 60`; marca `out_mutated`. | 841–851 |
| V13 · Creación de neurona | `c % 50 == 0` y existe un nodo con `vida ≤ 0` | `CREATE_INTERVAL`=50 | Toma la **última** inactiva (`reserve[-1]`, L862). | 857–862 |
| V14 · Elección de entrada y salida nuevas | `x_idx` = fila de `argmax(uso_in)`; `y_idx` = columna de `argmax(Σ uso_out)` | — | Une la neurona nueva con la entrada y la salida más usadas. | 863–864 |
| V15 · Vidas de la neurona nueva | `vida_nodo=6`, `vida_in[x_idx,h]=11`, `vida_out[h,y_idx]=11` | 6, 11, 11 | Vidas iniciales. | 866–868 |
| V16 · Pesos de la neurona nueva | `N(0, 0.18)` en `W_in[h,x_idx]` y `W_out[y_idx,h]` | 0,18 | Peso aleatorio pequeño. **No hay reinicio de sesgo** (ver R2). | 874–875 |
| V17 · Ampliación de canales de entrada/salida | `d_model` aumenta: `vida = 1` en canales nuevos hacia neuronas vivas | 1 | Canales nuevos conectados con neuronas activas. | 914–919 |
| V18 · Ampliación de FFN | pesos y sesgos nuevos = 0; máscaras nuevas = 0; neuronas nuevas inactivas | 0 | Crecimiento sin salto brusco. | 270–323, esp. 291–294 |
| V19 · Sincronización de máscaras | `máscara_in = (vida_in > 0) & activo`; `máscara_out = (vida_out > 0) & activo`; `activo = vida_nodo > 0` | 0 | Solo lo vivo participa en la red. | 709–718 |
| V20 · Contadores | creadas, podadas, conservadas, mutadas | — | Métricas para el informe. | 695–704, 765–878 |

### 3.2 Crecimiento (`expand_model`, `consider_growth`, L1262–1517)

| Ley | Condición exacta | Constante (valor) | Efecto | Línea |
|---|---|---|---|---|
| G1 · Presión de capacidad | **Todos** los bloques: `activas/capacidad ≥ 0,85` **y** `uso_reciente/capacidad ≥ 0,70` | 0,85; 0,70 | Requisito de saturación estructural. | 1265–1274; 43–44 |
| G2 · Mínimo de historia | `n = min(len(val), len(train)) ≥ 4` | 4 | Sin historia no hay crecimiento. | 1419–1421 |
| G3 · Ganancias recientes | `val_gain = (v[−4] − v[−1]) / abs(v[−4])`; `train_gain` análoga; `gap = (val − train) / abs(train)` | — | Medida de mejora y brecha. | 1423–1430 |
| G4 · Bloqueo por empeoramiento | `val_gain < −0,02` **o** `train_gain < −0,05` | −0,02; −0,05 | Pospone crecimiento una evaluación. | 1441–1443 |
| G5 · Estancamiento corto | `val_gain < 0,01` **y** `train_gain < 0,01` | 0,01 | `stalled = True`. | 1445 |
| G6 · Meseta persistente | `n ≥ 8` y `(v[−8] − v[−1]) / abs(v[−8]) < 0,01` **y** equivalente en train | 8; 0,01 | Permite crecer **sin** presión. | 1449–1455 |
| G7 · Disparo | `(stalled y presión) o meseta_persistente` | — | Condición de crecimiento. | 1457–1460 |
| G8 · Periodo de gracia | `evaluations_since_growth ≥ max(1, grace)` | grace=8 | Espera antes de otra expansión. | 1462–1468 |
| G9 · Brecha alta | `gap > 0,30` | 0,30 | **Solo aviso**: el crecimiento sigue permitido. | 1477–1478; 42 |
| G10 · Orden rotativo | `["width","depth","attention","context"]`, empezando después del último tipo usado | 4 tipos | Elige el primer tipo elegible. | 1332–1340 |
| G11 · Elegibilidad de anchura | `_next_width(cap, max_cap) > cap` | — | Anchura elegible si hay destino mayor. | 1277–1288, 1314 |
| G12 · Destino de anchura | `<48` → 48; `<64` → 64; resto `max(cap+1, ⌊(3·cap+1)/2⌋)`; tope `max_capacity` | 48, 64, ×1,5 | Escalón de anchura. | 1277–1288 |
| G13 · Destino de contexto | `⌊(3·ctx+1)/2⌋`, tope `max_context` y `data_ceiling` | ×1,5 | Escalón de contexto. | 1291–1299, 1324 |
| G14 · Profundidad | `depth < max_depth` (o sin tope); añade bloque Transformer | — | Bloque con salida a cero (identidad). | 1360–1369; 615–631 |
| G15 · Atención | `heads+1` y `d_model = (d_model/heads)·(heads+1)` | — | Sustituye cabezas y dimensión. | 1316–1323, 1371–1383 |
| G16 · Expansión registrada | `growth_events.append(...)` | — | Historial con `capacity_pressure` y brechas. | 1496–1512 |
| G17 · Reinicio de optimizador | `optimizer = make_optimizer(model)` | — | Pierde el estado de AdamW. | 1514 |
| G18 · Diagnóstico final | `gap > 0,30` → "No ampliar todavía"; `val_gain ≥ 0,01` → "mantener"; presión → "probar expansión" | 0,30; 0,01 | Mensaje final (no decide crecimiento). | 1575–1600 |

### 3.3 Replay (`mixed_batch`, L1027–1040)

| Ley | Condición exacta | Constante (valor) | Efecto | Línea |
|---|---|---|---|---|
| R1 · Mezcla de replay | con `replay_data`: 1 secuencia nueva + 1 de replay; orden aleatorio | `BATCH_SIZE`=2 | **50/50 fijo**. `REPLAY_RATIO` (L33) no se usa aquí. | 1032–1040 |
| R2 · Sin replay | `replay_data is None` | — | 100 % nuevo. | 1029–1030 |

### 3.4 Puntuación, retención y parada (L1074–1099; bucle L2299–2593)

| Ley | Condición exacta | Constante (valor) | Efecto | Línea |
|---|---|---|---|---|
| S1 · Score macro | `score = media_c( val_c / base_c )` | — | Cada corpus pesa igual. | 1086–1090 |
| S2 · Regresión por corpus | `regresión_c = val_c / mejor_c − 1` | — | Mide la pérdida frente al mejor resultado histórico. | 1093–1097 |
| S3 · Penalización de retención | `pen_c = máx(0, regresión_c − tolerancia)`; `retention_penalty = media(pen)·0,25` | tolerancia=0,10 (1074; CLI 2920); 0,25 (1098) | Penaliza solo si la regresión supera el 10 %. | 1092–1099 |
| S4 · Evaluación | `step % 200 == 0 y step < steps` | 200 | Evalúa todos los corpus. | 2353 |
| S5 · Mejora significativa | `score_actual < referencia − 0,001` | 0,001 (CLI 2916) | Reinicia `stale_evaluations`. | 2386, 2399–2403 |
| S6 · Mejor checkpoint | `score_actual < mejor_checkpoint − 0,001` | 0,001 | Guarda el checkpoint validado. | 2432–2447 |
| S7 · Prueba de expansión | `evals_since_growth ≥ 8` y `len(val) ≥ 4` y no evaluada | 8 | Evalúa una vez cada expansión. | 2452–2457 |
| S8 · Resultado de expansión | útil: `score < pre − 0,001`; meseta: ambas ganancias `< 0,01` | 0,001; 0,01 | Cuenta expansiones infructuosas. | 2462–2478 |
| S9 · Parada por expansiones | `growth_trials_since_best ≥ 6` | 6 (CLI 2924) | Detiene el cultivo. | 2480–2494 |
| S10 · Parada por estancamiento | `stale_evaluations ≥ 30` **y** `evals_since_growth ≥ 8` | 30 (CLI 2908) | Detiene el cultivo. | 2549–2562 |
| S11 · Sin control de paciencia | `early_stop_patience=0` | 0 | Desactiva la parada por estancamiento. | 2549–2552 |

### 3.5 Otras reglas de entrenamiento

| Ley | Condición exacta | Constante (valor) | Línea |
|---|---|---|---|
| T1 · Recorte de gradiente | `clip_grad_norm_(1,0)` | 1,0 | 2314 |
| T2 · Pérdida | entropía cruzada sobre el vocabulario | — | 2308–2311 |
| T3 · Tasa fija al reanudar | `lr = 0,0002` | 0,0002 | 2120 |

---

## 4. Traducción al controlador del dron (MLP 6→24→5, sin atención, contexto ni vocabulario)

### 4.1 Lo que es realmente `modelo/red.json` y `sim/red.js`

| Elemento | Dato | Fuente |
|---|---|---|
| Entradas | 6: `[ex, ey, vx, vy, ax, ay]` en [−1, 1] | red.js L4 |
| Capa oculta | 24 neuronas, activación **tanh racional** `x·(27+x²)/(27+9x²)` con `x` recortado a [−3, 3] | red.js L7, L28–33; red.json L5, L8 |
| Capa de salida | 5 logits **lineales** (sin activación); acción = argmax, empate → índice menor | red.js L5, L131–133, L140–146 |
| Formato | 1 o 2 capas ocultas, **16–32 neuronas por capa** | red.js L35–46 |
| Parámetros | 6·24+24 + 24·5+5 = **293** | red.json L378; red.js L66–71 |
| Pesos | 293 valores planos en líneas 11–303; `W` por filas, luego `b` | red.json L10–304; red.js L95–103 |
| Entrenamiento | OpenAI-ES (muestreo antitético) + Adam, arranque por imitación DAgger del PD (4 iteraciones) | red.json L307, L318, L322 |
| Hiperparámetros | población 64; σ=0,1; lr=0,02; 10 escenarios por generación; 40 de entrenamiento; 24 de validación; penalización de choque 20; semillas 20261204 y 20261205 | red.json L309–317 |
| Resultado registrado | generación mejor 50 de 200; validación 99,7222 % medio, 93,3333 % mínimo, 0 choques | red.json L370–377 |
| Pesos grandes | máximo abs(w) ≈ 32,35 (L119); ≈ 30,06 (L84); ≈ 29,37 (L95) | red.json |

Dato clave para la traducción: el arreglo de `red.json` tiene **24 neuronas activas**, y el tope que admite `red.js` es **32** (L44–46). Sgs tiene `initial_active=24` por defecto (L217) y capacidad 32 (L217), lo que coincide con la red del dron.

### 4.2 Qué leyes aplican y cuáles no

| Parte de sgs | Líneas | ¿Aplica al MLP? | Justificación |
|---|---|---|---|
| **Anchura FFN** (neuronas ocultas) | 216–327; 1302–1356 | **Sí** | Es el número de neuronas ocultas (24 → posible 32). |
| **Vida de conexiones y neuronas** | 672–679 | **Sí** | Es una máscara sobre `W_in`, `W_out` y las neuronas. |
| **Uso por tick y ventana** | 685–744 | **Sí, con tick redefinido** | Un tick debe ser un paso de optimización o una generación. Con 200 generaciones, la ventana de 200 solo se llena una vez. |
| **Conservación** | 747–768 | **Sí** | Función de cualquier red con máscara. |
| **Poda** | 774–817 | **Sí, con reserva** | Las rutas originales de red.json no deben podarse en la primera etapa (sección 5). |
| **Mutación** | 819–855 | **Sí, casi inactiva** | Requiere 120 usos en 200 ticks; con 200 generaciones dispara una sola vez. |
| **Creación de neurona** | 857–880 | **Sí, con corrección** | Pesos `N(0, 0.18)` en la ruta nueva (no cero). El sesgo de la neurona reciclada **no se reinicia** (R2). |
| **Replay** | 1027–1040 | **Sí** | Mezcla de escenarios nuevos y antiguos. La mezcla fija 50/50 no usa `REPLAY_RATIO`. |
| **Tolerancia de retención** | 1074–1099 | **Sí, con otra métrica** | En el dron no hay pérdida de lenguaje. Usar % del tiempo a ≤1,5 m y choques por escenario (experimento interno). |
| **Brecha de generalización** | 1430; 42 | **Sí, redefinida** | Diferencia de éxito entre escenarios de entrenamiento y de validación, no de pérdida. |
| **Presión de capacidad** | 1265–1274; 43–44 | **Sí** | Sobre las neuronas activas del MLP. |
| **Contexto** | 26; 1291–1299; 1385–1389; 2112 | **No** | El controlador recibe un vector de 6 valores, sin secuencia. |
| **Cabezas y dimensión de atención** | 25; 466–522; 1371–1383 | **No** | No hay atención. |
| **Profundidad (bloques Transformer)** | 615–631; 1360–1369 | **No en fase 1** | El bloque identidad usa conexión residual, que el MLP no tiene. `red.js` admite 2 capas (L40–42), pero una capa nueva no sería identidad y necesitaría inicialización propia. |
| **Ampliación de `d_model`** | 882–921; 270–323 | **No** | Las 6 entradas son fijas (`sim.observar()`, red.js L4). |
| **Vocabulario BPE, merges y tokenizador** | 66–208; 2056 | **No** | La salida son 5 logits de acción, no un vocabulario. |
| **Embeddings posicionales, LayerNorm** | 336–341, 398–399, 410 | **No** | El MLP no tiene normalización ni posiciones. |
| **AdamW + recorte + entropía cruzada** | 1254–1259; 2308–2315 | **No directo** | `red.json` se entrenó con OpenAI-ES + Adam, sin entropía cruzada (red.json L307). Las leyes de vida dependen de activaciones, no del optimizador: se pueden mantener si la ES respeta las máscaras. |
| **Activación GELU de la FFN** | 251 | **Choque** | El dron usa tanh racional (red.js L28–33). Cargar `red.json` en la FFN con GELU cambia la función desde el paso 0 (R1 de sección 6). |
| **Residual** | 355–361 | **No** | El MLP del dron no tiene residual: la salida son logits. |

**Corrección de la especificación:** la instrucción pide "creación con peso 0". El código **no lo hace**: crea con `N(0, 0.18)` en las rutas nuevas (L874–875). El cero solo aparece en la ampliación de dimensiones (L291–294) y en canales nuevos de Transformer. Este documento usa el código real.

---

## 5. Límites propuestos (conceptuales; propuestas, no valores del código)

Los números que siguen son **propuestas de arranque**, no constantes del código. Se derivan de los valores reales citados.

### 5.1 Límites de crecimiento

| Dimensión | Límite propuesto | Base en sgs | Base en el dron |
|---|---|---|---|
| Anchura FFN | **Tope 32**, un solo escalón 24→32 (+8 neuronas; 293 → 389 parámetros: 6·32+32 + 32·5+5) | `_next_width` salta a 48 (L1281) pero `min(target, maximum)` lo corta (L1286–1287) | Cargador de `red.js` rechaza >32 (L44–46) |
| Profundidad | **Fuera de fase 1** (0 bloques nuevos); tope 2 capas solo si la anchura ya está en 32 | `max_depth` (L1361) | Formato admite 1 o 2 capas (L40–42) |
| `d_model`, cabezas, contexto, vocabulario | **Fijos** | — | No aplican al MLP |
| Número de expansiones | **1** (la de anchura) | `max_unproductive_growths=6` (CLI 2924) | Reducir para no degradar el original |

**Presión de capacidad con el tope de 32:** con 24 activas, `24/32 = 0,75 < 0,85` (L43), así que **la presión no se alcanza**. Hacen falta al menos **28 activas** (`28/32 = 0,875`; `27/32 = 0,844` aún no alcanza). La expansión solo dispara por la vía de meseta persistente (G6, L1449–1455), que no exige presión.

### 5.2 Degradación gradual del original (en términos conceptuales)

1. **Ancla inmutable.** Guardar `red.json` original como referencia de la que se mide toda deriva. Sgs ya usa una línea base (`baseline_eval`, L2359), pero mide la retención frente al **mejor** resultado (L1096), no frente al original.
2. **Escala temporal de olvido permitido.** Con la vida inicial de 10 (L677) y `p = 0,25` por evento de conservación cada 10 ticks, una ruta original sin uso desaparece en **≈ 10/0,25 · 10 = 400 ticks** de media. Un nodo original (vida 5, L679) tarda **≈ 200 ticks**. Una ruta nueva (vida 11, L867) tarda ≈ 440 ticks. Esto da la escala: el original debe degradarse en cientos de ticks, no en decenas. (Cálculo a partir de L677–679, L867, L780 y L747.)
3. **Protección de rutas originales (propuesta).** En fase 1, excluir de la poda las conexiones de `red.json`. Esto requiere un cambio en `tick` (L774–808): hoy no hay marca de "original". Alternativa: dar a las originales una vida alta al inicio (p. ej. la de mutación, +60, L850) para retrasar la poda.
4. **Tope de cambio por etapa (propuesta).** No más de un 10 % de los 293 pesos originales modificados por etapa. Medido como fracción de pesos que cambian más de un umbral respecto al ancla.
5. **Tolerancia de olvido aceptable (propuesta).** Para la batería original (30 escenarios):
   - Promedio ≥ 95 % (hoy 99,84 %, experimento interno).
   - Peor escenario ≥ 90 % (hoy 97,17 %).
   - Choques = 0 (hoy 0).
   - Caída por escenario ≤ 5 puntos porcentuales frente a la etapa anterior.
   La tolerancia de retención de sgs es 10 % (L2920). Para el dron se propone 5 % y medirla contra el ancla, no contra el mejor puntual.
6. **Brecha máxima (propuesta).** Diferencia de éxito entre entrenamiento y validación ≤ 5 puntos. El umbral de sgs (0,30, L42) es de pérdida relativa y no se traslada directamente.

---

## 6. Riesgos previsibles de olvido catastrófico y cómo medirlos

| # | Riesgo | Mecanismo y línea | Cómo medirlo |
|---|---|---|---|
| R1 | **Ruptura por cambio de activación al cargar** (GELU ≠ tanh racional) | La FFN aplica GELU (sgs L251); red.js aplica tanh racional (red.js L131–133). El cambio altera la función antes de entrenar. | Con `red.json` cargado y sin entrenar, medir % de tiempo por escenario y comparar con el 99,84 % de experimento interno. Si cae, es ruptura, no olvido. Prueba adicional: diferencia de logits entre sgs y red.js en la misma entrada, criterio < 1e-6 (propuesta). |
| R2 | **Herencia de sesgo en neuronas recicladas** | `creación` toma la última neurona inactiva (L862) pero no reinicia `lin_in.bias[h]` (L866–875). Las podadas conservan pesos y sesgo; `sync_masks` solo enmascara (L709–718). | Registrar `bias[h]` justo antes y justo después de cada creación. Si cambia, hay reciclado. Contar neuronas creadas en slots que ya habían estado vivas. |
| R3 | **Poda de rutas de un escenario por ausencia de uso en otro** | El uso se mide contra el máximo del tick (L734–736). Si el lote es solo viento, las rutas de lluvia no tienen uso y se podan (L774–808). | Por etapa: nº de rutas originales podadas (`counters.pruned_paths`, L810–813) y éxito por escenario antiguo. |
| R4 | **Ventana y periodo fuera de escala** | Con `tick` = generación, hay 200 generaciones (red.json L371). `c % 200 == 0` (L820) dispara la mutación una sola vez. La conservación cada 10 ticks (L747) equivale al 5 % de la ventana de 200 ticks. | Medir `mutated_*` (L834, L853–855) y el número de ciclos de conservación por etapa. Definir el tick antes de empezar. |
| R5 | **Replay fijo 50/50, sin relación con `REPLAY_RATIO`** | `mixed_batch` toma 1 + 1 (L1032–1033). `REPLAY_RATIO` (L33) solo se imprime (L2247). | Con N escenarios antiguos, medir éxito por cada uno tras cada etapa. Si el número de antiguos es bajo, se repiten muestras; si es alto, pesan poco. Cambiar la mezcla requiere editar el código. |
| R6 | **Reinicio del estado del optimizador tras crecer** | `make_optimizer` tras cada expansión (L1514). Relevante solo si la ES respeta el estado de Adam. | Medir la norma del paso de la primera iteración tras la expansión, frente a la de la última antes. |
| R7 | **Escala del peso nuevo frente al original** | Los pesos de `red.json` llegan a ≈ 32 (L119, L84, L95); la creación usa `N(0, 0.18)` (L874–875). | Medir distribución de abs(w) antes y después. Con pesos nuevos ~100 veces menores, la neurona nueva apenas cambia la salida al inicio: protege al original, pero la creación no aporta hasta que aprende. |
| R8 | **Deriva acumulada por debajo de la tolerancia** | La penalización empieza solo a partir de un 10 % sobre el **mejor** puntual (L1096–1097). Una deriva de 9 % por etapa es invisible. | Medir la deriva frente al ancla (sección 5.2 punto 1), no frente al mejor. |
| R9 | **"Mejor" histórico como referencia** | `best_domain_losses` es el mínimo histórico por corpus (L2395–2397, L2684–2686): puede venir de un pico de suerte. | Comparar con la referencia fija del original y con el mejor de la etapa. |
| R10 | **Penalización escalada** | `· 0,25` (L1098) reduce el efecto de la penalización sobre el score. | Medir la contribución de `retention_penalty` al score final (L2357–2362). |
| R11 | **Parada demasiado tardía** | `early_stop_patience=30` (L2908) con evaluaciones cada 200 pasos (L2353): hasta 6000 pasos sin mejora antes de parar. | Con tick = generación, fijar la paciencia en generaciones; medir el coste en olvido de cada evaluación. |
| R12 | **Incoherencia entre aviso y decisión** | `gap > 0,30` solo avisa al crecer (L1477–1478), pero el diagnóstico final dice "No ampliar" (L1575). | Registrar ambos valores por etapa. Decidir cuál manda antes de la primera ampliación. |

### 6.1 Métricas para medir el olvido entre pasadas

Una **pasada** es una etapa de entrenamiento con un escenario nuevo.

- **Batería original:** los 30 escenarios de experimento interno (10 viento, 10 ráfagas, 10 combinados).
- **Olvido por escenario:** `F_i = (S_i^antes − S_i^después) / S_i^antes`, con `S_i` = % del tiempo a ≤1,5 m.
- **Olvido por pasada:** máximo y media de `F_i`; también choques en la batería original.
- **Transferencia hacia atrás (BWT):** media de `S_i^final − S_i^(tras aprender i)`. Requiere guardar una foto de la red tras cada escenario.
- **Deriva frente al ancla:** `‖W_k − W_0‖ / ‖W_0‖` por capa, y fracción de conexiones originales con `vida > 0` (sgs `life_in`, `life_out`).
- **Contadores de la red:** neuronas activas, conexiones creadas, podadas, conservadas y mutadas (`counters`, L695–704), para el informe final.

---

## 7. Pendiente y advertencias

- El informe de experimento interno no se pudo leer; la conclusión "el crecimiento no demostró mejorar la validación" no está verificada.
- No se ejecutó nada. Este documento es lectura y análisis; cualquier valor de la sección 5 es propuesta.
- Antes de cargar `red.json` en sgs hay que decidir si la FFN cambia a tanh racional o si el controlador se re-entrena con GELU (R1).
- El escenario adicional para probar adaptación (viento cruzado persistente, sensor con sesgo, masa o empuje reducido o punto objetivo distinto) queda propuesto para la siguiente tarea; no se diseñó aquí.
