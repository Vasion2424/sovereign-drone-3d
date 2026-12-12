# Física del simulador de dron — `sim/fisica.js`

Documento de referencia del modelo físico. Las constantes de esta página son las que
lee `sim/fisica.js` (objeto `CONST`) en el momento de escribir este documento.

## 1. Principios

- **Determinista:** sin `Math.random`. Todo el azar sale de `mulberry32(semilla)`.
- **Paso fijo:** `DT = 0.02 s`. Una decisión = `DT_DECISION = 0.1 s` = 5 subpasos; la acción se mantiene durante los 5.
- **Solo `+ − × ÷` y `sqrt`:** sin `exp`, `log`, `sin`, `cos`. El resultado es idéntico en Node y en el navegador.
- **Ruido gaussiano:** Irwin–Hall (suma de 12 uniformes − 6), media 0, varianza 1.

## 2. Estado

| Símbolo | Significado |
|---|---|
| `(x, y)` | posición (m). El suelo está en `y = 0`. |
| `(vx, vy)` | velocidad (m/s) |
| `(aX, aY)` | estado del actuador, normalizado en [−1, 1] |
| `agua` | agua acumulada por lluvia (kg), tope `aguaMax` |
| `(ruidoX, ruidoY)` | proceso Ornstein–Uhlenbeck de turbulencia |

## 3. Acciones

| Acción | Comando `(cx, cy)` |
|---|---|
| 0 mantener | (0, 0) |
| 1 subir | (0, +1) |
| 2 bajar | (0, −1) |
| 3 izquierda | (−1, 0) |
| 4 derecha | (+1, 0) |

## 4. Ecuaciones (cada subpaso `DT`)

**Actuador de primer orden** (τ = `tauActuador`):

    aX ← aX + (cx − aX)·DT/τ_act
    aY ← aY + (cy − aY)·DT/τ_act

**Masa y agua por lluvia** (`L` = intensidad de lluvia ∈ [0, 1]):

    agua ← min(aguaMax, agua + lluviaTasaAgua·L·DT)
    m    = masa + agua

**Eficiencia del empuje:**

    η = 1 − lluviaPerdidaEmpuje·L

**Fuerzas propias** (sin viento):

    F_x = η·fuerzaLateral·aX
    F_y = η·(masa·g + deltaEmpuje·aY) − m·g − L·lluviaImpacto

**Arrastre cuadrático respecto al aire**, con velocidad relativa `u = v − w`:

    F_arrastre = −arrastreCuadratico·|u|·u     (componente a componente)

**Integración** (Euler semi-implícito):

    vx ← vx + (F_x + F_arrastre,x)/m · DT
    vy ← vy + (F_y + F_arrastre,y)/m · DT
    x  ← x + vx·DT
    y  ← y + vy·DT

**Choque:** `y ≤ 0`. **Salida:** `|x| > limiteX` o `y > limiteY`.

## 5. Viento

El viento en cada paso es `w = viento medio + turbulencia + ráfagas`.

**Turbulencia OU** con `k = DT/tauViento`:

    r ← r·(1 − k) + σ·sqrt(2k)·N(0, 1)

Con σ = `turbulencia` (m/s) y `tauViento` = 2 s.

**Ráfagas:** en cada paso ocurre una nueva con probabilidad `tasa·DT` (tasa por segundo).

- Amplitud uniforme en [`ampMin`, `ampMax`] = [5, 12] m/s.
- Duración uniforme en [`durMin`, `durMax`] = [0.3, 3] s.
- Forma: escalón (envolvente 1) o rampa trapezoidal. La rampa dura `clamp(dur/4, 0.01, 0.5)` s.
- Signo: 75 % a favor del viento medio, 25 % en contra.
- Si `vertical = true`, con probabilidad 0,5 la ráfaga es vertical y su amplitud se multiplica por `factorRafagaVertical` = 0,5.

## 6. Constantes finales

| Constante | Valor | Antes | Notas |
|---|---|---|---|
| `DT` | 0.02 s | — | sin cambio |
| `DT_DECISION` | 0.1 s | — | sin cambio |
| `SUBPASOS` | 5 | — | sin cambio |
| `masa` | 1.2 kg | — | sin cambio |
| `g` | 9.81 m/s² | — | sin cambio |
| `deltaEmpuje` | **12.0 N** | 8.0 N | **calibrado** |
| `fuerzaLateral` | **12.0 N** | 7.0 N | **calibrado** |
| `tauActuador` | 0.12 s | — | sin cambio |
| `arrastreCuadratico` | 0.008 kg/m | — | sin cambio |
| `lluviaPerdidaEmpuje` | 0.15 | — | sin cambio |
| `lluviaTasaAgua` | 0.005 kg/s | — | sin cambio |
| `aguaMax` | 0.3 kg | — | sin cambio |
| `lluviaImpacto` | 0.5 N | — | sin cambio |
| `tauViento` | 2.0 s | — | sin cambio |
| `factorRafagaVertical` | 0.5 | — | sin cambio |
| `objetivo` | {x: 0, y: 10} m | — | sin cambio |
| `radioExito` | 1.5 m | — | sin cambio |
| `limiteX` / `limiteY` | 40 m | — | sin cambio |
| `yInicio` | 10 m | — | sin cambio |
| `duracion` | 60 s | — | sin cambio |
| `escalaError` | 20 m | — | sin cambio |
| `escalaVel` | 10 m/s | — | sin cambio |

