# evolutivo/analisis/ · experimento interno

Análisis de solo lectura sobre `modelo/red.json`, `evolutivo/modelos/` y `evolutivo/resultados/`.
No se modificó ningún archivo fuera de esta carpeta (ni `sim/`, `modelo/`, `web/`, `tools/`, `resultados/` ni el resto de `evolutivo/`).

## Reproducir (desde la raíz del proyecto)

```
tools/node/node.exe evolutivo/analisis/evaluar_todo.js        # ~40 s: 17 configuraciones × 4 baterías → cache/
tools/node/node.exe evolutivo/analisis/cambios_internos.js    # Parte A → cambios_internos.json / .csv
tools/node/node.exe evolutivo/analisis/ablacion.js            # Parte B → ablacion.json / .csv
py -3.13 evolutivo/analisis/significancia.py   # Parte C → significancia.json
```

Orden obligatorio: `evaluar_todo.js` primero (las otras partes leen `cache/`).
Python: NumPy 2.5.2 y SciPy 1.15.3 (la versión de SciPy avisa de que pide NumPy < 2.5; los resultados se comprobaron igual, ver `comprobacion_con_cache`).

## Archivos

| Archivo | Contenido |
|---|---|
| `comun.js` | Carga de snapshots, ablaciones (`poolAnulado`, `originalesRed`), baterías con la misma API que `experimento.js`, activaciones replicadas con el mismo orden de suma. |
| `evaluar_todo.js` | Evalúa red.json, acoplado P1–P4, control P1–P4 y las ablaciones. Comprueba paridad de la acción entre `red_soberana.forward` y la reimplementación. |
| `cache/eval_*.json` | Resultados por episodio (`pct`, choques, acciones, error, jitter) y estadísticas de activación por neurona. |
| `cache/estados_red.json` | 33 960 observaciones visitadas por la política red.json en las 4 baterías (conjunto fijo de estados). |
| `cambios_internos.js` → `.json`, `.csv` | Parte A. ΔW por capa, top-10 neuronas, norma del pool, saturación, activación media e histograma de acciones. |
| `ablacion.js` → `.json`, `.csv` | Parte B. Diseño 2×2 (pool × originales) + referencia red.json, P1–P4, 4 baterías. |
| `significancia.py` → `significancia.json` | Parte C. Bootstrap (10 000 remuestreos, semilla 20261204), t pareada, permutación de signo exacta, Wilcoxon exacto, Holm. |

## Verificaciones

- `evaluar_todo.js`: P0 (red.json) reproduce `resultados/pasada_0.json` (99,84 / 70,15 / 99,75 / 25,75); acoplado P1–P4 reproduce `R` de `resultados/pasada_k.json` con diferencia 0 (ver `ablacion.json › verificacion`).
- Paridad de acciones: 0 discrepancias en las 582 759 decisiones evaluadas (17 configuraciones) (`paridad` en cada `cache/eval_*.json`).
- Per-escenario: los `porEscenario` recalculados coinciden con los de `resultados/` (diferencia 0 en las 8 combinaciones A/C × P1–P4).
- ΔW de las originales frente a red.json: la distancia L2 relativa coincide con `distanciaL2Relativa` del experimento para acoplado y control en P1–P4.

## Resultados clave (detalle en los JSON)

**A · cambios internos.** En P1 (fase 0) las 24 originales no cambian (ΔW = 0). El cambio aparece en P2–P4 y crece con la fase. Distancia L2 relativa de todas las originales a red.json en P4: acoplado 0,0498; control 0,0602. Norma efectiva del pool: 0,68 (P1), 1,32 (P2), 2,27 (P3), 2,91 (P4). La saturación (|h| > 0,95) es ≈ 22–24 % de las neuronas originales en todos los modelos y ≈ 0 % en el pool. En la batería C, el acoplado en P4 baja la acción "bajar" de 0,145 (red.json) a 0,107 y sube "mantener" de 0,013 a 0,048.

**B · ablación (% en C, P4).**

| Condición | C | Efecto |
|---|---|---|
| red.json (referencia) | 25,75 | |
| solo pool (originales de red.json) | 26,62 | pool aislado: +0,9 pp |
| pool anulado (originales cambiadas) | 61,40 | originales cambiadas, sin pool: +35,7 pp |
| completo (acoplado P4) | 56,03 | pool dado originales cambiadas: −5,4 pp; originales dado pool: +29,4 pp; interacción: −6,2 pp |

En P3 se repite el patrón: el aporte de C viene de las originales (+25,4 pp dado el pool), no del pool (−3,3 pp). **El pool no es el responsable de la pérdida de C frente al control; la pérdida viene de que las originales cambian menos (o de forma distinta) de lo que lo hace el control.** Con este diseño no separamos ambas causas; ver límites.

**C · significancia (acoplado − control, 10 escenarios por batería).**

| Batería · paso | Dif. (pp) | IC 95 % bootstrap | p t pareada | p permutación exacta | p Holm (8 pruebas) | Significativa |
|---|---|---|---|---|---|---|
| A · P1 | −2,10 | [−5,56; +0,83] | 0,249 | 0,266 | 1,000 | no |
| A · P2 | −1,58 | [−3,89; +0,30] | 0,197 | 0,219 | 1,000 | no |
| A · P3 | −1,00 | [−5,19; +2,83] | 0,655 | 0,609 | 1,000 | no |
| A · P4 | −2,12 | [−6,47; +3,24] | 0,434 | 0,455 | 1,000 | no |
| C · P1 | −0,07 | [−5,72; +5,73] | 0,983 | 0,986 | 1,000 | no |
| C · P2 | −9,57 | [−16,55; −2,75] | 0,030 | 0,029 | 0,176 | no tras Holm |
| C · P3 | −27,80 | [−36,70; −18,80] | 0,0003 | 0,002 | 0,016 | **sí** |
| C · P4 | −14,95 | [−18,85; −11,04] | 0,0001 | 0,002 | 0,016 | **sí** |

Con 10 escenarios y una sola semilla, solo C · P3 y C · P4 son diferencias robustas (acoplado peor que control). A nunca es significativa. C · P2 es significativa sin corregir (p = 0,03) pero no tras Holm.

## Límites

- Una sola semilla de red (42) y de ES (7). El IC mide variabilidad entre escenarios, no entre entrenamientos.
- 10 escenarios por batería: poca potencia. Las diferencias de 1–3 pp de A no son concluyentes.
- La descomposición pool/originales es por intervención en los pesos (ablación), no un análisis causal del entrenamiento. Los efectos de interacción son grandes (−6,2 pp en C · P4).
- Los pesos de las originales se aplican a todo el bloque de 24 neuronas + b2 (no solo a W1/b1/W2); b2 se trata como parte de las originales.
- Activación "fija": las 33 960 observaciones son las que vio red.json, así que comparan las mismas entradas, no la distribución que visita cada modelo (eso es la columna on-policy).
- No se encontró ningún error en los números del experimento (R, distancias, per-escenario reproducidos con diferencia 0).

## Archivos ajenos a esta tarea

En esta misma carpeta hay `casos_borde_js.js`, `metricas_R.*` y `preservacion*` (creados por otro agente entre 11:27 y 11:39). No se han leído ni modificado.
