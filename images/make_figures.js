#!/usr/bin/env node
/*
 * make_figures.js - genera las figuras de datos (PNG) de images/ a partir de los JSON reales del experimento.
 *
 * Dependencias: NINGUNA. Solo módulos integrados de Node.js (>= 18): fs, path, zlib.
 * (matplotlib no está disponible en el equipo de origen; por eso el generador es Node puro.)
 *
 * Uso:
 *   node make_figures.js                          # busca los datos en las rutas relativas por defecto
 *   node make_figures.js --resultados <carpeta>   # carpeta evolutivo/resultados explícita
 *
 * Rutas de datos por defecto (relativas a este archivo, en orden):
 *   ../evolutivo/resultados          copia dentro del paquete, si existe
 *   ../../../evolutivo/resultados    proyecto original, solo LECTURA
 *
 * Qué hace:
 *   - Solo LEE los JSON de resultados y ESCRIBE PNG en su propia carpeta (images/).
 *   - No inventa valores: cada barra/punto sale de un campo del JSON.
 *   - Comprueba que el olvido recalculado desde R coincide con el olvido guardado en los JSON,
 *     y que las cifras citadas en el texto (≈0,8 pp frente a ≈32,3 pp; 8-11 % frente a 16-25 %) cuadran.
 *     Imprime una tabla valor-figura frente a JSON con PASS/FAIL.
 *
 * Figuras:
 *   fig_a_matriz_R.png          matriz R por pasada P0-P4, acoplada vs control (run completo)
 *   fig_b_olvido_pp.png         olvido en pp en P4 por tarea, acoplada vs control, rápido con y sin replay
 *   fig_c_olvido_aterrizaje.png retención de la original y aprendizaje del aterrizaje, semillas 0-2
 *   fig_d_crecimiento_pool.png  pool habilitado por pasada (run principal y experimento de aterrizaje)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const AQUI = __dirname;

// ---------------------------------------------------------------- localizar datos
function resolverResultados() {
  const i = process.argv.indexOf('--resultados');
  const candidatos = i >= 0 && process.argv[i + 1]
    ? [process.argv[i + 1]]
    : [path.join(AQUI, '..', 'evolutivo', 'resultados'), path.join(AQUI, '..', '..', '..', 'evolutivo', 'resultados')];
  for (const c of candidatos) {
    const r = path.resolve(c);
    if (fs.existsSync(path.join(r, 'resumen.json'))) return r;
  }
  throw new Error('No encuentro resumen.json en: ' + candidatos.join(' | '));
}
const RES = resolverResultados();
const leer = (...p) => JSON.parse(fs.readFileSync(path.join(RES, ...p), 'utf8'));

// ---------------------------------------------------------------- fuente bitmap 5x7 (ASCII)
const FUENTE = {
  ' ': [".....", ".....", ".....", ".....", ".....", ".....", "....."],
  '.': [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  ',': [".....", ".....", ".....", ".....", ".##..", ".##..", "#...."],
  ':': [".....", ".##..", ".##..", ".....", ".##..", ".##..", "....."],
  '-': [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  '+': [".....", "..#..", "..#..", "#####", "..#..", "..#..", "....."],
  '=': [".....", ".....", "#####", ".....", "#####", ".....", "....."],
  '_': [".....", ".....", ".....", ".....", ".....", ".....", "#####"],
  '%': ["##..#", "##.#.", "...#.", "..#..", ".#...", "#.##.", "#..##"],
  '(': ["...#.", "..#..", ".#...", ".#...", ".#...", "..#..", "...#."],
  ')': [".#...", "..#..", "...#.", "...#.", "...#.", "..#..", ".#..."],
  '/': ["....#", "....#", "...#.", "..#..", ".#...", "#....", "#...."],
  "'": ["..#..", "..#..", ".....", ".....", ".....", ".....", "....."],
  '"': [".#.#.", ".#.#.", ".....", ".....", ".....", ".....", "....."],
  '?': [".###.", "#...#", "....#", "...#.", "..#..", ".....", "..#.."],
  '!': ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
  '<': ["....#", "...#.", "..#..", ".#...", "..#..", "...#.", "....#"],
  '>': ["#....", ".#...", "..#..", "...#.", "..#..", ".#...", "#...."],
  '[': ["..##.", "..#..", "..#..", "..#..", "..#..", "..#..", "..##."],
  ']': [".##..", "..#..", "..#..", "..#..", "..#..", "..#..", ".##.."],
  '*': [".....", "#.#.#", ".###.", "#####", ".###.", "#.#.#", "....."],
  '0': [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
  '1': ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  '2': [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  '3': ["#####", "...#.", "..#..", "...#.", "....#", "#...#", ".###."],
  '4': ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  '5': ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  '6': ["..##.", ".#...", "#....", "####.", "#...#", "#...#", ".###."],
  '7': ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
  '8': [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  '9': [".###.", "#...#", "#...#", ".####", "....#", "...#.", ".##.."],
  'A': [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  'B': ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  'C': [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."],
  'D': ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  'E': ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  'F': ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  'G': [".###.", "#...#", "#....", "#.###", "#...#", "#...#", ".####"],
  'H': ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  'I': [".###.", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
  'J': ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  'K': ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  'L': ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  'M': ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  'N': ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  'O': [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  'P': ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  'Q': [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  'R': ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  'S': [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  'T': ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  'U': ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  'V': ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  'W': ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "#.#.#", ".#.#."],
  'X': ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  'Y': ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  'Z': ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  'a': [".....", ".....", ".###.", "....#", ".####", "#...#", ".####"],
  'b': ["#....", "#....", "####.", "#...#", "#...#", "#...#", "####."],
  'c': [".....", ".....", ".###.", "#....", "#....", "#...#", ".###."],
  'd': ["....#", "....#", ".####", "#...#", "#...#", "#...#", ".####"],
  'e': [".....", ".....", ".###.", "#...#", "#####", "#....", ".###."],
  'f': ["..##.", ".#..#", ".#...", "###..", ".#...", ".#...", ".#..."],
  'g': [".....", ".....", ".####", "#...#", ".####", "....#", ".###."],
  'h': ["#....", "#....", "####.", "#...#", "#...#", "#...#", "#...#"],
  'i': ["..#..", ".....", ".##..", "..#..", "..#..", "..#..", ".###."],
  'j': ["...#.", ".....", "..##.", "...#.", "...#.", "#..#.", ".##.."],
  'k': ["#....", "#....", "#..#.", "#.#..", "##...", "#.#..", "#..#."],
  'l': [".##..", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
  'm': [".....", ".....", "##.#.", "#.#.#", "#.#.#", "#...#", "#...#"],
  'n': [".....", ".....", "####.", "#...#", "#...#", "#...#", "#...#"],
  'o': [".....", ".....", ".###.", "#...#", "#...#", "#...#", ".###."],
  'p': [".....", ".....", "####.", "#...#", "####.", "#....", "#...."],
  'q': [".....", ".....", ".####", "#...#", ".####", "....#", "....#"],
  'r': [".....", ".....", "#.##.", "##..#", "#....", "#....", "#...."],
  's': [".....", ".....", ".####", "#....", ".###.", "....#", "####."],
  't': [".#...", ".#...", "###..", ".#...", ".#...", ".#..#", "..##."],
  'u': [".....", ".....", "#...#", "#...#", "#...#", "#..##", ".##.#"],
  'v': [".....", ".....", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  'w': [".....", ".....", "#...#", "#...#", "#.#.#", "#.#.#", ".#.#."],
  'x': [".....", ".....", "#...#", ".#.#.", "..#..", ".#.#.", "#...#"],
  'y': [".....", ".....", "#...#", "#...#", ".####", "....#", ".###."],
  'z': [".....", ".....", "#####", "...#.", "..#..", ".#...", "#####"],
};

// ---------------------------------------------------------------- lienzo y PNG
const ANCHO_GLIFO = 6; // 5 columnas + 1 de separación (en píxeles base)
function anchoTexto(s, esc = 1) {
  const n = String(s).length;
  return n ? (n * ANCHO_GLIFO - 1) * esc : 0;
}

class Lienzo {
  constructor(w, h, fondo = [255, 255, 255]) {
    this.w = w;
    this.h = h;
    this.px = Buffer.alloc(w * h * 3);
    this.rect(0, 0, w, h, fondo);
  }
  punto(x, y, c) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 3;
    this.px[i] = c[0];
    this.px[i + 1] = c[1];
    this.px[i + 2] = c[2];
  }
  rect(x, y, w, h, c) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.punto(i, j, c);
  }
  marco(x, y, w, h, c, g = 1) {
    this.rect(x, y, w, g, c);
    this.rect(x, y + h - g, w, g, c);
    this.rect(x, y, g, h, c);
    this.rect(x + w - g, y, g, h, c);
  }
  linea(x0, y0, x1, y1, c, g = 1) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.rect(x0 - (g >> 1), y0 - (g >> 1), g, g, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  texto(x, y, s, c, esc = 1, al = 'l') {
    s = String(s);
    const ancho = anchoTexto(s, esc);
    if (al === 'c') x -= ancho / 2;
    else if (al === 'r') x -= ancho;
    x = Math.round(x); y = Math.round(y);
    let cx = x;
    for (const ch of s) {
      const g = FUENTE[ch] || FUENTE[' '];
      for (let r = 0; r < 7; r++) {
        for (let k = 0; k < 5; k++) {
          if (g[r][k] === '#') this.rect(cx + k * esc, y + r * esc, esc, esc, c);
        }
      }
      cx += ANCHO_GLIFO * esc;
    }
  }
  png() {
    const stride = this.w * 3;
    const filas = Buffer.alloc((stride + 1) * this.h);
    for (let y = 0; y < this.h; y++) {
      filas[y * (stride + 1)] = 0; // filtro "none"
      this.px.copy(filas, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.w, 0);
    ihdr.writeUInt32BE(this.h, 4);
    ihdr[8] = 8; // profundidad de bit
    ihdr[9] = 2; // RGB
    ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
    return Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      trozo('IHDR', ihdr),
      trozo('IDAT', zlib.deflateSync(filas, { level: 9 })),
      trozo('IEND', Buffer.alloc(0)),
    ]);
  }
}

const TABLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (const b of buf) c = TABLA_CRC[(c ^ b) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function trozo(tipo, datos) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(datos.length, 0);
  const td = Buffer.concat([Buffer.from(tipo, 'ascii'), datos]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

// ---------------------------------------------------------------- estilo
const INK = [34, 34, 34];
const SUB = [85, 85, 85];
const GRID = [222, 222, 222];
const AXIS = [90, 90, 90];
const AZUL = [0, 114, 178];     // Okabe-Ito: acoplado
const NARANJA = [213, 94, 0];   // Okabe-Ito: control
const PARADA = [
  [0, [247, 251, 255]], [0.25, [198, 219, 239]], [0.5, [107, 174, 214]],
  [0.75, [33, 113, 181]], [1, [8, 48, 107]],
];
function colorDe(t) {
  t = Math.min(1, Math.max(0, t));
  for (let i = 1; i < PARADA.length; i++) {
    const [t1, c1] = PARADA[i];
    const [t0, c0] = PARADA[i - 1];
    if (t <= t1) {
      const u = (t - t0) / (t1 - t0);
      return c0.map((v, k) => Math.round(v + (c1[k] - v) * u));
    }
  }
  return PARADA[PARADA.length - 1][1];
}
function fmt(v, d) {
  const s = Number(v).toFixed(d);
  return /^-0(\.0*)?$/.test(s) ? s.slice(1) : s;
}

// ---------------------------------------------------------------- componentes
function mapaCalor(L, o) {
  o.filas.forEach((f, i) => L.texto(o.x0 - 12, o.y0 + i * o.ch + o.ch / 2 - 7, f, INK, 2, 'r'));
  o.columnas.forEach((c, j) => L.texto(o.x0 + j * o.cw + o.cw / 2, o.y0 - 26, c, INK, 2, 'c'));
  o.valores.forEach((fila, i) => fila.forEach((v, j) => {
    const x = o.x0 + j * o.cw, y = o.y0 + i * o.ch;
    const t = v / 100;
    L.rect(x, y, o.cw - 4, o.ch - 4, colorDe(t));
    L.texto(x + (o.cw - 4) / 2, y + (o.ch - 4) / 2 - 7, fmt(v, 1), t > 0.45 ? [255, 255, 255] : INK, 2, 'c');
  }));
}

function barraColor(L, x, y, w, h) {
  for (let k = 0; k < h; k++) L.rect(x, y + k, w, 1, colorDe(1 - k / (h - 1)));
  L.marco(x, y, w, h, AXIS, 1);
  for (const v of [0, 25, 50, 75, 100]) {
    const ty = Math.round(y + h - v / 100 * h);
    L.rect(x + w, ty, 6, 1, AXIS);
    L.texto(x + w + 10, ty - 7, String(v), INK, 2);
  }
}

function leyenda(L, x, y, series) {
  let lx = x;
  for (const s of series) {
    L.rect(lx, y, 18, 18, s.color);
    L.texto(lx + 26, y + 2, s.nombre, INK, 2);
    lx += 26 + anchoTexto(s.nombre, 2) + 40;
  }
}

function ejeY(L, px, py, pw, ph, vmin, vmax, paso, decimales) {
  const yPix = v => py + ph - (v - vmin) / (vmax - vmin) * ph;
  for (let v = vmin; v <= vmax + 1e-9; v += paso) {
    const y = Math.round(yPix(v));
    L.rect(px, y, pw, 1, GRID);
    L.texto(px - 12, y - 7, fmt(v, decimales), INK, 2, 'r');
  }
  L.rect(px - 1, py, 1, ph, AXIS);
  return yPix;
}

// Barras agrupadas: categorías en el eje X, series de colores; valores con etiqueta
function graficoBarras(L, o) {
  const px = o.x0 + 80, py = o.y0, pw = o.pw, ph = o.ph;
  const yPix = ejeY(L, px, py, pw, ph, o.vmin, o.vmax, o.paso, 0);
  const n = o.categorias.length, m = o.series.length;
  const grupo = pw / n, barW = 60, sep = 8;
  L.rect(px, Math.round(yPix(0)), pw, 2, AXIS);
  o.categorias.forEach((cat, i) => {
    const cx = px + grupo * i + grupo / 2;
    const bx0 = cx - (m * barW + (m - 1) * sep) / 2;
    o.series.forEach((s, j) => {
      const v = s.valores[i];
      const bx = bx0 + j * (barW + sep);
      const yTop = yPix(Math.max(v, 0)), yBot = yPix(Math.min(v, 0));
      L.rect(bx, yTop, barW, Math.max(2, yBot - yTop), s.color);
      const ly = v >= 0 ? yTop - 22 : yBot + 6;
      L.texto(bx + barW / 2, ly, fmt(v, o.decimales), INK, 2, 'c');
    });
    L.texto(cx, py + ph + 14, cat, INK, 2, 'c');
  });
  if (o.leyenda) leyenda(L, px, o.y0 - 40, o.series);
}

// Líneas por etapa; limite opcional como línea discontinua
function graficoLineas(L, o) {
  const px = o.x0 + 80, py = o.y0, pw = o.pw, ph = o.ph;
  const yPix = ejeY(L, px, py, pw, ph, o.vmin, o.vmax, o.paso, 0);
  const n = o.categorias.length;
  const xPix = i => px + (i + 0.5) * pw / n;
  if (o.limite) {
    const y = Math.round(yPix(o.limite.valor));
    for (let x = px; x < px + pw; x += 12) L.rect(x, y, 6, 2, o.limite.color || AXIS);
    L.texto(px + 8, y - 22, o.limite.texto, INK, 2, 'l');
  }
  o.series.forEach(s => {
    for (let i = 0; i + 1 < n; i++) {
      L.linea(xPix(i), yPix(s.valores[i]), xPix(i + 1), yPix(s.valores[i + 1]), s.color, 4);
    }
    s.valores.forEach((v, i) => L.rect(xPix(i) - 7, yPix(v) - 7, 14, 14, s.color));
  });
  o.categorias.forEach((c, i) => L.texto(xPix(i), py + ph + 14, c, INK, 2, 'c'));
  if (o.leyenda) leyenda(L, px, o.y0 - 40, o.series);
}

// ---------------------------------------------------------------- cálculos y comprobaciones
const comprobaciones = [];
function comprobar(figura, nombre, valorFigura, valorJSON, tol, fuente) {
  const ok = Math.abs(valorFigura - valorJSON) <= tol;
  comprobaciones.push({ figura, nombre, valorFigura, valorJSON, tol, fuente, ok });
  return ok;
}
// olvido[k][j] = max_{i<k} R[i][j] - R[k][j]; k=0 -> 0  (mismo criterio que evolutivo/experimento.js)
function olvidoDeR(R) {
  return R.map((fila, k) => fila.map((v, j) => {
    if (k === 0) return 0;
    let mx = -Infinity;
    for (let i = 0; i < k; i++) mx = Math.max(mx, R[i][j]);
    return mx - v;
  }));
}
const media = a => a.reduce((s, v) => s + v, 0) / a.length;
const desv = a => { const m = media(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)); };
const redondeo = v => Math.round(v);

// ---------------------------------------------------------------- datos
const principal = leer('resumen.json');
const rapido = leer('rapido', 'resumen.json');
const rapidoSinReplay = leer('rapido', 'sin_replay', 'resumen.json');
const SEMILLAS_LANDING = [0, 1, 2];
const landing = SEMILLAS_LANDING.map(s => leer('olvido_aterrizaje_s' + s, 'resumen.json'));

// comprobación del criterio de olvido frente a los JSON
let maxDifOlvido = 0;
for (const r of [principal, rapido, rapidoSinReplay]) {
  for (const red of ['acoplado', 'control']) {
    const calc = olvidoDeR(r[red].R);
    calc.forEach((fila, k) => fila.forEach((v, j) => {
      maxDifOlvido = Math.max(maxDifOlvido, Math.abs(v - r[red].olvido[k][j]));
    }));
  }
}
comprobar('A/B', 'olvido recalculado desde R = olvido de los JSON (máx. diferencia, pp)', maxDifOlvido, 0, 0.002,
  'resumen.json, rapido/resumen.json, rapido/sin_replay/resumen.json');

// landing: R por etapa (P5 = índice 5)
const L5 = landing.map(r => ({
  retencion: r.acoplado.R[5].original,
  aterr: r.acoplado.R[5].aterrizaje,
  retencionC: r.control.R[5].original,
  aterrC: r.control.R[5].aterrizaje,
}));
// olvido del experimento de aterrizaje = P0 - P5 (campo olvidoOriginal del JSON; mismo criterio que olvido_aterrizaje_tabla.md)
const olvidoLand = landing.map(r => {
  const orig = r.acoplado.R.map(f => f.original);
  const origC = r.control.R.map(f => f.original);
  return {
    acop: r.acoplado.R[5].olvidoOriginal,
    ctrl: r.control.R[5].olvidoOriginal,
    acopP0: orig[0] - orig[5],
    ctrlP0: origC[0] - origC[5],
  };
});
const olvAcop = olvidoLand.map(o => o.acop), olvCtrl = olvidoLand.map(o => o.ctrl);
let difP0 = 0;
olvidoLand.forEach(o => { difP0 = Math.max(difP0, Math.abs(o.acop - o.acopP0), Math.abs(o.ctrl - o.ctrlP0)); });
comprobar('C', 'olvido landing (campo olvidoOriginal) = P0 - P5 (máx. dif., pp)', difP0, 0, 0.0005, 'olvido_aterrizaje_s*/resumen.json');
const aterrAcop = L5.map(x => x.aterr), aterrCtrl = L5.map(x => x.aterrC);