**Motivo del cambio:** el dron con lluvia intensa no tenía margen vertical ni lateral.

- Con lluvia 1, el peso sube de 11,8 N a 14,7 N, y el impacto añade 0,5 N.
- El empuje vertical máximo era `η·(m·g + Δ)` = 0,85·19,77 = 16,8 N, frente a 15,2 N necesarios. Quedaba una reserva de 1,6 N.
- La fuerza lateral máxima con lluvia era 0,85·7 = 5,95 N. Con viento 14 m/s más ráfaga 12 m/s, el arrastre llega a 0,008·26² = 5,41 N, y el margen era de solo 1,1×.

Se subieron `deltaEmpuje` y `fuerzaLateral` (no se suavizó la lluvia). Con 12 N de empuje, el dron tiene una relación empuje/peso de ~2 sin lluvia, que es un valor razonable para un multirrotor.

## 7. Márgenes de control (cifras)

| Magnitud | Antes | Después |
|---|---|---|
| Lateral sin lluvia: `F_lat / arrastre(26 m/s)` | 7 / 5,41 = **1,29×** | 12 / 5,41 = **2,22×** |
| Lateral con lluvia 1: `η·F_lat / arrastre(26 m/s)` | 5,95 / 5,41 = **1,10×** | 10,2 / 5,41 = **1,89×** |
| Empuje máx. con lluvia 1 / necesario | 16,80 / 15,21 = **1,10×** | 20,21 / 15,21 = **1,33×** |
| `aY` de equilibrio con lluvia 1 | 0,77 | **0,51** |
| Empuje máx. sin lluvia / peso | 19,77 / 11,77 = **1,68×** | 23,77 / 11,77 = **2,02×** |

## 8. Calibración: evaluación de la batería (30 escenarios)

Cifras de `node sim/evaluar.js` sobre la batería fija (`bateria.js`, sin cambios).

| Controlador | Métrica | Antes | Después |
|---|---|---|---|
| PD discreto | promedio % dentro de radio | 88,26 % | **98,98 %** |
| PD discreto | mínimo | 22,67 % (esc. 29) | **89,83 %** (esc. 29) |
| PD discreto | choques | 3 (esc. 23, 28, 29) | **0** |
| PD discreto | grupo combinado | 66,93 % | **97,10 %** |
| PD discreto | grupo ráfagas | 97,83 % | 99,83 % |
| PD discreto | grupo viento | 100 % | 100 % |
| sinControl | promedio % dentro de radio | 2,95 % | 2,95 % |
| sinControl | mínimo | 2 % | 2 % |
| sinControl | distancia media por escenario | 3,5 – 17,6 m | 3,5 – 17,6 m |

**Lectura:**

- sinControl no cambia, porque con `aX = aY = 0` las dos constantes modificadas no intervienen. Se aleja varios metros por el viento, como exige el criterio.
- Con el PD, todos los escenarios superan el 60 % (mínimo 89,8 %) y el promedio supera el 90 %.
- El criterio (c) de `evaluar.js` (sinControl ≤ 25 %) se cumple en ambos casos.

Los datos completos están en `resultados/lineas_base_pd.json` y `resultados/lineas_base_sinControl.json`.

No se ha modificado `PARAMS_PD` en `controladores.js`: con la física calibrada, el PD por defecto ya cumple sin retocarlo.

## 9. Determinismo y carga en navegador

- Dos ejecuciones de `evaluar.js --ctrl pd` y de `--ctrl sinControl` producen salidas idénticas (comparación por `diff`).
- Misma semilla → misma trayectoria (comprobado en Node con un escenario combinado de 50 pasos).
- `fisica.js` se carga como script clásico en un contexto `vm` con `window` y expone `window.DronFisica` (23 constantes). No se ha probado en un navegador real; el UMD solo usa `window`/`globalThis`, sin dependencias.

## 10. Referencias de código

- `sim/fisica.js` — núcleo de física, `CONST`, `crearSim`, `mulberry32`.
- `sim/bateria.js` — batería fija de 30 escenarios (sin cambios).
- `sim/controladores.js` — `sinControl`, `pdDiscreto`, `PARAMS_PD` (sin cambios).
- `sim/evaluar.js` — CLI de evaluación (sin cambios).
