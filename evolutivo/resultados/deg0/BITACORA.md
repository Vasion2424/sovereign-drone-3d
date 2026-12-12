# BITÁCORA · experimento.js (acople red_soberana sobre la red del dron)

Modo: COMPLETO · replay: sí (50 %) · generado 2026-12-04T15:47:03.238Z
Generaciones por pasada: 50 · población 64 · escenarios/generación 10 (5 actuales + 5 de replay) · duración 60 s · evaluación cada 5 generaciones.
Degradación de originales (solo acoplado): desde P2, factor 0.5 por evaluación, poda al bajar de 0.05 de la norma inicial de salida, máx. 2 originales por pasada, tope total 6 (25 %).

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
- FWT_vsP0 (tarea A, R antes de entrenarla = fila P0): acoplado 70.15 % frente a R0 70.15 % → 0.00 pp · control 70.15 % frente a R0 70.15 % → 0.00 pp.
- Distancia L2 relativa a red.json: acoplado 0.00 · control 0.03.
- Choques (60 episodios): acoplado 8 · control 11. Error medio (m): 1.02 / 1.33. Jitter: 0.68 / 0.65.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.14, 0.32, 0.10, 0.21, 0.22.
- Tiempo medio por generación: 12069.2 ms (acoplado), 2928.3 ms (control).

**Conclusión (automática, descriptiva):** Tarea A: acoplado 72.18 % frente a control 74.28 %. Olvido (pp) acoplado / control — original -0.04 / -0.01; A -2.03 / -4.13; B -0.05 / -0.10; C -1.67 / -1.73. Crecimientos en la pasada: 1 (neuronas totales 28/48). Podas de originales: 0/6.

## P2 — entrenar en B

**Hipótesis:** Fase 1 (plasticidad 0,1 en originales) con replay: B debería aprenderse con menos olvido de A y del original en el acople que en el control.

**Qué se hizo:** 50 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 5 de B + 5 de replay (original, A). Fase de plasticidad del acople: 1. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.83 · A 69.27 · B 100.00 · C 32.18
- Control: original 99.82 · A 74.77 · B 99.88 · C 29.93
- Olvido tras la pasada (pp), acoplado: original 0.04 · A 2.92 · B -0.20 · C -4.77
- Olvido tras la pasada (pp), control: original 0.02 · A -0.48 · B -0.03 · C -2.45
- Crecimiento (acoplado): 0 eventos;  · neuronas originales vivas 22/24, pool vivas 4 (habilitado 4).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 2, podas rutas 0, conservados 127/467, creados 0.
- Podas de originales: 2/6 (tope 25 % = 6).
- FWT_vsP0 (tarea B, R antes de entrenarla = fila P1): acoplado 99.80 % frente a R0 99.75 % → 0.05 pp · control 99.85 % frente a R0 99.75 % → 0.10 pp.
- Degradación (acoplado): 10 atenuaciones; originales tocadas [7, 2]; podadas en esta pasada 2; podas acumuladas 2/6.
  - gen 5: original 7 (utilidad 0.752658), norma relativa 1.02483 → 0.512415; R original 99.82 % → 99.84 %.
  - gen 10: original 7 (utilidad 0.407912), norma relativa 0.519261 → 0.25963; R original 99.84 % → 99.84 %.
  - gen 15: original 7 (utilidad 0.214931), norma relativa 0.256011 → 0.128005; R original 99.83 % → 99.83 %.
  - gen 20: original 7 (utilidad 0.111548), norma relativa 0.116687 → 0.058344; R original 99.84 % → 99.84 %.
  - gen 25: original 7 (utilidad 0.06132), norma relativa 0.058682 → 0.029341; R original 99.81 % → 99.82 %; PODADA, R original tras poda 99.82 %.
  - gen 30: original 2 (utilidad 0.978963), norma relativa 1.001712 → 0.500856; R original 99.83 % → 99.83 %.
  - gen 35: original 2 (utilidad 0.460381), norma relativa 0.50697 → 0.253485; R original 99.83 % → 99.91 %.
  - gen 40: original 2 (utilidad 0.217929), norma relativa 0.254658 → 0.127329; R original 99.84 % → 99.83 %.
  - gen 45: original 2 (utilidad 0.108817), norma relativa 0.125476 → 0.062738; R original 99.84 % → 99.83 %.
  - gen 50: original 2 (utilidad 0.051696), norma relativa 0.064833 → 0.032417; R original 99.83 % → 99.83 %; PODADA, R original tras poda 99.83 %.
