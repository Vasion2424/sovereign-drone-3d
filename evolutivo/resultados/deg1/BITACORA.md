# BITÁCORA · experimento.js (acople red_soberana sobre la red del dron)

Modo: COMPLETO · replay: sí (50 %) · generado 2026-12-04T17:02:54.060Z
Generaciones por pasada: 50 · población 64 · escenarios/generación 10 (5 actuales + 5 de replay) · duración 60 s · evaluación cada 5 generaciones.
Desplazamiento de semillas: +1 (red 43, ES 8).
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
- Tiempo medio por generación: 7172.8 ms (acoplado), 2871.7 ms (control).

**Conclusión (automática, descriptiva):** Tarea A: acoplado 69.05 % frente a control 71.45 %. Olvido (pp) acoplado / control — original -0.03 / -0.02; A 1.10 / -1.30; B -0.25 / -0.12; C 1.02 / -9.57. Crecimientos en la pasada: 1 (neuronas totales 28/48). Podas de originales: 0/6.

## P2 — entrenar en B

**Hipótesis:** Fase 1 (plasticidad 0,1 en originales) con replay: B debería aprenderse con menos olvido de A y del original en el acople que en el control.

**Qué se hizo:** 50 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 5 de B + 5 de replay (original, A). Fase de plasticidad del acople: 1. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.89 · A 68.17 · B 99.53 · C 19.13
- Control: original 99.92 · A 75.58 · B 99.85 · C 37.98
- Olvido tras la pasada (pp), acoplado: original -0.02 · A 1.98 · B 0.47 · C 6.62
- Olvido tras la pasada (pp), control: original -0.07 · A -4.13 · B 0.02 · C -2.67
- Crecimiento (acoplado): 0 eventos;  · neuronas originales vivas 22/24, pool vivas 4 (habilitado 4).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 2, podas rutas 0, conservados 136/506, creados 0.
- Podas de originales: 2/6 (tope 25 % = 6).
- FWT_vsP0 (tarea B, R antes de entrenarla = fila P1): acoplado 100.00 % frente a R0 99.75 % → 0.25 pp · control 99.87 % frente a R0 99.75 % → 0.12 pp.
- Degradación (acoplado): 10 atenuaciones; originales tocadas [7, 0]; podadas en esta pasada 2; podas acumuladas 2/6.
  - gen 5: original 7 (utilidad 0.630256), norma relativa 1.015435 → 0.507717; R original 99.84 % → 99.88 %.
  - gen 10: original 7 (utilidad 0.365686), norma relativa 0.51464 → 0.25732; R original 99.83 % → 99.82 %.
  - gen 15: original 7 (utilidad 0.185308), norma relativa 0.247439 → 0.12372; R original 99.77 % → 99.91 %.
  - gen 20: original 7 (utilidad 0.100752), norma relativa 0.124361 → 0.06218; R original 99.77 % → 99.83 %.
  - gen 25: original 7 (utilidad 0.057801), norma relativa 0.070931 → 0.035465; R original 99.83 % → 99.78 %; PODADA, R original tras poda 99.83 %.
  - gen 30: original 0 (utilidad 1.216053), norma relativa 0.996102 → 0.498051; R original 99.72 % → 99.73 %.
  - gen 35: original 0 (utilidad 0.628592), norma relativa 0.494922 → 0.247461; R original 99.72 % → 99.80 %.
  - gen 40: original 0 (utilidad 0.310426), norma relativa 0.245331 → 0.122666; R original 99.75 % → 99.77 %.
  - gen 45: original 0 (utilidad 0.151835), norma relativa 0.119839 → 0.05992; R original 99.82 % → 99.78 %.
  - gen 50: original 0 (utilidad 0.069819), norma relativa 0.05624 → 0.02812; R original 99.81 % → 99.83 %; PODADA, R original tras poda 99.89 %.
- R original al final de la pasada (acoplado): 99.89 % (antes de la pasada: 99.87 %).
- Distancia L2 relativa a red.json: acoplado 0.08 · control 0.04.
- Choques (60 episodios): acoplado 10 · control 6. Error medio (m): 1.21 / 1.31. Jitter: 0.58 / 0.67.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.09, 0.41, 0.18, 0.16, 0.17.
- Tiempo medio por generación: 7796.7 ms (acoplado), 3039.3 ms (control).

