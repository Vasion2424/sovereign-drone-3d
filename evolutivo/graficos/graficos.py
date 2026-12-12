#!/usr/bin/env python3
"""Genera los 5 gráficos del experimento de acople evolutivo (evolutivo/).

Uso (desde la raíz del proyecto):
  py -3.13 evolutivo/graficos/graficos.py
  py -3.13 evolutivo/graficos/graficos.py --resumen evolutivo/resultados/resumen.json --salida evolutivo/graficos
  py -3.13 evolutivo/graficos/graficos.py --resumen evolutivo/resultados/rapido/resumen.json --salida evolutivo/graficos/rapido --formato svg

El script lee el resumen indicado y, en la MISMA carpeta, los archivos pasada_<k>.json (acoplado)
y control_pasada_<k>.json (control) para las pasadas listadas en resumen["pasadas"].

Si falta un campo necesario para un gráfico, ese gráfico se omite y se avisa por stderr y al final.
No se inventan datos.
"""
import argparse
import json
import os
import sys

import matplotlib

matplotlib.use("Agg")  # sin ventana: solo fichero
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402

AQUI = os.path.dirname(os.path.abspath(__file__))
RUTA_RESUMEN_DEFECTO = os.path.join(AQUI, "..", "resultados", "resumen.json")

# Paleta Okabe-Ito (apta para daltonismo, buen contraste sobre fondo blanco).
COLOR_ACOPLADO = "#0072B2"   # azul
COLOR_CONTROL = "#D55E00"    # bermellón
PALETA_TAREAS = ["#0072B2", "#E69F00", "#009E73", "#CC79A7", "#56B4E9", "#F0E442"]

AVISOS = []


def aviso(msg):
    AVISOS.append(msg)
    print("AVISO: " + msg, file=sys.stderr)


def obtener(d, *ruta):
    """Devuelve d[ruta...] o None si alguna clave/índice no existe. Nunca inventa valores."""
    cur = d
    for k in ruta:
        if isinstance(cur, dict) and k in cur:
            cur = cur[k]
        elif isinstance(cur, list) and isinstance(k, int) and 0 <= k < len(cur):
            cur = cur[k]
        else:
            return None
    return cur


def cargar_json(ruta):
    if not os.path.isfile(ruta):
        return None
    with open(ruta, encoding="utf-8") as f:
        return json.load(f)


def etiqueta_pasada(k, tarea):
    if tarea is None:
        return "P%s · base" % k
    return "P%s · %s" % (k, tarea)


def guardar(fig, carpeta, nombre, formato, dpi):
    os.makedirs(carpeta, exist_ok=True)
    ruta = os.path.join(carpeta, "%s.%s" % (nombre, formato))
    fig.savefig(ruta, dpi=dpi, bbox_inches="tight", facecolor="white")
    plt.close(fig)
    print("  generado: " + ruta)
    return ruta


