# Olvido catastrófico en aterrizaje suave (sin replay): tabla con significancia

Operación experimento interno · experimento interno · semillas 0, 1, 2 (modo rápido, 5 pasadas por red).
Generado por `evolutivo/analisis_olvido_aterrizaje.js` (determinista). Reproducir con `tools/node/node.exe evolutivo/analisis_olvido_aterrizaje.js`.

**Definiciones.** R original = % de escenarios de la batería original (30) que mantienen el punto objetivo. Olvido = R_original(P0) − R_original(P5), en puntos porcentuales (pp). Diferencia = olvido del control − olvido del acoplado (positiva = el acoplado olvida menos). Aterrizaje P5 = % de escenarios de aterrizaje (10) con posado suave.

> **Advertencia de potencia:** con n=3 semillas la potencia estadística es baja. Las pruebas pueden no detectar un efecto real, y una p no significativa no demuestra ausencia de efecto. Los p-valores son orientativos.

## 1. Datos por semilla (P0 y P5)

| Semilla | R orig P0 acoplado | R orig P5 acoplado | Olvido acoplado | R orig P0 control | R orig P5 control | Olvido control | Diferencia (control − acoplado) |
|---|---|---|---|---|---|---|---|
| 0 | 99,81 % | 99,54 % | 0,27 pp | 99,81 % | 74,65 % | 25,17 pp | 24,90 pp |
| 1 | 99,81 % | 99,57 % | 0,24 pp | 99,81 % | 76,44 % | 23,37 pp | 23,12 pp |
| 2 | 99,81 % | 97,93 % | 1,88 pp | 99,81 % | 51,50 % | 48,31 pp | 46,43 pp |

## 2. Aterrizaje en P5 y crecimiento del pool del acoplado

| Semilla | R aterrizaje P5 acoplado | R aterrizaje P5 control | Pool vivas P5 (acoplado) | Pool habilitado | Neuronas totales P5 (acoplado) |
|---|---|---|---|---|---|
| 0 | 8,53 % | 17,83 % | 24 | 24 | 48 |
| 1 | 8,17 % | 15,83 % | 24 | 24 | 48 |
| 2 | 10,80 % | 25,40 % | 24 | 24 | 48 |

## 3. Olvido por pasada (P1..P5), por semilla, pp

| Pasada | s0 acoplado | s0 control | s1 acoplado | s1 control | s2 acoplado | s2 control |
|---|---|---|---|---|---|---|
| P1 | 0,04 | 0,14 | -0,01 | 0,00 | 0,00 | 0,31 |
| P2 | 0,04 | 0,26 | 0,50 | 0,11 | 0,16 | 5,64 |
| P3 | 0,06 | 1,69 | 0,41 | 5,94 | 0,16 | 19,75 |
| P4 | 0,07 | 15,63 | 0,08 | 13,88 | -0,02 | 37,12 |
| P5 | 0,27 | 25,17 | 0,24 | 23,37 | 1,88 | 48,31 |

## 4. Media ± desviación típica (n=3)

| Magnitud | Media ± desv. | Valores s0 / s1 / s2 |
|---|---|---|
| Olvido acoplado (pp) | 0,80 ± 0,94 | 0,27 / 0,24 / 1,88 |
| Olvido control (pp) | 32,28 ± 13,91 | 25,17 / 23,37 / 48,31 |
| Diferencia control − acoplado (pp) | 31,48 ± 12,98 | 24,90 / 23,12 / 46,43 |

La desviación típica es muestral (n−1).

## 5. Pruebas de significancia (dos colas)

**t pareada** sobre las diferencias por semilla (2 g.l.): media 31,48 pp, t = 4,203, p = 0,052, IC95 % t = [-0,75; 63,72] pp.

**Wilcoxon signed-rank exacto** (n=3): W+ = 6, W− = 0, p exacto = 0,250. **Con n=3 el p mínimo de dos colas es 0,25**, así que este test no puede llegar a significancia.

**Bootstrap pareado por escenarios** (batería original, 30 escenarios, 10 000 remuestreos, PRNG de semilla fija). IC95 % del olvido diferencial (control − acoplado):

| Ámbito | Media (pp) | IC95 % bootstrap (pp) | ¿Excluye 0? |
|---|---|---|---|
| Semilla 0 | 24,90 | [14,04; 36,64] | sí |
| Semilla 1 | 23,12 | [12,63; 34,67] | sí |
| Semilla 2 | 46,43 | [33,89; 58,79] | sí |
| Combinado (3 semillas) | 31,48 | [24,80; 38,32] | sí |

El combinado remuestrea los 30 escenarios de cada semilla y promedia las 3 medias. Un IC que excluye 0 solo indica que la diferencia es consistente con los escenarios de esa semilla; no sustituye al análisis con más semillas.

## 6. Conclusión

¿La red acoplada olvida menos que el control? En 3 de 3 semillas el acoplado olvida menos; la diferencia media es 31,48 pp (t pareada p = 0,052). No es significativo al 5 %: con n=3 no se puede afirmar de forma estadísticamente demostrada que el acoplado olvida menos.

## 7. Nota de límite (aprendizaje de aterrizaje)

El acoplado también aprende menos aterrizaje que el control: R aterrizaje P5 = 8,53 / 8,17 / 10,80 % (acoplado) frente a 17,83 / 15,83 / 25,40 % (control). Por tanto, el menor olvido observado **no se puede atribuir solo a las leyes de crecimiento**: una red que aprende menos la tarea nueva también tiene menos que olvidar, y el olvido medido es confundible con la capacidad de aprendizaje.

## 8. Pendiente

La validación con 5 semillas **queda pendiente**. Este resultado usa solo 3 semillas en modo rápido.

## 9. Verificación frente a resumen.json

Discrepancias reales (fuera de cota): 0.
Ninguna. Las cifras (R original P0 y P1..P5, R aterrizaje P5, olvido por pasada y olvido final) coinciden con `resumen.json` de cada semilla dentro de la cota de redondeo.

Comparaciones con desviación no nula dentro de cota de redondeo: 160. Cotas: 0,005 pp para medias y 0,01 pp para olvidos. Causa: `R_porEscenario` guarda cada escenario con 2 decimales, mientras que `resumen.json` usa el valor de batería y 4 decimales.

- Máxima desviación dentro de cota: 0,0023 pp en medias y 0,0011 pp en olvidos.
- Detalle línea a línea: 160 comparaciones; no se listan para no saturar el informe.

La media de las diferencias por escenario coincide con la diferencia de olvidos (comprobado en código).

