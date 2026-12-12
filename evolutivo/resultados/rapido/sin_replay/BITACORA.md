# BITÁCORA · experimento.js (acople red_soberana sobre la red del dron)

Modo: RÁPIDO (config.modo_rapido) · replay: no · generado 2026-12-04T13:30:10.746Z
Generaciones por pasada: 10 · población 16 · escenarios/generación 4 (4 actuales + 0 de replay) · duración 30 s · evaluación cada 2 generaciones.

Línea base sin control (mantener siempre), por batería: original 5.90 · A 3.03 · B 5.53 · C 4.97.

## P0 — evaluación inicial (red original)

**Hipótesis:** Línea base. Con el pool vacío el acople debe dar la red original bit a bit; el control también. Ambas R deben coincidir en P0.

**Qué se hizo:** evaluación de la red original (red.json) en las 4 baterías, en el acople (pool vacío) y en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.81 · A 80.87 · B 100.00 · C 32.43
- Control: original 99.81 · A 80.87 · B 100.00 · C 32.43
- Distancia L2 relativa a red.json: 0 (acoplado y control).
- Choques (60 episodios): acoplado 2 · control 2. Error medio (m): 0.92 / 0.92. Jitter: 0.69 / 0.69.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.15, 0.30, 0.11, 0.22, 0.23.

**Conclusión (automática, descriptiva):** Acoplado y control coinciden en P0: sí. Referencia original: original 99.81 · A 80.87 · B 100.00 · C 32.43.

## P1 — entrenar en A

**Hipótesis:** Con las originales protegidas (fase 0, tasa 0) el original no debería cambiar y el pool debería aprender A. El control, que mueve sus 24 neuronas, debería olvidar el original.

**Qué se hizo:** 10 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 4 de A + 0 de replay (original). Fase de plasticidad del acople: 0. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.81 · A 80.87 · B 100.00 · C 32.43
- Control: original 99.82 · A 87.53 · B 100.00 · C 31.30
- Olvido tras la pasada (pp), acoplado: original 0.00 · A 0.00 · B 0.00 · C 0.00
- Olvido tras la pasada (pp), control: original -0.01 · A -6.67 · B 0.00 · C 1.13
- Crecimiento (acoplado): 0 eventos;  · neuronas originales vivas 24/24, pool vivas 0 (habilitado 0).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 24/88, creados 0.
- Podas de originales: 0/6 (tope 25 % = 6).
- Distancia L2 relativa a red.json: acoplado 0.00 · control 0.01.
- Choques (60 episodios): acoplado 2 · control 4. Error medio (m): 0.92 / 0.91. Jitter: 0.69 / 0.71.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.15, 0.30, 0.11, 0.22, 0.23.
- Tiempo medio por generación: 505.5 ms (acoplado), 362.8 ms (control).

**Conclusión (automática, descriptiva):** Tarea A: acoplado 80.87 % frente a control 87.53 %. Olvido (pp) acoplado / control — original 0.00 / -0.01; A 0.00 / -6.67; B 0.00 / 0.00; C 0.00 / 1.13. Crecimientos en la pasada: 0 (neuronas totales 24/48). Podas de originales: 0/6.

## P2 — entrenar en B

**Hipótesis:** Fase 1 (plasticidad 0,1 en originales) con replay: B debería aprenderse con menos olvido de A y del original en el acople que en el control.

**Qué se hizo:** 10 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 4 de B + 0 de replay (original, A). Fase de plasticidad del acople: 1. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.74 · A 82.23 · B 100.00 · C 29.27
- Control: original 99.82 · A 83.80 · B 100.00 · C 29.93
- Olvido tras la pasada (pp), acoplado: original 0.07 · A -1.37 · B 0.00 · C 3.17
- Olvido tras la pasada (pp), control: original 0.00 · A 3.73 · B 0.00 · C 2.50
- Crecimiento (acoplado): 0 eventos;  · neuronas originales vivas 24/24, pool vivas 0 (habilitado 0).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 24/89, creados 0.
- Podas de originales: 0/6 (tope 25 % = 6).
- Distancia L2 relativa a red.json: acoplado 0.01 · control 0.02.
- Choques (60 episodios): acoplado 3 · control 5. Error medio (m): 0.98 / 1.05. Jitter: 0.68 / 0.69.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.09, 0.33, 0.13, 0.22, 0.23.
- Tiempo medio por generación: 593.4 ms (acoplado), 266.3 ms (control).