- R original al final de la pasada (acoplado): 99.83 % (antes de la pasada: 99.88 %).
- Distancia L2 relativa a red.json: acoplado 0.05 · control 0.04.
- Choques (60 episodios): acoplado 8 · control 7. Error medio (m): 1.11 / 1.38. Jitter: 0.72 / 0.65.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.08, 0.32, 0.11, 0.24, 0.25.
- Tiempo medio por generación: 10861.1 ms (acoplado), 3098.8 ms (control).

**Conclusión (automática, descriptiva):** Tarea B: acoplado 100.00 % frente a control 99.88 %. Olvido (pp) acoplado / control — original 0.04 / 0.02; A 2.92 / -0.48; B -0.20 / -0.03; C -4.77 / -2.45. Crecimientos en la pasada: 0 (neuronas totales 28/48). Podas de originales: 2/6.

## P3 — entrenar en C

**Hipótesis:** Fase 2 (plasticidad 0,25; poda de originales permitida con tope de 6): el acople puede perder en el original pero no más allá del tope. C (sensores) es la tarea más difícil.

**Qué se hizo:** 50 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 5 de C + 5 de replay (original, A, B). Fase de plasticidad del acople: 2. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.67 · A 69.07 · B 99.37 · C 41.80
- Control: original 99.72 · A 70.65 · B 99.30 · C 75.88
- Olvido tras la pasada (pp), acoplado: original 0.21 · A 3.12 · B 0.63 · C -9.62
- Olvido tras la pasada (pp), control: original 0.13 · A 4.12 · B 0.58 · C -45.95
- Crecimiento (acoplado): 1 eventos; gen 20 → total 32 · neuronas originales vivas 20/24, pool vivas 8 (habilitado 8).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 2, podas rutas 0, conservados 126/651, creados 4.
- Podas de originales: 4/6 (tope 25 % = 6).
- FWT_vsP0 (tarea C, R antes de entrenarla = fila P2): acoplado 32.18 % frente a R0 25.75 % → 6.43 pp · control 29.93 % frente a R0 25.75 % → 4.18 pp.
- Degradación (acoplado): 10 atenuaciones; originales tocadas [0, 6]; podadas en esta pasada 2; podas acumuladas 4/6.
  - gen 5: original 0 (utilidad 1.556347), norma relativa 1.020656 → 0.510328; R original 99.84 % → 99.73 %.
  - gen 10: original 0 (utilidad 1.015038), norma relativa 0.509852 → 0.254926; R original 99.81 % → 99.76 %.
  - gen 15: original 0 (utilidad 0.574388), norma relativa 0.25546 → 0.12773; R original 99.80 % → 99.48 %.
  - gen 20: original 0 (utilidad 0.302547), norma relativa 0.127855 → 0.063928; R original 99.80 % → 99.46 %.
  - gen 25: original 0 (utilidad 0.130616), norma relativa 0.061743 → 0.030872; R original 99.85 % → 99.50 %; PODADA, R original tras poda 99.88 %.
  - gen 30: original 6 (utilidad 1.336826), norma relativa 0.923924 → 0.461962; R original 99.78 % → 99.86 %.
  - gen 35: original 6 (utilidad 0.666538), norma relativa 0.462089 → 0.231044; R original 99.78 % → 99.83 %.
  - gen 40: original 6 (utilidad 0.362402), norma relativa 0.235801 → 0.117901; R original 99.75 % → 99.44 %.
  - gen 45: original 6 (utilidad 0.195332), norma relativa 0.12095 → 0.060475; R original 99.48 % → 99.87 %.
  - gen 50: original 6 (utilidad 0.09851), norma relativa 0.058489 → 0.029244; R original 99.76 % → 99.66 %; PODADA, R original tras poda 99.67 %.
- R original al final de la pasada (acoplado): 99.67 % (antes de la pasada: 99.83 %).
- Distancia L2 relativa a red.json: acoplado 0.10 · control 0.05.
- Choques (60 episodios): acoplado 7 · control 5. Error medio (m): 0.97 / 0.84. Jitter: 0.76 / 0.80.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.13, 0.32, 0.10, 0.22, 0.23.
- Tiempo medio por generación: 9150.8 ms (acoplado), 3393.7 ms (control).

