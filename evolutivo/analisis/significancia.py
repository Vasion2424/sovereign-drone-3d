#!/usr/bin/env python3
"""
significancia.py — Parte C de experimento-interno.

Para las baterías A y C (10 escenarios cada una), compara acoplado frente a control por escenario
(pares: mismo escenario, mismo índice). Para cada paso k = 1..4:

  - diferencia media d = acoplado − control (puntos porcentuales)
  - IC 95 % por bootstrap percentil (10000 remuestreos de escenarios, semilla fija 20261204)
  - prueba t pareada (scipy.stats.ttest_rel), dos colas
  - prueba exacta de permutación por cambio de signo (2^10 = 1024 combinaciones), dos colas
  - Wilcoxon de rangos con signo exacto (scipy), dos colas, como comprobación no paramétrica
  - corrección de Holm sobre las 8 pruebas (2 baterías × 4 pasos) del valor p de permutación

Además, para la batería C, la descomposición de ablación (pool vs originales) con el mismo esquema:
  aporte_pool_dado_originales_cambiadas = completo − pool_anulado
  aporte_originales_dado_pool           = completo − solo_pool

Fuente principal: evolutivo/resultados/pasada_k.json y control_pasada_k.json (porEscenario).
Comprobación: analisis/cache/eval_*.json (recalculado con evaluar_todo.js) debe coincidir.

Salida: analisis/significancia.json
Uso:    python evolutivo/analisis/significancia.py
"""
import itertools
import json
import os

import numpy as np
from scipy import stats

HERE = os.path.dirname(os.path.abspath(__file__))
EV = os.path.abspath(os.path.join(HERE, '..'))
RES = os.path.join(EV, 'resultados')
CACHE = os.path.join(HERE, 'cache')
SALIDA = os.path.join(HERE, 'significancia.json')

SEMILLA = 20261204
N_BOOT = 10000
ALFA = 0.05


def leer(ruta):
    with open(ruta, 'r', encoding='utf-8') as f:
        return json.load(f)


def por_escenario(ruta, bateria):
    return np.asarray(leer(ruta)['bateria'][bateria]['porEscenario'], dtype=float)


def permutacion_signo_exacta(d):
    """p bilateral exacto: fraccion de cambios de signo con |media| >= |media observada|."""
    d = np.asarray(d, dtype=float)
    obs = abs(d.mean())
    n = len(d)
    cuenta = 0
    total = 0
    for signos in itertools.product((-1.0, 1.0), repeat=n):
        m = abs(np.dot(signos, d) / n)
        total += 1
        if m >= obs - 1e-12:
            cuenta += 1
    return cuenta / total, total


def bootstrap_ic(d, rng):
    d = np.asarray(d, dtype=float)
    idx = rng.integers(0, len(d), size=(N_BOOT, len(d)))
    medias = d[idx].mean(axis=1)
    lo, hi = np.percentile(medias, [100 * ALFA / 2, 100 * (1 - ALFA / 2)])
    return float(lo), float(hi)


def prueba_pareada(acop, ctrl, rng):
    acop = np.asarray(acop, dtype=float)
    ctrl = np.asarray(ctrl, dtype=float)
    d = acop - ctrl
    n = len(d)
    t, p_t = stats.ttest_rel(acop, ctrl)
    p_perm, n_perm = permutacion_signo_exacta(d)
    try:
        w, p_w = stats.wilcoxon(d, method='exact', zero_method='wilcox')
        p_w = float(p_w)
        w = float(w)
    except Exception as e:  # pragma: no cover
        p_w, w = None, str(e)
    lo, hi = bootstrap_ic(d, rng)
    sd = d.std(ddof=1)
    return {
        'n_escenarios': n,
        'media_acoplado': float(acop.mean()),
        'media_control': float(ctrl.mean()),
        'diferencia_media_pp': float(d.mean()),
        'IC95_bootstrap_pp': [lo, hi],
        'd_de': float(sd),
        'd_cohen_pareado': float(d.mean() / sd) if sd > 0 else None,
        'p_t_pareada': float(p_t),
        'p_permutacion_signo_exacta': float(p_perm),
        'combinaciones_permutacion': int(n_perm),
        'p_wilcoxon_exacto': p_w,
        'estadistico_t': float(t),
        'significativa_IC95_y_p_perm_005': bool((lo > 0 or hi < 0) and p_perm < ALFA),
        'diferencias_por_escenario_pp': [float(x) for x in d]
    }


def holm(pvals):
    orden = sorted(range(len(pvals)), key=lambda i: pvals[i])
    m = len(pvals)
    ajustados = [None] * m
    previo = 0.0
    for rango, i in enumerate(orden):
        aj = min(1.0, (m - rango) * pvals[i])
        aj = max(aj, previo)
        ajustados[i] = aj
        previo = aj
    return ajustados


def comprobar_cache(k, bateria, acop, ctrl):
    """Compara los porEscenario del experimento con el recálculo de evaluar_todo.js (decimales)."""
    fa = os.path.join(CACHE, 'eval_acoplado_P%d.json' % k)
    fc = os.path.join(CACHE, 'eval_control_P%d.json' % k)
    if not (os.path.exists(fa) and os.path.exists(fc)):
        return None
    ra = np.asarray([e['pct'] for e in leer(fa)['episodios'][bateria]], dtype=float)
    rc = np.asarray([e['pct'] for e in leer(fc)['episodios'][bateria]], dtype=float)
    return {
        'max_dif_acoplado_vs_experimento': float(np.max(np.abs(np.round(ra, 2) - acop))),
        'max_dif_control_vs_experimento': float(np.max(np.abs(np.round(rc, 2) - ctrl)))
    }


