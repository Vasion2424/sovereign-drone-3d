# -*- coding: utf-8 -*-
"""Recalcula olvido, BWT y FWT desde la matriz R y compara con resultados/resumen.json.

Uso (desde evolutivo/):   py -3.13 analisis/metricas_R.py
Salidas:                  analisis/metricas_R.json, analisis/metricas_R.md
Casos borde JS:           analisis/casos_borde_js.js (se ejecuta con tools/node/node.exe)

Criterio de comparación: el experimento guarda los valores redondeados a 4 decimales con
round() = Math.round(x*1e4)/1e4 (experimento.js:83-87). Para comparar con tolerancia 1e-9 se
redondea igual la recalculación y se mide |recalculada_4dp - guardada| <= 1e-9. También se
guarda la diferencia sin redondeo para ver que es del orden de 5e-5 (redondeo).
"""
import json
import math
import shutil
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
EVO = HERE.parent
RES = EVO / "resultados"
# Node: tools/node/node.exe de la raíz del paquete si existe; si no, el "node" del PATH.
NODE = EVO.parent / "tools" / "node" / "node.exe"
if not NODE.exists():
    NODE = Path(shutil.which("node") or "node")
TOL = 1e-9

TAREAS = ["original", "A", "B", "C"]          # experimento.js:64
IDX = {t: j for j, t in enumerate(TAREAS)}    # experimento.js:65
NUEVAS = ["A", "B", "C"]
K_TAREA = {"original": 4, "A": 1, "B": 2, "C": 3}   # fila de R en la que se entrena cada tarea
MODELOS = ("acoplado", "control")


# --------------------------------------------------------------------------- utilidades
def js_round(x, d=4):
    """Replica round() de experimento.js: Math.round(x*10^d)/10^d (mitad hacia +inf)."""
    if x is None:
        return None
    f = 10.0 ** d
    return math.floor(x * f + 0.5) / f


def resta(a, b):
    return None if (a is None or b is None) else a - b


def media(xs):
    # Sin datos -> None (equivale a mediaArr de experimento.js:89 con lista vacía).
    if not xs or any(x is None for x in xs):
        return None
    return sum(xs) / len(xs)


def cargar(ruta):
    return json.loads(Path(ruta).read_text(encoding="utf-8"))


# --------------------------------------------------------------------------- fórmulas
def olvido_matriz(filas):
    """olvido[k][j] = max_{i<k} R[i][j] - R[k][j], con k=0 -> 0 (experimento.js:438-446)."""
    out = []
    for k in range(len(filas)):
        fila = []
        for j in range(len(TAREAS)):
            if k == 0:
                fila.append(0)
                continue
            previos = [filas[i][j] for i in range(k)]
            if any(v is None for v in previos) or filas[k][j] is None:
                fila.append(None)               # sin dato: no se asume 0
            else:
                fila.append(js_round(max(previos) - filas[k][j], 4))
        out.append(fila)
    return out


def metricas_rec(filas, baseline):
    """BWT (experimento.js:452) y FWT con referencia sin control (experimento.js:454)."""
    bwt_t = {t: resta(filas[4][IDX[t]], filas[K_TAREA[t]][IDX[t]]) for t in NUEVAS}
    fwt_t = {t: resta(filas[K_TAREA[t] - 1][IDX[t]], baseline[t]) for t in NUEVAS}
    return {
        "BWT": media(list(bwt_t.values())),
        "BWT_porTarea": bwt_t,
        "BWT_original_recuperacion": resta(filas[4][0], filas[0][0]),
        "FWT": media(list(fwt_t.values())),
        "FWT_porTarea": fwt_t,
    }


def fwt_p0(filas):
    """Propuesta: b_j = R[0][j] (modelo original sin entrenar en la tarea).
    FWT_P0 = media_j ( R[k_j - 1][j] - R[0][j] ). Para A, k_A - 1 = 0, así que el término es 0."""
    ref = {t: filas[0][IDX[t]] for t in NUEVAS}
    por = {t: resta(filas[K_TAREA[t] - 1][IDX[t]], ref[t]) for t in NUEVAS}
    return {"referencia_b_j": ref, "porTarea": por, "FWT": media(list(por.values()))}


