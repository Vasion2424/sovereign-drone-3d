# BITÁCORA · experimento.js (acople red_soberana sobre la red del dron)

Modo: RÁPIDO (config.modo_rapido) · replay: sí (50 %) · generado 2026-12-04T13:28:35.085Z
Generaciones por pasada: 10 · población 16 · escenarios/generación 4 (2 actuales + 2 de replay) · duración 30 s · evaluación cada 2 generaciones.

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

**Qué se hizo:** 10 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 2 de A + 2 de replay (original). Fase de plasticidad del acople: 0. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.81 · A 80.87 · B 100.00 · C 32.43
- Control: original 99.81 · A 87.43 · B 100.00 · C 26.17
- Olvido tras la pasada (pp), acoplado: original 0.00 · A 0.00 · B 0.00 · C 0.00
- Olvido tras la pasada (pp), control: original 0.00 · A -6.57 · B 0.00 · C 6.27
- Crecimiento (acoplado): 0 eventos;  · neuronas originales vivas 24/24, pool vivas 0 (habilitado 0).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 24/84, creados 0.
- Podas de originales: 0/6 (tope 25 % = 6).
- Distancia L2 relativa a red.json: acoplado 0.00 · control 0.01.
- Choques (60 episodios): acoplado 2 · control 5. Error medio (m): 0.92 / 1.02. Jitter: 0.69 / 0.69.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.15, 0.30, 0.11, 0.22, 0.23.
- Tiempo medio por generación: 435.6 ms (acoplado), 252.7 ms (control).

**Conclusión (automática, descriptiva):** Tarea A: acoplado 80.87 % frente a control 87.43 %. Olvido (pp) acoplado / control — original 0.00 / 0.00; A 0.00 / -6.57; B 0.00 / 0.00; C 0.00 / 6.27. Crecimientos en la pasada: 0 (neuronas totales 24/48). Podas de originales: 0/6.

## P2 — entrenar en B

**Hipótesis:** Fase 1 (plasticidad 0,1 en originales) con replay: B debería aprenderse con menos olvido de A y del original en el acople que en el control.

**Qué se hizo:** 10 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 2 de B + 2 de replay (original, A). Fase de plasticidad del acople: 1. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.81 · A 88.67 · B 100.00 · C 28.07
- Control: original 99.81 · A 88.43 · B 100.00 · C 26.47
- Olvido tras la pasada (pp), acoplado: original 0.00 · A -7.80 · B 0.00 · C 4.37
- Olvido tras la pasada (pp), control: original 0.00 · A -1.00 · B 0.00 · C 5.97
- Crecimiento (acoplado): 0 eventos;  · neuronas originales vivas 24/24, pool vivas 0 (habilitado 0).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 24/90, creados 0.
- Podas de originales: 0/6 (tope 25 % = 6).
- Distancia L2 relativa a red.json: acoplado 0.01 · control 0.02.
- Choques (60 episodios): acoplado 2 · control 2. Error medio (m): 0.92 / 1.06. Jitter: 0.69 / 0.69.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.16, 0.31, 0.12, 0.20, 0.21.
- Tiempo medio por generación: 534.3 ms (acoplado), 227.7 ms (control).

**Conclusión (automática, descriptiva):** Tarea B: acoplado 100.00 % frente a control 100.00 %. Olvido (pp) acoplado / control — original 0.00 / 0.00; A -7.80 / -1.00; B 0.00 / 0.00; C 4.37 / 5.97. Crecimientos en la pasada: 0 (neuronas totales 24/48). Podas de originales: 0/6.

## P3 — entrenar en C

**Hipótesis:** Fase 2 (plasticidad 0,25; poda de originales permitida con tope de 6): el acople puede perder en el original pero no más allá del tope. C (sensores) es la tarea más difícil.

**Qué se hizo:** 10 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 2 de C + 2 de replay (original, A, B). Fase de plasticidad del acople: 2. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.80 · A 83.60 · B 100.00 · C 30.27
- Control: original 99.79 · A 88.37 · B 100.00 · C 31.10
- Olvido tras la pasada (pp), acoplado: original 0.01 · A 5.07 · B 0.00 · C 2.17
- Olvido tras la pasada (pp), control: original 0.02 · A 0.07 · B 0.00 · C 1.33
- Crecimiento (acoplado): 1 eventos; gen 8 → total 28 · neuronas originales vivas 24/24, pool vivas 4 (habilitado 4).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 24/147, creados 4.
- Podas de originales: 0/6 (tope 25 % = 6).
- Distancia L2 relativa a red.json: acoplado 0.02 · control 0.02.
- Choques (60 episodios): acoplado 4 · control 2. Error medio (m): 0.96 / 1.04. Jitter: 0.68 / 0.70.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.21, 0.30, 0.11, 0.19, 0.19.
- Tiempo medio por generación: 611.7 ms (acoplado), 277.2 ms (control).

**Conclusión (automática, descriptiva):** Tarea C: acoplado 30.27 % frente a control 31.10 %. Olvido (pp) acoplado / control — original 0.01 / 0.02; A 5.07 / 0.07; B 0.00 / 0.00; C 2.17 / 1.33. Crecimientos en la pasada: 1 (neuronas totales 28/48). Podas de originales: 0/6.

## P4 — entrenar en original

**Hipótesis:** Fase 3 (plasticidad 0,5). Volver a la original: se mide cuánto del original se recupera (BWT de original) y cuánto de A/B/C se conserva.

**Qué se hizo:** 10 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 2 de original + 2 de replay (A, B, C). Fase de plasticidad del acople: 3. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.80 · A 83.23 · B 100.00 · C 34.67
- Control: original 99.81 · A 85.73 · B 100.00 · C 32.27
- Olvido tras la pasada (pp), acoplado: original 0.01 · A 5.43 · B 0.00 · C -2.23
- Olvido tras la pasada (pp), control: original 0.00 · A 2.70 · B 0.00 · C 0.17
- Crecimiento (acoplado): 0 eventos;  · neuronas originales vivas 24/24, pool vivas 4 (habilitado 4).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 0, podas rutas 0, conservados 24/106, creados 0.
- Podas de originales: 0/6 (tope 25 % = 6).
- Distancia L2 relativa a red.json: acoplado 0.02 · control 0.02.
- Choques (60 episodios): acoplado 1 · control 4. Error medio (m): 0.85 / 1.00. Jitter: 0.69 / 0.70.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.17, 0.32, 0.12, 0.19, 0.20.
- Tiempo medio por generación: 495.9 ms (acoplado), 336.3 ms (control).

**Conclusión (automática, descriptiva):** Tarea original: acoplado 99.80 % frente a control 99.81 %. Olvido (pp) acoplado / control — original 0.01 / 0.00; A 5.43 / 2.70; B 0.00 / 0.00; C -2.23 / 0.17. Crecimientos en la pasada: 0 (neuronas totales 28/48). Podas de originales: 0/6.

## Resumen BWT / FWT

- Acoplado: BWT 2.26 pp · FWT 65.13 pp · recuperación del original -0.01 pp.
- Control: BWT -0.18 pp · FWT 64.60 pp · recuperación del original 0.00 pp.

