# BITÁCORA · experimento.js (acople red_soberana sobre la red del dron)

Modo: COMPLETO · replay: sí (50 %) · generado 2026-12-04T17:36:25.402Z
Generaciones por pasada: 50 · población 64 · escenarios/generación 10 (5 actuales + 5 de replay) · duración 60 s · evaluación cada 5 generaciones.
Desplazamiento de semillas: +2 (red 44, ES 9).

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
- Acoplado: original 99.84 · A 70.15 · B 99.75 · C 25.75
- Control: original 99.83 · A 72.45 · B 99.88 · C 24.33
- Olvido tras la pasada (pp), acoplado: original 0.00 · A 0.00 · B 0.00 · C 0.00
- Olvido tras la pasada (pp), control: original 0.01 · A -2.30 · B -0.13 · C 1.42
- Crecimiento (acoplado): 0 eventos;  · neuronas originales vivas 24/24, pool vivas 0 (habilitado 0).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 120/490, creados 0.
- Podas de originales: 0/6 (tope 25 % = 6).
- FWT_vsP0 (tarea A, R antes de entrenarla = fila P0): acoplado 70.15 % frente a R0 70.15 % → 0.00 pp · control 70.15 % frente a R0 70.15 % → 0.00 pp.
- Distancia L2 relativa a red.json: acoplado 0.00 · control 0.03.
- Choques (60 episodios): acoplado 10 · control 9. Error medio (m): 1.07 / 1.24. Jitter: 0.67 / 0.70.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.14, 0.32, 0.10, 0.22, 0.22.
- Tiempo medio por generación: 6247.1 ms (acoplado), 2512.8 ms (control).

**Conclusión (automática, descriptiva):** Tarea A: acoplado 70.15 % frente a control 72.45 %. Olvido (pp) acoplado / control — original 0.00 / 0.01; A 0.00 / -2.30; B 0.00 / -0.13; C 0.00 / 1.42. Crecimientos en la pasada: 0 (neuronas totales 24/48). Podas de originales: 0/6.

## P2 — entrenar en B

**Hipótesis:** Fase 1 (plasticidad 0,1 en originales) con replay: B debería aprenderse con menos olvido de A y del original en el acople que en el control.

**Qué se hizo:** 50 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 5 de B + 5 de replay (original, A). Fase de plasticidad del acople: 1. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.78 · A 69.73 · B 99.45 · C 33.88
- Control: original 99.92 · A 72.87 · B 100.00 · C 26.53
- Olvido tras la pasada (pp), acoplado: original 0.06 · A 0.42 · B 0.30 · C -8.13
- Olvido tras la pasada (pp), control: original -0.08 · A -0.42 · B -0.12 · C -0.78
- Crecimiento (acoplado): 0 eventos;  · neuronas originales vivas 24/24, pool vivas 0 (habilitado 0).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 120/442, creados 0.
- Podas de originales: 0/6 (tope 25 % = 6).
- FWT_vsP0 (tarea B, R antes de entrenarla = fila P1): acoplado 99.75 % frente a R0 99.75 % → 0.00 pp · control 99.88 % frente a R0 99.75 % → 0.13 pp.
- Distancia L2 relativa a red.json: acoplado 0.03 · control 0.04.
- Choques (60 episodios): acoplado 5 · control 9. Error medio (m): 0.94 / 1.34. Jitter: 0.70 / 0.69.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.08, 0.29, 0.07, 0.28, 0.29.
- Tiempo medio por generación: 6961.6 ms (acoplado), 2832.5 ms (control).

**Conclusión (automática, descriptiva):** Tarea B: acoplado 99.45 % frente a control 100.00 %. Olvido (pp) acoplado / control — original 0.06 / -0.08; A 0.42 / -0.42; B 0.30 / -0.12; C -8.13 / -0.78. Crecimientos en la pasada: 0 (neuronas totales 24/48). Podas de originales: 0/6.

## P3 — entrenar en C

