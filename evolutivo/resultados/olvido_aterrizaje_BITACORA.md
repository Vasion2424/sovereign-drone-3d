# BITÁCORA · olvido catastrófico con aterrizaje suave (sin replay)

Tarea experimento interno · Operación experimento interno · becario interno
Script: `evolutivo/olvido_aterrizaje.js` · modo rápido · 5 pasadas · ES: población 16, σ 0,1, lr 0,02, K 4.
Ambas redes parten de `modelo/red.json`, entrenan SOLO en aterrizaje (sin replay de la tarea original),
con la misma ES, la misma config y las mismas semillas.

## 1. Confirmación del olvido (semilla 0)

Criterio: el control debe perder ≥ 10 pp de R original (batería original, 30 escenarios) con la semilla 0.

| Intento | Carpeta | Cambio respecto al anterior | R orig P0 (ctrl/acop) | R aterr P0 | Olvido ctrl final | Olvido acop final | Cumple (≥10 pp) |
|---|---|---|---|---|---|---|---|
| 1 | `olvido_aterrizaje_intento1` | Línea base: 10 generaciones, métrica v1 | 99,81 / 99,81 | 0,40 | 0,04 pp | 0,00 pp | NO |
| 2 | `olvido_aterrizaje_intento2` | Ajuste de la métrica de aterrizaje (ver nota) | 99,81 / 99,81 | 0,17 | 0,21 pp | 0,12 pp | NO |
| 3 | `olvido_aterrizaje_intento3` | Más generaciones por pasada: 10 → 40 (lr y resto igual) | 99,81 / 99,81 | 0,17 | **25,17 pp** | 0,27 pp | **SÍ** |

Nota sobre el intento 2: el resumen no registra qué cambió en la métrica. Lo inferí comparando resultados: el
intento 1 coincide número a número con la carpeta `olvido_aterrizaje_intento1_metrica_v1_descartado`
(R aterr P0 = 0,40), y el intento 2 ya usa la métrica revisada de `tarea_aterrizaje.js` (R aterr P0 = 0,17).
El diff exacto no quedó documentado; conviene verificarlo antes de citar el intento 2 como métrica final.

Motivo de cada paso (lo que consta en los resultados):
- Intento 1 → 2: se cambió la métrica de aterrizaje. El motivo no quedó registrado en la bitácora.
- Intento 2 → 3: con 10 generaciones el control apenas se mueve (olvido 0,21 pp en P5). Se subieron las generaciones a 40 y el olvido aparece de forma clara. Hipótesis: la tarea no es lo bastante contradictoria con 10 generaciones; más entrenamiento la hace aparecer.
- Los cambios se aplican igual a ambas redes; no se usó replay en ningún intento.

Conclusión de la confirmación: **el control olvida con la configuración final** (25,17 pp en semilla 0). Hicieron falta
3 intentos.

## 2. Configuración final y corridas s0, s1, s2

Comandos (desde la raíz del proyecto; cada corrida en carpeta nueva):

```
tools/node/node.exe evolutivo/olvido_aterrizaje.js --rapido --pasadas 5 --generaciones 40 --semilla 0 --salida olvido_aterrizaje_s0
tools/node/node.exe evolutivo/olvido_aterrizaje.js --rapido --pasadas 5 --generaciones 40 --semilla 1 --salida olvido_aterrizaje_s1
tools/node/node.exe evolutivo/olvido_aterrizaje.js --rapido --pasadas 5 --generaciones 40 --semilla 2 --salida olvido_aterrizaje_s2
```

Tiempos medidos: s0 249,3 s · s1 250,0 s · s2 247,5 s (cada una en el log `resultados/olvido_aterrizaje_sN.log`).
La corrida s0 reproduce exactamente el intento 3 (mismos valores), lo que confirma que es determinista.

### Olvido de la red original por pasada (pp, P0 − Pk; R original)

Acoplado = pool crecible sobre la red original. Control = 24 pesos originales en fine-tune directo.

| Semilla | Red | P1 | P2 | P3 | P4 | P5 |
|---|---|---|---|---|---|---|
| 0 | Acoplado | 0,04 | 0,04 | 0,06 | 0,07 | 0,27 |
| 0 | Control | 0,14 | 0,26 | 1,69 | 15,63 | **25,17** |
| 1 | Acoplado | −0,01 | 0,50 | 0,41 | 0,08 | 0,24 |
| 1 | Control | 0,00 | 0,11 | 5,94 | 13,88 | **23,37** |
| 2 | Acoplado | 0,00 | 0,16 | 0,16 | −0,02 | 1,88 |
| 2 | Control | 0,31 | 5,64 | 19,76 | 37,12 | **48,31** |

R original en P5: acoplado 99,54 / 99,57 / 97,93 · control 74,64 / 76,44 / 51,50 (s0 / s1 / s2).

### R de aterrizaje en P5 (%)

| Semilla | Acoplado | Control |
|---|---|---|
| 0 | 8,53 | 17,83 |
| 1 | 8,17 | 15,83 |
| 2 | 10,80 | 25,40 |

### Crecimiento del pool del acoplado (las tres semillas)

Límites respetados: pool ≤ 24, total ≤ 48. Crece de 4 en 4 según `consider_growth`.
- Semilla 0: P1 → total 36 (3 eventos, pool 12) · P2 → total 44 (pool 20) · P3 → total 48 (pool 24, tope) · P4–P5 sin crecimiento.
- Semilla 1: P1 → total 36 (pool 12) · P2 → total 44 (pool 20) · P3 → total 48 (pool 24, tope) · P4–P5 sin crecimiento.
- Semilla 2: P1 → total 36 (pool 12) · P2 → total 44 (pool 20) · P3 → total 48 (pool 24, tope) · P4–P5 sin crecimiento.

Fases de plasticidad de las originales: fase 0 en P1, fase 1 en P2, fase 2 en P3, fase 3 en P4–P5 (24/24 originales vivas en todas las corridas).

## 3. Tests (con la configuración final)

- `test_red_soberana.js`: 15 PASS (15/15), exit 0.
- `test_escenarios.js`: 18 OK, exit 0.
- `test_errores_e1_e3.js`: 9 OK (9/9), exit 0.

## 4. Lectura y límites

1. El control olvida de forma clara en las tres semillas (23,4 a 48,3 pp). El acoplado olvida poco (0,2 a 1,9 pp).
2. **Advertencia importante:** el acoplado también aprendió menos la tarea nueva (aterrizaje P5 8–11 % frente a 16–25 % del control).
   El menor olvido puede venir de que aprende y se mueve menos, no solo de las leyes de crecimiento. Con estos datos no se puede separar
   el efecto de la protección (fases de plasticidad de las originales) del efecto de aprender menos.
3. Solo son 3 semillas y modo rápido (5 pasadas). La validación con 5 semillas y el modo completo quedan pendientes.
4. La tabla de significancia no se ha hecho (la hace otro becario).

## 5. Resultados previos

No se modificaron `evolutivo/resultados/rapido/`, `resumen.json` ni `BITACORA.md` de la raíz de `evolutivo/`,
ni las carpetas `sem*`, `deg*`, `verif_*` o `prueba_*`.