# ---------------------------------------------------------------- 1) heatmap R
def grafico_heatmap_r(resumen, pasadas, tareas, carpeta, formato, dpi):
    ac = obtener(resumen, "acoplado", "R")
    ct = obtener(resumen, "control", "R")
    if ac is None or ct is None or tareas is None:
        aviso("1_heatmap_R omitido: faltan acoplado.R, control.R o tareas en el resumen.")
        return None
    filas = [p["k"] for p in pasadas]
    etiquetas_y = [etiqueta_pasada(p["k"], p.get("tarea")) for p in pasadas]
    m_ac = np.array(ac, dtype=float)
    m_ct = np.array(ct, dtype=float)
    if m_ac.shape != (len(filas), len(tareas)) or m_ct.shape != m_ac.shape:
        aviso("1_heatmap_R omitido: forma de R distinta de (pasadas x tareas).")
        return None

    fig, ejes = plt.subplots(1, 2, figsize=(12.5, 5.6), sharey=True)
    im = None
    for ax, m, titulo in zip(ejes, [m_ac, m_ct], ["Acoplado (pool crecible)", "Control (fine-tune directo)"]):
        im = ax.imshow(m, cmap="viridis", vmin=0, vmax=100, aspect="auto")
        ax.set_title(titulo, fontsize=12, fontweight="bold")
        ax.set_xticks(range(len(tareas)))
        ax.set_xticklabels(tareas)
        ax.set_yticks(range(len(filas)))
        ax.set_yticklabels(etiquetas_y)
        ax.set_xlabel("Batería de evaluación")
        for i in range(m.shape[0]):
            for j in range(m.shape[1]):
                color = "white" if m[i, j] < 50 else "black"
                ax.text(j, i, "%.1f" % m[i, j], ha="center", va="center", color=color, fontsize=10)
    ejes[0].set_ylabel("Pasada")
    barra = fig.colorbar(im, ax=ejes, shrink=0.9)
    barra.set_label("R: % del tiempo a ≤ 1,5 m del objetivo")
    fig.suptitle("Matriz R por pasada y batería (acoplado frente a control)", fontsize=14, fontweight="bold")
    return guardar(fig, carpeta, "1_heatmap_R", formato, dpi)


# ---------------------------------------------------------- 2) olvido por pasada y tarea
def grafico_olvido(resumen, pasadas, tareas, carpeta, formato, dpi):
    ac = obtener(resumen, "acoplado", "olvido")
    ct = obtener(resumen, "control", "olvido")
    if ac is None or ct is None or tareas is None:
        aviso("2_olvido omitido: faltan acoplado.olvido, control.olvido o tareas en el resumen.")
        return None
    m_ac = np.array(ac, dtype=float)
    m_ct = np.array(ct, dtype=float)
    n_p, n_t = len(pasadas), len(tareas)
    if m_ac.shape != (n_p, n_t) or m_ct.shape != m_ac.shape:
        aviso("2_olvido omitido: forma de olvido distinta de (pasadas x tareas).")
        return None

    fig, ejes = plt.subplots(1, 2, figsize=(13, 5.6), sharey=True)
    ancho = 0.8 / n_t
    x = np.arange(n_p)
    for ax, m, titulo in zip(ejes, [m_ac, m_ct], ["Acoplado", "Control"]):
        for j, tarea in enumerate(tareas):
            desp = (j - (n_t - 1) / 2) * ancho
            barras = ax.bar(x + desp, m[:, j], ancho, label="Tarea " + tarea,
                            color=PALETA_TAREAS[j % len(PALETA_TAREAS)], edgecolor="black", linewidth=0.5)
            for b, v in zip(barras, m[:, j]):
                ax.annotate("%.1f" % v, (b.get_x() + b.get_width() / 2, v),
                            xytext=(0, 3 if v >= 0 else -10), textcoords="offset points",
                            ha="center", fontsize=8)
        ax.axhline(0, color="black", linewidth=1)
        ax.set_title(titulo, fontsize=12, fontweight="bold")
        ax.set_xticks(x)
        ax.set_xticklabels([etiqueta_pasada(p["k"], p.get("tarea")) for p in pasadas], rotation=15, ha="right")
        ax.set_xlabel("Pasada")
        ax.grid(axis="y", alpha=0.3)
    ejes[0].set_ylabel("Olvido (pp de R; + = pierde, − = gana)")
    ejes[1].legend(loc="best", title="Batería")
    fig.suptitle("Olvido por pasada y tarea (variación de R respecto a la pasada anterior)",
                 fontsize=14, fontweight="bold")
    fig.tight_layout()
    return guardar(fig, carpeta, "2_olvido_por_pasada_y_tarea", formato, dpi)