def main():
    rng = np.random.default_rng(SEMILLA)
    resultado = {
        'operacion': 'experimento-interno',
        'tarea': 'experimento-interno',
        'parte': 'C · bootstrap y prueba pareada acoplado vs control (A y C), y ablación en C',
        'configuracion': {
            'semilla_bootstrap': SEMILLA, 'remuestreos': N_BOOT, 'nivel': 1 - ALFA,
            'escenarios_por_bateria': 10,
            'unidad': 'puntos porcentuales de % del tiempo a <= 1,5 m (porEscenario de resultados/)',
            'pareo': 'mismo escenario (mismo índice) en acoplado y control'
        },
        'acoplado_vs_control': {},
        'ablacion_C': {},
        'comprobacion_con_cache': {},
        'nota_potencia': None
    }

    pvals = []
    claves = []
    for bateria in ['A', 'C']:
        for k in range(1, 5):
            acop = por_escenario(os.path.join(RES, 'pasada_%d.json' % k), bateria)
            ctrl = por_escenario(os.path.join(RES, 'control_pasada_%d.json' % k), bateria)
            res = prueba_pareada(acop, ctrl, rng)
            clave = 'bateria_%s_P%d' % (bateria, k)
            resultado['acoplado_vs_control'][clave] = res
            resultado['comprobacion_con_cache'][clave] = comprobar_cache(k, bateria, acop, ctrl)
            pvals.append(res['p_permutacion_signo_exacta'])
            claves.append(clave)

    ajustados = holm(pvals)
    for clave, aj in zip(claves, ajustados):
        resultado['acoplado_vs_control'][clave]['p_permutacion_holm_8_pruebas'] = float(aj)
        r = resultado['acoplado_vs_control'][clave]
        r['significativa_holm_005'] = bool(aj < ALFA and (r['IC95_bootstrap_pp'][0] > 0 or r['IC95_bootstrap_pp'][1] < 0))

    # Ablación en la batería C (ver ablacion.json): efectos pareados por escenario.
    for k in range(1, 5):
        comp = por_escenario(os.path.join(RES, 'pasada_%d.json' % k), 'C')
        ablac = leer(os.path.join(HERE, 'ablacion.json'))
        cel = ablac['pasadas']['P%d' % k]['celdas']
        pool_an = np.asarray(cel['pool_anulado']['C']['porEscenario'], dtype=float)
        solo = np.asarray(cel['solo_pool']['C']['porEscenario'], dtype=float)
        ref = np.asarray(cel['referencia']['C']['porEscenario'], dtype=float)
        bloque = {}
        for nombre, a, b in [
            ('aporte_pool_dado_originales_cambiadas', comp, pool_an),
            ('aporte_originales_dado_pool', comp, solo),
            ('aporte_originales_sin_pool', pool_an, ref),
        ]:
            d = a - b
            p_perm, _ = permutacion_signo_exacta(d)
            lo, hi = bootstrap_ic(d, rng)
            try:
                p_w = float(stats.wilcoxon(d, method='exact', zero_method='wilcox')[1])
            except Exception:
                p_w = None
            bloque[nombre] = {
                'media_pp': float(d.mean()), 'IC95_bootstrap_pp': [lo, hi],
                'p_permutacion_signo_exacta': float(p_perm), 'p_wilcoxon_exacto': p_w
            }
        resultado['ablacion_C']['P%d' % k] = bloque

    resultado['nota_potencia'] = (
        'Con 10 escenarios por batería y una sola semilla de red y de ES, el test tiene poca potencia: '
        'solo se llama significativa una diferencia cuyo IC 95 % bootstrap no cruza 0 y cuyo p de '
        'permutación exacta es < 0,05. Los escenarios no son muestras independientes del entrenamiento '
        '(un único entrenamiento por modelo), así que el IC mide variabilidad entre escenarios, no entre '
        'entrenamientos.')

    with open(SALIDA, 'w', encoding='utf-8') as f:
        json.dump(resultado, f, indent=2, ensure_ascii=False)
        f.write('\n')

    for clave, r in resultado['acoplado_vs_control'].items():
        print('%-16s dif %+7.2f pp  IC95 [%+7.2f, %+7.2f]  p_t %.4f  p_perm %.4f  p_holm %.4f  sig %s' % (
            clave, r['diferencia_media_pp'], r['IC95_bootstrap_pp'][0], r['IC95_bootstrap_pp'][1],
            r['p_t_pareada'], r['p_permutacion_signo_exacta'], r['p_permutacion_holm_8_pruebas'],
            r['significativa_holm_005']))
    for k, bl in resultado['ablacion_C'].items():
        for nombre, r in bl.items():
            print('%s C %-40s media %+7.2f pp IC95 [%+7.2f, %+7.2f] p_perm %.4f' % (
                k, nombre, r['media_pp'], r['IC95_bootstrap_pp'][0], r['IC95_bootstrap_pp'][1],
                r['p_permutacion_signo_exacta']))


if __name__ == '__main__':
    main()
