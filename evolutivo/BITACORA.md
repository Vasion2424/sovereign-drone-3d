# BITÁCORA · experimento.js (acople red_soberana sobre la red del dron)

Modo: COMPLETO · replay: sí (50 %) · generado 2026-12-04T14:18:09.619Z
Generaciones por pasada: 50 · población 64 · escenarios/generación 10 (5 actuales + 5 de replay) · duración 60 s · evaluación cada 5 generaciones.

Línea base sin control (mantener siempre), por batería: original 2.95 · A 1.52 · B 2.77 · C 2.48.

## P0 — evaluación inicial (red original)

**Hipótesis:** Línea base. Con el pool vacío el acople debe dar la red original bit a bit; el control también. Ambas R deben coincidir en P0.

**Qué se hizo:** evaluación de la red original (red.json) en las 4 baterías, en el acople (pool vacío) y en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.84 · A 70.15 · B 99.75 · C 25.75
- Control: original 99.84 · A 70.15 · B 99.75 · C 25.75
- Distancia L2 relativa a red.json: 0 (acoplado y control).
- Choques (60 episodios): acoplado 10 · control 10. Error medio (m): 1.07 / 1.07. Jitter: 0.67 / 0.67.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.14, 0.32, 0.10, 0.22, 0.22.

**Conclusión (automática, descriptiva):** Acoplado y control coinciden en P0: sí. Referencia original: original 99.84 · A 70.15 · B 99.75 · C 25.75.

## P1 — entrenar en A

**Hipótesis:** Con las originales protegidas (fase 0, tasa 0) el original no debería cambiar y el pool debería aprender A. El control, que mueve sus 24 neuronas, debería olvidar el original.

**Qué se hizo:** 50 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 5 de A + 5 de replay (original). Fase de plasticidad del acople: 0. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.88 · A 72.18 · B 99.80 · C 27.42
- Control: original 99.84 · A 74.28 · B 99.85 · C 27.48
- Olvido tras la pasada (pp), acoplado: original -0.04 · A -2.03 · B -0.05 · C -1.67
- Olvido tras la pasada (pp), control: original -0.01 · A -4.13 · B -0.10 · C -1.73
- Crecimiento (acoplado): 1 eventos; gen 35 → total 28 · neuronas originales vivas 24/24, pool vivas 4 (habilitado 4).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 120/477, creados 4.
- Podas de originales: 0/6 (tope 25 % = 6).
- Distancia L2 relativa a red.json: acoplado 0.00 · control 0.03.
- Choques (60 episodios): acoplado 8 · control 11. Error medio (m): 1.02 / 1.33. Jitter: 0.68 / 0.65.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.14, 0.32, 0.10, 0.21, 0.22.
- Tiempo medio por generación: 9630.9 ms (acoplado), 3495.8 ms (control).

**Conclusión (automática, descriptiva):** Tarea A: acoplado 72.18 % frente a control 74.28 %. Olvido (pp) acoplado / control — original -0.04 / -0.01; A -2.03 / -4.13; B -0.05 / -0.10; C -1.67 / -1.73. Crecimientos en la pasada: 1 (neuronas totales 28/48). Podas de originales: 0/6.

## P2 — entrenar en B

**Hipótesis:** Fase 1 (plasticidad 0,1 en originales) con replay: B debería aprenderse con menos olvido de A y del original en el acople que en el control.

**Qué se hizo:** 50 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 5 de B + 5 de replay (original, A). Fase de plasticidad del acople: 1. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.79 · A 73.18 · B 99.97 · C 20.37
- Control: original 99.82 · A 74.77 · B 99.88 · C 29.93
- Olvido tras la pasada (pp), acoplado: original 0.08 · A -1.00 · B -0.17 · C 7.05
- Olvido tras la pasada (pp), control: original 0.02 · A -0.48 · B -0.03 · C -2.45
- Crecimiento (acoplado): 0 eventos;  · neuronas originales vivas 24/24, pool vivas 4 (habilitado 4).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 136/500, creados 0.
- Podas de originales: 0/6 (tope 25 % = 6).
- Distancia L2 relativa a red.json: acoplado 0.03 · control 0.04.
- Choques (60 episodios): acoplado 7 · control 7. Error medio (m): 1.14 / 1.38. Jitter: 0.71 / 0.65.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.11, 0.38, 0.16, 0.17, 0.18.
- Tiempo medio por generación: 9874.8 ms (acoplado), 3797.1 ms (control).

