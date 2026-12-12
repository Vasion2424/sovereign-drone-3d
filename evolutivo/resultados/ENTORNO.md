# Entorno de ejecución verificado

Tarea: experimento interno · Operación experimento interno · Becario `becario interno`
Fecha de verificación: 2026-12-04
Raíz del proyecto: `<PROYECTO>`

## Equipo

| Dato | Valor |
|---|---|
| Sistema | Windows 10 Pro 10.0.19045 |
| Núcleos físicos | 2 |
| Procesadores lógicos | 2 |
| RAM total (TotalVisibleMemorySize) | 6 928 236 KB ≈ 6,61 GB |
| RAM libre (FreePhysicalMemory) | 2 087 076 KB ≈ 1,99 GB |

Comandos usados: `wmic cpu get NumberOfCores,NumberOfLogicalProcessors` y `wmic OS get TotalVisibleMemorySize,FreePhysicalMemory`.

## Node.js

- Binario: `tools/node/node.exe`
- Versión: `v22.23.5` (comando: `./tools/node/node.exe --version`)

## Python

- Comando que funciona y está verificado por ejecución real:

```
py -3.13 -c "import numpy, matplotlib; print(numpy.__version__, matplotlib.__version__)"
```

- Salida: `2.5.2 3.10.8` (código de salida 0)
- Intérprete: `<PYTHON313>\python.exe` (marcado con `*` por `py -0p`)

Intérpretes registrados en el launcher (`py -0p`): solo 3.13.

## Tabla de intentos

| # | Comando | Resultado |
|---|---|---|
| 1 | `wmic cpu get NumberOfCores,NumberOfLogicalProcessors` | OK: 2 núcleos, 2 lógicos |
| 2 | `wmic OS get TotalVisibleMemorySize,FreePhysicalMemory` | OK: total 6 928 236 KB, libre 2 087 076 KB |
| 3 | `./tools/node/node.exe --version` | OK: `v22.23.5` |
| 4 | `py -3.13 -c "import numpy, matplotlib; ..."` | OK: `2.5.2 3.10.8` (exit 0). No hizo falta fallback. |
| 5 | `py -3 -c "import numpy, matplotlib; ..."` | OK: `2.5.2 3.10.8` (exit 0) — mismo intérprete 3.13 |
| 6 | `py -0p` | Solo aparece Python 3.13 instalado |

## Instalaciones

Ninguna. No se ejecutó `pip install`, porque numpy y matplotlib ya estaban presentes.

## Notas

- La RAM libre (~2 GB de 6,6 GB) es baja para simulaciones grandes; conviene tenerlo en cuenta al lanzar pasadas en paralelo.
- Solo 2 núcleos lógicos: las ejecuciones en paralelo tendrán poca ganancia.
- No se modificó nada dentro de `sim/`, `modelo/`, `web/`, `resultados/` ni ningún `.js` de la raíz. Solo se creó este archivo en `evolutivo/resultados/`; no se borró nada.
