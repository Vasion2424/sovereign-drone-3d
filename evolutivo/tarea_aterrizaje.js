'use strict';
/*
 * tarea_aterrizaje.js — tarea "aterrizaje suave": escenarios, métrica R y controlador de referencia.
 * Tarea experimento-interno · Operación experimento-interno. Sin efectos al cargar (se puede requerir desde pruebas).
 *
 * Métrica R por escenario (% de decisiones con crédito; N = duración / 0,1 s):
 *   antes del contacto : crédito si −1,0 ≤ vz ≤ −0,05 m/s Y la altitud es un mínimo nuevo (descenso progresivo;
 *                        oscilar alrededor del objetivo no puntúa)
 *   primer contacto    : y ≤ 0,20 m; crédito si |vz| < 0,5 m/s (contacto suave)
 *   después del contacto: crédito si sigue en y ≤ 0,20 m con |vz| < 0,5 y no ha habido golpe
 *   golpe              : cualquier decisión con y ≤ 0,20 m y |vz| ≥ 0,5 m/s. Anula el crédito posterior al contacto.
 *   choque (y ≤ 0 en la física) o salida: el resto de decisiones no tienen crédito.
 *   Flotar (sin contacto) no da crédito de posado; mantener (vz = 0) no da crédito de descenso.
 * Referencia de descenso: vz_ref(h) = −min(vRef ; kRef · h), con h = y − yObjetivo (0,10 m).
 * Umbral 0,5 m/s: ½·v² = 0,125 J/kg, equivalente a caer 1,3 cm en caída libre (v²/2g). Criterio de diseño.
 *
 * Observación que recibe la red (sim.observar, sin cambios): [ex, ey, vx, vy, aX, aY] normalizados,
 * con objetivo = (0, yObs). Con yObs = yObservacion (10 m, el objetivo original) la red ve exactamente la misma
 * entrada que en la tarea original y debe DESCENDER desde ahí: contradicción directa (ey = 0, vz = 0 → original:
 * mantener; aterrizaje: bajar). Con yObs = yObjetivo (0,10 m) la contradicción es débil (intento 1).
 */
const F = require('./fisica_ext.js');

const ATERRIZAJE = {
  yObservacion: 10.0,   // m, objetivo que ve la red (el mismo punto que la tarea original)
  yObjetivo: 0.10,      // m, punto de posado (referencia de descenso h = y − yObjetivo)
  yPosado: 0.20,        // m, zona de contacto
  vSuave: 0.5,          // m/s, contacto suave |vz| < 0,5
  vMax: 1.0,            // m/s, descenso progresivo: |vz| acotada por arriba
  vMin: 0.05,           // m/s, descenso progresivo: |vz| mínima (si no, es flotar)
  vRef: 0.5,            // m/s, tope de la referencia de descenso (reservado; el controlador lo recibe por parámetro)
  kRef: 0.25,           // 1/s, pendiente de la referencia cerca del suelo
  semillasEntreno: { base: 7000000, rango: 1000000 },
  semillasValidacion: { base: 9000000, rango: 1000000 },
  semillasBateria: { base: 8100000, paso: 101, n: 10 }
};
const DT_DEC = F.CONST.DT_DECISION;   // 0,1 s

// Escenario de aterrizaje: entorno base como la batería original (viento, turbulencia, ráfagas, lluvia).
// Sin perturbación A/B/C ni sensores retardados: la tarea nueva solo cambia el objetivo.
// yObs: objetivo que ve la red (por defecto ATERRIZAJE.yObservacion).
function escenarioAterrizaje(semilla, id, duracion, yObs) {
  const r = F.mulberry32(semilla);
  const signo = r() < 0.5 ? -1 : 1;
  const wx = signo * (6 + 8 * r());
  const wy = -6 + 12 * r();
  const turbulencia = 0.3 + 1.7 * r();
  const tasa = r() < 0.3 ? 0 : 0.1 + 0.5 * r();
  const vertical = r() < 0.5;
  const lluvia = r() < 0.4 ? 0 : 0.5 + 0.5 * r();
  return {
    id: id + '-' + semilla, nombre: id + ' ' + semilla,
    grupo: lluvia > 0 ? 'combinado' : (tasa > 0 ? 'rafagas' : 'viento'),
    semilla: semilla, duracion: duracion,
    objetivo: { x: 0, y: yObs !== undefined ? yObs : ATERRIZAJE.yObservacion },
    vientoMedio: [wx, wy], turbulencia: turbulencia,
    rafagas: { tasa: tasa, ampMin: 5, ampMax: 12, durMin: 0.3, durMax: 3, vertical: vertical },
    lluvia: lluvia, perturb: null
  };
}

