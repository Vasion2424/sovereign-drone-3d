"""Comprueba contra los JSON las cifras citadas en ANALISIS_RED.md (experimento-interno).

Uso (desde evolutivo/analisis/):  python -I comprobar_ANALISIS_RED.py
Solo usa la biblioteca estándar. Sale con código 1 si alguna cifra no coincide.
"""
import json
import os
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))


def cargar(nombre):
    with open(os.path.join(AQUI, nombre), encoding="utf-8") as f:
        return json.load(f)


mR = cargar("metricas_R.json")
cam = cargar("cambios_internos.json")
abl = cargar("ablacion.json")
sig = cargar("significancia.json")
z3 = cargar("preservacion_z3.json")

checks = []  # (descripcion, valor_obtenido, valor_esperado_en_doc, tolerancia)


def comp(desc, obtenido, esperado, tol):
    checks.append((desc, obtenido, esperado, tol))


# 1. Métricas R
comp("comparacion coincide (de 58)", mR["resumen_comparacion"]["coincide"], 58, 0)
comp("comparacion total", mR["resumen_comparacion"]["total"], 58, 0)
comp("FWT_P0 acoplado total (pp)", mR["propuesta_FWT_P0"]["acoplado"]["FWT_P0_total"], -1.78, 0.005)
comp("FWT_P0 control total (pp)", mR["propuesta_FWT_P0"]["control"]["FWT_P0_total"], 1.43, 0.005)
comp("FWT guardado acoplado (pp)", mR["propuesta_FWT_P0"]["acoplado"]["FWT_sinControl_guardado"], 61.18, 0.005)
comp("FWT guardado control (pp)", mR["propuesta_FWT_P0"]["control"]["FWT_sinControl_guardado"], 64.39, 0.005)

# 2. Cambios internos
m = cam["modelos"]
comp("norma pool P1", m["acoplado_P1"]["poolNormaEfectiva"], 0.68, 0.005)
comp("norma pool P2", m["acoplado_P2"]["poolNormaEfectiva"], 1.32, 0.005)
comp("norma pool P3", m["acoplado_P3"]["poolNormaEfectiva"], 2.27, 0.005)
comp("norma pool P4", m["acoplado_P4"]["poolNormaEfectiva"], 2.91, 0.005)
comp("deltaW total acoplado P1 (L2)", m["acoplado_P1"]["cambioPorCapa"]["total"]["deltaL2"], 0.0, 1e-12)
comp("L2 relativa acoplado P4", m["acoplado_P4"]["cambioPorCapa"]["total"]["deltaL2Relativa"], 0.0498, 0.00005)
comp("L2 relativa control P4", m["control_P4"]["cambioPorCapa"]["total"]["deltaL2Relativa"], 0.0602, 0.00005)
comp("deltaL2 total acoplado P4", m["acoplado_P4"]["cambioPorCapa"]["total"]["deltaL2"], 5.2061, 0.00005)
comp("deltaL2 total control P4", m["control_P4"]["cambioPorCapa"]["total"]["deltaL2"], 6.2895, 0.00005)
comp("saturacion originales red (estados fijos)",
     m["red"]["activacion"]["estadosFijos"]["originales"]["saturacion"], 0.2329, 0.00005)
comp("saturacion pool acoplado P4 (on-policy)",
     m["acoplado_P4"]["activacion"]["onPolicy"]["pool"]["saturacion"], 0.0, 1e-12)
comp("accion bajar, red, estados fijos",
     m["red"]["histogramaAcciones"]["estadosFijosArgmax"][2], 0.1032, 0.00005)
comp("accion bajar, acoplado P4, estados fijos",
     m["acoplado_P4"]["histogramaAcciones"]["estadosFijosArgmax"][2], 0.1549, 0.00005)
comp("neurona original mas cambiada, acoplado P4 (indice)",
     m["acoplado_P4"]["neuronasConMasCambio"][0]["neurona"], 0, 0)

# 3. Ablación batería C, P4
c4 = abl["pasadas"]["P4"]["celdas"]["completo"]["C"]["pctMedio"]
comp("ablacion C P4 completo", c4, 56.03, 0.005)
comp("ablacion C P4 pool anulado",
     abl["pasadas"]["P4"]["celdas"]["pool_anulado"]["C"]["pctMedio"], 61.40, 0.005)