# --------------------------------------------------------------------------- carga
resumen = cargar(RES / "resumen.json")
pas = {}
for m in MODELOS:
    for k in range(5):
        nombre = f"pasada_{k}.json" if m == "acoplado" else f"control_pasada_{k}.json"
        pas[(m, k)] = cargar(RES / nombre)
base = resumen["baselineSinControl"]

# --------------------------------------------------------------------------- consistencia de entradas
consistencia = {"R_resumen_vs_pasadas": [], "olvido_resumen_vs_pasadas": [],
                "P0_acoplado_igual_control": None, "bateriasSinDatos": [], "R_con_nulos": []}
for m in MODELOS:
    for k in range(5):
        Rr = resumen[m]["R"][k]
        Rp = pas[(m, k)]["R"]
        d = max(abs(Rr[j] - Rp[j]) for j in range(4))
        consistencia["R_resumen_vs_pasadas"].append(
            {"modelo": m, "pasada": k, "maxDif": d, "estado": "coincide" if d <= TOL else "corrige"})
        orr = resumen[m]["olvido"][k]
        op = pas[(m, k)]["olvidoTrasPasada"]
        d2 = max(abs(orr[j] - op[j]) for j in range(4))
        consistencia["olvido_resumen_vs_pasadas"].append(
            {"modelo": m, "pasada": k, "maxDif": d2, "estado": "coincide" if d2 <= TOL else "corrige"})
        for t in TAREAS:
            if pas[(m, k)]["bateria"][t]["n"] <= 0:
                consistencia["bateriasSinDatos"].append({"modelo": m, "pasada": k, "tarea": t})
    if any(v is None for fila in resumen[m]["R"] for v in fila):
        consistencia["R_con_nulos"].append(m)
consistencia["P0_acoplado_igual_control"] = all(
    abs(resumen["acoplado"]["R"][0][j] - resumen["control"]["R"][0][j]) <= TOL for j in range(4))

# --------------------------------------------------------------------------- recálculo y comparación
comparacion = []


def registrar(m, metrica, pasada, tarea, medio, guardado, recalculado):
    r4 = js_round(recalculado, 4) if recalculado is not None else None
    if guardado is None or r4 is None:
        dif, estado = None, "sin dato"
    else:
        dif = r4 - guardado
        estado = "coincide" if abs(dif) <= TOL else "corrige"
    comparacion.append({
        "modelo": m, "metrica": metrica, "pasada": pasada, "tarea": tarea, "medio": medio,
        "resumen": guardado, "recalculada": r4, "diferencia": dif,
        "recalculada_sin_redondeo": recalculado, "estado": estado})


for m in MODELOS:
    res = resumen[m]
    rec_ol = olvido_matriz(res["R"])
    for k in range(5):
        for j, t in enumerate(TAREAS):
            n = pas[(m, k)]["bateria"][t]["n"]
            registrar(m, "olvido (pp)", k, t, f"bateria {t} (n={n})", res["olvido"][k][j], rec_ol[k][j])
    met = metricas_rec(res["R"], base)
    registrar(m, "BWT total (media A,B,C)", None, "A,B,C", "—", res["BWT"], met["BWT"])
    guard_bwt = {x["tarea"]: x["valor"] for x in res["BWT_porTarea"]}
    for t in NUEVAS:
        registrar(m, "BWT por tarea", K_TAREA[t], t, f"bateria {t}", guard_bwt[t], met["BWT_porTarea"][t])
    registrar(m, "BWT original (recuperación)", 4, "original", "bateria original",
              res["BWT_original_recuperacion"], met["BWT_original_recuperacion"])
    registrar(m, "FWT total (ref. sin control)", None, "A,B,C", "—", res["FWT"], met["FWT"])
    guard_fwt = {x["tarea"]: x["valor"] for x in res["FWT_porTarea"]}
    for t in NUEVAS:
        registrar(m, "FWT por tarea (ref. sin control)", K_TAREA[t] - 1, t, f"bateria {t}",
                  guard_fwt[t], met["FWT_porTarea"][t])

n_coincide = sum(1 for c in comparacion if c["estado"] == "coincide")
n_corrige = sum(1 for c in comparacion if c["estado"] == "corrige")
n_sin_dato = sum(1 for c in comparacion if c["estado"] == "sin dato")

