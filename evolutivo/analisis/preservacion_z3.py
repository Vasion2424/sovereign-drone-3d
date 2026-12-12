"""
preservacion_z3.py — comprobación formal del argumento "pesos de salida del pool a cero => salida igual".
Tarea experimento-interno (becario-interno).

Ejecutar:
    py -3.13 evolutivo/analisis/preservacion_z3.py

Escribe evolutivo/analisis/preservacion_z3.json (lo lee preservacion.js para el informe).

Dos niveles:
  A) Reales (Z3 Real): álgebra del argumento, dentro de límites explícitos (entradas y activaciones en [-1, 1]).
  B) Punto flotante IEEE-754 doble (Z3 FP, Float64, redondeo al par más cercano): igualdad bit a bit
     de la operación concreta que hace red_soberana.js (suma de +0 y productos con +0).

Expectativas: 'unsat' = el contraejemplo no existe, luego la propiedad se cumple dentro de los límites.
'sat' = existe; en las comprobaciones de no-vacuidad y de excepción de signo, 'sat' es lo esperado.
"""
import json
import os
import time

import z3
from z3 import (Real, RealVal, Solver, And, Or, Not, If, Sum, sat, unsat,
                FP, FPVal, Float64, RoundNearestTiesToEven)


class fp:  # espacio de nombres local para las operaciones de punto flotante de z3py
    add = staticmethod(z3.fpAdd)
    mul = staticmethod(z3.fpMul)
    div = staticmethod(z3.fpDiv)
    gt = staticmethod(z3.fpGT)
    lt = staticmethod(z3.fpLT)
    abs = staticmethod(z3.fpAbs)
    isFinite = staticmethod(lambda x: And(Not(z3.fpIsInf(x)), Not(z3.fpIsNaN(x))))

AQUI = os.path.dirname(os.path.abspath(__file__))
TIMEOUT_MS = 60000
RNE = RoundNearestTiesToEven()
NI = 6
NO = 24
NP = 24          # neuronas del pool (total 48)


def f64(v):
    return FPVal(v, Float64())


# ---------------------------------------------------------------------------
# A) Reales
# ---------------------------------------------------------------------------
def act_real(x):
    """tanh racional de sim/red.js con recorte en ±3 (sobre reales)."""
    xc = If(x > 3, RealVal(3), If(x < -3, RealVal(-3), x))
    return xc * (27 + xc * xc) / (27 + 9 * xc * xc)


def real_neurona_pool_cero():
    """C1: neurona del pool con W1 = 0 y b1 = 0 => activación = 0 para toda entrada en [-1,1]^6."""
    xs = [Real(f"x{i}") for i in range(NI)]
    cond = [And(x >= -1, x <= 1) for x in xs]
    s = RealVal(0) + Sum([RealVal(0) * x for x in xs])
    return cond + [Not(act_real(s) == 0)]


def real_salida_igual_pool_cero(w2_pool_cero=True):
    """C2/C3: salida = Σ_k w2_k·h_k. Con w2 del pool = 0, la suma sobre las 48 neuronas es igual a la de las 24 originales."""
    h = [Real(f"h{k}") for k in range(NO + NP)]
    w = [Real(f"w{k}") for k in range(NO + NP)]
    cond = [And(v >= -1, v <= 1) for v in h]
    if w2_pool_cero:
        cond += [w[k] == 0 for k in range(NO, NO + NP)]
    out_ext = Sum([w[k] * h[k] for k in range(NO + NP)])
    out_orig = Sum([w[k] * h[k] for k in range(NO)])
    return cond + [Not(out_ext == out_orig)]


# ---------------------------------------------------------------------------
# B) Punto flotante IEEE-754 doble
# ---------------------------------------------------------------------------
def act_fp(x):
    """tanh racional en Float64, mismo orden que JS: x*(27+x*x) / (27+(9*x)*x)."""
    lo, hi = f64(-3.0), f64(3.0)
    xc = If(fp.gt(x, hi), hi, If(fp.lt(x, lo), lo, x))
    x2 = fp.mul(RNE, xc, xc)
    num = fp.mul(RNE, xc, fp.add(RNE, f64(27.0), x2))
    den = fp.add(RNE, f64(27.0), fp.mul(RNE, fp.mul(RNE, f64(9.0), xc), xc))
    return fp.div(RNE, num, den)


def fp_acotado(x):
    return And(fp.isFinite(x), fp.lt(fp.abs(x), f64(1e300)))


def fp_pesos_pool_cero_suma_6():
    """C4: s = b1 + Σ w1_i·x_i con b1 = +0 y w1_i = +0, x_i finitos y acotados => s es +0 (bit a bit)."""
    xs = [FP(f"x{i}", Float64()) for i in range(NI)]
    cond = [fp_acotado(x) for x in xs]
    s = f64(0.0)
    for x in xs:
        s = fp.add(RNE, s, fp.mul(RNE, f64(0.0), x))
    return cond + [Not(s == f64(0.0))]


def fp_activacion_cero():
    """C5: act(+0) = +0 (bit a bit)."""
    return [Not(act_fp(f64(0.0)) == f64(0.0))]


def fp_suma_salida_cero():
    """C6: para todo s finito con s ≠ −0 y todo h finito: s + (+0)·h = s (bit a bit)."""
    s = FP("s", Float64())
    h = FP("h", Float64())
    cond = [fp.isFinite(s), Not(s == f64(-0.0)), fp.isFinite(h)]
    return cond + [Not(fp.add(RNE, s, fp.mul(RNE, f64(0.0), h)) == s)]