// comprobaciones frente al texto del encargo
comprobar('C', 'olvido medio acoplado ≈ 0,8 pp', media(olvAcop), 0.8, 0.05, 'olvido_aterrizaje_s0..s2/resumen.json');
comprobar('C', 'olvido medio control ≈ 32,3 pp', media(olvCtrl), 32.3, 0.05, 'olvido_aterrizaje_s0..s2/resumen.json');
comprobar('C', 'aterrizaje acoplado redondea a 8 (mín.)', redondeo(Math.min(...aterrAcop)), 8, 0, 'olvido_aterrizaje_s*/resumen.json');
comprobar('C', 'aterrizaje acoplado redondea a 11 (máx.)', redondeo(Math.max(...aterrAcop)), 11, 0, 'olvido_aterrizaje_s*/resumen.json');
comprobar('C', 'aterrizaje control redondea a 16 (mín.)', redondeo(Math.min(...aterrCtrl)), 16, 0, 'olvido_aterrizaje_s*/resumen.json');
comprobar('C', 'aterrizaje control redondea a 25 (máx.)', redondeo(Math.max(...aterrCtrl)), 25, 0, 'olvido_aterrizaje_s*/resumen.json');
const cociente = media(aterrAcop) / media(aterrCtrl);
comprobar('C', 'aprendizaje acoplado / control ≈ la mitad (cociente)', cociente, 0.5, 0.05, 'derivado de R aterrizaje P5');