# ------------------------------------------------------ 3) crecimiento del pool (acoplado)
def grafico_crecimiento_pool(resumen, pasadas, datos_pasada, carpeta, formato, dpi):
    generaciones = obtener(resumen, "config", "generaciones")
    tope = obtener(resumen, "verificaciones", "limiteTotal", "limite")
    series = []
    # El pool persiste entre pasadas: cada pasada arranca con el total final de la anterior
    # (comprobado: pasada_2 no tiene eventos y termina en 28 neuronas). Por eso el arranque
    # no es siempre originalesTotal; se toma de la pasada previa en el orden de resumen["pasadas"].
    total_previo = None
    for p in pasadas:
        k = p["k"]
        d = datos_pasada.get(k)
        if d is None:
            aviso("3_crecimiento_pool: falta pasada_%s.json, se omite esa pasada." % k)
            total_previo = None
            continue
        eventos = d.get("eventosCrecimiento")
        total_fin = obtener(d, "neuronas", "totalNeuronas")
        base = total_previo if total_previo is not None else obtener(d, "neuronas", "originalesTotal")
        if base is None or eventos is None:
            aviso("3_crecimiento_pool: pasada_%s.json sin arranque (neuronas) o eventosCrecimiento." % k)
            total_previo = total_fin
            continue
        gens, totales = [0], [base]
        for ev in sorted(eventos, key=lambda e: e.get("gen", 0)):
            gens.append(ev["gen"])
            totales.append(ev["total"])
        fin = generaciones if generaciones is not None else (gens[-1] if gens else 0)
        if fin > gens[-1]:
            gens.append(fin)
            totales.append(totales[-1])
        if total_fin is not None and totales[-1] != total_fin:
            aviso("3_crecimiento_pool: pasada_%s.json, último total %s distinto de totalNeuronas %s."
                  % (k, totales[-1], total_fin))
        series.append((k, p.get("tarea"), gens, totales))
        total_previo = total_fin

    if not series:
        aviso("3_crecimiento_pool omitido: no hay datos de pool en ninguna pasada.")
        return None
    if generaciones is None:
        aviso("3_crecimiento_pool: falta config.generaciones; el eje se ajusta a los eventos.")

    fig, ax = plt.subplots(figsize=(10, 5.8))
    estilos = ["-", "--", ":", "-.", (0, (5, 2, 1, 2))]
    for idx, (k, tarea, gens, totales) in enumerate(series):
        # Estilos distintos: las pasadas sin crecimiento coinciden en 24 y sin ellos se taparían.
        ax.step(gens, totales, where="post", linewidth=2.4, linestyle=estilos[idx % len(estilos)],
                marker="o", markersize=5, color=PALETA_TAREAS[idx % len(PALETA_TAREAS)],
                label=etiqueta_pasada(k, tarea))
    if tope is not None:
        ax.axhline(tope, color="gray", linestyle="--", linewidth=1.5, label="Límite total (%s)" % tope)
    ax.set_xlabel("Generación (dentro de la pasada)")
    ax.set_ylabel("Neuronas totales (originales + pool)")
    ax.set_title("Crecimiento del pool frente a las generaciones (acoplado)", fontsize=13, fontweight="bold")
    ax.grid(alpha=0.3)
    ax.legend(loc="best")
    ax.set_ylim(bottom=0)
    fig.text(0.01, -0.02,
             "Escalón = evento de crecimiento (eventosCrecimiento). Control no tiene pool: no se dibuja.",
             fontsize=8, color="dimgray")
    return guardar(fig, carpeta, "3_crecimiento_pool", formato, dpi)


