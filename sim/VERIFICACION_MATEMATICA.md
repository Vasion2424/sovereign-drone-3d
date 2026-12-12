# Verificación matemática de `sim/fisica.js` (Paso 3)

Solo lectura: no se modificó ningún archivo de `sim/`, `modelo/` ni `web/`. Scripts reproducibles en `tools/verif/`:

- `tools/node/node.exe tools/verif/estadistica_viento.js` (salida: `estadistica_viento.out`)
- `tools/node/node.exe tools/verif/exceso_arrastre.js` (salida: `exceso_arrastre.out`)
- `py -3.13 tools/verif/margenes.py` (SymPy/NumPy; salida: `margenes.out`; el `python` del PATH es el de msys64 y no tiene sympy)
- `tools/node/node.exe sim/evaluar.js --ctrl pd` (salida: `evaluar_pd.out`)

Los scripts de Node ponen `yInicio`, `limiteX` y `limiteY` enormes SOLO en memoria, para observar el viento y la deriva sin que el episodio termine. No tocan los archivos.

## Resumen de veredictos

| # | Punto | Veredicto |
|---|---|---|
| 1 | Unidades y equilibrio en reposo | **OK** |
| 2 | Estabilidad del integrador, del actuador y rigidez del arrastre | **OK** |
| 3 | Controlabilidad (márgenes) | **OK en vertical; PROBLEMA leve en lateral: el peor viento documentado no es una cota** |
| 4 | Exigencia de las perturbaciones | **OK** |
| 5 | Criterio alcanzable (PD ≥ 85 %) | **OK** (98,98 %) |
| 5b | Irwin–Hall y OU | **OK** (el OU discreto da σ²·1,005) |
| 6 | Determinismo (solo operaciones IEEE exactas) | **OK** |

## 1. Unidades y equilibrio: OK

- Fuerzas en N: `η·fuerzaLateral·aX`, `η·(masa·g + deltaEmpuje·aY)`, `m·g`, `L·lluviaImpacto`, y arrastre `c[kg/m]·|u|[m/s]·u[m/s]`.
- `F/m·DT` en m/s; `v·DT` en m; `lluviaTasaAgua[kg/s]·DT[s]` en kg; `DT/tauViento` y `DT/tauActuador` adimensionales. Coherente.
- SymPy: con `L=0`, `agua=0`, `aY=0`, `F_y = 0` exactamente. En JS `masa*g - m*g` usa la misma expresión (`m = masa + 0`), así que da exactamente 0.
- Ejecutado: 60 s sin viento ni lluvia con acción 0 da `y = 10`, `vy = 0`, `x = 0`, `vx = 0` (exactos, sin deriva).
- Equilibrio con lluvia: `aY_eq = (G·L·M·pl + G·ag + I·L)/(Δ·(1 − L·pl))`. L=0,6 con agua 0,18 kg: 0,286. L=1 con agua 0,3 kg: 0,511 (coincide con FISICA.md).

## 2. Estabilidad: OK

- Actuador: `kA = 0,02/0,12 = 0,1667`; factor de paso `1 − kA = 0,833`, dentro de (0,1): estable y monótono.
- Arrastre: rigidez linealizada `2c|u|/m`. Con |u| = 40 m/s y masa 1,2 kg: 0,533 1/s, por DT = 0,0107 (límite de Euler explícito: 2). Con 26 m/s: 0,0069. Con 14 m/s: 0,0037. Margen superior a 180×.
- Euler semi-implícito (v primero, luego x con la v nueva): sin rigidez en esta dinámica, el arrastre es amortiguamiento puro.
- Velocidad terminal sin empuje: `sqrt(m·g/c) = 38,4 m/s`.
- Límite: no se analiza el lazo cerrado con la red. La retención de orden cero a 0,1 s es propiedad del controlador.

## 3. Controlabilidad: vertical OK, lateral con reserva

### Vertical (lluvia 1, agua máxima 0,3 kg): OK

| Magnitud | Valor |
|---|---|
| Empuje máximo `0,85·(1,2·9,81 + 12)` | 20,206 N |
| Peso `1,5·9,81` más impacto 0,5 N | 15,215 N |
| Margen neto hacia arriba | **4,99 N (1,33×)** |
| Viento vertical descendente de 15,4 m/s (máximo observado en la batería) | arrastre 1,90 N, quedan 3,09 N (2,06 m/s²) |
| Descenso: empuje mínimo −0,19 N frente a 15,2 N | siempre baja; el viento ascendente más fuerte observado (16,5 m/s) da 2,16 N |

Nota menor: con `aY = −1` y lluvia 1 el empuje sale −0,19 N (negativo, no físico para una hélice, pero inocuo).

### Lateral: PROBLEMA leve (la cota documentada no es una cota)