// pool y poda (datos reales de pasada_k.json)
const poolMain = [0, 1, 2, 3, 4].map(k => leer('pasada_' + k + '.json').neuronas.poolHabilitado);
const poolMainC = [0, 1, 2, 3, 4].map(k => leer('control_pasada_' + k + '.json').neuronas.poolHabilitado);
const poolLand = SEMILLAS_LANDING.map(s => [0, 1, 2, 3, 4, 5]
  .map(k => leer('olvido_aterrizaje_s' + s, 'pasada_' + k + '.json').neuronas.poolHabilitado));
const limitePool = (principal.verificaciones && principal.verificaciones.limiteNuevas)
  ? principal.verificaciones.limiteNuevas.limite : 24;
const iguales = poolLand.every(p => p.every((v, i) => v === poolLand[0][i]));
let origNoVivas = 0;
for (let k = 0; k <= 4; k++) {
  const n = leer('pasada_' + k + '.json').neuronas;
  if (n.originalesVivas !== n.originalesTotal) origNoVivas++;
}
for (const s of SEMILLAS_LANDING) {
  for (let k = 0; k <= 5; k++) {
    const n = leer('olvido_aterrizaje_s' + s, 'pasada_' + k + '.json').neuronas;
    if (n.originalesVivas !== n.originalesTotal) origNoVivas++;
  }
}
comprobar('D', 'etapas con originales no vivas (run principal + aterrizaje)', origNoVivas, 0, 0, 'neuronas.originalesVivas');
comprobar('D', 'pool habilitado final, run principal (acoplado P4)', poolMain[4], 8, 0, 'pasada_4.json');
comprobar('D', 'pool habilitado final, aterrizaje L5 (seed 0)', poolLand[0][5], 24, 0, 'olvido_aterrizaje_s0/pasada_5.json');
comprobar('D', 'límite de nuevas neuronas (maxPoolHabilitado)', limitePool, 24, 0, 'resumen.json verificaciones');
let podasNodos = 0, podasOrig = 0;
for (const f of ['pasada_0.json', 'pasada_1.json', 'pasada_2.json', 'pasada_3.json', 'pasada_4.json']) {
  const p = leer(f);
  podasNodos = Math.max(podasNodos, (p.contadoresAcumulados || {}).podadas_nodos || 0);
  podasOrig = Math.max(podasOrig, p.podasOriginales || 0);
}
comprobar('D', 'neuronas podadas (contadoresAcumulados.podadas_nodos, run principal)', podasNodos, 0, 0, 'pasada_0..4.json');
comprobar('D', 'podasOriginales (run principal)', podasOrig, 0, 0, 'pasada_0..4.json');