def fp_excepcion_signo():
    """C7 (informativo): s = −0 con h = +0 => −0 + +0 = +0. Única diferencia bit a bit posible."""
    return [Not(fp.add(RNE, f64(-0.0), fp.mul(RNE, f64(0.0), f64(0.0))) == f64(-0.0))]


def fp_no_vacuo():
    """C8: existe x con peso de salida no nulo que cambia la salida (la prueba no es trivialmente cierta)."""
    x = FP("x", Float64())
    cond = [fp_acotado(x), Not(x == f64(0.0))]
    s_pre = fp.mul(RNE, f64(0.5), x)
    h = act_fp(s_pre)
    cambio = fp.add(RNE, f64(0.0), fp.mul(RNE, f64(1e-3), h))
    return cond + [Not(cambio == f64(0.0))]


# ---------------------------------------------------------------------------
# Ejecución
# ---------------------------------------------------------------------------
def comprobar(nombre, esperado, formulas, nota, informativo=False, variables=()):
    s = Solver()
    s.set("timeout", TIMEOUT_MS)
    for f in formulas:
        s.add(f)
    t0 = time.time()
    r = s.check()
    dt = time.time() - t0
    res = {"nombre": nombre, "esperado": esperado, "resultado": str(r),
           "informativo": informativo, "tiempo_s": round(dt, 3), "nota": nota}
    if r == sat and variables:
        m = s.model()
        res["contraejemplo"] = {str(v): str(m.eval(v, model_completion=True)) for v in variables}
    return res


def main():
    comprobaciones = []
    comprobaciones.append(comprobar(
        "C1 Real: neurona pool con W1=0, b1=0 da activación 0 para x∈[-1,1]^6",
        "unsat", real_neurona_pool_cero(),
        "Álgebra exacta: act(0)=0 y la suma de ceros es 0."))
    comprobaciones.append(comprobar(
        "C2 Real: w2 del pool = 0 => salida igual a la de las 24 originales (h∈[-1,1]^48)",
        "unsat", real_salida_igual_pool_cero(True),
        "Propiedad algebraica del argumento; no depende de la activación."))
    comprobaciones.append(comprobar(
        "C3 Real (no vacuidad): w2 del pool libre => la salida puede cambiar",
        "sat", real_salida_igual_pool_cero(False),
        "Confirma que la C2 no es trivialmente cierta: si w2 del pool ≠ 0 la salida cambia."))
    comprobaciones.append(comprobar(
        "C4 FP64: suma de +0 (b1 y pesos a +0) con x finitos |x|<1e300 da +0 bit a bit",
        "unsat", fp_pesos_pool_cero_suma_6(),
        "Bit a bit: el 0 de inicialización no introduce −0 ni cambia el acumulador."))
    comprobaciones.append(comprobar(
        "C5 FP64: activación(+0) = +0 bit a bit",
        "unsat", fp_activacion_cero(),
        "Evalúa la tanh racional en +0 en IEEE-754."))
    comprobaciones.append(comprobar(
        "C6 FP64: s + (+0)·h = s bit a bit, para s finito ≠ −0 y h finito",
        "unsat", fp_suma_salida_cero(),
        "Propiedad que hace bit a bit idéntica la salida tras crecer (salvo signo de cero en s = −0)."))
    comprobaciones.append(comprobar(
        "C7 FP64 (informativo): excepción de signo, −0 + (+0) = +0",
        "sat", fp_excepcion_signo(),
        "Única diferencia bit a bit posible: un logit exactamente −0 pasa a +0. Argmax no cambia (usa >)."
        , informativo=True))
    comprobaciones.append(comprobar(
        "C8 FP64: no vacuidad con peso de salida 1e-3 y x≠0 acotado",
        "sat", fp_no_vacuo(),
        "Confirma que una salida con h≠0 y peso no nulo cambia el valor en FP."
        , variables=[FP("x", Float64())]))

    tiene_unknown = any(c["resultado"] == "unknown" for c in comprobaciones)
    no_inf = [c for c in comprobaciones if not c["informativo"]]
    coincide = all(c["resultado"] == c["esperado"] for c in no_inf)
    todo = None if tiene_unknown else coincide

    resumen = (f"{sum(1 for c in no_inf if c['resultado'] == c['esperado'])}/{len(no_inf)} comprobaciones "
               f"dan el resultado esperado; "
               f"{'alguna queda en unknown (timeout)' if tiene_unknown else 'ninguna en unknown'}.")
    salida = {
        "herramienta": f"z3-solver {z3.get_version_string()}",
        "limites": "Reales con entradas y activaciones en [-1,1]; FP64 con |x|<1e300 (C4, C6); timeout 60 s por comprobación.",
        "todoCorrecto": todo,
        "resumen": resumen,
        "comprobaciones": comprobaciones,
    }
    with open(os.path.join(AQUI, "preservacion_z3.json"), "w", encoding="utf-8") as fh:
        json.dump(salida, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    for c in comprobaciones:
        print(f"{c['resultado']:8s} (esperado {c['esperado']}, {c['tiempo_s']} s)  {c['nombre']}")
    print(resumen)


if __name__ == "__main__":
    main()
