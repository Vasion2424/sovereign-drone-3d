# BITÁCORA · experimento.js (acople red_soberana sobre la red del dron)

Modo: COMPLETO · replay: sí (50 %) · generado 2026-12-04T16:25:09.495Z
Generaciones por pasada: 50 · población 64 · escenarios/generación 10 (5 actuales + 5 de replay) · duración 60 s · evaluación cada 5 generaciones.
Desplazamiento de semillas: +1 (red 43, ES 8).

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
- Acoplado: original 99.87 · A 69.05 · B 100.00 · C 24.73
- Control: original 99.86 · A 71.45 · B 99.87 · C 35.32
- Olvido tras la pasada (pp), acoplado: original -0.03 · A 1.10 · B -0.25 · C 1.02
- Olvido tras la pasada (pp), control: original -0.02 · A -1.30 · B -0.12 · C -9.57
- Crecimiento (acoplado): 1 eventos; gen 30 → total 28 · neuronas originales vivas 24/24, pool vivas 4 (habilitado 4).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 123/500, creados 4.
- Podas de originales: 0/6 (tope 25 % = 6).
- FWT_vsP0 (tarea A, R antes de entrenarla = fila P0): acoplado 70.15 % frente a R0 70.15 % → 0.00 pp · control 70.15 % frente a R0 70.15 % → 0.00 pp.
- Distancia L2 relativa a red.json: acoplado 0.00 · control 0.03.
- Choques (60 episodios): acoplado 9 · control 8. Error medio (m): 1.10 / 1.23. Jitter: 0.67 / 0.68.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.14, 0.32, 0.10, 0.22, 0.22.
- Tiempo medio por generación: 7202.1 ms (acoplado), 2894.7 ms (control).

**Conclusión (automática, descriptiva):** Tarea A: acoplado 69.05 % frente a control 71.45 %. Olvido (pp) acoplado / control — original -0.03 / -0.02; A 1.10 / -1.30; B -0.25 / -0.12; C 1.02 / -9.57. Crecimientos en la pasada: 1 (neuronas totales 28/48). Podas de originales: 0/6.

## P2 — entrenar en B

**Hipótesis:** Fase 1 (plasticidad 0,1 en originales) con replay: B debería aprenderse con menos olvido de A y del original en el acople que en el control.

**Qué se hizo:** 50 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 5 de B + 5 de replay (original, A). Fase de plasticidad del acople: 1. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.76 · A 69.77 · B 99.02 · C 14.00
- Control: original 99.92 · A 75.58 · B 99.85 · C 37.98
- Olvido tras la pasada (pp), acoplado: original 0.12 · A 0.38 · B 0.98 · C 11.75
- Olvido tras la pasada (pp), control: original -0.07 · A -4.13 · B 0.02 · C -2.67
- Crecimiento (acoplado): 0 eventos;  · neuronas originales vivas 24/24, pool vivas 4 (habilitado 4).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 138/481, creados 0.
- Podas de originales: 0/6 (tope 25 % = 6).
- FWT_vsP0 (tarea B, R antes de entrenarla = fila P1): acoplado 100.00 % frente a R0 99.75 % → 0.25 pp · control 99.87 % frente a R0 99.75 % → 0.12 pp.
- Distancia L2 relativa a red.json: acoplado 0.02 · control 0.04.
- Choques (60 episodios): acoplado 11 · control 6. Error medio (m): 1.21 / 1.31. Jitter: 0.51 / 0.67.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.00, 0.45, 0.23, 0.15, 0.16.
- Tiempo medio por generación: 7873.3 ms (acoplado), 3051.2 ms (control).

**Conclusión (automática, descriptiva):** Tarea B: acoplado 99.02 % frente a control 99.85 %. Olvido (pp) acoplado / control — original 0.12 / -0.07; A 0.38 / -4.13; B 0.98 / 0.02; C 11.75 / -2.67. Crecimientos en la pasada: 0 (neuronas totales 28/48). Podas de originales: 0/6.