// ---------------------------------------------------------------- figuras
const TITULO = 3, SUBTITULO = 2;

function figuraA() {
  const L = new Lienzo(1600, 900);
  L.texto(60, 26, 'A. Retention matrix R by training stage: coupled vs control', INK, TITULO);
  L.texto(60, 70, 'R = % of battery scenarios that keep the target point. Full run with replay (replayRatio 0.5), seed 42.', SUB, SUBTITULO);
  const filas = principal.pasadas.map(p => p.k === 0 ? 'P0 start' : `P${p.k} (${p.tarea})`);
  const cols = principal.tareas;
  const cw = 120, ch = 80, y0 = 200, x1 = 230, x2 = 900;
  L.texto(x1 + cw * cols.length / 2, 130, 'Coupled (growing network)', INK, SUBTITULO, 'c');
  L.texto(x2 + cw * cols.length / 2, 130, 'Control (conventional network)', INK, SUBTITULO, 'c');
  mapaCalor(L, { x0: x1, y0, cw, ch, filas, columnas: cols, valores: principal.acoplado.R });
  mapaCalor(L, { x0: x2, y0, cw, ch, filas: [], columnas: cols, valores: principal.control.R });
  L.texto(1450, 168, 'R (%)', INK, SUBTITULO);
  barraColor(L, 1450, y0, 30, 400);
  L.texto(60, 650, 'Rows: P0 = initial network; P1 (A), P2 (B), P3 (C) = after learning each task; P4 = after relearning original.', SUB, 2);
  L.texto(60, 684, 'Values rounded to 1 decimal. Exact values: resumen.json, fields acoplado.R and control.R.', SUB, 2);
  return L;
}

