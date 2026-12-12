#!/usr/bin/env python3
"""
make_diagram.py - genera images/architecture.png (diagrama de arquitectura).

Dependencias: Python 3.9+ y matplotlib (`pip install matplotlib`).

Fuentes (valores leidos de config.json al ejecutar; no escritos a mano):
  - evolutivo/config.json : neuronas originales, limite del pool, paso de crecimiento,
                            fases de plasticidad y tasas, reglas de ciclo.
  - Estructura del control convencional: sim/red.js (MLP 6-24-5, tanh racional)
    y modelo/red.json (293 pesos). Entradas: sim.observar() = [ex, ey, vx, vy, ax, ay].
    Acciones: sim/controladores.js (ACCIONES).

Uso:
  python make_diagram.py                       # usa ../evolutivo/config.json (o el del proyecto)
  python make_diagram.py --config RUTA.json --salida RUTA.png

La salida por defecto es architecture.png junto a este script.
"""
import argparse
import json
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.patches import FancyBboxPatch  # noqa: E402

AQUI = Path(__file__).resolve().parent
# Primero el config.json del propio repo; si no existe, el del proyecto de origen (relativo).
CANDIDATOS_CONFIG = [
    AQUI.parent / "evolutivo" / "config.json",
    AQUI.parents[2] / "evolutivo" / "config.json",
]
CONFIG_POR_DEFECTO = next((c for c in CANDIDATOS_CONFIG if c.is_file()), CANDIDATOS_CONFIG[0])

ENTRADAS = ["ex", "ey", "vx", "vy", "ax", "ay"]
ACCIONES = ["0 mantener", "1 subir", "2 bajar", "3 izquierda", "4 derecha"]
SALIDAS = len(ACCIONES)
ENTRADAS_N = len(ENTRADAS)

# Colores con contraste WCAG AA (texto #111 sobre cada fondo >= 4,5:1).
NEGRO = "#111111"
AZUL_FONDO, AZUL_BORDE = "#cfe3f7", "#1f4e79"
AMBAR_FONDO, AMBAR_BORDE = "#fde9c4", "#7a4d00"
GRIS_FONDO, GRIS_BORDE = "#e9e9e9", "#444444"
FLECHA = "#333333"


def caja(ax, x, y, w, h, texto, fc, ec, dash=False, size=11, bold=False):
    parche = FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.3,rounding_size=1.0",
                            fc=fc, ec=ec, lw=1.6, linestyle="--" if dash else "-")
    ax.add_patch(parche)
    ax.text(x + w / 2, y + h / 2, texto, ha="center", va="center", fontsize=size,
            color=NEGRO, fontweight="bold" if bold else "normal", linespacing=1.35)


def flecha(ax, x0, y0, x1, y1, dash=False):
    ax.annotate("", xy=(x1, y1), xytext=(x0, y0),
                arrowprops=dict(arrowstyle="-|>", color=FLECHA, lw=1.4,
                                linestyle="--" if dash else "-", shrinkA=0, shrinkB=0))


def dibujar_entradas(ax, ox):
    ax.text(ox + 5, 52.5, "Inputs (%d)" % ENTRADAS_N, ha="center", fontsize=11,
            color=NEGRO, fontweight="bold")
    for i, nombre in enumerate(ENTRADAS):
        y = 45 - i * 6.2
        caja(ax, ox + 2, y, 6, 4.2, nombre, "#ffffff", GRIS_BORDE, size=11)
    # Flechas de las entradas hacia el bloque oculto (agrupadas en una sola flecha).
    ax.plot([ox + 8.6, ox + 8.6], [14.5, 49], color=FLECHA, lw=1.2)


def dibujar_salida(ax, ox):
    caja(ax, ox + 31, 22, 16, 26,
         "5 logits\n-> argmax\n" + "\n".join(ACCIONES),
         "#ffffff", GRIS_BORDE, size=11)


def notas(ax, ox, lineas):
    y = 13
    for linea in lineas:
        ax.text(ox + 2, y, linea, ha="left", va="center", fontsize=10.5, color=NEGRO)
        y -= 3.1


