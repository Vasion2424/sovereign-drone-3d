# Figuras del experimento

Todas las figuras de datos se generan con `make_figures.js`, que lee los JSON reales del experimento y no contiene valores escritos a mano.

**Dependencias:** ninguna. `make_figures.js` usa solo módulos integrados de Node.js (>= 18): `fs`, `path`, `zlib`. No usa matplotlib ni npm. Se ejecutó con Node v26.14.0.

**Regenerar** (desde `images/`):

```
node make_figures.js
node make_figures.js --resultados <carpeta evolutivo/resultados>   # opcional
```

**Datos:** el script busca `evolutivo/resultados` en dos rutas relativas, en este orden:

1. `../evolutivo/resultados`: copia dentro del paquete, si existe.
2. `../../../evolutivo/resultados`: proyecto original, **solo lectura**. Es la que se usó en esta generación, porque el paquete aún no tiene copia de `evolutivo/`.

El script solo escribe PNG en su propia carpeta. Además comprueba 15 cifras contra los JSON (véase la última sección).

---

## Capturas del simulador (copias)

### `captura_simulador.png`
Captura del simulador del dron. Copia de `docs/captura_simulador.png` del proyecto original, sin modificar.

### `captura_red.png`
Captura de la red neuronal. Copia de `docs/captura_red.png` del proyecto original, sin modificar.

### `architecture.png`
Diagrama de arquitectura, generado por el becario 3 con `make_diagram.py`.
- **Fuente conceptual:** `evolutivo/config.json` (parámetros del crecimiento) y `red_soberana.js` (implementación de la red que crece).

---

## Figuras de datos (generadas por `make_figures.js`)

### `fig_a_matriz_R.png`: matriz R por pasada, acoplada vs control
- **Qué muestra:** el porcentaje de escenarios de cada tarea que mantiene el punto objetivo, en cada etapa P0-P4, para la red que crece (acoplada) y la convencional (control). Mapa de calor con el valor en cada celda.
- **Datos:** `evolutivo/resultados/resumen.json`, campos `acoplado.R` y `control.R` (filas P0-P4; columnas original, A, B, C).
- **Condiciones:** run completo (`rapido = false`), con replay (`replayRatio = 0.5`), semilla de red 42.
- **Valores clave (figura frente a JSON, redondeo a 1 decimal):**

| Celda | Figura | JSON |
|---|---|---|
| Acoplado P4, original | 99.7 | 99.6778 |
| Acoplado P4, A | 69.0 | 69.0333 |
| Acoplado P4, C | 56.0 | 56.0333 |
| Control P4, A | 71.2 | 71.15 |
| Control P4, C | 71.0 | 70.9833 |
| Acoplado P3, C | 48.1 | 48.0833 |

### `fig_b_olvido_pp.png`: olvido en pp en P4, acoplada vs control, rápido con y sin replay
- **Qué muestra:** el olvido de cada tarea en la última etapa (P4), en puntos porcentuales, para ambas redes. Panel izquierdo: con replay. Panel derecho: sin replay.
- **Definición de olvido:** `olvido[k][j] = max_{i<k} R[i][j] − R[k][j]`, con `olvido[0][j] = 0`. Es el criterio de `evolutivo/experimento.js` (línea 585). Un valor positivo indica que la red perdió rendimiento. Un valor negativo indica que lo ganó.
- **Datos:**
  - Con replay: `evolutivo/resultados/rapido/resumen.json`, campo `olvido[4]`.
  - Sin replay: `evolutivo/resultados/rapido/sin_replay/resumen.json`, campo `olvido[4]`.
- **Condiciones:** modo rápido, una semilla por condición. Las dos condiciones difieren solo en `replayRatio` (0.5 frente a 0).
- **Valores clave (pp, P4):**

| Tarea | Con replay: acoplado | Con replay: control | Sin replay: acoplado | Sin replay: control |
|---|---|---|---|---|
| original | 0.0 (0.0111) | 0.0 (0) | 0.1 (0.0778) | 0.0 (0.0111) |
| A | 5.4 (5.4334) | 2.7 (2.7) | 1.4 (1.4) | 0.9 (0.9333) |
| B | 0.0 (0) | 0.0 (0) | 0.0 (0) | 0.0 (0) |
| C | −2.2 (−2.2334) | 0.2 (0.1666) | 12.6 (12.6333) | −4.2 (−4.1666) |

- **Lectura honesta:** sin replay, la red que crece olvida **más** la tarea C que el control (12.6 pp frente a −4.2 pp). Esto no coincide con el patrón de la figura C. Con una sola semilla no se puede sacar una conclusión estadística.

### `fig_c_olvido_aterrizaje.png`: olvido catastrófico con tarea de aterrizaje (sin replay)
- **Qué muestra, por semilla (0, 1, 2):**
  - Panel izquierdo: retención de la tarea original en P5 (% de escenarios de la batería original).
  - Panel derecho: aprendizaje del aterrizaje en P5 (% de escenarios con posado suave).
- **Definición de olvido en este experimento:** `P0 − P5` (campo `olvidoOriginal`). Es el mismo criterio de `olvido_aterrizaje_tabla.md`. No es el máximo de etapas previas que usa la figura B; la diferencia es de centésimas de pp.
- **Datos:** `evolutivo/resultados/olvido_aterrizaje_s0/resumen.json`, `olvido_aterrizaje_s1/resumen.json`, `olvido_aterrizaje_s2/resumen.json`. Campos `acoplado.R[5]` y `control.R[5]` (`original`, `aterrizaje`, `olvidoOriginal`).
- **Condiciones:** modo rápido, `sinReplay = true`, 5 etapas de aterrizaje (L1-L5), n = 3 semillas.
- **Valores clave:**