function figuraB() {
  const L = new Lienzo(1600, 900);
  L.texto(60, 26, 'B. Forgetting at final stage P4 (pp): coupled vs control, fast mode', INK, TITULO);
  L.texto(60, 70, 'Forgetting = max over earlier stages of R minus R at P4, per task (pp). Positive = performance lost. One seed per condition.', SUB, SUBTITULO);
  const cats = rapido.tareas;
  const K = rapido.acoplado.olvido.length - 1;
  const serie = r => [
    { nombre: 'Coupled (growing)', color: AZUL, valores: r.acoplado.olvido[K] },
    { nombre: 'Control (conventional)', color: NARANJA, valores: r.control.olvido[K] },
  ];
  L.texto(120, 130, 'With replay (replayRatio 0.5)', INK, SUBTITULO);
  L.texto(920, 130, 'Without replay (replayRatio 0)', INK, SUBTITULO);
  graficoBarras(L, { x0: 40, y0: 220, pw: 620, ph: 480, categorias: cats, series: serie(rapido), vmin: -10, vmax: 15, paso: 5, decimales: 1, leyenda: true });
  graficoBarras(L, { x0: 840, y0: 220, pw: 620, ph: 480, categorias: cats, series: serie(rapidoSinReplay), vmin: -10, vmax: 15, paso: 5, decimales: 1, leyenda: true });
  L.texto(60, 790, 'Source: resultados/rapido/resumen.json (with replay) and rapido/sin_replay/resumen.json (without), field olvido[4].', SUB, 2);
  L.texto(60, 824, 'Only difference between panels: replayRatio (0.5 vs 0). One seed per condition: no significance test.', SUB, 2);
  L.texto(60, 858, `Without replay, coupled forgets task C more than control (${fmt(rapidoSinReplay.acoplado.olvido[K][3], 1)} pp vs ${fmt(rapidoSinReplay.control.olvido[K][3], 1)} pp).`, SUB, 2);
  return L;
}

