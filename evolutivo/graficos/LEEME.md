# evolutivo/graficos/ · gráficos del experimento de acople

Genera los 5 gráficos del experimento a partir de un `resumen.json` y de los `pasada_<k>.json` /
`control_pasada_<k>.json` que están en la misma carpeta que ese resumen.

## Comando de regeneración

Desde la raíz del proyecto (`<PROYECTO>`):

```
py -3.13 evolutivo/graficos/graficos.py
```

Equivale a `--resumen evolutivo/resultados/resumen.json --salida evolutivo/graficos --formato png --dpi 130`.

Parámetros:

| Argumento | Por defecto | Función |
|---|---|---|
| `--resumen RUTA` | `evolutivo/resultados/resumen.json` | `resumen.json` de la corrida. Los `pasada_*.json` se leen de su misma carpeta. |
| `--salida CARPETA` | `evolutivo/graficos` | Carpeta donde se escriben los gráficos (se crea si no existe). |
| `--formato png\|svg` | `png` | Formato de salida. |
| `--dpi N` | `130` | Resolución de los PNG. |

Ejemplos para otras corridas (las carpetas de salida se crean solas):

```
py -3.13 evolutivo/graficos/graficos.py --resumen evolutivo/resultados/rapido/resumen.json --salida evolutivo/graficos/rapido
py -3.13 evolutivo/graficos/graficos.py --resumen evolutivo/resultados/rapido/sin_replay/resumen.json --salida evolutivo/graficos/rapido_sin_replay --formato svg
```

Requisitos: Python 3.13 con `matplotlib` y `numpy`. En esta máquina, `py -3.13` ya los tiene
(matplotlib 3.10.8).

## Gráficos generados

| Archivo | Contenido | Campos del JSON usados |
|---|---|---|
| `1_heatmap_R.png` | Heatmap de la matriz R por pasada y batería, acoplado y control lado a lado. Escala 0–100 %. | `acoplado.R`, `control.R`, `tareas`, `pasadas[].k`, `pasadas[].tarea` |
| `2_olvido_por_pasada_y_tarea.png` | Barras agrupadas del olvido (pp) por pasada y tarea. Paneles acoplado y control. + = pierde, − = gana. | `acoplado.olvido`, `control.olvido`, `tareas`, `pasadas` |
| `3_crecimiento_pool.png` | Neuronas totales (originales + pool) frente a la generación dentro de cada pasada, solo acoplado. Línea discontinua en el límite total. | `pasada_<k>.json`: `neuronas.totalNeuronas`, `neuronas.originalesTotal`, `eventosCrecimiento[].gen`, `eventosCrecimiento[].total`; `config.generaciones`; `verificaciones.limiteTotal.limite` |
| `4_distancia_L2_por_pasada.png` | Distancia L2 relativa a `modelo/red.json` por pasada, acoplado frente a control. | `pasada_<k>.json` y `control_pasada_<k>.json`: `distanciaL2Relativa` |
| `5_histogramas_acciones.png` | Histograma de acciones (mantener, subir, bajar, izquierda, derecha) por pasada, acoplado frente a control. | `pasada_<k>.json` y `control_pasada_<k>.json`: `histogramaAcciones`, `histogramaAccionesNombres` |

## Comportamiento ante datos faltantes

- Si falta un campo necesario, ese gráfico se **omite** y se avisa por stderr y en el resumen final
  (`Gráficos generados: N de 5`). No se rellena ningún valor.
- Si falta un `pasada_<k>.json` o `control_pasada_<k>.json`, se avisa y ese punto aparece como
  «sin dato» (barras) o se omite (curva).
- El código de salida es 0 si se genera al menos un gráfico y 2 si no se genera ninguno.

Verificado: con `control.olvido` eliminado del resumen, el script omite solo el gráfico 2, genera los
otros cuatro y avisa del motivo.

## Notas de lectura

- **El pool persiste entre pasadas.** `pasada_2.json` termina con 28 neuronas y no tiene eventos de
  crecimiento, así que arranca con 28. El gráfico 3 toma como arranque de cada pasada el total final de
  la anterior, no siempre 24 (`neuronas.originalesTotal`). Así se verifica en los datos: los escalones
  de `eventosCrecimiento` coinciden con ese arranque (P3: 28 → 32 en la generación 20).
- `eventosCrecimiento` solo registra los instantes en que crece el pool; el gráfico 3 dibuja los escalones
  a partir de esos eventos. No hay total por generación en el JSON, así que entre eventos la línea es constante.
- **El control no tiene pool**: el gráfico 3 solo muestra el acoplado.
- **P0 es la línea base**: sin entrenamiento, pool vacío. Su distancia L2 y su olvido son 0 por construcción.
- Las etiquetas de pasada salen de `pasadas[].tarea` (`base` cuando es null).
- Los gráficos se generan desde `evolutivo/resultados/resumen.json`. Los de las corridas `rapido/` y
  `rapido/sin_replay/` no se han generado en esta carpeta; el comando anterior los produce cuando se necesiten.

## Archivos de esta carpeta

- `graficos.py`: script (solo lectura de datos; escribe únicamente en la carpeta de salida).
- `LEEME.md`: este documento.
- `1_heatmap_R.png` … `5_histogramas_acciones.png`: salida de la corrida principal.