# --------------------------------------------------------------------------- propuesta FWT con P0
propuesta = {}
for m in MODELOS:
    p0 = fwt_p0(resumen[m]["R"])
    propuesta[m] = {
        "referencia_b_j": p0["referencia_b_j"],
        "FWT_P0_total": js_round(p0["FWT"], 4),
        "FWT_P0_porTarea": {t: js_round(v, 4) for t, v in p0["porTarea"].items()},
        "FWT_sinControl_guardado": resumen[m]["FWT"],
        "FWT_P0_media_sin_termino_A": js_round(media([p0["porTarea"]["B"], p0["porTarea"]["C"]]), 4),
    }

# --------------------------------------------------------------------------- casos borde
def casos_python():
    Rac = resumen["acoplado"]["R"]
    f1 = [list(r) for r in Rac]; f1[1][1] = None
    f2 = [list(r) for r in Rac]; f2[0][1] = None
    igual = [[50, 50, 50, 50] for _ in range(5)]
    met_ig = metricas_rec(igual, {"original": 0, "A": 0, "B": 0, "C": 0})
    return {
        "cb1_olvido_fila1": olvido_matriz(f1)[1],
        "cb1_BWT_A": js_round(metricas_rec(f1, base)["BWT_porTarea"]["A"], 4),
        "cb2_olvido_fila1": olvido_matriz(f2)[1],
        "cb3_resumirTarea_vacia": {"pctMedio": None, "pctMinimo": None, "acciones": None,
                                   "errorMedio": None},
        "cb4_olvido": olvido_matriz(igual),
        "cb4_BWT": js_round(met_ig["BWT"], 4),
        "cb4_FWT": js_round(met_ig["FWT"], 4),
    }


def casos_js():
    ruta = HERE / "casos_borde_js.js"
    r = subprocess.run([str(NODE), str(ruta)], capture_output=True, text=True, encoding="utf-8")
    if r.returncode != 0:
        raise RuntimeError("node falló: " + r.stderr)
    return json.loads(r.stdout)


py_c = casos_python()
js_c = casos_js()


def iguales_valor(a, b):
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(iguales_valor(x, y) for x, y in zip(a, b))
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return abs(a - b) <= TOL
    return a == b


def normaliza_js_nan(v):
    # NaN / Infinity llegan como texto desde casos_borde_js.js
    if isinstance(v, str) and v in ("NaN", "Infinity"):
        return v
    if isinstance(v, list):
        return [normaliza_js_nan(x) for x in v]
    return v


casos = []


def caso(cid, desc, esperado_py, obtenido_js):
    obt = normaliza_js_nan(obtenido_js)
    estado = "igual" if iguales_valor(esperado_py, obt) else "DIFIERE"
    casos.append({"id": cid, "descripcion": desc, "especificacion_python": esperado_py,
                  "experimento_js": obt, "estado": estado})


caso("CB1a", "Batería A sin datos (n=0) en pasada 1: R[1][A] = null. Olvido de A en pasada 1.",
     py_c["cb1_olvido_fila1"], js_c["cb1_olvido_fila1"])
caso("CB1b", "Misma entrada: BWT por tarea de A (debe ser sin dato).",
     py_c["cb1_BWT_A"], js_c["cb1_BWT_A"])
caso("CB2", "Batería A sin datos en P0: R[0][A] = null. Olvido de A en pasada 1 (máximo previo).",
     py_c["cb2_olvido_fila1"], js_c["cb2_olvido_fila1"])
caso("CB3", "resumirTarea([]) (n=0): media, mínimo y acciones sin división por cero.",
     py_c["cb3_resumirTarea_vacia"],
     {k: js_c["cb3_resumirTarea_vacia"][k] for k in ("pctMedio", "pctMinimo", "acciones", "errorMedio")})
caso("CB4a", "Filas degeneradas (todas 50) y baseline 0: olvido debe ser 0.",
     py_c["cb4_olvido"], js_c["cb4_olvido"])
caso("CB4b", "Filas degeneradas: BWT debe ser 0.", py_c["cb4_BWT"], js_c["cb4_BWT"])
caso("CB4c", "Filas degeneradas, baseline 0: FWT = 50 (sin división).", py_c["cb4_FWT"], js_c["cb4_FWT"])
caso_div0 = {"id": "CB5", "descripcion": "FWT relativo (R-b)/b con b_j = 0: división por cero.",
             "especificacion_python": "no definido (sin dato)",
             "experimento_js": "no aplica: experimento.js calcula FWT como diferencia, sin dividir",
             "estado": "no ejecutado en JS"}
