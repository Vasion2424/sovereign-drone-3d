# BITÁCORA · experimento.js (acople red_soberana sobre la red del dron)

Modo: COMPLETO · replay: sí (50 %) · generado 2026-12-04T18:09:47.147Z
Generaciones por pasada: 50 · población 64 · escenarios/generación 10 (5 actuales + 5 de replay) · duración 60 s · evaluación cada 5 generaciones.
Desplazamiento de semillas: +3 (red 45, ES 10).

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
- Control: original 99.84 · A 74.97 · B 99.85 · C 26.70
- Olvido tras la pasada (pp), acoplado: original 0.00 · A 0.00 · B 0.00 · C 0.00
- Olvido tras la pasada (pp), control: original 0.00 · A -4.82 · B -0.10 · C -0.95
- Crecimiento (acoplado): 0 eventos;  · neuronas originales vivas 24/24, pool vivas 0 (habilitado 0).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 120/481, creados 0.
- Podas de originales: 0/6 (tope 25 % = 6).
- FWT_vsP0 (tarea A, R antes de entrenarla = fila P0): acoplado 70.15 % frente a R0 70.15 % → 0.00 pp · control 70.15 % frente a R0 70.15 % → 0.00 pp.
- Distancia L2 relativa a red.json: acoplado 0.00 · control 0.03.
- Choques (60 episodios): acoplado 10 · control 8. Error medio (m): 1.07 / 1.22. Jitter: 0.67 / 0.68.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.14, 0.32, 0.10, 0.22, 0.22.
- Tiempo medio por generación: 6414.3 ms (acoplado), 2598.8 ms (control).

**Conclusión (automática, descriptiva):** Tarea A: acoplado 70.15 % frente a control 74.97 %. Olvido (pp) acoplado / control — original 0.00 / 0.00; A 0.00 / -4.82; B 0.00 / -0.10; C 0.00 / -0.95. Crecimientos en la pasada: 0 (neuronas totales 24/48). Podas de originales: 0/6.

## P2 — entrenar en B

**Hipótesis:** Fase 1 (plasticidad 0,1 en originales) con replay: B debería aprenderse con menos olvido de A y del original en el acople que en el control.

**Qué se hizo:** 50 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 5 de B + 5 de replay (original, A). Fase de plasticidad del acople: 1. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.86 · A 72.92 · B 99.58 · C 25.07
- Control: original 99.78 · A 70.72 · B 99.88 · C 23.00
- Olvido tras la pasada (pp), acoplado: original -0.02 · A -2.77 · B 0.17 · C 0.68
- Olvido tras la pasada (pp), control: original 0.06 · A 4.25 · B -0.03 · C 3.70
- Crecimiento (acoplado): 0 eventos;  · neuronas originales vivas 24/24, pool vivas 0 (habilitado 0).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 120/507, creados 0.
- Podas de originales: 0/6 (tope 25 % = 6).
- FWT_vsP0 (tarea B, R antes de entrenarla = fila P1): acoplado 99.75 % frente a R0 99.75 % → 0.00 pp · control 99.85 % frente a R0 99.75 % → 0.10 pp.
- Distancia L2 relativa a red.json: acoplado 0.02 · control 0.04.
- Choques (60 episodios): acoplado 10 · control 8. Error medio (m): 1.22 / 1.33. Jitter: 0.63 / 0.65.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.06, 0.46, 0.24, 0.12, 0.13.
- Tiempo medio por generación: 6679.4 ms (acoplado), 2687.1 ms (control).

**Conclusión (automática, descriptiva):** Tarea B: acoplado 99.58 % frente a control 99.88 %. Olvido (pp) acoplado / control — original -0.02 / 0.06; A -2.77 / 4.25; B 0.17 / -0.03; C 0.68 / 3.70. Crecimientos en la pasada: 0 (neuronas totales 24/48). Podas de originales: 0/6.

## P3 — entrenar en C

