# BITÁCORA · olvido_aterrizaje.js (aterrizaje suave SIN replay)

Tarea experimento interno · modo RÁPIDO · semilla +1 · pasadas 5 · generaciones 40 · población 16 · lr 0.02 · σ 0.1 · K 4 · duración 30 s · generado 2026-12-04T19:46:13.158Z

Las dos redes parten de modelo/red.json, entrenan SOLO en aterrizaje (sin replay) con la misma ES y las mismas semillas.

## P0 — red original

- R original (% , batería original 30 escenarios): acoplado 99.81 · control 99.81
- R aterrizaje (%): acoplado 0.17 · control 0.17

## L1 — entrenar en aterrizaje

- R original (% , batería original 30 escenarios): acoplado 99.82 · control 99.81 · olvido (pp, P0 − Pk): acoplado -0.01 · control 0.00
- R aterrizaje (%): acoplado 0.17 · control 6.47
- Antes de la pasada: R original acoplado 99.81 / control 99.81; R aterrizaje acoplado 0.17 / control 0.17.
- Crecimiento (acoplado): 3 eventos: gen 8 → total 28, gen 24 → total 32, gen 40 → total 36 · pool vivas 12 · originales vivas 24/24 · fase 0.
- Distancia L2 relativa a red.json: acoplado 0.00 · control 0.02.

## L2 — entrenar en aterrizaje

- R original (% , batería original 30 escenarios): acoplado 99.31 · control 99.70 · olvido (pp, P0 − Pk): acoplado 0.50 · control 0.11
- R aterrizaje (%): acoplado 2.20 · control 8.83
- Antes de la pasada: R original acoplado 99.82 / control 99.81; R aterrizaje acoplado 0.17 / control 6.47.
- Crecimiento (acoplado): 2 eventos: gen 16 → total 40, gen 32 → total 44 · pool vivas 20 · originales vivas 24/24 · fase 1.
- Distancia L2 relativa a red.json: acoplado 0.03 · control 0.04.

## L3 — entrenar en aterrizaje

- R original (% , batería original 30 escenarios): acoplado 99.40 · control 93.87 · olvido (pp, P0 − Pk): acoplado 0.41 · control 5.94
- R aterrizaje (%): acoplado 3.50 · control 11.53
- Antes de la pasada: R original acoplado 99.31 / control 99.70; R aterrizaje acoplado 2.20 / control 8.83.
- Crecimiento (acoplado): 1 eventos: gen 8 → total 48 · pool vivas 24 · originales vivas 24/24 · fase 2.
- Distancia L2 relativa a red.json: acoplado 0.03 · control 0.05.

## L4 — entrenar en aterrizaje

- R original (% , batería original 30 escenarios): acoplado 99.73 · control 85.93 · olvido (pp, P0 − Pk): acoplado 0.08 · control 13.88
- R aterrizaje (%): acoplado 7.17 · control 12.83
- Antes de la pasada: R original acoplado 99.40 / control 93.87; R aterrizaje acoplado 3.50 / control 11.53.
- Crecimiento (acoplado): 0 eventos · pool vivas 24 · originales vivas 24/24 · fase 3.
- Distancia L2 relativa a red.json: acoplado 0.04 · control 0.05.

## L5 — entrenar en aterrizaje

- R original (% , batería original 30 escenarios): acoplado 99.57 · control 76.44 · olvido (pp, P0 − Pk): acoplado 0.24 · control 23.37
- R aterrizaje (%): acoplado 8.17 · control 15.83
- Antes de la pasada: R original acoplado 99.73 / control 85.93; R aterrizaje acoplado 7.17 / control 12.83.
- Crecimiento (acoplado): 0 eventos · pool vivas 24 · originales vivas 24/24 · fase 3.
- Distancia L2 relativa a red.json: acoplado 0.05 · control 0.06.

## Resumen

- Olvido final de la original (P0 − P5): acoplado 0.24 pp · control 23.37 pp.
- Criterio de confirmación del olvido (control, semilla 1): ≥ 10 pp → CUMPLE (valor 23.37 pp).