def panel_acoplado(ax, ox, cfg):
    no = cfg["red"]["ocultasOriginales"]
    pool_ini = cfg["red"]["poolInicial"]
    np_max = cfg["limites"]["maxNuevas"]
    paso = cfg["limites"]["paso"]
    tasas = cfg["tasas"]["originalesPorFase"]
    ventana = cfg["reglas"]["ventana"]
    cons = cfg["reglas"]["conservacion"]["intervalo"]
    prob = cfg["reglas"]["poda"]["probabilidad"]
    crea = cfg["reglas"]["creacion"]["intervalo"]
    desde = cfg["reglas"]["poda"]["desdeFase"]
    tope = cfg["fases"]["topeOriginalesPodadasFrac"]
    tope_n = int(tope * no)

    ax.text(ox + 24, 61, "Coupled growing network", ha="center", fontsize=15,
            fontweight="bold", color=NEGRO)
    ax.text(ox + 24, 58, "evolutivo/red_soberana.js", ha="center", fontsize=11, color=NEGRO)

    dibujar_entradas(ax, ox)
    caja(ax, ox + 13, 36, 12, 14, "%d original\nneurons\n(tanh racional)" % no,
         AZUL_FONDO, AZUL_BORDE, size=11)
    caja(ax, ox + 13, 16, 12, 14,
         "Growing pool\n%d to %d neurons\n(+%d per growth)" % (pool_ini, np_max, paso),
         AMBAR_FONDO, AMBAR_BORDE, dash=True, size=11)
    dibujar_salida(ax, ox)

    flecha(ax, ox + 8.6, 43, ox + 13, 43)
    flecha(ax, ox + 8.6, 23, ox + 13, 23, dash=True)
    flecha(ax, ox + 25, 43, ox + 31, 40)
    flecha(ax, ox + 25, 23, ox + 31, 28, dash=True)

    fases = []
    for i, t in enumerate(tasas):
        extra = " (originals protected)" if i == 0 else ""
        if i == desde:
            extra = " (pruning allowed, cap %d)" % tope_n
        fases.append("phase %d: %.2f%s" % (i, t, extra))
    notas(ax, ox, [
        "Plasticity phases (rate of originals; pool rate = %.1f):" % cfg["tasas"]["pool"],
        "  " + "   |   ".join(fases[:2]),
        "  " + "   |   ".join(fases[2:]),
        "Growth: consider_growth() + crecer(), +%d per step, max +%d" % (paso, np_max),
        "Cycle rules: conservation /%d; pruning p=%.2f; creation /%d; window %d"
        % (cons, prob, crea, ventana),
    ])


def panel_convencional(ax, ox, cfg):
    no = cfg["red"]["ocultasOriginales"]
    n_params = ENTRADAS_N * no + no + SALIDAS * no + SALIDAS

    ax.text(ox + 24, 61, "Conventional control", ha="center", fontsize=15,
            fontweight="bold", color=NEGRO)
    ax.text(ox + 24, 58, "sim/red.js  +  modelo/red.json", ha="center", fontsize=11, color=NEGRO)

    dibujar_entradas(ax, ox)
    caja(ax, ox + 13, 36, 12, 14, "%d hidden\nneurons\n(tanh racional)" % no,
         AZUL_FONDO, AZUL_BORDE, size=11)
    caja(ax, ox + 13, 16, 12, 14, "No pool\nNo growth\nNo phases",
         GRIS_FONDO, GRIS_BORDE, size=11)
    dibujar_salida(ax, ox)

    flecha(ax, ox + 8.6, 43, ox + 13, 43)
    flecha(ax, ox + 25, 43, ox + 31, 40)

    notas(ax, ox, [
        "Fixed architecture: 6-%d-5, %d parameters (no pool, no growth)" % (no, n_params),
        "Same inputs, tanh activation and 5 actions as the coupled network",
        "Reference controllers not drawn: no control, discrete PD (sim/controladores.js)",
    ])


def main():
    p = argparse.ArgumentParser(description=__doc__,
                                formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--config", type=Path, default=CONFIG_POR_DEFECTO,
                   help="ruta a config.json (por defecto ../evolutivo/config.json o el del proyecto)")
    p.add_argument("--salida", type=Path, default=AQUI / "architecture.png",
                   help="PNG de salida (por defecto architecture.png junto a este script)")
    a = p.parse_args()

    if not a.config.is_file():
        sys.exit("No encuentro config.json en: %s. Usa --config RUTA.json" % a.config)
    with open(a.config, encoding="utf-8") as f:
        cfg = json.load(f)

    fig, ax = plt.subplots(figsize=(16, 10), dpi=150)
    fig.patch.set_facecolor("white")
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 64)
    ax.axis("off")

    panel_acoplado(ax, 0, cfg)
    panel_convencional(ax, 52, cfg)
    ax.plot([50, 50], [0, 64], color="#999999", lw=1)

    fig.text(0.5, 0.005,
             "Values read from evolutivo/config.json when this script runs. "
             "Source: evolutivo/red_soberana.js, sim/red.js, sim/controladores.js.",
             ha="center", fontsize=10, color=NEGRO)

    a.salida.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(a.salida, facecolor="white", bbox_inches="tight")
    print("Escrito:", a.salida.name)


if __name__ == "__main__":
    main()
