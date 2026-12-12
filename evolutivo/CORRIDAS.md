# CORRIDAS Ola 3 - estado al 2026-12-04 16:06

Orden del Operador: detener procesos node de la Ola 3. Al buscar (Get-CimInstance Win32_Process, Name=node.exe) NO habia ningun node.exe vivo: PID detenidos = ninguno (no hubo nada que matar). tasklist tambien sin node.

| dir | pasadas | resumen.json | fin | tiempo total |
|---|---|---|---|---|
| deg0 | 5 (0-4) | completo | 12:47 |  2767.9 s |
| deg1 | 5 (0-4) | completo | 14:02 |  2259.7 s |
| sem1 | 5 (0-4) | completo | 13:25 |  2276.4 s |
| sem2 | 5 (0-4) | completo | 14:36 |  1999.7 s |
| sem3 | 5 (0-4) | completo | 15:09 |  1993.4 s |

Las 5 corridas terminaron por si solas antes de la orden. No se borro ni modifico ningun resultado ni se lanzo nada.

Validacion multi-semilla PENDIENTE: interrumpida por orden del Operador
(nota: los datos de sem1-3 y deg0-1 existen y estan completos, pero no se analizaron ni verificaron por Matematicas; por orden del Operador la validacion con 5 semillas se declara pendiente).