**Conclusión (automática, descriptiva):** Tarea B: acoplado 99.53 % frente a control 99.85 %. Olvido (pp) acoplado / control — original -0.02 / -0.07; A 1.98 / -4.13; B 0.47 / 0.02; C 6.62 / -2.67. Crecimientos en la pasada: 0 (neuronas totales 28/48). Podas de originales: 2/6.

## P3 — entrenar en C

**Hipótesis:** Fase 2 (plasticidad 0,25; poda de originales permitida con tope de 6): el acople puede perder en el original pero no más allá del tope. C (sensores) es la tarea más difícil.

**Qué se hizo:** 50 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 5 de C + 5 de replay (original, A, B). Fase de plasticidad del acople: 2. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.77 · A 68.75 · B 99.67 · C 39.62
- Control: original 99.78 · A 69.63 · B 99.65 · C 75.83
- Olvido tras la pasada (pp), acoplado: original 0.12 · A 1.40 · B 0.33 · C -13.87
- Olvido tras la pasada (pp), control: original 0.14 · A 5.95 · B 0.22 · C -37.85
- Crecimiento (acoplado): 1 eventos; gen 25 → total 32 · neuronas originales vivas 20/24, pool vivas 8 (habilitado 8).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 2, podas rutas 0, conservados 129/676, creados 4.
- Podas de originales: 4/6 (tope 25 % = 6).
- FWT_vsP0 (tarea C, R antes de entrenarla = fila P2): acoplado 19.13 % frente a R0 25.75 % → -6.62 pp · control 37.98 % frente a R0 25.75 % → 12.23 pp.
- Degradación (acoplado): 10 atenuaciones; originales tocadas [6, 2]; podadas en esta pasada 2; podas acumuladas 4/6.
  - gen 5: original 6 (utilidad 1.320187), norma relativa 0.97738 → 0.48869; R original 99.82 % → 99.79 %.
  - gen 10: original 6 (utilidad 0.79387), norma relativa 0.49855 → 0.249275; R original 99.80 % → 99.63 %.
  - gen 15: original 6 (utilidad 0.403986), norma relativa 0.257068 → 0.128534; R original 99.74 % → 99.71 %.
  - gen 20: original 6 (utilidad 0.202126), norma relativa 0.130433 → 0.065216; R original 99.78 % → 99.66 %.
  - gen 25: original 6 (utilidad 0.101281), norma relativa 0.06699 → 0.033495; R original 99.76 % → 99.76 %; PODADA, R original tras poda 99.72 %.
  - gen 30: original 2 (utilidad 1.087665), norma relativa 1.004292 → 0.502146; R original 99.79 % → 99.79 %.
  - gen 35: original 2 (utilidad 0.572558), norma relativa 0.502336 → 0.251168; R original 99.68 % → 99.86 %.
  - gen 40: original 2 (utilidad 0.293423), norma relativa 0.248001 → 0.124; R original 99.87 % → 99.72 %.
  - gen 45: original 2 (utilidad 0.141764), norma relativa 0.123288 → 0.061644; R original 99.91 % → 99.83 %.
  - gen 50: original 2 (utilidad 0.072891), norma relativa 0.061487 → 0.030744; R original 99.88 % → 99.78 %; PODADA, R original tras poda 99.77 %.
- R original al final de la pasada (acoplado): 99.77 % (antes de la pasada: 99.89 %).
- Distancia L2 relativa a red.json: acoplado 0.10 · control 0.05.
- Choques (60 episodios): acoplado 6 · control 5. Error medio (m): 0.97 / 0.91. Jitter: 0.71 / 0.77.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.00, 0.37, 0.14, 0.24, 0.25.
- Tiempo medio por generación: 8325.4 ms (acoplado), 3069.2 ms (control).

**Conclusión (automática, descriptiva):** Tarea C: acoplado 39.62 % frente a control 75.83 %. Olvido (pp) acoplado / control — original 0.12 / 0.14; A 1.40 / 5.95; B 0.33 / 0.22; C -13.87 / -37.85. Crecimientos en la pasada: 1 (neuronas totales 32/48). Podas de originales: 4/6.