**Conclusión (automática, descriptiva):** Tarea B: acoplado 100.00 % frente a control 100.00 %. Olvido (pp) acoplado / control — original 0.07 / 0.00; A -1.37 / 3.73; B 0.00 / 0.00; C 3.17 / 2.50. Crecimientos en la pasada: 0 (neuronas totales 24/48). Podas de originales: 0/6.

## P3 — entrenar en C

**Hipótesis:** Fase 2 (plasticidad 0,25; poda de originales permitida con tope de 6): el acople puede perder en el original pero no más allá del tope. C (sensores) es la tarea más difícil.

**Qué se hizo:** 10 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 4 de C + 0 de replay (original, A, B). Fase de plasticidad del acople: 2. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.77 · A 85.23 · B 100.00 · C 26.13
- Control: original 99.81 · A 86.20 · B 100.00 · C 40.87
- Olvido tras la pasada (pp), acoplado: original 0.04 · A -3.00 · B 0.00 · C 6.30
- Olvido tras la pasada (pp), control: original 0.01 · A 1.33 · B 0.00 · C -8.43
- Crecimiento (acoplado): 0 eventos;  · neuronas originales vivas 24/24, pool vivas 0 (habilitado 0).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 24/167, creados 0.
- Podas de originales: 0/6 (tope 25 % = 6).
- Distancia L2 relativa a red.json: acoplado 0.02 · control 0.02.
- Choques (60 episodios): acoplado 2 · control 2. Error medio (m): 0.98 / 0.79. Jitter: 0.64 / 0.70.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.08, 0.30, 0.10, 0.26, 0.27.
- Tiempo medio por generación: 646.8 ms (acoplado), 325.9 ms (control).

**Conclusión (automática, descriptiva):** Tarea C: acoplado 26.13 % frente a control 40.87 %. Olvido (pp) acoplado / control — original 0.04 / 0.01; A -3.00 / 1.33; B 0.00 / 0.00; C 6.30 / -8.43. Crecimientos en la pasada: 0 (neuronas totales 24/48). Podas de originales: 0/6.

## P4 — entrenar en original

**Hipótesis:** Fase 3 (plasticidad 0,5). Volver a la original: se mide cuánto del original se recupera (BWT de original) y cuánto de A/B/C se conserva.

**Qué se hizo:** 10 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 4 de original + 0 de replay (A, B, C). Fase de plasticidad del acople: 3. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.73 · A 83.83 · B 100.00 · C 19.80
- Control: original 99.81 · A 86.60 · B 100.00 · C 45.03
- Olvido tras la pasada (pp), acoplado: original 0.08 · A 1.40 · B 0.00 · C 12.63
- Olvido tras la pasada (pp), control: original 0.01 · A 0.93 · B 0.00 · C -4.17
- Crecimiento (acoplado): 1 eventos; gen 8 → total 28 · neuronas originales vivas 24/24, pool vivas 4 (habilitado 4).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 24/92, creados 4.
- Podas de originales: 0/6 (tope 25 % = 6).
- Distancia L2 relativa a red.json: acoplado 0.02 · control 0.02.
- Choques (60 episodios): acoplado 6 · control 1. Error medio (m): 0.99 / 0.81. Jitter: 0.61 / 0.72.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.06, 0.29, 0.10, 0.27, 0.28.
- Tiempo medio por generación: 681.9 ms (acoplado), 214.4 ms (control).

**Conclusión (automática, descriptiva):** Tarea original: acoplado 99.73 % frente a control 99.81 %. Olvido (pp) acoplado / control — original 0.08 / 0.01; A 1.40 / 0.93; B 0.00 / 0.00; C 12.63 / -4.17. Crecimientos en la pasada: 1 (neuronas totales 28/48). Podas de originales: 0/6.

## Resumen BWT / FWT

- Acoplado: BWT -1.12 pp · FWT 65.53 pp · recuperación del original -0.08 pp.
- Control: BWT 1.08 pp · FWT 65.76 pp · recuperación del original 0.00 pp.