## P3 — entrenar en C

**Hipótesis:** Fase 2 (plasticidad 0,25; poda de originales permitida con tope de 6): el acople puede perder en el original pero no más allá del tope. C (sensores) es la tarea más difícil.

**Qué se hizo:** 50 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 5 de C + 5 de replay (original, A, B). Fase de plasticidad del acople: 2. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.74 · A 70.85 · B 99.85 · C 41.82
- Control: original 99.78 · A 69.63 · B 99.65 · C 75.83
- Olvido tras la pasada (pp), acoplado: original 0.13 · A -0.70 · B 0.15 · C -16.07
- Olvido tras la pasada (pp), control: original 0.14 · A 5.95 · B 0.22 · C -37.85
- Crecimiento (acoplado): 1 eventos; gen 20 → total 32 · neuronas originales vivas 24/24, pool vivas 8 (habilitado 8).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 142/749, creados 4.
- Podas de originales: 0/6 (tope 25 % = 6).
- FWT_vsP0 (tarea C, R antes de entrenarla = fila P2): acoplado 14.00 % frente a R0 25.75 % → -11.75 pp · control 37.98 % frente a R0 25.75 % → 12.23 pp.
- Distancia L2 relativa a red.json: acoplado 0.04 · control 0.05.
- Choques (60 episodios): acoplado 6 · control 5. Error medio (m): 1.02 / 0.91. Jitter: 0.74 / 0.77.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.02, 0.44, 0.22, 0.15, 0.16.
- Tiempo medio por generación: 8732.3 ms (acoplado), 3296.9 ms (control).

**Conclusión (automática, descriptiva):** Tarea C: acoplado 41.82 % frente a control 75.83 %. Olvido (pp) acoplado / control — original 0.13 / 0.14; A -0.70 / 5.95; B 0.15 / 0.22; C -16.07 / -37.85. Crecimientos en la pasada: 1 (neuronas totales 32/48). Podas de originales: 0/6.

## P4 — entrenar en original

**Hipótesis:** Fase 3 (plasticidad 0,5). Volver a la original: se mide cuánto del original se recupera (BWT de original) y cuánto de A/B/C se conserva.

**Qué se hizo:** 50 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 5 de original + 5 de replay (A, B, C). Fase de plasticidad del acople: 3. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.76 · A 71.83 · B 99.78 · C 59.08
- Control: original 99.76 · A 68.70 · B 99.70 · C 74.97
- Olvido tras la pasada (pp), acoplado: original 0.12 · A -0.98 · B 0.22 · C -17.27
- Olvido tras la pasada (pp), control: original 0.17 · A 6.88 · B 0.17 · C 0.87
- Crecimiento (acoplado): 0 eventos;  · neuronas originales vivas 24/24, pool vivas 8 (habilitado 8).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 153/575, creados 0.
- Podas de originales: 0/6 (tope 25 % = 6).
- Distancia L2 relativa a red.json: acoplado 0.05 · control 0.05.
- Choques (60 episodios): acoplado 6 · control 5. Error medio (m): 1.01 / 0.86. Jitter: 0.80 / 0.75.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.04, 0.42, 0.19, 0.17, 0.18.
- Tiempo medio por generación: 8769.2 ms (acoplado), 3260.6 ms (control).

**Conclusión (automática, descriptiva):** Tarea original: acoplado 99.76 % frente a control 99.76 %. Olvido (pp) acoplado / control — original 0.12 / 0.17; A -0.98 / 6.88; B 0.22 / 0.17; C -17.27 / 0.87. Crecimientos en la pasada: 0 (neuronas totales 32/48). Podas de originales: 0/6.

## Resumen BWT / FWT

- Acoplado: BWT 6.94 pp · FWT 59.13 pp · recuperación del original -0.08 pp.
- Control: BWT -1.26 pp · FWT 67.08 pp · recuperación del original -0.08 pp.
- FWT_vsP0 (R antes de entrenar frente a R0 de la original): acoplado -3.83 pp · control 4.12 pp.