**Conclusión (automática, descriptiva):** Tarea B: acoplado 99.97 % frente a control 99.88 %. Olvido (pp) acoplado / control — original 0.08 / 0.02; A -1.00 / -0.48; B -0.17 / -0.03; C 7.05 / -2.45. Crecimientos en la pasada: 0 (neuronas totales 28/48). Podas de originales: 0/6.

## P3 — entrenar en C

**Hipótesis:** Fase 2 (plasticidad 0,25; poda de originales permitida con tope de 6): el acople puede perder en el original pero no más allá del tope. C (sensores) es la tarea más difícil.

**Qué se hizo:** 50 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 5 de C + 5 de replay (original, A, B). Fase de plasticidad del acople: 2. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.73 · A 69.65 · B 99.42 · C 48.08
- Control: original 99.72 · A 70.65 · B 99.30 · C 75.88
- Olvido tras la pasada (pp), acoplado: original 0.14 · A 3.53 · B 0.55 · C -20.67
- Olvido tras la pasada (pp), control: original 0.13 · A 4.12 · B 0.58 · C -45.95
- Crecimiento (acoplado): 1 eventos; gen 20 → total 32 · neuronas originales vivas 24/24, pool vivas 8 (habilitado 8).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 143/698, creados 4.
- Podas de originales: 0/6 (tope 25 % = 6).
- Distancia L2 relativa a red.json: acoplado 0.04 · control 0.05.
- Choques (60 episodios): acoplado 6 · control 5. Error medio (m): 0.97 / 0.84. Jitter: 0.75 / 0.80.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.15, 0.35, 0.13, 0.18, 0.20.
- Tiempo medio por generación: 10749.2 ms (acoplado), 4163.2 ms (control).

**Conclusión (automática, descriptiva):** Tarea C: acoplado 48.08 % frente a control 75.88 %. Olvido (pp) acoplado / control — original 0.14 / 0.13; A 3.53 / 4.12; B 0.55 / 0.58; C -20.67 / -45.95. Crecimientos en la pasada: 1 (neuronas totales 32/48). Podas de originales: 0/6.

## P4 — entrenar en original

**Hipótesis:** Fase 3 (plasticidad 0,5). Volver a la original: se mide cuánto del original se recupera (BWT de original) y cuánto de A/B/C se conserva.

**Qué se hizo:** 50 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 5 de original + 5 de replay (A, B, C). Fase de plasticidad del acople: 3. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.68 · A 69.03 · B 99.27 · C 56.03
- Control: original 99.69 · A 71.15 · B 99.85 · C 70.98
- Olvido tras la pasada (pp), acoplado: original 0.20 · A 4.15 · B 0.70 · C -7.95
- Olvido tras la pasada (pp), control: original 0.15 · A 3.62 · B 0.03 · C 4.90
- Crecimiento (acoplado): 0 eventos;  · neuronas originales vivas 24/24, pool vivas 8 (habilitado 8).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 150/536, creados 0.
- Podas de originales: 0/6 (tope 25 % = 6).
- Distancia L2 relativa a red.json: acoplado 0.05 · control 0.06.
- Choques (60 episodios): acoplado 5 · control 5. Error medio (m): 0.91 / 0.87. Jitter: 0.76 / 0.79.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.13, 0.36, 0.13, 0.18, 0.20.
- Tiempo medio por generación: 10934.9 ms (acoplado), 4006.3 ms (control).

**Conclusión (automática, descriptiva):** Tarea original: acoplado 99.68 % frente a control 99.69 %. Olvido (pp) acoplado / control — original 0.20 / 0.15; A 4.15 / 3.62; B 0.70 / 0.03; C -7.95 / 4.90. Crecimientos en la pasada: 0 (neuronas totales 32/48). Podas de originales: 0/6.

## Resumen BWT / FWT

- Acoplado: BWT 1.37 pp · FWT 61.18 pp · recuperación del original -0.16 pp.
- Control: BWT -2.69 pp · FWT 64.39 pp · recuperación del original -0.14 pp.