- Con la cota del enunciado (viento medio + ráfaga máxima + 3σ), de 24 a 29 m/s, el margen es 1,5× a 2,2× sin lluvia y al menos 1,25× con lluvia 1.
- **Contraejemplo:** las ráfagas se apilan (tasa hasta 0,6/s por duración media 1,65 s, o sea, cerca de una ráfaga simultánea, cada una hasta 12 m/s). Viento medido en la batería (`estadistica_viento.out`):
  - Esc. 28 (viento medio −12, tasa 0,35, lluvia 0,7): `|wx|` máximo 39,27 m/s, |w| 39,68 m/s. La cota analítica era 26,7.
  - Esc. 22: 39,15 m/s (cota 24,8). Esc. 29: 38,58 (cota 27,2). Esc. 19: 36,02 (28,4). Esc. 20: 36,11 (26,0).
- Arrastre a 40 m/s: 12,8 N. Fuerza lateral máxima: 12,0 N sin lluvia, 10,2 N con lluvia 1. Margen **0,94× / 0,80×**: el dron no puede mantener posición contra esos picos.
- Frecuencia (`exceso_arrastre.out`, dron en reposo, v=0): 10 de 18 000 decisiones (**0,06 %** del tiempo), en esc. 22 (margen mínimo 0,87×), 28 (0,86×) y 29 (0,87×). Un dron que se mueve a favor del viento reduce |v−w|, así que la cifra es conservadora.
- Consecuencia: coincide con que esc. 29 y 28 sean los más bajos del PD (89,83 % y 93,83 %). Los picos son breves y el dron se recupera (0 choques). No impide el criterio, pero `FISICA.md` §6 y §7 subestiman el viento peor caso (26 m/s frente a unos 40 m/s medidos).
- Recomendación (no aplicada): documentar la cifra real en `FISICA.md`; si se quiere margen estricto, limitar la suma de ráfagas simultáneas o subir `fuerzaLateral`. Cambiar la física obliga a reentrenar, y eso lo decide el Director.

## 4. Exigencia de las perturbaciones: OK

Sin control (acción 0), distancia recorrida desde el punto inicial (media, mínimo y máximo por grupo):

| Grupo | t = 2 s | t = 3 s | t = 4 s | t = 5 s |
|---|---|---|---|---|
| viento | 1,60 (0,93–2,49) | 3,43 (1,99–5,23) | 5,81 (3,42–8,73) | 8,68 (5,08–13,10) |
| ráfagas | 2,18 (0,83–3,97) | 4,78 (1,77–9,66) | 8,14 (2,99–16,40) | 11,95 (4,48–23,42) |
| combinado | 3,44 (2,32–4,27) | 7,55 (5,30–9,06) | 13,08 (9,59–16,11) | 19,95 (15,05–25,36) |

El radio de éxito es 1,5 m: el dron sin control sale de él entre 1 y 2 s. Con los límites reales, los 30 episodios sin control terminan antes de 60 s: 15 choques y 15 salidas, tiempo mínimo 3,24 s, medio 8,70 s, máximo 18,08 s. Permanencia: 2,95 %. Las perturbaciones son exigentes.

## 5. Criterio alcanzable: OK

`tools/node/node.exe sim/evaluar.js --ctrl pd`: **promedio 98,98 %, mínimo 89,83 % (esc. 29), 0 choques**. Grupos: viento 100 %, ráfagas 99,83 %, combinado 97,10 %. Cumple PD ≥ 85 % y los umbrales de la red (promedio ≥ 80 %, mínimo ≥ 60 %). Sin control: 2,95 %, un cociente de más de 33×.

Advertencia: el PD se calibró sobre esta misma batería (in-sample). Prueba de alcanzabilidad, no de generalización.

### Estadística del ruido: OK

- **Irwin–Hall** (4·10⁶ muestras de `mulberry32`): media 0,0002, **varianza 1,0013** (teoría 1), exceso de curtosis −0,103 (teoría −0,1), máximo |g| = 4,41 (cota dura 6). Colas acotadas: no genera sigmas extremos.
- **OU discreto** `r ← (1−k)r + σ·sqrt(2k)·g`, k = 0,01: la varianza estacionaria exacta es `σ²/(1−k/2) = 1,005·σ²`. Medido en 10⁶ pasos: σ=0,5 da 0,249/0,254 (teoría 0,2513); σ=1 da 0,996/1,017 (1,005); σ=2 da 3,983/4,067 (4,020). Diferencias menores del 1,2 %, dentro del error de muestreo. Conclusión: varianza ≈ turbulencia² (sesgo +0,5 % por discretización), media ≈ 0.

## 6. Determinismo: OK

Operaciones en el bucle (`tools/verif/grep_math.out`): `Math.imul`, `Math.sqrt`, `Math.max`, `Math.min`, `Math.abs`, `Math.round`, más `+ − × ÷`, comparaciones y desplazamientos de bits. Todas son exactas bajo IEEE-754. No hay `exp`, `log`, `sin`, `cos`, `pow`, `Math.random`, `Date` ni `performance` en `sim/*.js`. JS no fusiona operaciones (sin FMA), así que Node y los navegadores dan resultados idénticos bit a bit.

Observaciones: `Math.hypot` aparece en `sim/bateria.js` solo como alternativa si `sim.distancia` no existe (con `fisica.js` nunca se ejecuta) y afectaría solo a la métrica. El consumo del RNG depende de `vertical` por el cortocircuito `R.vertical && rng()`, pero es determinista.