comp("ablacion C P4 solo pool",
     abl["pasadas"]["P4"]["celdas"]["solo_pool"]["C"]["pctMedio"], 26.62, 0.005)
comp("ablacion C P4 red (referencia)",
     abl["pasadas"]["P4"]["celdas"]["referencia"]["C"]["pctMedio"], 25.75, 0.005)
comp("ablacion C P4 interaccion (pp)",
     abl["pasadas"]["P4"]["efectos"]["C"]["interaccion"], -6.23, 0.005)
comp("ablacion C P4 aporte pool dado originales cambiadas (pp)",
     abl["pasadas"]["P4"]["efectos"]["C"]["aporte_pool_dado_originales_cambiadas"], -5.37, 0.005)
comp("ablacion C P4 aporte originales dado pool (pp)",
     abl["pasadas"]["P4"]["efectos"]["C"]["aporte_originales_dado_pool"], 29.42, 0.005)
comp("ablacion paridad: discrepancias totales",
     sum(v["discrepancias"] for v in abl["verificacion"]["paridadAcciones"].values()), 0, 0)

# 4. Significancia (A y C)
sa = sig["acoplado_vs_control"]
comp("sig C P3 diferencia (pp)", sa["bateria_C_P3"]["diferencia_media_pp"], -27.80, 0.005)
comp("sig C P4 diferencia (pp)", sa["bateria_C_P4"]["diferencia_media_pp"], -14.95, 0.005)
comp("sig C P2 diferencia (pp)", sa["bateria_C_P2"]["diferencia_media_pp"], -9.57, 0.005)
comp("sig C P2 p permutacion sin corregir", sa["bateria_C_P2"]["p_permutacion_signo_exacta"], 0.029, 0.0005)
comp("sig C P2 p Holm", sa["bateria_C_P2"]["p_permutacion_holm_8_pruebas"], 0.176, 0.0005)
comp("sig C P3 p Holm", sa["bateria_C_P3"]["p_permutacion_holm_8_pruebas"], 0.016, 0.0005)
comp("sig C P4 p Holm", sa["bateria_C_P4"]["p_permutacion_holm_8_pruebas"], 0.016, 0.0005)
comp("sig A P1 p Holm", sa["bateria_A_P1"]["p_permutacion_holm_8_pruebas"], 1.0, 0.0005)
comp("sig A P4 p Holm", sa["bateria_A_P4"]["p_permutacion_holm_8_pruebas"], 1.0, 0.0005)
comp("sig C P4 significativa tras Holm (1=si)",
     int(sa["bateria_C_P4"]["significativa_holm_005"]), 1, 0)
comp("sig C P2 significativa tras Holm (0=no)",
     int(sa["bateria_C_P2"]["significativa_holm_005"]), 0, 0)
comp("sig A (count significativas tras Holm)",
     sum(int(sa[k]["significativa_holm_005"]) for k in sa if k.startswith("bateria_A")), 0, 0)

# 5. Preservación Z3
comp("Z3 todo correcto (1=si)", int(z3["todoCorrecto"]), 1, 0)
comp("Z3 comprobaciones no informativas", sum(1 for c in z3["comprobaciones"] if not c["informativo"]), 7, 0)
comp("Z3 no informativas con resultado esperado",
     sum(1 for c in z3["comprobaciones"] if not c["informativo"] and c["resultado"] == c["esperado"]), 7, 0)

fallos = 0
print(f"{'OK ' if True else ''}Cifras comprobadas: {len(checks)}")
for desc, obt, esp, tol in checks:
    if isinstance(esp, str):
        ok = obt == esp
    else:
        ok = abs(float(obt) - float(esp)) <= tol
    if not ok:
        fallos += 1
    print(f"{'OK  ' if ok else 'FALLO'} {desc}: obtenido={obt} esperado={esp} tol={tol}")

print(f"Resultado: {len(checks) - fallos}/{len(checks)} coinciden")
sys.exit(1 if fallos else 0)