**Conclusión (automática, descriptiva):** Tarea C: acoplado 41.80 % frente a control 75.88 %. Olvido (pp) acoplado / control — original 0.21 / 0.13; A 3.12 / 4.12; B 0.63 / 0.58; C -9.62 / -45.95. Crecimientos en la pasada: 1 (neuronas totales 32/48). Podas de originales: 4/6.

## P4 — entrenar en original

**Hipótesis:** Fase 3 (plasticidad 0,5). Volver a la original: se mide cuánto del original se recupera (BWT de original) y cuánto de A/B/C se conserva.

**Qué se hizo:** 50 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 5 de original + 5 de replay (A, B, C). Fase de plasticidad del acople: 3. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.76 · A 70.95 · B 99.37 · C 50.18
- Control: original 99.69 · A 71.15 · B 99.85 · C 70.98
- Olvido tras la pasada (pp), acoplado: original 0.12 · A 1.23 · B 0.63 · C -8.38
- Olvido tras la pasada (pp), control: original 0.15 · A 3.62 · B 0.03 · C 4.90
- Crecimiento (acoplado): 0 eventos;  · neuronas originales vivas 18/24, pool vivas 8 (habilitado 8).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 2, podas rutas 0, conservados 129/456, creados 0.
- Podas de originales: 6/6 (tope 25 % = 6).
- Degradación (acoplado): 10 atenuaciones; originales tocadas [8, 22]; podadas en esta pasada 2; podas acumuladas 6/6.
  - gen 5: original 8 (utilidad 2.053645), norma relativa 0.950504 → 0.475252; R original 99.83 % → 99.77 %.
  - gen 10: original 8 (utilidad 1.012652), norma relativa 0.471492 → 0.235746; R original 99.64 % → 99.61 %.
  - gen 15: original 8 (utilidad 0.499384), norma relativa 0.227246 → 0.113623; R original 99.67 % → 99.71 %.
  - gen 20: original 8 (utilidad 0.23883), norma relativa 0.108253 → 0.054127; R original 99.69 % → 99.71 %.
  - gen 25: original 8 (utilidad 0.110806), norma relativa 0.051404 → 0.025702; R original 99.73 % → 99.67 %; PODADA, R original tras poda 99.69 %.
  - gen 30: original 22 (utilidad 2.094567), norma relativa 1.0224 → 0.5112; R original 99.74 % → 99.85 %.
  - gen 35: original 22 (utilidad 1.06149), norma relativa 0.510427 → 0.255213; R original 99.58 % → 99.71 %.
  - gen 40: original 22 (utilidad 0.538906), norma relativa 0.257426 → 0.128713; R original 99.75 % → 99.76 %.
  - gen 45: original 22 (utilidad 0.273317), norma relativa 0.130309 → 0.065154; R original 99.71 % → 99.74 %.
  - gen 50: original 22 (utilidad 0.15399), norma relativa 0.073482 → 0.036741; R original 99.74 % → 99.78 %; PODADA, R original tras poda 99.76 %.
- R original al final de la pasada (acoplado): 99.76 % (antes de la pasada: 99.67 %).
- Distancia L2 relativa a red.json: acoplado 0.11 · control 0.06.
- Choques (60 episodios): acoplado 6 · control 5. Error medio (m): 1.01 / 0.87. Jitter: 0.76 / 0.79.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.11, 0.32, 0.10, 0.23, 0.24.
- Tiempo medio por generación: 8561.2 ms (acoplado), 3251.8 ms (control).

**Conclusión (automática, descriptiva):** Tarea original: acoplado 99.76 % frente a control 99.69 %. Olvido (pp) acoplado / control — original 0.12 / 0.15; A 1.23 / 3.62; B 0.63 / 0.03; C -8.38 / 4.90. Crecimientos en la pasada: 0 (neuronas totales 32/48). Podas de originales: 6/6.

## Resumen BWT / FWT

- Acoplado: BWT 2.17 pp · FWT 65.12 pp · recuperación del original -0.08 pp.
- Control: BWT -2.69 pp · FWT 64.39 pp · recuperación del original -0.14 pp.
- FWT_vsP0 (R antes de entrenar frente a R0 de la original): acoplado 2.16 pp · control 1.43 pp.