**Hipótesis:** Fase 2 (plasticidad 0,25; poda de originales permitida con tope de 6): el acople puede perder en el original pero no más allá del tope. C (sensores) es la tarea más difícil.

**Qué se hizo:** 50 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 5 de C + 5 de replay (original, A, B). Fase de plasticidad del acople: 2. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.82 · A 73.67 · B 99.63 · C 47.35
- Control: original 99.78 · A 69.43 · B 99.58 · C 74.63
- Olvido tras la pasada (pp), acoplado: original 0.04 · A -0.75 · B 0.12 · C -21.60
- Olvido tras la pasada (pp), control: original 0.06 · A 5.53 · B 0.30 · C -47.93
- Crecimiento (acoplado): 1 eventos; gen 20 → total 28 · neuronas originales vivas 24/24, pool vivas 4 (habilitado 4).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 123/758, creados 4.
- Podas de originales: 0/6 (tope 25 % = 6).
- FWT_vsP0 (tarea C, R antes de entrenarla = fila P2): acoplado 25.07 % frente a R0 25.75 % → -0.68 pp · control 23.00 % frente a R0 25.75 % → -2.75 pp.
- Distancia L2 relativa a red.json: acoplado 0.04 · control 0.05.
- Choques (60 episodios): acoplado 5 · control 5. Error medio (m): 1.05 / 0.87. Jitter: 0.77 / 0.82.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.03, 0.40, 0.17, 0.19, 0.21.
- Tiempo medio por generación: 7566 ms (acoplado), 3077.7 ms (control).

**Conclusión (automática, descriptiva):** Tarea C: acoplado 47.35 % frente a control 74.63 %. Olvido (pp) acoplado / control — original 0.04 / 0.06; A -0.75 / 5.53; B 0.12 / 0.30; C -21.60 / -47.93. Crecimientos en la pasada: 1 (neuronas totales 28/48). Podas de originales: 0/6.

## P4 — entrenar en original

**Hipótesis:** Fase 3 (plasticidad 0,5). Volver a la original: se mide cuánto del original se recupera (BWT de original) y cuánto de A/B/C se conserva.

**Qué se hizo:** 50 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 5 de original + 5 de replay (A, B, C). Fase de plasticidad del acople: 3. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.84 · A 72.02 · B 99.83 · C 61.22
- Control: original 99.69 · A 71.45 · B 99.22 · C 73.13
- Olvido tras la pasada (pp), acoplado: original 0.02 · A 1.65 · B -0.08 · C -13.87
- Olvido tras la pasada (pp), control: original 0.14 · A 3.52 · B 0.67 · C 1.50
- Crecimiento (acoplado): 0 eventos;  · neuronas originales vivas 24/24, pool vivas 4 (habilitado 4).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 127/594, creados 0.
- Podas de originales: 0/6 (tope 25 % = 6).
- Distancia L2 relativa a red.json: acoplado 0.05 · control 0.05.
- Choques (60 episodios): acoplado 7 · control 5. Error medio (m): 0.93 / 0.88. Jitter: 0.79 / 0.81.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.06, 0.40, 0.18, 0.18, 0.19.
- Tiempo medio por generación: 7593.6 ms (acoplado), 2821.7 ms (control).

**Conclusión (automática, descriptiva):** Tarea original: acoplado 99.84 % frente a control 99.69 %. Olvido (pp) acoplado / control — original 0.02 / 0.14; A 1.65 / 3.52; B -0.08 / 0.67; C -13.87 / 1.50. Crecimientos en la pasada: 0 (neuronas totales 28/48). Podas de originales: 0/6.

## Resumen BWT / FWT

- Acoplado: BWT 5.33 pp · FWT 62.73 pp · recuperación del original 0.00 pp.
- Control: BWT -1.89 pp · FWT 62.08 pp · recuperación del original -0.14 pp.
- FWT_vsP0 (R antes de entrenar frente a R0 de la original): acoplado -0.23 pp · control -0.88 pp.