## P4 — entrenar en original

**Hipótesis:** Fase 3 (plasticidad 0,5). Volver a la original: se mide cuánto del original se recupera (BWT de original) y cuánto de A/B/C se conserva.

**Qué se hizo:** 50 generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. Lote: 5 de original + 5 de replay (A, B, C). Fase de plasticidad del acople: 3. Mismas semillas de lote y ruido en el control.

**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**
- Acoplado: original 99.89 · A 67.88 · B 100.00 · C 48.15
- Control: original 99.76 · A 68.70 · B 99.70 · C 74.97
- Olvido tras la pasada (pp), acoplado: original -0.01 · A 2.27 · B 0.00 · C -8.53
- Olvido tras la pasada (pp), control: original 0.17 · A 6.88 · B 0.17 · C 0.87
- Crecimiento (acoplado): 0 eventos;  · neuronas originales vivas 18/24, pool vivas 8 (habilitado 8).
- Poda/conservación/creación (acoplado, esta pasada): podas nodos 2, podas rutas 0, conservados 128/457, creados 0.
- Podas de originales: 6/6 (tope 25 % = 6).
- Degradación (acoplado): 10 atenuaciones; originales tocadas [22, 8]; podadas en esta pasada 2; podas acumuladas 6/6.
  - gen 5: original 22 (utilidad 2.233397), norma relativa 1.0896 → 0.5448; R original 99.71 % → 99.72 %.
  - gen 10: original 22 (utilidad 1.122028), norma relativa 0.54611 → 0.273055; R original 99.81 % → 99.91 %.
  - gen 15: original 22 (utilidad 0.534046), norma relativa 0.259327 → 0.129664; R original 99.91 % → 99.95 %.
  - gen 20: original 22 (utilidad 0.260647), norma relativa 0.12593 → 0.062965; R original 99.81 % → 99.84 %.
  - gen 25: original 22 (utilidad 0.127376), norma relativa 0.061645 → 0.030822; R original 99.87 % → 99.84 %; PODADA, R original tras poda 99.82 %.
  - gen 30: original 8 (utilidad 2.343719), norma relativa 1.040155 → 0.520077; R original 99.87 % → 99.83 %.
  - gen 35: original 8 (utilidad 1.171344), norma relativa 0.525424 → 0.262712; R original 99.72 % → 99.87 %.
  - gen 40: original 8 (utilidad 0.593248), norma relativa 0.27143 → 0.135715; R original 100.00 % → 99.87 %.
  - gen 45: original 8 (utilidad 0.311), norma relativa 0.143942 → 0.071971; R original 99.84 % → 99.81 %.
  - gen 50: original 8 (utilidad 0.15091), norma relativa 0.069637 → 0.034819; R original 99.84 % → 99.89 %; PODADA, R original tras poda 99.89 %.
- R original al final de la pasada (acoplado): 99.89 % (antes de la pasada: 99.77 %).
- Distancia L2 relativa a red.json: acoplado 0.12 · control 0.05.
- Choques (60 episodios): acoplado 5 · control 5. Error medio (m): 1.01 / 0.86. Jitter: 0.75 / 0.75.
- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: 0.01, 0.35, 0.12, 0.25, 0.27.
- Tiempo medio por generación: 8047.1 ms (acoplado), 2927.8 ms (control).

**Conclusión (automática, descriptiva):** Tarea original: acoplado 99.89 % frente a control 99.76 %. Olvido (pp) acoplado / control — original -0.01 / 0.17; A 2.27 / 6.88; B 0.00 / 0.17; C -8.53 / 0.87. Crecimientos en la pasada: 0 (neuronas totales 32/48). Podas de originales: 6/6.

## Resumen BWT / FWT

- Acoplado: BWT 2.61 pp · FWT 60.84 pp · recuperación del original 0.06 pp.
- Control: BWT -1.26 pp · FWT 67.08 pp · recuperación del original -0.08 pp.
- FWT_vsP0 (R antes de entrenar frente a R0 de la original): acoplado -2.12 pp · control 4.12 pp.