function figuraC() {
  const L = new Lienzo(1600, 900);
  const ap = olvAcop.map(v => fmt(v, 2)).join(' / '), ct = olvCtrl.map(v => fmt(v, 2)).join(' / ');
  L.texto(60, 26, 'C. Landing task without replay: retention of the original task and landing learning', INK, TITULO);
  L.texto(60, 70, `Fast mode, seeds 0-2, stages L1-L5. Forgetting P0->P5: coupled ${fmt(media(olvAcop), 2)} +/- ${fmt(desv(olvAcop), 2)} pp; control ${fmt(media(olvCtrl), 2)} +/- ${fmt(desv(olvCtrl), 2)} pp (n = 3).`, SUB, SUBTITULO);
  const cats = SEMILLAS_LANDING.map(s => 'seed ' + s);
  L.texto(120, 130, 'Retention of original task at P5 (%)', INK, SUBTITULO);
  L.texto(920, 130, 'Landing learning at P5 (%)', INK, SUBTITULO);
  graficoBarras(L, {
    x0: 40, y0: 220, pw: 620, ph: 440, categorias: cats, vmin: 0, vmax: 110, paso: 20, decimales: 1, leyenda: true,
    series: [
      { nombre: 'Coupled (growing)', color: AZUL, valores: L5.map(x => x.retencion) },
      { nombre: 'Control (conventional)', color: NARANJA, valores: L5.map(x => x.retencionC) },
    ],
  });
  graficoBarras(L, {
    x0: 840, y0: 220, pw: 620, ph: 440, categorias: cats, vmin: 0, vmax: 30, paso: 5, decimales: 1, leyenda: true,
    series: [
      { nombre: 'Coupled (growing)', color: AZUL, valores: aterrAcop },
      { nombre: 'Control (conventional)', color: NARANJA, valores: aterrCtrl },
    ],
  });
  L.texto(60, 740, `Forgetting per seed (pp, P0->P5): coupled ${ap}; control ${ct}.`, INK, 2);
  L.texto(60, 774, 'Lower forgetting is confounded with lower landing learning: coupled learns about half as much (right panel).', SUB, 2);
  L.texto(60, 808, 'Source: olvido_aterrizaje_s0..s2/resumen.json (fields R[5].original, R[5].aterrizaje). n = 3: low power.', SUB, 2);
  return L;
}

