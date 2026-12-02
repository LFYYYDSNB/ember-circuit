// Track: a closed Catmull-Rom spline through the control points, sampled
// into a dense centreline. Cars ask for the nearest sample to find where
// they are on the road (distance along, lateral offset, curvature).

import { TRACK_POINTS, TRACK_WIDTH, WORLD_W, WORLD_H } from './config.js';
import { mulberry32, range } from './random.js';

const SAMPLES_PER_SEGMENT = 24;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildCentreline() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT));
    }
  }
  // Cumulative length and tangent per sample, from the raw points: the
  // objects are built in a second pass so no sample is read after it has
  // been replaced by its object form.
  const count = raw.length;
  const samples = [];
  let length = 0;
  for (let i = 0; i < count; i += 1) {
    const a = raw[i];
    const b = raw[(i + 1) % count];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const seg = Math.hypot(dx, dy);
    samples.push({ x: a[0], y: a[1], s: length, angle: Math.atan2(dy, dx), seg });
    length += seg;
  }
  return { samples, length };
}

const centreline = buildCentreline();
export const TRACK_LENGTH = centreline.length;
export const SAMPLES = centreline.samples;
export const HALF_WIDTH = TRACK_WIDTH / 2;

export function wrapS(s) {
  const L = TRACK_LENGTH;
  let v = s % L;
  if (v < 0) v += L;
  return v;
}

// Point on the centreline at distance s along the track.
export function pointAt(s) {
  const v = wrapS(s);
  const list = SAMPLES;
  // Binary search on the cumulative lengths.
  let lo = 0;
  let hi = list.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (list[mid].s <= v) lo = mid;
    else hi = mid - 1;
  }
  const a = list[lo];
  const b = list[(lo + 1) % list.length];
  const span = b.s >= a.s ? b.s - a.s : TRACK_LENGTH - a.s + b.s;
  const f = span > 0 ? (v - a.s) / span : 0;
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    angle: a.angle,
    index: lo,
  };
}

// Curvature (rad per pixel) around distance s, from the tangent swing.
export function curvatureAt(s) {
  const a = pointAt(s - 26).angle;
  const b = pointAt(s + 26).angle;
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d / 52;
}

// Nearest centreline sample to (x, y). `hint` is the last known sample
// index: the search starts in a window around it and only scans the whole
// loop when the car has jumped (a teleport, or the first frame).
export function nearestOnTrack(x, y, hint = 0) {
  const list = SAMPLES;
  const count = list.length;
  const scan = (from, to) => {
    let best = -1;
    let bestD = Infinity;
    for (let i = from; i < to; i += 1) {
      const p = list[((i % count) + count) % count];
      const dx = p.x - x;
      const dy = p.y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = ((i % count) + count) % count;
      }
    }
    return { index: best, distSq: bestD };
  };
  let found = scan(hint - 48, hint + 48);
  if (found.index < 0 || found.index === ((hint - 48) % count + count) % count || found.index === ((hint + 47) % count + count) % count) {
    found = scan(0, count);
  }
  const p = list[found.index];
  const nx = Math.cos(p.angle + Math.PI / 2);
  const ny = Math.sin(p.angle + Math.PI / 2);
  const lateral = (x - p.x) * nx + (y - p.y) * ny;
  return { index: found.index, s: p.s, lateral, dist: Math.sqrt(found.distSq), angle: p.angle };
}

// Where the tightest corner (the Ember Hairpin) sits, for screenshots.
// The start line is mid-straight now, so the sharpest bend in the whole
// loop is the hairpin itself.
export function hairpinS() {
  let bestS = 0;
  let bestC = 0;
  for (let s = 0; s < TRACK_LENGTH; s += 20) {
    const c = Math.abs(curvatureAt(s));
    if (c > bestC) {
      bestC = c;
      bestS = s;
    }
  }
  return bestS;
}

// Corners sharp enough to paint red/white kerbs on.
export function kerbZones() {
  const zones = [];
  let open = null;
  for (let s = 0; s < TRACK_LENGTH; s += 8) {
    const sharp = Math.abs(curvatureAt(s)) > 0.0016;
    if (sharp && open === null) open = s;
    if (!sharp && open !== null) {
      if (s - open > 60) zones.push([open, s]);
      open = null;
    }
  }
  if (open !== null) zones.push([open, TRACK_LENGTH]);
  return zones;
}

// Decorations placed once from a fixed seed: trees, tyre stacks and
// grandstands, all kept clear of the asphalt. Deterministic, so every
// screenshot stages the same scenery.
export function buildDecorations(seed = 20261203) {
  const rng = mulberry32(seed);
  const trees = [];
  const tyres = [];
  let guard = 0;
  while (trees.length < 90 && guard < 4000) {
    guard += 1;
    const x = range(rng, 80, WORLD_W - 80);
    const y = range(rng, 80, WORLD_H - 80);
    const near = nearestOnTrack(x, y, 0);
    if (Math.abs(near.lateral) < HALF_WIDTH + 70) continue;
    trees.push({ x, y, r: range(rng, 13, 24), shade: rng() });
  }
  guard = 0;
  while (tyres.length < 26 && guard < 2000) {
    guard += 1;
    const s = range(rng, 0, TRACK_LENGTH);
    const side = rng() < 0.5 ? -1 : 1;
    const p = pointAt(s);
    const nx = Math.cos(p.angle + Math.PI / 2) * side;
    const ny = Math.sin(p.angle + Math.PI / 2) * side;
    const lat = HALF_WIDTH + range(rng, 26, 60);
    tyres.push({ x: p.x + nx * lat, y: p.y + ny * lat, r: range(rng, 9, 13) });
  }
  return { trees, tyres };
}