# --------------------------------------------------------------- 4) distancia L2
def grafico_distancia_l2(pasadas, datos_pasada, datos_control, carpeta, formato, dpi):
    etiquetas, v_ac, v_ct = [], [], []
    for p in pasadas:
        k = p["k"]
        etiquetas.append(etiqueta_pasada(k, p.get("tarea")))
        va = obtener(datos_pasada.get(k) or {}, "distanciaL2Relativa")
        vc = obtener(datos_control.get(k) or {}, "distanciaL2Relativa")
        if va is None:
            aviso("4_distancia_L2: falta distanciaL2Relativa en pasada_%s.json." % k)
        if vc is None:
            aviso("4_distancia_L2: falta distanciaL2Relativa en control_pasada_%s.json." % k)
        v_ac.append(va)
        v_ct.append(vc)
    if all(v is None for v in v_ac) and all(v is None for v in v_ct):
        aviso("4_distancia_L2 omitido: ningún dato de distanciaL2Relativa.")
        return None

    x = np.arange(len(etiquetas))
    ancho = 0.38
    fig, ax = plt.subplots(figsize=(10.5, 5.6))
    for desp, vals, color, nombre in [(-ancho / 2, v_ac, COLOR_ACOPLADO, "Acoplado"),
                                      (ancho / 2, v_ct, COLOR_CONTROL, "Control")]:
        ys = [v if v is not None else 0.0 for v in vals]
        barras = ax.bar(x + desp, ys, ancho, color=color, edgecolor="black", linewidth=0.5, label=nombre)
        for b, v in zip(barras, vals):
            if v is None:
                ax.annotate("sin dato", (b.get_x() + b.get_width() / 2, 0), xytext=(0, 4),
                            textcoords="offset points", ha="center", fontsize=8, color="dimgray")
            else:
                ax.annotate("%.4f" % v, (b.get_x() + b.get_width() / 2, v), xytext=(0, 4),
                            textcoords="offset points", ha="center", fontsize=8)
    ax.set_xticks(x)
    ax.set_xticklabels(etiquetas, rotation=15, ha="right")
    ax.set_xlabel("Pasada")
    ax.set_ylabel("Distancia L2 relativa a modelo/red.json (0 = sin cambio)")
    ax.set_title("Distancia de la red a la original por pasada", fontsize=13, fontweight="bold")
    ax.grid(axis="y", alpha=0.3)
    ax.legend(loc="upper left")
    return guardar(fig, carpeta, "4_distancia_L2_por_pasada", formato, dpi)