| Semilla | Retención acoplado | Retención control | Aterrizaje acoplado | Aterrizaje control | Olvido acoplado (pp) | Olvido control (pp) |
|---|---|---|---|---|---|---|
| 0 | 99.5 (99.5444) | 74.6 (74.6444) | 8.5 (8.5333) | 17.8 (17.8333) | 0.27 (0.2667) | 25.17 (25.1667) |
| 1 | 99.6 (99.5667) | 76.4 (76.4444) | 8.2 (8.1667) | 15.8 (15.8333) | 0.24 (0.2444) | 23.37 (23.3667) |
| 2 | 97.9 (97.9333) | 51.5 (51.5) | 10.8 (10.8) | 25.4 (25.4) | 1.88 (1.8778) | 48.31 (48.3111) |

- **Resumen (media ± desv. muestral, n = 3):**
  - Olvido acoplado: 0.80 ± 0.94 pp (figura: 0.80 ± 0.94).
  - Olvido control: 32.28 ± 13.91 pp.
  - Aterrizaje acoplado: 8-11 %. Aterrizaje control: 16-25 %. Cociente de medias: 0.47, es decir, aprende aproximadamente la mitad.
- **Advertencia:** el menor olvido del acoplado puede deberse en parte a que aprende menos la tarea nueva. Con n = 3 la potencia es baja. La tabla del proyecto (`olvido_aterrizaje_tabla.md`) da t pareada p = 0.052, no significativa al 5 %.

### `fig_d_crecimiento_pool.png`: crecimiento del pool y poda
- **Qué muestra:**
  - Panel izquierdo: pool habilitado (`neuronas.poolHabilitado`) por etapa en el run principal, acoplado frente a control.
  - Panel derecho: pool habilitado por etapa en los experimentos de aterrizaje, semillas 0-2.
  - Línea discontinua: límite de nuevas neuronas (24).
- **Datos:**
  - Run principal: `evolutivo/resultados/pasada_0..4.json` y `control_pasada_0..4.json`.
  - Aterrizaje: `evolutivo/resultados/olvido_aterrizaje_s{0,1,2}/pasada_0..5.json`.
  - Límite: `resumen.json`, campo `verificaciones.limiteNuevas.limite`.
- **Valores clave:**
  - Run principal, acoplado (P0-P4): 0, 4, 4, 8, 8. Control: 0 en todas las etapas.
  - Aterrizaje, semillas 0, 1 y 2 (L0-L5): 0, 12, 20, 24, 24, 24. Los tres valores son idénticos en las tres semillas.
- **Poda:** `podasOriginales = 0` y `contadoresAcumulados.podadas_nodos = 0` en el run principal. `originalesVivas = 24/24` en todas las etapas comprobadas (run principal y aterrizaje). El tope de poda es 6 y no se alcanza.
- **Nota:** el pool de los experimentos de aterrizaje llega al límite de 24 en L3. Ahí la red que crece ya no puede añadir neuronas, así que esas etapas no son comparables con el run principal, que usa 8 de 24.

---

## Comprobaciones automáticas (salida de `make_figures.js`)

Última ejecución: 15/15 PASS.

| Figura | Comprobación | Figura o calculado | JSON o esperado | Tolerancia |
|---|---|---|---|---|
| A/B | Olvido recalculado desde R = olvido de los JSON (máx. dif.) | 0.0000 | 0 | 0.002 pp |
| C | Olvido de aterrizaje = campo `olvidoOriginal` = P0 − P5 (máx. dif.) | 0.0000 | 0 | 0.0005 pp |
| C | Olvido medio acoplado ≈ 0,8 pp | 0.7963 | 0.80 | 0.05 |
| C | Olvido medio control ≈ 32,3 pp | 32.2815 | 32.30 | 0.05 |
| C | Aterrizaje acoplado redondea a 8 (mín.) y 11 (máx.) | 8 / 11 | 8 / 11 | 0 |
| C | Aterrizaje control redondea a 16 (mín.) y 25 (máx.) | 16 / 25 | 16 / 25 | 0 |
| C | Cociente aterrizaje acoplado / control ≈ 0,5 | 0.4656 | 0.50 | 0.05 |
| D | Etapas con originales no vivas | 0 | 0 | 0 |
| D | Pool final acoplado, run principal (P4) | 8 | 8 | 0 |
| D | Pool final acoplado, aterrizaje (L5, semilla 0) | 24 | 24 | 0 |
| D | Límite de nuevas neuronas | 24 | 24 | 0 |
| D | Neuronas podadas (run principal) | 0 | 0 | 0 |
| D | `podasOriginales` (run principal) | 0 | 0 | 0 |

---

## Lo que no se ha podido generar

- **Figuras con matplotlib:** no están disponibles en el equipo. Se usó Node puro.
- **Sin replay para el modo completo (no rápido):** los JSON del run completo solo existen con replay. La comparación sin replay usa el modo rápido (`rapido/sin_replay`) y solo tiene una semilla.
- **Copia de `evolutivo/` dentro del paquete:** no existe todavía. Los datos se leen del proyecto original, en modo lectura.