// Simula una política sobre un escenario de aterrizaje y devuelve R (%) y sus componentes.
function simularAterrizaje(pol, esc) {
  const sim = F.crearSim(esc, undefined, null);
  const N = Math.round(esc.duracion / DT_DEC);
  let contacto = false, golpe = false, tContacto = null, vzContacto = null;
  let sDesc = 0, sCont = 0, sPos = 0, nZona = 0;
  let yMinAlt = Infinity;   // altitud mínima alcanzada hasta ahora (progreso real hacia el suelo)
  for (let k = 0; k < N; k++) {
    const st = sim.estado();
    if (st.choque || st.fuera) break;
    const mejora = st.y < yMinAlt;
    if (mejora) yMinAlt = st.y;
    const enZona = st.y <= ATERRIZAJE.yPosado;
    const suave = Math.abs(st.vy) < ATERRIZAJE.vSuave;
    if (enZona) nZona++;
    if (enZona && !suave) golpe = true;
    if (!contacto && enZona) {
      contacto = true; tContacto = k * DT_DEC; vzContacto = st.vy;
      if (suave && !golpe) sCont++;
    } else if (!contacto) {
      // Crédito solo si la altitud baja a un mínimo nuevo: oscilar alrededor del objetivo no puntúa.
      if (mejora && st.vy <= -ATERRIZAJE.vMin && st.vy >= -ATERRIZAJE.vMax) sDesc++;
    } else if (enZona && suave && !golpe) {
      sPos++;
    }
    sim.paso(pol(sim.observar()));
  }
  const fin = sim.estado();
  return {
    id: esc.id, semilla: esc.semilla,
    pct: 100 * (sDesc + sCont + sPos) / N,
    descenso: 100 * sDesc / N, contacto: contacto, golpe: golpe,
    posado: 100 * sPos / N, pasosEnZona: nZona,
    tContacto: tContacto, vzContacto: vzContacto,
    choque: !!fin.choque, fuera: !!fin.fuera, pasosTotal: N
  };
}

// Controlador de referencia (sin red): sigue vz_ref(h) con banda muerta. Usa solo la observación.
//   p = { vRef, kRef, banda }. Lateral: si |x| > 1,5 m corrige primero (izquierda/derecha).
function politicaRef(p) {
  return obs => {
    const ex = obs[0] * 20;                  // m, objetivo.x − x
    const h = Math.max(0, -obs[1] * 20);     // m, y − yObjetivo
    const vy = obs[3] * 10;                  // m/s
    if (Math.abs(ex) > 1.5) return ex < 0 ? 3 : 4;
    const vzDes = -Math.min(p.vRef, p.kRef * h);
    const err = vy - vzDes;
    if (err > p.banda) return 2;             // más alto o más lento que la referencia → bajar
    if (err < -p.banda) return 1;            // más rápido hacia abajo → subir
    return 0;
  };
}

// Controlador de referencia con compensación de actuador: el comando de aceleración vertical sale de
// aY_obj = clamp(kv·(vz_ref − vy)/10, −1, 1) (aY = obs[5], 10 m/s² por unidad de aY) y se elige con banda d:
// subir/bajar si aY se aleja de aY_obj más de d; mantener si no. Usa solo la observación.
// Referencia en dos tramos: aproximación con vz_ref = −max(vMinRef ; min(vRef ; kRef·h)) hasta la zona de
// contacto (y > yPosado), y retención dentro de la zona con vz = kp·(yRetención − y), acotada a ±0,2 m/s.
// Sin la retención, la aproximación se para por encima de la zona (la banda muerta anula vz≈0,03 m/s).
//   p = { vRef, kRef, kv, d, vMinRef, kp, yRetencion }
function politicaRefActuador(p) {
  const yZona = ATERRIZAJE.yPosado;
  return obs => {
    const ex = obs[0] * 20;
    const y = (p.yObs !== undefined ? p.yObs : ATERRIZAJE.yObservacion) - obs[1] * 20;   // m (inversa de la observación de altura)
    const vy = obs[3] * 10;
    const aY = obs[5];
    let vzDes;
    if (y <= yZona) {
      vzDes = Math.max(-0.5, Math.min(0.5, p.kp * (p.yRetencion - y)));
    } else {
      const h = y - ATERRIZAJE.yObjetivo;
      vzDes = -Math.max(p.vMinRef, Math.min(p.vRef, p.kRef * h));
    }
    const aObj = Math.max(-1, Math.min(1, p.kv * (vzDes - vy) / 10));
    // La vertical manda; la lateral solo cuando la vertical pediría mantener (una acción por decisión).
    if (aObj > aY + p.d) return 1;
    if (aObj < aY - p.d) return 2;
    if (Math.abs(ex) > 1.5) return ex < 0 ? 3 : 4;
    return 0;
  };
}

module.exports = { ATERRIZAJE, DT_DEC, escenarioAterrizaje, simularAterrizaje, politicaRef, politicaRefActuador };