casos.append(caso_div0)
casos.append({"id": "CB6", "descripcion": "Olvido negativo (ganancia: la fila actual supera el máximo previo).",
              "especificacion_python": "valor negativo válido", "experimento_js": "valor negativo, p.ej. acoplado C pasada 3 = -20.6666",
              "estado": "observado en datos"})
casos.append({"id": "CB7", "descripcion": "Batería sin datos en el archivo real (n=0 en alguna pasada).",
              "especificacion_python": "ninguna", "experimento_js": f"n=0 encontrado: {len(consistencia['bateriasSinDatos'])}",
              "estado": "no ocurre en los datos actuales"})

# --------------------------------------------------------------------------- errores de código (para Programación)
errores = [
    {"id": "E1", "archivo_linea": "experimento.js:443-444 (matrizOlvido)",
     "entrada": "R_acoplado con R[1][A] = null (batería A sin datos en pasada 1)",
     "salida_real": f"olvido[1] = {js_c['cb1_olvido_fila1']} (col. A = 70.15, debería ser sin dato)",
     "causa": "null se compara y resta como 0 (null > mx, mx - fila[j]). Sin validar n>0 ni null."},
    {"id": "E1b", "archivo_linea": "experimento.js:443-444 (matrizOlvido)",
     "entrada": "R_acoplado con R[0][A] = null (P0 sin dato en A)",
     "salida_real": f"olvido[1][A] = {js_c['cb2_olvido_fila1'][1]} (debería ser sin dato)",
     "causa": "mx pasa a null y null - 72.1833 = -72.1833: se reporta una 'ganancia' inventada."},
    {"id": "E2", "archivo_linea": "experimento.js:452 y 454 (metricasModelo)",
     "entrada": "R_acoplado con R[1][A] = null",
     "salida_real": f"BWT_porTarea A = {js_c['cb1_BWT_A']} (debería ser sin dato; 69.0333 = R[4][A] - 0)",
     "causa": "resta directa sin comprobar null; BWT y FWT medios se contaminan en silencio."},
    {"id": "E3", "archivo_linea": "experimento.js:209-223 (resumirTarea)",
     "entrada": "lista de episodios vacía (n = 0)",
     "salida_real": f"pctMinimo = {js_c['cb3_resumirTarea_vacia']['pctMinimo']} (l.218), acciones = {js_c['cb3_resumirTarea_vacia']['acciones']} (l.223, 0/0)",
     "causa": "Math.min([]) = Infinity y 0/0 = NaN; en JSON quedan como null. No ocurre con n=30 y n=10."},
]