**Hipótesis:** Fase 2 (plasticidad 0,25; poda de originales permitida con tope de 6): el acople puede perder en el original pero no más allá del tope. C (sensores) es la tarea más difícil.

**Qué se hizo:** 50 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 5 de C + 5 de replay (original, A, B). Fase de plasticidad del acople: 2. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.80 · A 72.92 · B 99.12 · C 54.30
- Control: original 99.82 · A 72.23 · B 99.68 · C 72.22
- Olvido tras la pasada (pp), acoplado: original 0.04 · A -2.77 · B 0.63 · C -20.42
- Olvido tras la pasada (pp), control: original 0.09 · A 0.63 · B 0.32 · C -45.68
- Crecimiento (acoplado): 1 eventos; gen 20 → total 28 · neuronas originales vivas 24/24, pool vivas 4 (habilitado 4).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 123/691, creados 4.
- Podas de originales: 0/6 (tope 25 % = 6).
- FWT_vsP0 (tarea C, R antes de entrenarla = fila P2): acoplado 33.88 % frente a R0 25.75 % → 8.13 pp · control 26.53 % frente a R0 25.75 % → 0.78 pp.
- Distancia L2 relativa a red.json: acoplado 0.04 · control 0.05.
- Choques (60 episodios): acoplado 5 · control 5. Error medio (m): 0.86 / 0.87. Jitter: 0.74 / 0.80.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.15, 0.32, 0.09, 0.21, 0.23.
- Tiempo medio por generación: 7416.5 ms (acoplado), 3062.8 ms (control).

**Conclusión (automática, descriptiva):** Tarea C: acoplado 54.30 % frente a control 72.22 %. Olvido (pp) acoplado / control — original 0.04 / 0.09; A -2.77 / 0.63; B 0.63 / 0.32; C -20.42 / -45.68. Crecimientos en la pasada: 1 (neuronas totales 28/48). Podas de originales: 0/6.

## P4 — entrenar en original

**Hipótesis:** Fase 3 (plasticidad 0,5). Volver a la original: se mide cuánto del original se recupera (BWT de original) y cuánto de A/B/C se conserva.

**Qué se hizo:** 50 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 5 de original + 5 de replay (A, B, C). Fase de plasticidad del acople: 3. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.82 · A 70.45 · B 99.88 · C 62.60
- Control: original 99.81 · A 72.80 · B 99.87 · C 74.45
- Olvido tras la pasada (pp), acoplado: original 0.02 · A 2.47 · B -0.13 · C -8.30
- Olvido tras la pasada (pp), control: original 0.11 · A 0.07 · B 0.13 · C -2.23
- Crecimiento (acoplado): 0 eventos;  · neuronas originales vivas 24/24, pool vivas 4 (habilitado 4).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 135/549, creados 0.
- Podas de originales: 0/6 (tope 25 % = 6).
- Distancia L2 relativa a red.json: acoplado 0.05 · control 0.06.
- Choques (60 episodios): acoplado 6 · control 5. Error medio (m): 0.92 / 0.91. Jitter: 0.75 / 0.78.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.14, 0.39, 0.16, 0.15, 0.16.
- Tiempo medio por generación: 7564.1 ms (acoplado), 2973 ms (control).

**Conclusión (automática, descriptiva):** Tarea original: acoplado 99.82 % frente a control 99.81 %. Olvido (pp) acoplado / control — original 0.02 / 0.11; A 2.47 / 0.07; B -0.13 / 0.13; C -8.30 / -2.23. Crecimientos en la pasada: 0 (neuronas totales 28/48). Podas de originales: 0/6.

## Resumen BWT / FWT

- Acoplado: BWT 3.01 pp · FWT 65.67 pp · recuperación del original -0.02 pp.
- Control: BWT 0.82 pp · FWT 63.27 pp · recuperación del original -0.03 pp.
- FWT_vsP0 (R antes de entrenar frente a R0 de la original): acoplado 2.71 pp · control 0.31 pp.

