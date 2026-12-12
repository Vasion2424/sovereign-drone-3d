# Preservación funcional al crecer — experimento interno

**Veredicto: CORRECTO**

Script reproducible: `tools/node/node.exe evolutivo/analisis/preservacion.js` (y, para la parte Z3, `py -3.13 evolutivo/analisis/preservacion_z3.py`). Salidas: `preservacion.json`, `preservacion.md`.

## 1. Pool vacío = modelo/red.json

Entradas: 100000 aleatorias en [-1,1]^6 (semilla 12345) y 48282 casos borde.

| Comparación | Entradas | Logits con bits distintos | Acciones distintas | Error máx. absoluto |
|---|---|---|---|---|
| acoplada vs forward independiente, aleatorias | 100000 | 0 | 0 | 0.000e+0 |
| acoplada vs forward independiente, borde | 48282 | 0 | 0 | 0.000e+0 |
| acoplada vs sim/red.js, aleatorias | 100000 | 0 | 0 | 0.000e+0 |
| acoplada vs sim/red.js, borde | 48282 | 0 | 0 | 0.000e+0 |
| forward independiente vs sim/red.js, aleatorias | 100000 | 0 | 0 | 0.000e+0 |

Resultado: bit a bit idéntico en todos los casos.

## 2. Tras crecer, la salida no cambia

Entradas: 20895 (aleatorias + casos borde {-1,0,1}, {-3,0,3} y escalas). Cada modelo crece en 6 pasos de 4 neuronas, hasta 24 del pool.

| Modelo | ¿Creció? | Pasos que cambiaron la salida (bits) | Máx. error absoluto | Neuronas totales al final | Distancia L2 relativa a red.json |
|---|---|---|---|---|---|
| modelo/red.json (crear fresco) | sí | 0/6 | 0.000e+0 | 48 | 0.000e+0 |
| evolutivo/modelos/control_pasada_1.json (pesos, crear fresco) | sí | 0/6 | 0.000e+0 | 48 | 0.000e+0 |
| evolutivo/modelos/control_pasada_2.json (pesos, crear fresco) | sí | 0/6 | 0.000e+0 | 48 | 0.000e+0 |
| evolutivo/modelos/control_pasada_3.json (pesos, crear fresco) | sí | 0/6 | 0.000e+0 | 48 | 0.000e+0 |
| evolutivo/modelos/control_pasada_4.json (pesos, crear fresco) | sí | 0/6 | 0.000e+0 | 48 | 0.000e+0 |
| evolutivo/modelos/pasada_1.json (snapshot acoplado) | sí | 0/6 | 0.000e+0 | 48 | 0.000e+0 |
| evolutivo/modelos/pasada_2.json (snapshot acoplado) | sí | 0/6 | 0.000e+0 | 48 | 2.709e-2 |
| evolutivo/modelos/pasada_3.json (snapshot acoplado) | sí | 0/6 | 0.000e+0 | 48 | 3.954e-2 |
| evolutivo/modelos/pasada_4.json (snapshot acoplado) | sí | 0/6 | 0.000e+0 | 48 | 4.983e-2 |
| sintetica_1 (Xavier, semilla 1001) | sí | 0/6 | 0.000e+0 | 48 | 0.000e+0 |
| sintetica_2 (Xavier, semilla 1002) | sí | 0/6 | 0.000e+0 | 48 | 0.000e+0 |
| sintetica_3 (Xavier, semilla 1003) | sí | 0/6 | 0.000e+0 | 48 | 0.000e+0 |

**Sensibilidad:** Neurona del pool 24 con W1[0]=0.5 y W2[0]=1e-3 tras crecer; debe cambiar la salida. Entradas con cambio: 20518/20895, máx. cambio 1.000e-3. La prueba detecta el cambio.

## 3. Comprobación Z3 / exacta

Resumen: 7/7 comprobaciones dan el resultado esperado; ninguna en unknown.

- C1 Real: neurona pool con W1=0, b1=0 da activación 0 para x∈[-1,1]^6: **unsat** — Álgebra exacta: act(0)=0 y la suma de ceros es 0.
- C2 Real: w2 del pool = 0 => salida igual a la de las 24 originales (h∈[-1,1]^48): **unsat** — Propiedad algebraica del argumento; no depende de la activación.
- C3 Real (no vacuidad): w2 del pool libre => la salida puede cambiar: **sat** — Confirma que la C2 no es trivialmente cierta: si w2 del pool ≠ 0 la salida cambia.
- C4 FP64: suma de +0 (b1 y pesos a +0) con x finitos |x|<1e300 da +0 bit a bit: **unsat** — Bit a bit: el 0 de inicialización no introduce −0 ni cambia el acumulador.
- C5 FP64: activación(+0) = +0 bit a bit: **unsat** — Evalúa la tanh racional en +0 en IEEE-754.
- C6 FP64: s + (+0)·h = s bit a bit, para s finito ≠ −0 y h finito: **unsat** — Propiedad que hace bit a bit idéntica la salida tras crecer (salvo signo de cero en s = −0).
- C7 FP64 (informativo): excepción de signo, −0 + (+0) = +0: **sat** — Única diferencia bit a bit posible: un logit exactamente −0 pasa a +0. Argmax no cambia (usa >).
- C8 FP64: no vacuidad con peso de salida 1e-3 y x≠0 acotado: **sat** — Confirma que una salida con h≠0 y peso no nulo cambia el valor en FP.

## 4. Límites de lo comprobado

- Solo se verifica forward (logits y acción). ciclo() (conservación, poda, mutación, creación) cambia pesos y vidas y NO está cubierto por "crecer preserva".
- Crecimiento forzado con historial plano (plateau persistente). No se ejerce el camino de presión de capacidad por uso ni los rechazos reales por caída de métricas.
- Entradas finitas. NaN e Infinity quedan fuera (0·Inf = NaN). Los casos Number.MAX_VALUE pueden producir NaN; se cuentan aparte.
- Igualdad bit a bit en IEEE-754 doble (Node 22 / V8). Object.is distingue +0 de −0.
- El orden de suma replica el de sim/red.js (imprescindible para bit a bit); la independencia es de implementación, no de orden.
- Pool vacío probado con config.json (poolInicial = 0). Pesos del pool nuevos = 0 por diseño de red_soberana.js.

## 5. Contraejemplos

Ninguno. Todo lo medido es bit a bit idéntico.