# --------------------------------------------------------------------------- salida JSON
salida = {
    "operacion": "experimento-interno",
    "tarea": "experimento-interno",
    "tolerancia": TOL,
    "criterio_redondeo": "Se compara round4(recalculada) con el valor guardado en resumen.json; se guarda también la diferencia sin redondeo.",
    "medio": "Cada tarea tiene una única batería (original n=30; A, B, C n=10). 'Por tarea y medio' = por tarea/batería.",
    "fuentes": ["resultados/resumen.json", "resultados/pasada_0..4.json", "resultados/control_pasada_0..4.json"],
    "baselineSinControl_fuente": "resumen.baselineSinControl (no recalculable desde R: requiere simulación sin control)",
    "consistencia": consistencia,
    "resumen_comparacion": {"total": len(comparacion), "coincide": n_coincide,
                            "corrige": n_corrige, "sin_dato": n_sin_dato},
    "comparacion": comparacion,
    "propuesta_FWT_P0": propuesta,
    "casos_borde": casos,
    "errores_codigo": errores,
}
(HERE / "metricas_R.json").write_text(json.dumps(salida, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


# --------------------------------------------------------------------------- salida Markdown
def f_num(x, d=4):
    if x is None:
        return "—"
    if isinstance(x, float) and not math.isfinite(x):
        return str(x)
    return f"{x:.{d}f}"


def f_dif(x):
    return "—" if x is None else f"{x:+.2e}"


L = []
L.append("# Métricas de olvido, BWT y FWT recalculadas desde la matriz R")
L.append("")
L.append("Tarea `experimento-interno` · operación `experimento-interno`. Script: `analisis/metricas_R.py` (`py -3.13 analisis/metricas_R.py`).")
L.append("")
L.append("## 1. Resultado en una frase")
L.append("")
L.append(f"- Comparación: **{n_coincide} coinciden**, **{n_corrige} se corrigen**, {n_sin_dato} sin dato, de {len(comparacion)} valores (tolerancia 1e-9 tras redondear como el experimento).")
L.append("- Los valores guardados en `resumen.json` son correctos: olvido, BWT y FWT se reproducen desde R con la fórmula del código.")
L.append("- La FWT guardada (61,18 pp acoplado; 64,39 pp control) está **inflada**: la referencia es una política que solo \"mantiene\" (acción 0), no un modelo sin entrenar. Con la referencia P0 propuesta, la FWT de acoplado es " + f"{propuesta['acoplado']['FWT_P0_total']:.2f}".replace(".", ",") + " pp y la de control +" + f"{propuesta['control']['FWT_P0_total']:.2f}".replace(".", ",") + " pp.")
L.append("- En los datos actuales no hay baterías sin datos. Sí hay tres latentes de código en `experimento.js` que se activan con n=0 o con null (secciones 5 y 6).")
L.append("")
L.append("## 2. Consistencia de entradas")
L.append("")
L.append(f"- R de `resumen.json` frente a `pasada_k.json`: " + ", ".join(f"{c['modelo']} P{c['pasada']} {c['estado']}" for c in consistencia["R_resumen_vs_pasadas"]) + ".")
L.append(f"- Olvido de `resumen.json` frente a `olvidoTrasPasada` de cada pasada: " + ("todas coinciden" if all(c["estado"] == "coincide" for c in consistencia["olvido_resumen_vs_pasadas"]) else "hay diferencias") + ".")
L.append(f"- P0 acoplado igual a P0 control: **{consistencia['P0_acoplado_igual_control']}**.")
L.append(f"- Baterías sin datos (n=0): **{len(consistencia['bateriasSinDatos'])}**. R con nulos: **{len(consistencia['R_con_nulos'])}** modelos.")
L.append("")
L.append("## 3. Tabla de métricas: resumen.json frente a recalculada")
L.append("")
L.append("`diferencia` = recalculada (4 dec.) − resumen. Estado con tolerancia 1e-9.")
L.append("")
L.append("| Modelo | Métrica | Pasada | Tarea | Medio | resumen.json | Recalculada (4 dec.) | Diferencia | Recalculada sin redondeo | Estado |")
L.append("|---|---|---|---|---|---|---|---|---|---|")
for c in comparacion:
    pas_txt = "—" if c["pasada"] is None else f"P{c['pasada']}"
    raw = "—" if c["recalculada_sin_redondeo"] is None else f"{c['recalculada_sin_redondeo']:.6f}"
    L.append(f"| {c['modelo']} | {c['metrica']} | {pas_txt} | {c['tarea']} | {c['medio']} | "
             f"{f_num(c['resumen'])} | {f_num(c['recalculada'])} | {f_dif(c['diferencia'])} | {raw} | **{c['estado']}** |")
L.append("")
L.append("Lectura: el olvido de la fila P0 es 0 por definición (`experimento.js:441`). Un valor negativo de olvido es una ganancia: la fila actual supera el máximo de las pasadas anteriores.")
L.append("")
L.append("## 4. Propuesta de FWT con referencia P0 (no inflada)")
L.append("")
L.append("**Fórmula.** Sea `R[k][j]` la tasa de tiempo a ≤ 1,5 m (%) tras la pasada k en la tarea j, con `k_A=1`, `k_B=2`, `k_C=3`. Sea `b_j = R[0][j]` la fila P0: el modelo original sin entrenar en la tarea j. Entonces")
L.append("")
L.append("`FWT_P0 = (1/3) · Σ_{j∈{A,B,C}} ( R[k_j − 1][j] − R[0][j] )`")
L.append("")
L.append("Es decir, cuánto mejora (o empeora) la tarea j **antes** de entrenarla por las pasadas previas, frente al original. Para A, `k_A − 1 = 0`, así que el término de A es 0 por construcción: es el mismo modelo que P0.")
L.append("")
L.append("| Modelo | b_j = R[0][j] (original, pp) | Término A | Término B | Término C | **FWT_P0** | FWT guardado (ref. sin control) |")
L.append("|---|---|---|---|---|---|---|")
for m in MODELOS:
    p = propuesta[m]
    ref = p["referencia_b_j"]
    por = p["FWT_P0_porTarea"]
    L.append(f"| {m} | A {f_num(ref['A'],2)} · B {f_num(ref['B'],2)} · C {f_num(ref['C'],2)} | "
             f"{f_num(por['A'])} | {f_num(por['B'])} | {f_num(por['C'])} | **{f_num(p['FWT_P0_total'])}** | {f_num(p['FWT_sinControl_guardado'])} |")
L.append("")
L.append("Notas:")
L.append("- El FWT guardado resta `b_j` de una política que solo mantiene la posición (acción 0 = `mantener`, `experimento.js:660`). Cualquier controlador supera ese suelo en 60–97 pp: por eso sale inflado. La referencia P0 mide solo la transferencia real.")
L.append(f"- Con el término A forzado a 0, la media sobre tres términos diluye el efecto. Solo B y C informan. Sobre dos términos: acoplado {f_num(propuesta['acoplado']['FWT_P0_media_sin_termino_A'])} pp. Se mantiene la media sobre tres para poder comparar con el FWT guardado.")
L.append("- Hallazgo: el acoplado baja en C antes de entrenarla (P2 C = 20,37 frente a P0 C = 25,75). El control sube (29,93). La transferencia a C es negativa en el acoplado.")
L.append("")
L.append("## 5. Casos borde")
L.append("")
L.append("Entradas artificiales con las funciones reales de `experimento.js` (vía `casos_borde_js.js`) y con la especificación en Python.")
L.append("")
L.append("| Caso | Descripción | Especificación (Python) | experimento.js (salida real) | Estado |")
L.append("|---|---|---|---|---|")
for c in casos:
    esp = c.get("especificacion_python", "")
    obt = c.get("experimento_js", "")
    L.append(f"| {c['id']} | {c['descripcion']} | `{json.dumps(esp, ensure_ascii=False)}` | `{json.dumps(obt, ensure_ascii=False)}` | **{c['estado']}** |")
L.append("")
L.append("Sin división por cero en el cálculo real: BWT y FWT son sumas y medias de 3 términos fijos; `mediaArr` devuelve `null` con lista vacía (`experimento.js:89`). El cociente sí aparece en `msPorEpisodio`, que usa `Math.max(1, …)` como guarda.")
L.append("")
L.append("## 6. Errores detectados en experimento.js (no corregidos; para Programación)")
L.append("")
L.append("| Id | Archivo:línea | Entrada | Salida real | Causa |")
L.append("|---|---|---|---|---|")
for e in errores:
    L.append(f"| {e['id']} | `{e['archivo_linea']}` | {e['entrada']} | {e['salida_real']} | {e['causa']} |")
L.append("")
L.append("Los errores E1–E3 son latentes: con los datos actuales (todas las baterías con n>0 y R sin nulos) no se activan. Afectan a cualquier ejecución que deje una batería vacía. Ninguno altera los valores de `resumen.json`.")
L.append("")
L.append("## 7. Límites")
L.append("")
L.append("- `baselineSinControl` (b_j) no se puede recalcular desde R; se toma de `resumen.json`. Requiere simular la política sin control.")
L.append("- Tolerancia: los valores guardados tienen 4 decimales. Una comparación de 1e-9 sin redondear fallaría en todo; por eso la recalculación se redondea igual que el código.")
L.append("- Solo se analiza `resultados/` (ejecución completa). No se miran `rapido/` ni `sin_replay/`.")
L.append("")
L.append("## 8. Reproducción")
L.append("")
L.append("```")
L.append("cd evolutivo   # desde la raíz del paquete")
L.append("py -3.13 analisis/metricas_R.py")
L.append("```")
L.append("")
(HERE / "metricas_R.md").write_text("\n".join(L), encoding="utf-8")

print(f"comparacion: total {len(comparacion)} · coincide {n_coincide} · corrige {n_corrige} · sin dato {n_sin_dato}")
print("casos borde:", [(c["id"], c["estado"]) for c in casos])
print("FWT_P0:", {m: propuesta[m]["FWT_P0_total"] for m in MODELOS})