# ------------------------------------------------------------- 5) histogramas acciones
def grafico_histogramas(pasadas, datos_pasada, datos_control, carpeta, formato, dpi):
    n = len(pasadas)
    cols = 3
    filas = int(np.ceil(n / cols))
    fig, ejes = plt.subplots(filas, cols, figsize=(14, 4.4 * filas), squeeze=False)
    dibujados = 0
    nombres_ref = None
    for idx, p in enumerate(pasadas):
        ax = ejes[idx // cols][idx % cols]
        k = p["k"]
        ha = obtener(datos_pasada.get(k) or {}, "histogramaAcciones")
        hc = obtener(datos_control.get(k) or {}, "histogramaAcciones")
        nombres = obtener(datos_pasada.get(k) or {}, "histogramaAccionesNombres")
        if (ha is None and hc is None) or nombres is None:
            aviso("5_histogramas: pasada %s sin histogramaAcciones o nombres; panel vacío." % k)
            ax.set_visible(True)
            ax.text(0.5, 0.5, "sin datos", ha="center", va="center", transform=ax.transAxes)
            ax.set_axis_off()
            ax.set_title(etiqueta_pasada(k, p.get("tarea")))
            continue
        nombres_ref = nombres
        x = np.arange(len(nombres))
        ancho = 0.38
        for desp, vals, color, nom in [(-ancho / 2, ha, COLOR_ACOPLADO, "Acoplado"),
                                       (ancho / 2, hc, COLOR_CONTROL, "Control")]:
            if vals is None:
                aviso("5_histogramas: falta histogramaAcciones de %s en pasada %s." % (nom.lower(), k))
                continue
            ax.bar(x + desp, vals, ancho, color=color, edgecolor="black", linewidth=0.5, label=nom)
        ax.set_xticks(x)
        ax.set_xticklabels(nombres, rotation=20, ha="right")
        ax.set_ylim(0, 1)
        ax.set_ylabel("Fracción de decisiones")
        ax.set_title(etiqueta_pasada(k, p.get("tarea")), fontweight="bold")
        ax.grid(axis="y", alpha=0.3)
        dibujados += 1
    for idx in range(n, filas * cols):
        ejes[idx // cols][idx % cols].set_visible(False)
    if dibujados == 0:
        plt.close(fig)
        aviso("5_histogramas omitido: ninguna pasada con histogramas.")
        return None
    handles, labels = ejes[0][0].get_legend_handles_labels()
    if handles:
        fig.legend(handles, labels, loc="upper right", title="Modelo")
    fig.suptitle("Histogramas de acciones por pasada (acoplado frente a control)",
                 fontsize=14, fontweight="bold")
    fig.tight_layout(rect=[0, 0, 1, 0.97])
    return guardar(fig, carpeta, "5_histogramas_acciones", formato, dpi)


def main():
    for flujo in (sys.stdout, sys.stderr):
        if hasattr(flujo, "reconfigure"):
            flujo.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Gráficos del experimento evolutivo.")
    parser.add_argument("--resumen", default=RUTA_RESUMEN_DEFECTO,
                        help="ruta a resumen.json (por defecto evolutivo/resultados/resumen.json)")
    parser.add_argument("--salida", default=AQUI,
                        help="carpeta de salida de los gráficos (por defecto evolutivo/graficos)")
    parser.add_argument("--formato", choices=["png", "svg"], default="png", help="png (defecto) o svg")
    parser.add_argument("--dpi", type=int, default=130, help="resolución para PNG (defecto 130)")
    args = parser.parse_args()

    resumen_path = os.path.abspath(args.resumen)
    resumen = cargar_json(resumen_path)
    if resumen is None:
        print("ERROR: no existe el resumen: " + resumen_path, file=sys.stderr)
        return 1
    carpeta_datos = os.path.dirname(resumen_path)
    carpeta_salida = os.path.abspath(args.salida)

    pasadas = resumen.get("pasadas")
    if not pasadas:
        print("ERROR: el resumen no tiene la lista 'pasadas'.", file=sys.stderr)
        return 1
    tareas = resumen.get("tareas")

    datos_pasada, datos_control = {}, {}
    for p in pasadas:
        k = p["k"]
        datos_pasada[k] = cargar_json(os.path.join(carpeta_datos, "pasada_%s.json" % k))
        datos_control[k] = cargar_json(os.path.join(carpeta_datos, "control_pasada_%s.json" % k))
        if datos_pasada[k] is None:
            aviso("falta pasada_%s.json junto al resumen." % k)
        if datos_control[k] is None:
            aviso("falta control_pasada_%s.json junto al resumen." % k)

    print("Resumen: " + resumen_path)
    print("Salida:  " + carpeta_salida)
    generados = []
    for fn in [
        lambda: grafico_heatmap_r(resumen, pasadas, tareas, carpeta_salida, args.formato, args.dpi),
        lambda: grafico_olvido(resumen, pasadas, tareas, carpeta_salida, args.formato, args.dpi),
        lambda: grafico_crecimiento_pool(resumen, pasadas, datos_pasada, carpeta_salida, args.formato, args.dpi),
        lambda: grafico_distancia_l2(pasadas, datos_pasada, datos_control, carpeta_salida, args.formato, args.dpi),
        lambda: grafico_histogramas(pasadas, datos_pasada, datos_control, carpeta_salida, args.formato, args.dpi),
    ]:
        r = fn()
        if r:
            generados.append(r)

    print("Gráficos generados: %d de 5" % len(generados))
    if AVISOS:
        print("Avisos (%d):" % len(AVISOS))
        for a in AVISOS:
            print("  - " + a)
    return 0 if generados else 2


if __name__ == "__main__":
    sys.exit(main())