function figuraD() {
  const L = new Lienzo(1600, 900);
  L.texto(60, 26, 'D. Growth of the enabled pool (coupled network) and pruning of original neurons', INK, TITULO);
  L.texto(60, 70, 'Pool = neurons enabled for growth (neuronas.poolHabilitado). The 24 original neurons stayed alive in every stage.', SUB, SUBTITULO);
  L.texto(120, 130, 'Main run, seed 42: stages P0-P4', INK, SUBTITULO);
  L.texto(920, 130, 'Landing runs, seeds 0-2: stages L0-L5', INK, SUBTITULO);
  graficoLineas(L, {
    x0: 40, y0: 220, pw: 620, ph: 440, categorias: ['P0', 'P1', 'P2', 'P3', 'P4'], vmin: 0, vmax: 28, paso: 4, leyenda: true,
    limite: { valor: limitePool, texto: 'limit ' + limitePool, color: AXIS },
    series: [
      { nombre: 'Coupled (growing)', color: AZUL, valores: poolMain },
      { nombre: 'Control (conventional)', color: NARANJA, valores: poolMainC },
    ],
  });
  const seriesLand = iguales
    ? [{ nombre: 'Seeds 0, 1, 2 (same values)', color: AZUL, valores: poolLand[0] }]
    : SEMILLAS_LANDING.map((s, i) => ({ nombre: 'Seed ' + s, color: [AZUL, NARANJA, [0, 158, 115]][i], valores: poolLand[i] }));
  graficoLineas(L, {
    x0: 840, y0: 220, pw: 620, ph: 440, categorias: ['L0', 'L1', 'L2', 'L3', 'L4', 'L5'], vmin: 0, vmax: 28, paso: 4, leyenda: true,
    limite: { valor: limitePool, texto: 'limit ' + limitePool, color: AXIS },
    series: seriesLand,
  });
  L.texto(60, 740, 'Main run: 8 of 24 possible enabled neurons at P4 (not saturated). Landing: pool reaches 24 at L3 (all seeds).', SUB, 2);
  L.texto(60, 774, 'Pruning: podasOriginales = 0 and podadas_nodos = 0 in the main run (P0-P4). originalesVivas = 24/24 in all stages.', SUB, 2);
  L.texto(60, 808, 'Source: evolutivo/resultados/pasada_*.json, control_pasada_*.json, olvido_aterrizaje_s*/pasada_*.json (field neuronas).', SUB, 2);
  return L;
}

// ---------------------------------------------------------------- salida
const salida = [
  ['fig_a_matriz_R.png', figuraA],
  ['fig_b_olvido_pp.png', figuraB],
  ['fig_c_olvido_aterrizaje.png', figuraC],
  ['fig_d_crecimiento_pool.png', figuraD],
];
for (const [nombre, fn] of salida) {
  const lienzo = fn();
  fs.writeFileSync(path.join(AQUI, nombre), lienzo.png());
  console.log(`escrito ${nombre} (${lienzo.w}x${lienzo.h})`);
}

console.log(`\nDatos leidos de: ${RES}`);
console.log('\nValor en figura vs JSON:');
for (const c of comprobaciones) {
  console.log(`  [${c.ok ? 'PASS' : 'FAIL'}] ${c.figura} | ${c.nombre} | figura/calculado=${fmt(c.valorFigura, 4)} | JSON/esperado=${fmt(c.valorJSON, 4)} | tol=${c.tol} | ${c.fuente}`);
}
const fallos = comprobaciones.filter(c => !c.ok).length;
console.log(`\nResumen: ${comprobaciones.length - fallos}/${comprobaciones.length} comprobaciones OK`);
if (fallos) process.exitCode = 1;
