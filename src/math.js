export const TAU = Math.PI * 2;
export const GOLDEN = Math.PI * (3.0 - Math.sqrt(5.0));

export class RNG {
  constructor(seed) {
    this.state = (seed >>> 0) || 1;
    this.spare = null;
  }

  random() {
    let t = (this.state += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  uniform(lo, hi) {
    return lo + (hi - lo) * this.random();
  }

  normal(mean = 0, std = 1) {
    if (this.spare !== null) {
      const val = this.spare;
      this.spare = null;
      return mean + std * val;
    }
    let u = 0;
    let v = 0;
    while (u === 0) u = this.random();
    while (v === 0) v = this.random();
    const mag = Math.sqrt(-2.0 * Math.log(u));
    const z0 = mag * Math.cos(TAU * v);
    const z1 = mag * Math.sin(TAU * v);
    this.spare = z1;
    return mean + std * z0;
  }
}

export function clamp(x, lo, hi) {
  return x < lo ? lo : x > hi ? hi : x;
}

export function smoothstep(lo, hi, x) {
  const t = clamp((x - lo) / (hi - lo), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

export function mixColor(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

export function rad(deg) {
  return (deg * Math.PI) / 180;
}

export function deg(r) {
  return (r * 180) / Math.PI;
}

export function norm3(x, y, z) {
  const len = Math.max(Math.hypot(x, y, z), 1e-9);
  return [x / len, y / len, z / len];
}

export function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function direction(polar, azimuth) {
  const sp = Math.sin(polar);
  return [sp * Math.sin(azimuth), Math.cos(polar), sp * Math.cos(azimuth)];
}

export function flowerFrame(axis, spin) {
  const ref = Math.abs(axis[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
  const c0 = cross3(ref, axis);
  const side = norm3(c0[0], c0[1], c0[2]);
  const other = cross3(side, axis);
  const c = Math.cos(spin);
  const s = Math.sin(spin);
  return [
    [c * side[0] + s * other[0], c * side[1] + s * other[1], c * side[2] + s * other[2]],
    [axis[0], axis[1], axis[2]],
    [c * other[0] - s * side[0], c * other[1] - s * side[1], c * other[2] - s * side[2]],
  ];
}

export function bezier(points, n) {
  const out = new Array(n);
  const p0 = points[0], p1 = points[1], p2 = points[2], p3 = points[3];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1);
    const u = 1 - t;
    const w0 = u * u * u;
    const w1 = 3 * t * u * u;
    const w2 = 3 * t * t * u;
    const w3 = t * t * t;
    out[i] = [
      w0 * p0[0] + w1 * p1[0] + w2 * p2[0] + w3 * p3[0],
      w0 * p0[1] + w1 * p1[1] + w2 * p2[1] + w3 * p3[1],
      w0 * p0[2] + w1 * p1[2] + w2 * p2[2] + w3 * p3[2],
    ];
  }
  return out;
}

export function pathLength(path) {
  let sum = 0;
  for (let i = 1; i < path.length; i++) {
    sum += Math.hypot(
      path[i][0] - path[i - 1][0],
      path[i][1] - path[i - 1][1],
      path[i][2] - path[i - 1][2]
    );
  }
  return sum;
}

export function interp1D(x, xp, fp) {
  if (x <= xp[0]) return fp[0];
  const last = xp.length - 1;
  if (x >= xp[last]) return fp[last];
  let lo = 0, hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xp[mid] <= x) lo = mid;
    else hi = mid;
  }
  const t = (x - xp[lo]) / (xp[hi] - xp[lo]);
  return fp[lo] + (fp[hi] - fp[lo]) * t;
}

export function resample(path, n) {
  const m = path.length;
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0 : (i / (n - 1)) * (m - 1);
    const lo = Math.floor(u);
    const hi = Math.min(m - 1, lo + 1);
    const t = u - lo;
    out[i] = [
      path[lo][0] + (path[hi][0] - path[lo][0]) * t,
      path[lo][1] + (path[hi][1] - path[lo][1]) * t,
      path[lo][2] + (path[hi][2] - path[lo][2]) * t,
    ];
  }
  return out;
}

export function spreadOrder(rows, cols) {
  const out = new Float32Array(rows * cols);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out[r * cols + c] = (r * 0.7548776662 + c * 0.5698402910) % 1.0;
    }
  }
  return out;
}

export function sheetNormals(grid, rows, cols) {
  const nrm = new Float32Array(rows * cols * 3);
  for (let r = 0; r < rows; r++) {
    const r0 = r === 0 ? 0 : r - 1;
    const r1 = r === rows - 1 ? rows - 1 : r + 1;
    const drScale = r === 0 || r === rows - 1 ? 1.0 : 0.5;
    for (let c = 0; c < cols; c++) {
      const c0 = c === 0 ? 0 : c - 1;
      const c1 = c === cols - 1 ? cols - 1 : c + 1;
      const dcScale = c === 0 || c === cols - 1 ? 1.0 : 0.5;
      const idxA0 = (r0 * cols + c) * 3;
      const idxA1 = (r1 * cols + c) * 3;
      const idxB0 = (r * cols + c0) * 3;
      const idxB1 = (r * cols + c1) * 3;
      const ax = (grid[idxA1] - grid[idxA0]) * drScale;
      const ay = (grid[idxA1 + 1] - grid[idxA0 + 1]) * drScale;
      const az = (grid[idxA1 + 2] - grid[idxA0 + 2]) * drScale;
      const bx = (grid[idxB1] - grid[idxB0]) * dcScale;
      const by = (grid[idxB1 + 1] - grid[idxB0 + 1]) * dcScale;
      const bz = (grid[idxB1 + 2] - grid[idxB0 + 2]) * dcScale;
      const cx = ay * bz - az * by;
      const cy = az * bx - ax * bz;
      const cz = ax * by - ay * bx;
      const len = Math.max(Math.hypot(cx, cy, cz), 1e-9);
      const outIdx = (r * cols + c) * 3;
      nrm[outIdx] = cx / len;
      nrm[outIdx + 1] = cy / len;
      nrm[outIdx + 2] = cz / len;
    }
  }
  return nrm;
}
