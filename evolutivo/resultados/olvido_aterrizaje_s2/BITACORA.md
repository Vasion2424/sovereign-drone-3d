# BITÁCORA · olvido_aterrizaje.js (aterrizaje suave SIN replay)

Tarea experimento interno · modo RÁPIDO · semilla +2 · pasadas 5 · generaciones 40 · población 16 · lr 0.02 · σ 0.1 · K 4 · duración 30 s · generado 2026-12-04T19:46:11.598Z

Las dos redes parten de modelo/red.json, entrenan SOLO en aterrizaje (sin replay) con la misma ES y las mismas semillas.

## P0 — red original

- R original (% , batería original 30 escenarios): acoplado 99.81 · control 99.81
- R aterrizaje (%): acoplado 0.17 · control 0.17

## L1 — entrenar en aterrizaje

- R original (% , batería original 30 escenarios): acoplado 99.81 · control 99.50 · olvido (pp, P0 − Pk): acoplado 0.00 · control 0.31
- R aterrizaje (%): acoplado 0.17 · control 7.10
- Antes de la pasada: R original acoplado 99.81 / control 99.81; R aterrizaje acoplado 0.17 / control 0.17.
- Crecimiento (acoplado): 3 eventos: gen 8 → total 28, gen 24 → total 32, gen 40 → total 36 · pool vivas 12 · originales vivas 24/24 · fase 0.
- Distancia L2 relativa a red.json: acoplado 0.00 · control 0.02.

## L2 — entrenar en aterrizaje

- R original (% , batería original 30 escenarios): acoplado 99.66 · control 94.17 · olvido (pp, P0 − Pk): acoplado 0.16 · control 5.64
- R aterrizaje (%): acoplado 5.80 · control 11.30
- Antes de la pasada: R original acoplado 99.81 / control 99.50; R aterrizaje acoplado 0.17 / control 7.10.
- Crecimiento (acoplado): 2 eventos: gen 16 → total 40, gen 38 → total 44 · pool vivas 20 · originales vivas 24/24 · fase 1.
- Distancia L2 relativa a red.json: acoplado 0.03 · control 0.04.

## L3 — entrenar en aterrizaje

- R original (% , batería original 30 escenarios): acoplado 99.66 · control 80.06 · olvido (pp, P0 − Pk): acoplado 0.16 · control 19.76
- R aterrizaje (%): acoplado 7.50 · control 15.27
- Antes de la pasada: R original acoplado 99.66 / control 94.17; R aterrizaje acoplado 5.80 / control 11.30.
- Crecimiento (acoplado): 1 eventos: gen 16 → total 48 · pool vivas 24 · originales vivas 24/24 · fase 2.
- Distancia L2 relativa a red.json: acoplado 0.04 · control 0.05.

## L4 — entrenar en aterrizaje

- R original (% , batería original 30 escenarios): acoplado 99.83 · control 62.69 · olvido (pp, P0 − Pk): acoplado -0.02 · control 37.12
- R aterrizaje (%): acoplado 8.93 · control 19.47
- Antes de la pasada: R original acoplado 99.66 / control 80.06; R aterrizaje acoplado 7.50 / control 15.27.
- Crecimiento (acoplado): 0 eventos · pool vivas 24 · originales vivas 24/24 · fase 3.
- Distancia L2 relativa a red.json: acoplado 0.04 · control 0.06.

## L5 — entrenar en aterrizaje

- R original (% , batería original 30 escenarios): acoplado 97.93 · control 51.50 · olvido (pp, P0 − Pk): acoplado 1.88 · control 48.31
- R aterrizaje (%): acoplado 10.80 · control 25.40
- Antes de la pasada: R original acoplado 99.83 / control 62.69; R aterrizaje acoplado 8.93 / control 19.47.
- Crecimiento (acoplado): 0 eventos · pool vivas 24 · originales vivas 24/24 · fase 3.
- Distancia L2 relativa a red.json: acoplado 0.05 · control 0.06.

## Resumen

- Olvido final de la original (P0 − P5): acoplado 1.88 pp · control 48.31 pp.
- Criterio de confirmación del olvido (control, semilla 2): ≥ 10 pp → CUMPLE (valor 48.31 pp).

