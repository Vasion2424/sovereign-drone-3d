# BITÁCORA · olvido_aterrizaje.js (aterrizaje suave SIN replay)

Tarea experimento interno · modo RÁPIDO · semilla +0 · pasadas 5 · generaciones 40 · población 16 · lr 0.02 · σ 0.1 · K 4 · duración 30 s · generado 2026-12-04T19:46:12.728Z

Las dos redes parten de modelo/red.json, entrenan SOLO en aterrizaje (sin replay) con la misma ES y las mismas semillas.

## P0 — red original

- R original (% , batería original 30 escenarios): acoplado 99.81 · control 99.81
- R aterrizaje (%): acoplado 0.17 · control 0.17

## L1 — entrenar en aterrizaje

- R original (% , batería original 30 escenarios): acoplado 99.77 · control 99.67 · olvido (pp, P0 − Pk): acoplado 0.04 · control 0.14
- R aterrizaje (%): acoplado 0.17 · control 5.57
- Antes de la pasada: R original acoplado 99.81 / control 99.81; R aterrizaje acoplado 0.17 / control 0.17.
- Crecimiento (acoplado): 3 eventos: gen 8 → total 28, gen 24 → total 32, gen 40 → total 36 · pool vivas 12 · originales vivas 24/24 · fase 0.
- Distancia L2 relativa a red.json: acoplado 0.00 · control 0.02.

## L2 — entrenar en aterrizaje

- R original (% , batería original 30 escenarios): acoplado 99.77 · control 99.56 · olvido (pp, P0 − Pk): acoplado 0.04 · control 0.26
- R aterrizaje (%): acoplado 5.13 · control 8.43
- Antes de la pasada: R original acoplado 99.77 / control 99.67; R aterrizaje acoplado 0.17 / control 5.57.
- Crecimiento (acoplado): 2 eventos: gen 16 → total 40, gen 38 → total 44 · pool vivas 20 · originales vivas 24/24 · fase 1.
- Distancia L2 relativa a red.json: acoplado 0.03 · control 0.03.

## L3 — entrenar en aterrizaje

- R original (% , batería original 30 escenarios): acoplado 99.76 · control 98.12 · olvido (pp, P0 − Pk): acoplado 0.06 · control 1.69
- R aterrizaje (%): acoplado 6.00 · control 10.90
- Antes de la pasada: R original acoplado 99.77 / control 99.56; R aterrizaje acoplado 5.13 / control 8.43.
- Crecimiento (acoplado): 1 eventos: gen 18 → total 48 · pool vivas 24 · originales vivas 24/24 · fase 2.
- Distancia L2 relativa a red.json: acoplado 0.04 · control 0.04.

## L4 — entrenar en aterrizaje

- R original (% , batería original 30 escenarios): acoplado 99.74 · control 84.18 · olvido (pp, P0 − Pk): acoplado 0.07 · control 15.63
- R aterrizaje (%): acoplado 7.23 · control 14.63
- Antes de la pasada: R original acoplado 99.76 / control 98.12; R aterrizaje acoplado 6.00 / control 10.90.
- Crecimiento (acoplado): 0 eventos · pool vivas 24 · originales vivas 24/24 · fase 3.
- Distancia L2 relativa a red.json: acoplado 0.04 · control 0.05.

## L5 — entrenar en aterrizaje

- R original (% , batería original 30 escenarios): acoplado 99.54 · control 74.64 · olvido (pp, P0 − Pk): acoplado 0.27 · control 25.17
- R aterrizaje (%): acoplado 8.53 · control 17.83
- Antes de la pasada: R original acoplado 99.74 / control 84.18; R aterrizaje acoplado 7.23 / control 14.63.
- Crecimiento (acoplado): 0 eventos · pool vivas 24 · originales vivas 24/24 · fase 3.
- Distancia L2 relativa a red.json: acoplado 0.05 · control 0.06.

## Resumen

- Olvido final de la original (P0 − P5): acoplado 0.27 pp · control 25.17 pp.
- Criterio de confirmación del olvido (control, semilla 0): ≥ 10 pp → CUMPLE (valor 25.17 pp).

