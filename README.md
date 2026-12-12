# Sovereign Drone 3D (Dron 3D Soberano)

> **Resumen en español.** Este repositorio compara dos formas de adaptar la red neuronal de control de un dron 3D simulado a tareas nuevas. La red original (6→24→5, 293 parámetros) se entrena con (a) una **red acoplada con crecimiento estructural**, que añade un pool de neuronas nuevas sobre la red original cuando las reglas de crecimiento lo permiten, y (b) un **control convencional** de ajuste fino (fine-tuning) de los 24 pesos originales. Se mide cuánto se olvida la tarea original y cuánto se aprende la nueva, con escenarios de viento, carga útil, motor degradado y sensores con retardo y ruido, y con una tarea contradictoria de aterrizaje suave. La corrida principal usa **una sola semilla**; la validación con 5 semillas está pendiente. **No hay una ventaja demostrada del crecimiento frente al control**, y el resultado en la tarea C cambia de signo según la corrida. Los scripts de reproducción (`node reproduce.js`, `node verify.js`) no tienen dependencias externas y están fijados a Node.js 22.23.5; con Node 22.23.5 la comparación con los resultados guardados es idéntica bit a bit en modo rápido y en modo completo (11/11 corridas).

**Status:** research code. Results are provisional until the 5-seed validation is run (see [Limitations](#6-limitations)). The sem1–3 and deg0–1 runs are reproduced bit for bit, but they have not been analysed statistically.

## Contents

1. [What it is](#1-what-it-is)
2. [Technologies](#2-technologies)
3. [Architecture](#3-architecture)
4. [Experimental design](#4-experimental-design)
5. [Results](#5-results)
6. [Limitations](#6-limitations)
7. [Reproducing the results](#7-reproducing-the-results)
8. [Repository layout](#8-repository-layout)
9. [License](#9-license)
10. [Related project](#10-related-project)
11. [Topics](#11-topics)

---

## 1. What it is

A simulated 2D drone (a point mass with thrust, gravity, quadratic drag, wind, gusts and rain) must reach the target point **(x, y) = (0, 10) m** and stay within **1.5 m** of it. At each decision (every 0.1 s) it chooses one of five actions: hold, up, down, left, right (`sim/controladores.js`, `sim/FISICA.md`).

The policy is a small MLP:

- **Inputs (6):** `[ex, ey, vx, vy, ax, ay]` (position error, velocity, actuator state).
- **Hidden layer (24 original units):** rational tanh, clipped at ±3 (same function as `sim/red.js`).
- **Outputs (5):** logits, argmax selects the action.

The original weights are in `modelo/red.json`.

The question studied: when this policy is trained on a new task, how much of the original behaviour is kept, and how much of the new task is learned, with and without growth?

The metric **R** is the percentage of time within 1.5 m of the target, averaged per battery. For the landing task, R is the percentage of scenarios with a soft touchdown.

## 2. Technologies

| Part | Technology |
|---|---|
| Simulator, policy, training, experiments | JavaScript for **Node.js 22.23.5** (`.nvmrc`). No npm dependencies (`package.json` has none). Modules are UMD, so they also run in the browser. |
| Web viewer | Browser. Three.js is vendored in `web/vendor/three.min.js`. The comparative viewer is in `evolutivo/visor/` and is served by `evolutivo/visor/servir.js`. |
| Figures | `images/make_figures.js` uses only Node.js built-ins (`fs`, `path`, `zlib`). |
| Diagram and extra plots | Python 3 with **matplotlib**: `images/make_diagram.py` (architecture diagram) and `evolutivo/graficos/graficos.py` (extra plots, also uses numpy). Python is **not** needed to reproduce the results. |

## 3. Architecture

![Architecture](images/architecture.png)

- **Original network** (`modelo/red.json`): 24 hidden units, 293 parameters, frozen as the starting point of every experiment.
- **Coupled network** (`evolutivo/red_soberana.js`): the original network plus a **growing pool**. The pool starts empty and grows in blocks of 4 neurons, up to +24 (total ≤ 48). New weights start at **0**, so growing does not change the output at the moment of growth. The plastic vector has 581 parameters (W1 48×6, b1 48, W2 5×48, b2 5).
- **Growth rules** (`consider_growth`, constants in `evolutivo/config.json`): at least 4 evaluations of history; a growth step is postponed if validation drops by more than 0.02 or training by more than 0.05; growth is allowed when training stagnates under capacity pressure or after a persistent plateau of 8 evaluations; 8 evaluations of grace after each growth. Rules are documented in `evolutivo/LEYES_CRECIMIENTO.md` and `evolutivo/NOTAS_red.md`.
- **Plasticity phases** 0–3: the rate of the original units is 0, 0.1, 0.25 and 0.5 respectively, and the pool rate is 1.0. Pruning of original units is allowed from phase 2, capped at 6 of 24 (25 %).
- **Control** (`evolutivo/experimento.js`): the same 24 original weights, fine-tuned directly, with no pool, no phases and no pruning.

Verification of the pool: with an empty pool, `red_soberana.js` reproduces `sim/red.js` with 0 bit-level differences over 10 000 logits, and growing 4 → 24 neurons does not change the output (`evolutivo/NOTAS_red.md`).

## 4. Experimental design

**Tasks.** Sequence of passes: P0 = original network, untrained · P1 = battery A · P2 = battery B · P3 = battery C · P4 = original battery again.

**Batteries** (`evolutivo/NOTAS_escenarios.md`, `evolutivo/escenarios_ext.js`):

| Battery | Perturbation | Scenarios |
|---|---|---|
| Original | Wind, gusts and rain (`sim/bateria.js`) | 30 |
| A · payload | Mass +35–50 %, centre-of-mass shift ±3–6 cm modelled as a constant lateral force (an assumption, not measured) | 10 |
| B · degraded motor | One lateral side and upward thrust with efficiency η = 0.60–0.75 | 10 |
| C · sensors | Decision delay of 2–3 steps (0.2–0.3 s) and Gaussian noise σ = 0.01–0.03 on ex, ey, vx, vy. Delay and noise affect the policy only, not the physics | 10 |

Each scenario lasts 60 s in the complete run and 30 s in the quick mode.

**Training.** Evolution strategies (ES) on the policy weights, with a fixed seed, no `Math.random`.

| Setting | Complete run | Quick mode (`--rapido`) |
|---|---|---|
| Generations per pass | 50 | 10 |
| Population | 64 | 16 |
| σ / learning rate | 0.1 / 0.02 | 0.1 / 0.02 |
| Scenarios per generation | 10 (5 current + 5 replay) | 4 (2 + 2 with replay) |
| Evaluation every | 5 generations | 2 generations |
| Duration | 60 s | 30 s |

**Replay.** Complete run and quick run: 50 % replay of earlier tasks. `--sin-replay`: no replay (replay ratio 0).

**Seeds.** Network seed 42, ES seed 7, training data seed 20261204, validation data seed 20261205 (`evolutivo/config.json`). `--semilla N` shifts the network and ES seeds by N; the data seeds are not shifted.

**Forgetting.** For each task k and battery j, `olvido[k][j] = max(R[i][j] for i < k) − R[k][j]`, in percentage points (pp). Positive means the network lost performance, negative means it gained.

**Soft-landing experiment (contradictory task).** The network is trained only on landing (descend from the target altitude and touch down with |vz| < 0.5 m/s), with no replay of the original task. Five passes, 40 generations, population 16, same seeds for both networks. Run in quick mode with seeds 0, 1 and 2 (`evolutivo/olvido_aterrizaje.js`, `evolutivo/tarea_aterrizaje.js`).

## 5. Results

All numbers below are taken from the JSON files named next to each table. The figures in `images/` are generated from the same JSON files (see `images/FIGURES.md`).

### 5.1 Complete run (with replay, 1 seed)

Source: `evolutivo/resultados/resumen.json`. Values are R in %.

| Battery | Original network (P0) | Coupled, after P4 | Control, after P4 |
|---|---:|---:|---:|
| Original (30 scenarios) | 99.84 | 99.68 | 99.69 |
| A · payload | 70.15 | 69.03 | 71.15 |
| B · degraded motor | 99.75 | 99.27 | 99.85 |
| C · sensors | 25.75 | 56.03 | 70.98 |

- The original battery moves by −0.16 pp (coupled) and −0.14 pp (control) from P0 to P4 (`BWT_original_recuperacion`).
- In C, after P3 (training C), R is 48.08 % (coupled) and 75.88 % (control). After P4 it is 56.03 % and 70.98 %. In this run the control learns C better.
- Growth in this run: the pool reached 8 enabled neurons (total 32) with two expansions of +4, one in P1 and one in P3. No original unit was pruned (`verificaciones`).
- Forgetting after P4, in pp (`acoplado.olvido[4]` and `control.olvido[4]`): coupled 0.20 / 4.15 / 0.70 / −7.95; control 0.15 / 3.62 / 0.03 / 4.90 (original / A / B / C).

### 5.2 Figures

**Matrix R per pass** (coupled vs control, all batteries):

![Matrix R](images/fig_a_matriz_R.png)

**Forgetting at P4, quick mode with and without replay** (pp; source: `evolutivo/resultados/rapido/resumen.json` and `evolutivo/resultados/rapido/sin_replay/resumen.json`, field `olvido[4]`):

![Forgetting, quick mode](images/fig_b_olvido_pp.png)

| Task | With replay: coupled | With replay: control | Without replay: coupled | Without replay: control |
|---|---:|---:|---:|---:|
| Original | 0.01 | 0.00 | 0.08 | 0.01 |
| A | 5.43 | 2.70 | 1.40 | 0.93 |
| B | 0.00 | 0.00 | 0.00 | 0.00 |
| C | −2.23 | 0.17 | **12.63** | −4.17 |

**Soft-landing experiment** (R of the original battery at P0 and P5, pp; source: `evolutivo/resultados/olvido_aterrizaje_s{0,1,2}/resumen.json`, fields `acoplado.R[5]` and `control.R[5]`):

![Soft-landing forgetting](images/fig_c_olvido_aterrizaje.png)

| Seed | Original retained, coupled | Original retained, control | Forgetting coupled (pp) | Forgetting control (pp) | Landing learned, coupled | Landing learned, control |
|---|---:|---:|---:|---:|---:|---:|
| 0 | 99.54 % | 74.64 % | 0.27 | 25.17 | 8.53 % | 17.83 % |
| 1 | 99.57 % | 76.44 % | 0.24 | 23.37 | 8.17 % | 15.83 % |
| 2 | 97.93 % | 51.50 % | 1.88 | 48.31 | 10.80 % | 25.40 % |
| **Mean ± SD (n = 3)** | | | **0.80 ± 0.94** | **32.28 ± 13.91** | | |

Paired t-test on the per-seed difference: t = 4.203, p = 0.052 (two-sided, 2 d.f.). This is not significant at 5 %. Source: `evolutivo/resultados/olvido_aterrizaje_tabla.md`.

**Pool growth and pruning:**

![Pool growth](images/fig_d_crecimiento_pool.png)

- Complete run, coupled: enabled pool neurons by stage P0–P4 are 0, 4, 4, 8, 8; control has none.
- Soft-landing runs (seeds 0, 1 and 2): 0, 12, 20, 24, 24, 24 across L0–L5. The pool reaches its limit of 24 at L3, so these stages are not comparable with the complete run.
- Original units alive: 24 of 24 at every stage checked. Pruning of original units: 0.

### 5.3 Other figures

| File | Content |
|---|---|
| `images/captura_simulador.png` | Screenshot of the simulator (copy of the project screenshot). |
| `images/captura_red.png` | Screenshot of the network view (copy). |

### 5.4 Reading the results honestly

- The growing network **does not show a demonstrated advantage** over the control. In the complete run it is worse on C (56.03 % vs 70.98 %) and about equal on the original battery.
- The result on **C is not robust**: its sign changes between runs. Complete run: control better (56.03 % vs 70.98 %). Quick run with replay: coupled 34.67 %, control 32.27 %. Quick run without replay: coupled 19.80 %, control 45.03 %.
- Without replay (quick mode), the growing network forgets **more** of C than the control (12.6 pp vs −4.2 pp). This is one seed.
- In the soft-landing task the growing network forgets less in 3 of 3 seeds, but it also learns less of the new task (8–11 % vs 16–25 %). Less forgetting can therefore be a side effect of learning less. The data do not separate *protection by growth* from *rigidity*.

## 6. Limitations

Explicit and honest limitations, from the project reports and the data above:

1. **One seed in the main results.** The complete run uses network seed 42 and ES seed 7. There are no error bars for training. The `images/` figures show single values.
2. **5-seed validation is pending.** `evolutivo/resultados/sem1/`, `sem2/`, `sem3/` and `deg0/`, `deg1/` contain complete runs with other seeds. They are reproduced bit for bit with Node 22.23.5 (section 7), but they have not been analysed statistically and are not used for any conclusion (`evolutivo/CORRIDAS.md`).
3. **Quick mode without replay:** the growing network forgets C more than the control (12.6 pp vs −4.2 pp). One seed.
4. **Soft-landing task:** forgetting 0.80 ± 0.94 pp (coupled) vs 32.28 ± 13.91 pp (control), n = 3, p = 0.052. The coupled network learns less landing (8–11 % vs 16–25 %), so *protection* and *rigidity* cannot be distinguished. The Wilcoxon exact test cannot reach significance with n = 3 (minimum two-sided p = 0.25).
5. **Small n everywhere:** 10 scenarios per battery (A, B, C) and 30 for the original. Differences of a few points in A are not conclusive.
6. **C result changes sign** between the complete run and both quick runs (section 5.4).
7. **Original battery is already robust to battery B:** the original network scores 99.75 % on B, so B leaves no room to show adaptation.
8. **FWT in `resumen.json` is inflated.** Its reference is a policy that holds position, so FWT values (61.18 pp coupled, 64.39 pp control) mostly measure the advantage over doing nothing. Do not compare transfer with them (`evolutivo/README.md` §6–7; `evolutivo/analisis/ANALISIS_RED.md` §2.3).
9. **Growth limit differs from the proposal.** `evolutivo/LEYES_CRECIMIENTO.md` §5.1 proposes a single step 24 → 32. The implementation grows in blocks of 4, up to +24 (total 48). The complete run stopped at 8 enabled pool neurons, because `consider_growth` did not allow more expansions.
10. **Degradation (`--degradacion`)** is documented only in a quick run (15 attenuations, 3 pruned original units). Its complete runs (`deg0/`, `deg1/`) are not analysed.
11. **`ciclo()` is not verified.** The functional-preservation tests cover only the forward pass. Conservation, pruning, mutation and creation are not covered by a dedicated test (`evolutivo/analisis/ANALISIS_RED.md`).
12. **Simplified physics.** The drone is a 2D point mass. The centre-of-mass shift is a constant lateral force (an assumption). Sensor delay and noise are applied to the policy only.
13. **Known failures in the analysis scripts:**
    - `evolutivo/analisis/casos_borde_js.js` fails with `ReferenceError: esNumero is not defined`, because it extracts functions from `experimento.js` by name and does not include `esNumero`.
    - `evolutivo/analisis/metricas_R.py` does not regenerate its outputs (it stops on the error above). `metricas_R.json` and `metricas_R.md` are the previous versions.
    These do not affect `reproduce.js` or `verify.js`.
14. **Node version.** The stored results were produced with Node v22.23.5. Another version works, but `reproduce.js` prints a warning, and bit-for-bit agreement is only guaranteed for v22.23.5.
15. **Machine-dependent timings.** Wall-clock times are not reproducible. `verify.js` ignores them.

## 7. Reproducing the results

**Requirements:** Node.js **22.23.5** (see `.nvmrc`). There are no npm packages to install. `tools/node/` is not part of this repository, so use any Node 22.23.5 binary on your `PATH`, or `nvm`.

Run everything from the repository root:

```bash
node --version                     # expect v22.23.5

npm test                           # node evolutivo/test_red_soberana.js && node evolutivo/test_escenarios.js && node evolutivo/test_errores_e1_e3.js
node reproduce.js                  # quick mode: tests + 5 quick runs (≈ 9 min)
node verify.js                     # compares salida_repro/ with the stored results

node reproduce.js --completo       # quick mode + 6 complete runs (≈ 4 h in total)
node verify.js
```

`npm run reproduce` is equivalent to `node reproduce.js`, and `npm run verify` is equivalent to `node verify.js`.

### What the scripts do

- **`npm test`** (`package.json`, `scripts.test`) runs three test files with no dependencies. Each exits with code 1 if a check fails. Check counts, verified on 2026-12-12 by running each file: 15 for `test_red_soberana.js`, 18 for `test_escenarios.js`, 9 for `test_errores_e1_e3.js`.
- **`node reproduce.js`** runs the three tests and the quick runs:
  - `rapido`: `experimento.js --rapido`
  - `rapido_sin_replay`: `experimento.js --rapido --sin-replay`
  - `olvido_aterrizaje_s0`, `_s1`, `_s2`: `olvido_aterrizaje.js --rapido --pasadas 5 --generaciones 40 --semilla {0,1,2}`
  - With `--completo`, it also runs `completo` (`experimento.js`), `deg0` and `deg1` (`--degradacion`), and `sem1`, `sem2`, `sem3` (`--semilla 1/2/3`). Each complete run takes about 33–48 min.
- **Output:** `salida_repro/` (ignored by git). It contains `tests/*.log`, `logs/*.log`, one directory per run with `resumen.json`, `pasada_*.json`, `control_pasada_*.json`, `BITACORA.md` and `modelos/`, and `manifest.json` (commands, exit codes, times, Node version).
- **`node verify.js`** compares `salida_repro/` with the stored results in `evolutivo/resultados/` and `evolutivo/modelos/`. Numbers must agree within relative tolerance **1e-9**. It ignores wall-clock fields (`tiempo*`, `*Ms`, `ms*`) and metadata (`operacion`, `tiempos`, `estimacionCompleto`, `salida`, and root `tarea`). It writes `salida_repro/verify_informe.txt`. Final verdict when everything matches: *"todo lo comparado es igual dentro de la tolerancia"*. Quick mode compares 5 runs; `--completo` compares 11.

### Timings

| Step | Time |
|---|---|
| Quick mode (`node reproduce.js`) | ≈ 9 min in total (checked on 2026-12-12; `reproduce.js` header) |
| Each complete run | ≈ 33–48 min (`evolutivo/CORRIDAS.md`: 2 000–2 770 s for deg/sem runs; 2 862 s for the main run in `evolutivo/resultados/resumen.json`) |
| Complete mode (`--completo`) | ≈ 4 h |

### Running a single experiment

Flags of `evolutivo/experimento.js` (`evolutivo/README.md` §8):

| Flag | Effect |
|---|---|
| `--rapido` | Quick mode (10 generations, population 16, 4 scenarios per generation, 30 s). The `modo_rapido.activo` field in `config.json` is not read; the flag decides. |
| `--sin-replay` | No replay of earlier tasks. |
| `--semilla N` | Shifts the network and ES seeds by N. |
| `--degradacion` | Coupled network only. From P2, attenuates the least useful original unit by ×0.5 at each evaluation, max 2 per pass, pruned when its norm drops below 5 % of the initial value; cap 6. |
| `--salida <dir>` | Writes into `evolutivo/resultados/<dir>/`. Must be a new directory. **Without `--salida`, the script overwrites `evolutivo/resultados/` and `evolutivo/BITACORA.md`.** |
| `--tarea <ID>` | Sets the `tarea` field of the summary. |

Example: `node evolutivo/experimento.js --rapido --semilla 1 --salida mi_rapido_s1`

`evolutivo/olvido_aterrizaje.js` requires `--salida` as well, for example `--salida mi_aterrizaje_s0`.

Tests: `node evolutivo/test_red_soberana.js`, `node evolutivo/test_escenarios.js`, `node evolutivo/test_errores_e1_e3.js`.

### Recorded verification

Recorded on 2026-12-12 in a clean copy of the package, with Node v22.23.5 (the version in `.nvmrc`):

- Tests: test_red_soberana 15/15, test_escenarios 18/18, test_errores_e1_e3 9/9.
- `node reproduce.js --rapido` + `node verify.js`: 5 runs IGUAL, 2,738,091 numeric values compared, max |Δ| = 0.
- `node reproduce.js --completo` (~3 h 10 min) + `node verify.js`: 11/11 runs IGUAL (rapido, rapido_sin_replay, olvido_aterrizaje s0/s1/s2, completo, deg0, deg1, sem1, sem2, sem3), 5,603,026 numeric values compared, global max |Δ| = 0 (relative tolerance 1e-9). Because the global maximum is 0, the coupled network and the control match bit for bit. Wall-clock times are ignored.

With Node v26.14.0, the quick mode also gave IGUAL (max |Δ| 7.1e-15).

## 8. Repository layout

```
sovereign-drone-3d/
├── README.md
├── LICENSE
├── package.json              scripts: test, reproduce, verify
├── .nvmrc                    22.23.5
├── .gitignore                ignores salida_repro/, node_modules/
├── reproduce.js              runs tests and experiments into salida_repro/
├── verify.js                 compares salida_repro/ with stored results
├── sim/                      simulator: physics, controllers, battery, ES training, evaluation
│   ├── fisica.js             physics (DT = 0.02 s, decision every 0.1 s)
│   ├── red.js                MLP 6-24-5 with rational tanh
│   ├── bateria.js            original 30-scenario battery
│   ├── entrenar.js           ES training of the original network
│   ├── FISICA.md             physics reference
│   └── VERIFICACION_MATEMATICA.md
├── modelo/                   original network
│   ├── red.json              293 weights (starting point)
│   ├── red.js
│   ├── checkpoint.json       training checkpoint
│   └── curva_aprendizaje.json
├── resultados/               results for the original network (baselines and reproduction)
├── web/                      Three.js viewer of the simulator (app.js, escena.js, vendor/three.min.js)
├── tools/                    generar_resultados.js, paridad_edge.js
├── evolutivo/                coupled network with growth vs control
│   ├── red_soberana.js       coupled network (pool that grows over red.json)
│   ├── config.json           all constants and seeds
│   ├── experimento.js        passes P0–P4, forgetting matrix, control without coupling
│   ├── olvido_aterrizaje.js  soft-landing experiment
│   ├── tarea_aterrizaje.js   landing battery and metric
│   ├── escenarios_ext.js     batteries A, B, C
│   ├── fisica_ext.js         copy of sim/fisica.js with optional hooks (see NOTAS_escenarios.md)
│   ├── test_*.js             tests
│   ├── README.md             guide to the experiment
│   ├── INFORME_FINAL.md      final report
│   ├── CORRIDAS.md           run status and timings
│   ├── LEYES_CRECIMIENTO.md  growth rules and their equivalence in code
│   ├── NOTAS_red.md          API and verification of red_soberana.js
│   ├── NOTAS_escenarios.md   API and assumptions of A, B, C
│   ├── BITACORA.md           experiment log (complete run)
│   ├── resultados/           resumen.json, pasada_*.json, control_pasada_*.json
│   │   ├── rapido/           quick mode, with replay (sin_replay/ without)
│   │   ├── deg0/ deg1/       degradation runs (complete)
│   │   ├── sem1/ sem2/ sem3/ other seeds (complete, not analysed)
│   │   └── olvido_aterrizaje_s0/ s1/ s2/   soft-landing runs
│   ├── modelos/              network weights after each pass
│   ├── analisis/             ablation, preservation, significance and metric scripts, ANALISIS_RED.md
│   ├── graficos/             extra plots (graficos.py)
│   └── visor/                comparative viewer: original, coupled and control (servir.js)
└── images/                   figures and diagram (see images/FIGURES.md)
```

## 9. License

MIT License. Copyright (c) 2026 vasion2424. See [LICENSE](LICENSE).

## 10. Related project

This research builds on the `sovereign` framework by vasion2424: <https://github.com/vasion2424/sovereign>. The growth rules implemented here are documented as an equivalence with `sovereign_growing_subword.py` in `evolutivo/LEYES_CRECIMIENTO.md`. The rules are not run from this repository. The deliberate differences from the original (new weights start at 0, periodic creation does not open capacity, original routes are not pruned) are listed in `evolutivo/NOTAS_red.md`. The growth step of 4 replaces the original 48/64/×1.5 schedule (`evolutivo/INFORME_FINAL.md` §2.1).

## 11. Topics

`neural-networks` · `structural-plasticity` · `machine-learning` · `deep-learning` · `artificial-intelligence` · `benchmarks` · `autopoietic-systems` · `evolutionary-computation` · `continual-learning` · `catastrophic-forgetting` · `drone` · `reproducibility`
