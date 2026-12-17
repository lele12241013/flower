import {
  ANTHER_COLOR,
  BUTTERFLY_FLAPS,
  BUTTERFLY_SPAN,
  DEW_M,
  DEW_PER_PETAL,
  DOME_CENTER,
  FILAMENT_COLOR,
  INTRO_SECONDS,
  INTRO_TURNS,
  LEAF_COUNT,
  LEAF_DARK,
  LEAF_LIGHT,
  LEAF_M,
  LILY_DEEP,
  LILY_LENGTH,
  LILY_M,
  LILY_PINK,
  LILY_RINGS,
  LILY_SPOT,
  LILY_THROAT,
  LILY_WHITE,
  LOOP_SECONDS,
  MORPHO_BLUE,
  MORPHO_EDGE,
  MORPHO_LIGHT,
  PAPER_DARK,
  PAPER_LIGHT,
  PAPER_M,
  PETAL_WIDTH,
  RIBBON_DARK,
  RIBBON_LIGHT,
  RIBBON_M,
  ROSE_M,
  ROSE_PINK,
  ROSE_PINK_DARK,
  ROSE_SIZE,
  SEED,
  SEPAL_WIDTH,
  STAMEN_M,
  STIGMA_COLOR,
  WING_M,
} from "./config.js";
import {
  bezier,
  clamp,
  cross3,
  direction,
  dot3,
  flowerFrame,
  GOLDEN,
  interp1D,
  mixColor,
  norm3,
  pathLength,
  rad,
  resample,
  RNG,
  sheetNormals,
  smoothstep,
  spreadOrder,
  TAU,
} from "./math.js";

export function concatFloat32(arrays) {
  let total = 0;
  for (const a of arrays) total += a.length;
  const out = new Float32Array(total);
  let off = 0;
  for (const a of arrays) {
    out.set(a, off);
    off += a.length;
  }
  return out;
}

export function concatUint8(arrays) {
  let total = 0;
  for (const a of arrays) total += a.length;
  const out = new Uint8Array(total);
  let off = 0;
  for (const a of arrays) {
    out.set(a, off);
    off += a.length;
  }
  return out;
}

export class Points {
  constructor() {
    this.parts = [];
    this.done = [];
    this.chunks = [];
    this.raw = [];
    this.total = 0;
  }

  add(pos, nrm, color, material, order = null) {
    const n = pos.length / 3;
    if (n === 0) return;
    if (!order) {
      order = new Float32Array(n);
      for (let i = 0; i < n; i++) order[i] = (i * 0.6180339887) % 1.0;
    }
    let colArr;
    if (color.length === 3) {
      colArr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        colArr[i * 3] = color[0];
        colArr[i * 3 + 1] = color[1];
        colArr[i * 3 + 2] = color[2];
      }
    } else {
      colArr = color;
    }
    const matArr = new Uint8Array(n);
    matArr.fill(material);
    this.parts.push({ pos, nrm, color: colArr, material: matArr, order });
  }

  close(axis = [0, 0, 0], hidden = -1.0) {
    this.raw = this.parts.map((p) => p.pos);
    const pos = concatFloat32(this.parts.map((p) => p.pos));
    const nrm = concatFloat32(this.parts.map((p) => p.nrm));
    const color = concatFloat32(this.parts.map((p) => p.color));
    const material = concatUint8(this.parts.map((p) => p.material));
    const order = concatFloat32(this.parts.map((p) => p.order));
    this.parts = [];
    const n = material.length;
    if (n === 0) return;

    const rank = new Int32Array(n);
    for (let i = 0; i < n; i++) rank[i] = i;
    rank.sort((a, b) => order[a] - order[b]);

    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const cx = 0.5 * (minX + maxX);
    const cy = 0.5 * (minY + maxY);
    const cz = 0.5 * (minZ + maxZ);
    let maxR2 = 0;
    for (let i = 0; i < n; i++) {
      const dx = pos[i * 3] - cx;
      const dy = pos[i * 3 + 1] - cy;
      const dz = pos[i * 3 + 2] - cz;
      const r2 = dx * dx + dy * dy + dz * dz;
      if (r2 > maxR2) maxR2 = r2;
    }

    const sPos = new Float32Array(n * 3);
    const sNrm = new Float32Array(n * 3);
    const sCol = new Float32Array(n * 3);
    const sMat = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const r = rank[i];
      sPos[i * 3] = pos[r * 3];
      sPos[i * 3 + 1] = pos[r * 3 + 1];
      sPos[i * 3 + 2] = pos[r * 3 + 2];
      sNrm[i * 3] = nrm[r * 3];
      sNrm[i * 3 + 1] = nrm[r * 3 + 1];
      sNrm[i * 3 + 2] = nrm[r * 3 + 2];
      sCol[i * 3] = color[r * 3];
      sCol[i * 3 + 1] = color[r * 3 + 1];
      sCol[i * 3 + 2] = color[r * 3 + 2];
      sMat[i] = material[r];
    }
    this.done.push({ pos: sPos, nrm: sNrm, color: sCol, material: sMat });
    this.chunks.push([this.total, n, [cx, cy, cz], Math.sqrt(maxR2), axis, hidden]);
    this.total += n;
  }

  build() {
    return {
      pos: concatFloat32(this.done.map((d) => d.pos)),
      nrm: concatFloat32(this.done.map((d) => d.nrm)),
      color: concatFloat32(this.done.map((d) => d.color)),
      material: concatUint8(this.done.map((d) => d.material)),
      chunks: this.chunks,
    };
  }
}

export function tube(path, radius, spacing) {
  const n = Math.max(3, Math.floor(pathLength(path) / spacing));
  const center = resample(path, n);
  const profile = Array.isArray(radius) ? radius : [radius];
  const r = new Float32Array(n);
  let rMax = 0;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : (i / (n - 1)) * (profile.length - 1);
    const lo = Math.floor(t);
    const hi = Math.min(profile.length - 1, lo + 1);
    const val = profile[lo] + (profile[hi] - profile[lo]) * (t - lo);
    r[i] = val;
    if (val > rMax) rMax = val;
  }
  const m = Math.max(6, Math.floor((TAU * rMax) / spacing));
  const pos = new Float32Array(n * m * 3);
  const nrm = new Float32Array(n * m * 3);

  for (let i = 0; i < n; i++) {
    const i0 = i === 0 ? 0 : i - 1;
    const i1 = i === n - 1 ? n - 1 : i + 1;
    const tang = norm3(
      center[i1][0] - center[i0][0],
      center[i1][1] - center[i0][1],
      center[i1][2] - center[i0][2]
    );
    const s0 = cross3(tang, [0.31, 0.22, 0.92]);
    const side = norm3(s0[0], s0[1], s0[2]);
    const up = cross3(side, tang);
    for (let j = 0; j < m; j++) {
      const a = (TAU * j) / m;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const nx = side[0] * ca + up[0] * sa;
      const ny = side[1] * ca + up[1] * sa;
      const nz = side[2] * ca + up[2] * sa;
      const idx = (i * m + j) * 3;
      nrm[idx] = nx;
      nrm[idx + 1] = ny;
      nrm[idx + 2] = nz;
      pos[idx] = center[i][0] + nx * r[i];
      pos[idx + 1] = center[i][1] + ny * r[i];
      pos[idx + 2] = center[i][2] + nz * r[i];
    }
  }
  return { pos, nrm };
}

export function arrange() {
  const rng = new RNG(SEED);
  const lilies = [];
  for (const [count, polar, turn] of LILY_RINGS) {
    for (let k = 0; k < count; k++) {
      lilies.push(
        direction(
          rad(polar + rng.uniform(-3, 3)),
          (TAU * k) / count + rad(turn + rng.uniform(-4, 4))
        )
      );
    }
  }
  const cos93 = Math.cos(rad(93.0));
  const cos030 = Math.cos(0.30);
  const cos042 = Math.cos(0.42);
  const roses = [];
  for (let i = 0; i < 9000; i++) {
    const s = norm3(rng.normal(0, 1), rng.normal(0, 1), rng.normal(0, 1));
    if (s[1] <= cos93) continue;
    let maxDot = -Infinity;
    for (const l of lilies) {
      const d = dot3(s, l);
      if (d > maxDot) maxDot = d;
    }
    if (maxDot >= cos030) continue;
    let ok = true;
    for (const r of roses) {
      if (dot3(s, r) >= cos042) {
        ok = false;
        break;
      }
    }
    if (ok) roses.push(s);
  }
  return { lilies, roses };
}

export function visibleFromOutside(pos, size) {
  const n = pos.length / 3;
  const seen = new Uint8Array(n);
  const views = [[0, 0]];
  for (const polar of [0.45, 0.90, 1.35]) {
    for (let k = 0; k < 10; k++) views.push([polar, (TAU * k) / 10]);
  }
  const xArr = new Float32Array(n);
  const yArr = new Float32Array(n);
  const dArr = new Float32Array(n);

  for (const [polar, azimuth] of views) {
    const axis = direction(polar, azimuth);
    const frame = flowerFrame(axis, 0.0);
    let minX = Infinity, maxX = -Infinity, minY = Infinity;
    for (let i = 0; i < n; i++) {
      const px = pos[i * 3], py = pos[i * 3 + 1], pz = pos[i * 3 + 2];
      const x = px * frame[0][0] + py * frame[0][1] + pz * frame[0][2];
      const depth = px * frame[1][0] + py * frame[1][1] + pz * frame[1][2];
      const y = px * frame[2][0] + py * frame[2][1] + pz * frame[2][2];
      xArr[i] = x;
      yArr[i] = y;
      dArr[i] = depth;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
    }
    const cols = Math.floor((maxX - minX) / size) + 1;
    const cellIdx = new Int32Array(n);
    let maxCell = 0;
    for (let i = 0; i < n; i++) {
      const col = Math.floor((xArr[i] - minX) / size);
      const row = Math.floor((yArr[i] - minY) / size);
      const c = row * cols + col;
      cellIdx[i] = c;
      if (c > maxCell) maxCell = c;
    }
    const top = new Float32Array(maxCell + 1);
    top.fill(-Infinity);
    for (let i = 0; i < n; i++) {
      const c = cellIdx[i];
      if (dArr[i] > top[c]) top[c] = dArr[i];
    }
    for (let i = 0; i < n; i++) {
      if (dArr[i] >= top[cellIdx[i]] - 0.04) seen[i] = 1;
    }
  }
  return seen;
}

export function buildRose(points, axis, light, dark, spin, spacing, lilyDirs, kept) {
  const frame = flowerFrame(axis, spin);
  const ox = DOME_CENTER[0] + axis[0] * 1.60;
  const oy = DOME_CENTER[1] + axis[1] * 1.60;
  const oz = DOME_CENTER[2] + axis[2] * 1.60;
  const petals = 17;
  const c050 = Math.cos(0.50);
  const c018 = Math.cos(0.18);

  for (let k = 0; k < petals; k++) {
    const q = k / (petals - 1);
    const reach = ROSE_SIZE * (0.95 + 0.22 * q);
    const span = 1.35 - 0.50 * q;
    const ns = Math.max(6, Math.floor((0.75 * reach) / spacing));
    const nu = Math.max(6, Math.floor((2 * span * ROSE_SIZE * (0.25 + 0.75 * q)) / spacing));
    const lean = rad(3 + 62 * Math.pow(q, 1.15));
    const sinLean = Math.sin(lean);
    const cosLean = Math.cos(lean);

    const grid = new Float32Array(ns * nu * 3);
    const color = new Float32Array(ns * nu * 3);
    for (let is = 0; is < ns; is++) {
      const s = 0.25 + (0.75 * is) / (ns - 1);
      const curl = 0.55 * q * smoothstep(0.62, 1.0, s);
      const tone = clamp(smoothstep(0.62, 1.0, s) * (0.85 + 0.15 * q) + 0.08 * Math.sin(k * 2.1), 0, 1);
      const baseCol = mixColor(dark, light, tone);
      for (let iu = 0; iu < nu; iu++) {
        const u = -1 + (2 * iu) / (nu - 1);
        const edge = 1.0 - 0.20 * Math.pow(Math.abs(u), 2.6);
        let radius = 0.035 + 0.11 * q + reach * s * edge * sinLean * 0.80 + 0.11 * curl;
        radius += 0.03 * u * (1 - 0.4 * q);
        const height = reach * s * edge * cosLean * (1.0 - 0.12 * q) - 0.09 * curl + 0.06 * (1 - q);
        const angle = GOLDEN * k + u * span;
        const lx = radius * Math.cos(angle);
        const ly = height;
        const lz = radius * Math.sin(angle);
        const px = ox + lx * frame[0][0] + ly * frame[1][0] + lz * frame[2][0];
        const py = oy + lx * frame[0][1] + ly * frame[1][1] + lz * frame[2][1];
        const pz = oz + lx * frame[0][2] + ly * frame[1][2] + lz * frame[2][2];
        const idx = (is * nu + iu) * 3;
        grid[idx] = px;
        grid[idx + 1] = py;
        grid[idx + 2] = pz;

        const dir = norm3(px - DOME_CENTER[0], py - DOME_CENTER[1], pz - DOME_CENTER[2]);
        let cover = -Infinity;
        for (const ld of lilyDirs) {
          const d = dot3(dir, ld);
          if (d > cover) cover = d;
        }
        const shade =
          (1.0 - 0.28 * smoothstep(c050, c018, cover)) *
          (1.0 - 0.45 * smoothstep(0.70, 1.22, radius / ROSE_SIZE));
        color[idx] = baseCol[0] * shade;
        color[idx + 1] = baseCol[1] * shade;
        color[idx + 2] = baseCol[2] * shade;
      }
    }
    const nrm = sheetNormals(grid, ns, nu);
    const order = spreadOrder(ns, nu);
    if (!kept) {
      points.add(grid, nrm, color, ROSE_M, order);
    } else {
      const keep = kept[k];
      let count = 0;
      for (let i = 0; i < keep.length; i++) if (keep[i]) count++;
      const fPos = new Float32Array(count * 3);
      const fNrm = new Float32Array(count * 3);
      const fCol = new Float32Array(count * 3);
      const fOrd = new Float32Array(count);
      let j = 0;
      for (let i = 0; i < keep.length; i++) {
        if (!keep[i]) continue;
        fPos[j * 3] = grid[i * 3];
        fPos[j * 3 + 1] = grid[i * 3 + 1];
        fPos[j * 3 + 2] = grid[i * 3 + 2];
        fNrm[j * 3] = nrm[i * 3];
        fNrm[j * 3 + 1] = nrm[i * 3 + 1];
        fNrm[j * 3 + 2] = nrm[i * 3 + 2];
        fCol[j * 3] = color[i * 3];
        fCol[j * 3 + 1] = color[i * 3 + 1];
        fCol[j * 3 + 2] = color[i * 3 + 2];
        fOrd[j] = order[i];
        j++;
      }
      points.add(fPos, fNrm, fCol, ROSE_M, fOrd);
    }
  }
  points.close(axis, -0.60);
}

export function roseVisibility(spacing) {
  const sample = new Points();
  const up = [0, 1, 0];
  buildRose(sample, up, ROSE_PINK, ROSE_PINK_DARK, 0.0, spacing, [up], null);
  const allPos = concatFloat32(sample.raw);
  const seen = visibleFromOutside(allPos, spacing * 2.0);
  const parts = [];
  let off = 0;
  for (const r of sample.raw) {
    const len = r.length / 3;
    parts.push(seen.subarray(off, off + len));
    off += len;
  }
  return parts;
}

export function buildLeaves(points, rng, spacing, roseDirs, lilyDirs) {
  const count = Math.floor((TAU * 2 * 1.56 * 1.56) / Math.pow(1.3 * spacing, 2));
  const c020 = Math.cos(0.20);
  const c036 = Math.cos(0.36);

  const buckets = roseDirs.map(() => ({ pos: [], nrm: [], col: [] }));
  for (let i = 0; i < count; i++) {
    const height = 1.0 - (2.0 * (i + 0.5)) / count;
    if (height <= -0.37) continue;
    const turn = GOLDEN * i;
    const ring = Math.sqrt(1.0 - height * height);
    const dx = ring * Math.sin(turn);
    const dy = height;
    const dz = ring * Math.cos(turn);
    const az = Math.atan2(dx, dz);
    const polar = Math.acos(dy);
    const tone = 0.28 + 0.22 * Math.sin(9 * az + 14 * polar) * Math.sin(17 * polar - 4 * az);
    const col = mixColor(LEAF_DARK, LEAF_LIGHT, tone);

    let bestK = 0;
    let bestD = -Infinity;
    for (let k = 0; k < roseDirs.length; k++) {
      const d = dx * roseDirs[k][0] + dy * roseDirs[k][1] + dz * roseDirs[k][2];
      if (d > bestD) {
        bestD = d;
        bestK = k;
      }
    }
    if (bestD < c020) {
      const b = buckets[bestK];
      b.pos.push(DOME_CENTER[0] + dx * 1.56, DOME_CENTER[1] + dy * 1.56, DOME_CENTER[2] + dz * 1.56);
      b.nrm.push(dx, dy, dz);
      b.col.push(col[0] * 0.6, col[1] * 0.6, col[2] * 0.6);
    }
  }
  for (let k = 0; k < roseDirs.length; k++) {
    const b = buckets[k];
    points.add(new Float32Array(b.pos), new Float32Array(b.nrm), new Float32Array(b.col), LEAF_M);
    points.close(roseDirs[k], -0.45);
  }

  for (let k = 0; k < LEAF_COUNT; k++) {
    const azimuth = (TAU * (k + rng.uniform(-0.3, 0.3))) / LEAF_COUNT;
    const axis = direction(rad(rng.uniform(58, 86)), azimuth);
    let maxL = -Infinity;
    for (const ld of lilyDirs) {
      const d = dot3(ld, axis);
      if (d > maxL) maxL = d;
    }
    if (maxL > c036) continue;
    const s0 = cross3(axis, [0, 1, 0]);
    let side = norm3(s0[0], s0[1], s0[2]);
    const cAx = cross3(axis, side);
    const uRnd = rng.uniform(-0.5, 0.5);
    side = norm3(side[0] + uRnd * cAx[0], side[1] + uRnd * cAx[1], side[2] + uRnd * cAx[2]);
    const back = cross3(side, axis);
    const length = rng.uniform(0.95, 1.25);
    const width = rng.uniform(0.13, 0.19);
    const ns = Math.max(8, Math.floor(length / spacing));
    const nv = Math.max(5, Math.floor((2 * width) / spacing));
    const grid = new Float32Array(ns * nv * 3);
    const col = new Float32Array(ns * nv * 3);
    const toneJitter = rng.uniform(-0.1, 0.1);
    for (let is = 0; is < ns; is++) {
      const s = is / (ns - 1);
      const w = width * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.8)), 0.8);
      for (let iv = 0; iv < nv; iv++) {
        const v = -1 + (2 * iv) / (nv - 1);
        const aOff = 1.45 + length * s;
        const sOff = w * v;
        const bOff = 0.22 * s * s + 0.05 * Math.abs(v);
        const idx = (is * nv + iv) * 3;
        grid[idx] = DOME_CENTER[0] + axis[0] * aOff + side[0] * sOff + back[0] * bOff;
        grid[idx + 1] = DOME_CENTER[1] + axis[1] * aOff + side[1] * sOff + back[1] * bOff;
        grid[idx + 2] = DOME_CENTER[2] + axis[2] * aOff + side[2] * sOff + back[2] * bOff;
        const tone = clamp(0.35 + 0.45 * s - 0.35 * Math.exp(-Math.pow(v / 0.22, 2)) + toneJitter, 0, 1);
        const c = mixColor(LEAF_DARK, LEAF_LIGHT, tone);
        col[idx] = c[0];
        col[idx + 1] = c[1];
        col[idx + 2] = c[2];
      }
    }
    points.add(grid, sheetNormals(grid, ns, nv), col, LEAF_M, spreadOrder(ns, nv));
    points.close();
  }
}

export function buildPaper(points, spacing) {
  const stops = [0.0, 0.10, 0.16, 0.50, 0.78, 1.0, 1.2];
  const radii = [0.95, 0.42, 0.36, 1.34, 2.16, 2.76, 3.18];
  const heights = [-5.15, -4.42, -4.10, -2.10, -0.80, 0.02, 0.52];
  const layers = [
    [5, 0.2, 0.0],
    [6, 0.75, 0.09],
  ];

  for (let layer = 0; layer < 2; layer++) {
    const [corners, turn, gap] = layers[layer];
    const na = Math.floor((TAU * 2.5) / spacing);
    const ns = Math.floor(6.4 / spacing);
    const grid = new Float32Array(ns * na * 3);
    const col = new Float32Array(ns * na * 3);
    const qArr = new Float32Array(ns * na);
    const keep = new Uint8Array(ns * na);
    const order = spreadOrder(ns, na);
    const aArr = new Float32Array(na);

    for (let ia = 0; ia < na; ia++) {
      aArr[ia] = (TAU * ia) / na;
    }

    for (let is = 0; is < ns; is++) {
      const s = is / (ns - 1);
      const rimMix = 0.75 * smoothstep(0.975, 0.99, s);
      const sBoost = 0.22 * smoothstep(0.35, 1.0, s);
      for (let ia = 0; ia < na; ia++) {
        const a = aArr[ia];
        const wedge = Math.abs((((a / TAU) * corners + turn) % 1.0) * 2 - 1);
        const q = s * (0.84 + (0.25 - 0.05 * layer) * Math.pow(wedge, 1.2));
        const fold = Math.sin(a * corners * 3 + 1.4 * layer) + 0.5 * Math.sin(a * corners * 5 + 2.0);
        let r = interp1D(q, stops, radii) + gap * smoothstep(0.2, 0.8, q);
        r *= 1 + 0.040 * fold * smoothstep(0.02, 0.35, q) * (1 - 0.45 * q) + 0.05 * fold * smoothstep(0.12, 0.0, q);
        const y = interp1D(q, stops, heights) - 0.10 * layer * smoothstep(0.3, 0.9, q);

        const cell = is * na + ia;
        qArr[cell] = q;
        keep[cell] = (order[cell] * 7.0) % 1.0 < (1.15 * r) / 2.9 ? 1 : 0;

        const idx = cell * 3;
        grid[idx] = r * Math.sin(a);
        grid[idx + 1] = y;
        grid[idx + 2] = r * Math.cos(a);

        const tone = clamp(0.62 + 0.10 * fold + sBoost - 0.45 * Math.exp(-Math.pow((q - 0.14) / 0.06, 2)), 0, 1);
        let c = mixColor(PAPER_DARK, PAPER_LIGHT, tone);
        c = mixColor(c, [255, 226, 232], rimMix);
        col[idx] = c[0];
        col[idx + 1] = c[1];
        col[idx + 2] = c[2];
      }
    }

    const nrm = sheetNormals(grid, ns, na);
    const rowSplits = 14;
    const colSplits = 24;
    for (let rs = 0; rs < rowSplits; rs++) {
      const r0 = Math.floor((rs * ns) / rowSplits);
      const r1 = Math.floor(((rs + 1) * ns) / rowSplits);
      for (let cs = 0; cs < colSplits; cs++) {
        const c0 = Math.floor((cs * na) / colSplits);
        const c1 = Math.floor(((cs + 1) * na) / colSplits);

        let cnt = 0;
        let qSum = 0;
        let qN = 0;
        for (let r = r0; r < r1; r++) {
          for (let c = c0; c < c1; c++) {
            const cell = r * na + c;
            qSum += qArr[cell];
            qN++;
            if (keep[cell]) cnt++;
          }
        }
        if (cnt > 0) {
          const fPos = new Float32Array(cnt * 3);
          const fNrm = new Float32Array(cnt * 3);
          const fCol = new Float32Array(cnt * 3);
          const fOrd = new Float32Array(cnt);
          let j = 0;
          for (let r = r0; r < r1; r++) {
            for (let c = c0; c < c1; c++) {
              const cell = r * na + c;
              if (!keep[cell]) continue;
              fPos[j * 3] = grid[cell * 3];
              fPos[j * 3 + 1] = grid[cell * 3 + 1];
              fPos[j * 3 + 2] = grid[cell * 3 + 2];
              fNrm[j * 3] = nrm[cell * 3];
              fNrm[j * 3 + 1] = nrm[cell * 3 + 1];
              fNrm[j * 3 + 2] = nrm[cell * 3 + 2];
              fCol[j * 3] = col[cell * 3];
              fCol[j * 3 + 1] = col[cell * 3 + 1];
              fCol[j * 3 + 2] = col[cell * 3 + 2];
              fOrd[j] = order[cell];
              j++;
            }
          }
          points.add(fPos, fNrm, fCol, PAPER_M, fOrd);
          let aSum = 0;
          for (let c = c0; c < c1; c++) aSum += aArr[c];
          const middle = aSum / (c1 - c0);
          const inner = qSum / qN < 0.70;
          points.close(inner ? [Math.sin(middle), 0, Math.cos(middle)] : [0, 0, 0], -0.15);
        }
      }
    }
  }
}

export function buildRibbon(points, spacing) {
  const na = Math.floor((TAU * 0.5) / spacing);
  const nh = Math.max(6, Math.floor(0.34 / spacing));
  const band = new Float32Array(nh * na * 3);
  const bCol = new Float32Array(nh * na * 3);
  for (let ih = 0; ih < nh; ih++) {
    const h = -1 + (2 * ih) / (nh - 1);
    const r = 0.44 + 0.03 * Math.cos(h * 2.5);
    const tone = 0.80 + 0.2 * Math.sin(h * 9);
    const c = mixColor(RIBBON_DARK, RIBBON_LIGHT, tone);
    for (let ia = 0; ia < na; ia++) {
      const a = (TAU * ia) / na;
      const idx = (ih * na + ia) * 3;
      band[idx] = r * Math.sin(a);
      band[idx + 1] = -4.22 + 0.17 * h;
      band[idx + 2] = r * Math.cos(a);
      bCol[idx] = c[0];
      bCol[idx + 1] = c[1];
      bCol[idx + 2] = c[2];
    }
  }
  points.add(band, sheetNormals(band, nh, na), bCol, RIBBON_M, spreadOrder(nh, na));

  const front = [0.0, -4.20, 0.52];
  for (const sign of [-1, 1]) {
    const loop = bezier([[0, 0, 0], [sign * 0.85, 0.80, 0.16], [sign * 1.45, -0.25, 0.20], [0, 0, 0.10]], 60);
    const tail = bezier([[0, 0, 0.05], [sign * 0.20, -0.35, 0.22], [sign * 0.28, -0.75, 0.20], [sign * 0.62, -1.22, 0.30]], 40);
    for (const [path, width, isLoop] of [
      [loop, 0.17, true],
      [tail, 0.13, false],
    ]) {
      const n = Math.floor(pathLength(path) / spacing);
      const center = resample(path, n);
      const nv = Math.max(6, Math.floor((2 * width) / spacing));
      const grid = new Float32Array(n * nv * 3);
      const col = new Float32Array(n * nv * 3);
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const i0 = i === 0 ? 0 : i - 1;
        const i1 = i === n - 1 ? n - 1 : i + 1;
        const grad = [
          center[i1][0] - center[i0][0],
          center[i1][1] - center[i0][1],
          center[i1][2] - center[i0][2],
        ];
        const f0 = cross3(grad, [0, 0, 1]);
        const flat = norm3(f0[0], f0[1], f0[2]);
        const across = norm3(0.75 * flat[0], 0.75 * flat[1], 0.75 * flat[2] + 0.66);
        const pinch = isLoop ? smoothstep(1.0, 0.7, t) : 1.0;
        const w = width * (0.35 + 0.65 * smoothstep(0, 0.3, t) * pinch);
        for (let iv = 0; iv < nv; iv++) {
          const v = -1 + (2 * iv) / (nv - 1);
          const idx = (i * nv + iv) * 3;
          grid[idx] = front[0] + center[i][0] + across[0] * w * v;
          grid[idx + 1] = front[1] + center[i][1] + across[1] * w * v;
          grid[idx + 2] = front[2] + center[i][2] + across[2] * w * v;
          const tone = clamp(0.55 + 0.45 * Math.abs(v) + 0.2 * Math.sin(5 * t), 0, 1);
          const c = mixColor(RIBBON_DARK, RIBBON_LIGHT, tone);
          col[idx] = c[0];
          col[idx + 1] = c[1];
          col[idx + 2] = c[2];
        }
      }
      points.add(grid, sheetNormals(grid, n, nv), col, RIBBON_M, spreadOrder(n, nv));
    }
  }

  const rng1 = new RNG(1);
  const ballPos = new Float32Array(900 * 3);
  const ballNrm = new Float32Array(900 * 3);
  for (let i = 0; i < 900; i++) {
    const b = norm3(rng1.normal(0, 1), rng1.normal(0, 1), rng1.normal(0, 1));
    ballNrm[i * 3] = b[0];
    ballNrm[i * 3 + 1] = b[1];
    ballNrm[i * 3 + 2] = b[2];
    ballPos[i * 3] = front[0] + b[0] * 0.13;
    ballPos[i * 3 + 1] = front[1] + b[1] * 0.15;
    ballPos[i * 3 + 2] = front[2] + 0.08 + b[2] * 0.11;
  }
  points.add(ballPos, ballNrm, RIBBON_LIGHT, RIBBON_M);
  points.close();
}

export class Lilies {
  static STEPS = 320;

  constructor(axes, spacing) {
    const rng = new RNG(SEED + 2);
    this.count = axes.length;
    this.frames = axes.map((a) => flowerFrame(a, rng.uniform(0, TAU)));
    this.origins = axes.map((a) => [
      DOME_CENTER[0] + a[0] * 1.80,
      DOME_CENTER[1] + a[1] * 1.80,
      DOME_CENTER[2] + a[2] * 1.80,
    ]);
    this.size = new Float32Array(this.count);
    this.offset = new Float32Array(this.count);
    for (let i = 0; i < this.count; i++) {
      this.size[i] = rng.uniform(0.95, 1.06);
      this.offset[i] = rng.uniform(0, TAU);
    }

    const lilyList = [];
    const rowList = [];
    const stepList = [];
    const cosPhiList = [];
    const sinPhiList = [];
    const acrossList = [];
    const liftList = [];
    const tiltVList = [];
    const tiltSList = [];
    const colorList = [];
    const matList = [];

    this.chunks = [];
    let start = 0;

    for (let lily = 0; lily < this.count; lily++) {
      const axis = axes[lily];
      const parts = [];
      for (let k = 0; k < 6; k++) {
        parts.push(this._petal(lily, k, rng, spacing));
        parts.push(this._dew(lily, k, rng, spacing));
      }
      let total = 0;
      for (const p of parts) total += p.n;
      const allOrder = new Float32Array(total);
      let off = 0;
      for (const p of parts) {
        allOrder.set(p.order, off);
        off += p.n;
      }
      const rank = new Int32Array(total);
      for (let i = 0; i < total; i++) rank[i] = i;
      rank.sort((a, b) => allOrder[a] - allOrder[b]);

      const merged = {
        lily: new Int32Array(total),
        row: new Int32Array(total),
        step: new Int32Array(total),
        phi: new Float32Array(total),
        across: new Float32Array(total),
        lift: new Float32Array(total),
        tiltV: new Float32Array(total),
        tiltS: new Float32Array(total),
        color: new Float32Array(total * 3),
        material: new Uint8Array(total),
      };
      // Flatten parts first then reorder by rank
      const tmp = {
        lily: new Int32Array(total),
        row: new Int32Array(total),
        step: new Int32Array(total),
        phi: new Float32Array(total),
        across: new Float32Array(total),
        lift: new Float32Array(total),
        tiltV: new Float32Array(total),
        tiltS: new Float32Array(total),
        color: new Float32Array(total * 3),
        material: new Uint8Array(total),
      };
      off = 0;
      for (const p of parts) {
        tmp.lily.set(p.lily, off);
        tmp.row.set(p.row, off);
        tmp.step.set(p.step, off);
        tmp.phi.set(p.phi, off);
        tmp.across.set(p.across, off);
        tmp.lift.set(p.lift, off);
        tmp.tiltV.set(p.tiltV, off);
        tmp.tiltS.set(p.tiltS, off);
        tmp.color.set(p.color, off * 3);
        tmp.material.set(p.material, off);
        off += p.n;
      }
      const cosP = new Float32Array(total);
      const sinP = new Float32Array(total);
      for (let i = 0; i < total; i++) {
        const r = rank[i];
        merged.lily[i] = tmp.lily[r];
        merged.row[i] = tmp.row[r];
        merged.step[i] = tmp.step[r];
        const ph = tmp.phi[r];
        cosP[i] = Math.cos(ph);
        sinP[i] = Math.sin(ph);
        merged.across[i] = tmp.across[r];
        merged.lift[i] = tmp.lift[r];
        merged.tiltV[i] = tmp.tiltV[r];
        merged.tiltS[i] = tmp.tiltS[r];
        merged.color[i * 3] = tmp.color[r * 3];
        merged.color[i * 3 + 1] = tmp.color[r * 3 + 1];
        merged.color[i * 3 + 2] = tmp.color[r * 3 + 2];
        merged.material[i] = tmp.material[r];
      }

      lilyList.push(merged.lily);
      rowList.push(merged.row);
      stepList.push(merged.step);
      cosPhiList.push(cosP);
      sinPhiList.push(sinP);
      acrossList.push(merged.across);
      liftList.push(merged.lift);
      tiltVList.push(merged.tiltV);
      tiltSList.push(merged.tiltS);
      colorList.push(merged.color);
      matList.push(merged.material);

      const o = this.origins[lily];
      this.chunks.push([start, total, [o[0] + axis[0] * 0.45, o[1] + axis[1] * 0.45, o[2] + axis[2] * 0.45], 1.30, axis, -0.75]);
      start += total;
    }

    this.petals = start;
    this.lily = this._concatInt32(lilyList);
    this.row = this._concatInt32(rowList);
    this.step = this._concatInt32(stepList);
    this.cosPhi = concatFloat32(cosPhiList);
    this.sinPhi = concatFloat32(sinPhiList);
    this.across = concatFloat32(acrossList);
    this.lift = concatFloat32(liftList);
    this.tiltV = concatFloat32(tiltVList);
    this.tiltS = concatFloat32(tiltSList);

    const stamen = this._stamens(spacing * 1.35);
    this.stamenPos = stamen.pos;
    this.stamenNrm = stamen.nrm;
    this.stamenCount = stamen.material.length;

    for (let lily = 0; lily < this.count; lily++) {
      const o = this.origins[lily];
      const axis = axes[lily];
      this.chunks.push([start, this.stamenCount, [o[0] + axis[0] * 0.45, o[1] + axis[1] * 0.45, o[2] + axis[2] * 0.45], 0.70, axis, -0.75]);
      start += this.stamenCount;
    }

    const pColor = concatFloat32(colorList);
    const pMat = concatUint8(matList);
    this.color = new Float32Array(pColor.length + this.count * stamen.color.length);
    this.color.set(pColor, 0);
    for (let i = 0; i < this.count; i++) {
      this.color.set(stamen.color, pColor.length + i * stamen.color.length);
    }

    this.material = new Uint8Array(pMat.length + this.count * this.stamenCount);
    this.material.set(pMat, 0);
    for (let i = 0; i < this.count; i++) {
      this.material.set(stamen.material, pMat.length + i * this.stamenCount);
    }

    this.owner = new Int32Array(this.petals + this.count * this.stamenCount);
    this.owner.set(this.lily, 0);
    for (let i = 0; i < this.count; i++) {
      this.owner.fill(i, this.petals + i * this.stamenCount, this.petals + (i + 1) * this.stamenCount);
    }
  }

  _concatInt32(arrays) {
    let total = 0;
    for (const a of arrays) total += a.length;
    const out = new Int32Array(total);
    let off = 0;
    for (const a of arrays) {
      out.set(a, off);
      off += a.length;
    }
    return out;
  }

  _surface(s, v, width, wavePhase) {
    const shape = Math.pow(Math.max(Math.sin(Math.PI * Math.pow(0.07 + 0.93 * s, 0.95)), 0.0), 0.80);
    const signV = v > 0 ? 1 : v < 0 ? -1 : 0;
    const wave = 17 * s + wavePhase + 1.2 * signV;
    let lift = ((0.17 * v * v - 0.055 * Math.exp(-Math.pow(v / 0.16, 2))) * shape * width) / 0.29;
    lift += 0.050 * Math.sin(wave) * Math.pow(Math.abs(v), 2.5) * shape;
    const tiltV = -(
      0.80 * v +
      0.55 * signV * Math.exp(-Math.pow((Math.abs(v) - 0.12) / 0.14, 2)) +
      0.10 * Math.sin(v * 30.0) * (1 - v * v)
    );
    const tiltS = -0.48 * Math.cos(wave) * Math.pow(Math.abs(v), 2.5);
    return [shape, lift, tiltV, tiltS];
  }

  _petalColor(s, v) {
    const signV = v > 0 ? 1 : v < 0 ? -1 : 0;
    const edge = 0.80 + 0.06 * Math.sin(23 * s + 2.0 * signV) - 0.22 * smoothstep(0.55, 1.0, s);
    const blush = smoothstep(edge + 0.14, edge - 0.40, Math.abs(v)) * (0.25 + 0.75 * smoothstep(1.04, 0.62, s));
    let color = mixColor(LILY_WHITE, LILY_PINK, blush);
    const heart = Math.exp(-Math.pow(v / (0.46 - 0.22 * s), 2)) * smoothstep(1.02, 0.50, s);
    color = mixColor(color, LILY_DEEP, 0.80 * heart);
    const vein = 0.5 + 0.5 * Math.cos(v * 30.0 * (1.0 - 0.15 * s));
    color = mixColor(color, LILY_DEEP, 0.20 * vein * vein * vein * blush);
    const rib = Math.exp(-Math.pow(v / 0.055, 2)) * smoothstep(0.95, 0.60, s);
    color = mixColor(color, LILY_WHITE, 0.28 * rib);
    const nectar = smoothstep(0.30, 0.12, s) * Math.exp(-Math.pow(v / 0.30, 2));
    color = mixColor(color, LILY_WHITE, 0.55 * smoothstep(0.26, 0.10, s));
    color = mixColor(color, LILY_THROAT, nectar);
    const shade = 0.60 + 0.40 * smoothstep(0.0, 0.20, s);
    return [color[0] * shade, color[1] * shade, color[2] * shade];
  }

  _petal(lily, k, rng, spacing) {
    const kind = k % 2;
    const width = kind ? SEPAL_WIDTH : PETAL_WIDTH;
    this.wavePhase = rng.uniform(0, TAU);
    const ns = Math.floor(LILY_LENGTH / spacing);
    const nv = Math.max(7, Math.floor((2 * width) / spacing));
    const n = ns * nv;
    const order = spreadOrder(ns, nv);

    const freckles = kind ? 30 : 46;
    const fs = new Float32Array(freckles);
    const fv = new Float32Array(freckles);
    const fsize = new Float32Array(freckles);
    for (let f = 0; f < freckles; f++) {
      fs[f] = 0.16 + 0.48 * Math.pow(rng.random(), 0.9);
      fv[f] = rng.uniform(-0.70, 0.70);
      fsize[f] = rng.uniform(0.010, 0.018);
    }

    const sArr = new Float32Array(n);
    const across = new Float32Array(n);
    const lift = new Float32Array(n);
    const tiltV = new Float32Array(n);
    const tiltS = new Float32Array(n);
    const color = new Float32Array(n * 3);

    for (let is = 0; is < ns; is++) {
      const s = is / (ns - 1);
      for (let iv = 0; iv < nv; iv++) {
        const v = -1 + (2 * iv) / (nv - 1);
        const i = is * nv + iv;
        const [shape, lf, tv, ts] = this._surface(s, v, width, this.wavePhase);
        let col = this._petalColor(s, v);

        let peak = 0;
        let bestDs = 0;
        let bestDv = 0;
        let bestSz = 1;
        for (let f = 0; f < freckles; f++) {
          const ds = ((s - fs[f]) * LILY_LENGTH) / 1.5;
          const dv = (v - fv[f]) * width;
          const sz = fsize[f];
          const b = Math.exp(-(ds * ds + dv * dv) / (sz * sz));
          if (b > peak) {
            peak = b;
            bestDs = ds;
            bestDv = dv;
            bestSz = sz;
          }
        }
        sArr[i] = s;
        across[i] = v * shape * width;
        lift[i] = lf + 0.014 * peak;
        tiltV[i] = tv + (0.9 * peak * bestDv) / bestSz;
        tiltS[i] = ts + (0.9 * peak * bestDs) / bestSz;
        col = mixColor(col, LILY_SPOT, 0.92 * Math.min(1.25 * peak, 1.0));
        color[i * 3] = col[0];
        color[i * 3 + 1] = col[1];
        color[i * 3 + 2] = col[2];
      }
    }
    return this._fields(lily, k, sArr, across, lift, tiltV, tiltS, color, LILY_M, order);
  }

  _dew(lily, k, rng, spacing) {
    const width = k % 2 ? SEPAL_WIDTH : PETAL_WIDTH;
    const atS = new Float32Array(DEW_PER_PETAL);
    const atV = new Float32Array(DEW_PER_PETAL);
    const radius = new Float32Array(DEW_PER_PETAL);
    for (let d = 0; d < DEW_PER_PETAL; d++) atS[d] = rng.uniform(0.34, 0.90);
    for (let d = 0; d < DEW_PER_PETAL; d++) atV[d] = rng.uniform(-0.75, 0.75);
    for (let d = 0; d < DEW_PER_PETAL; d++) radius[d] = rng.uniform(0.016, 0.034);

    const nGrid = Math.max(5, Math.floor((2 * 0.034) / (spacing * 0.8)));
    const ab = [];
    for (let ia = 0; ia < nGrid; ia++) {
      const a = -1 + (2 * ia) / (nGrid - 1);
      for (let ib = 0; ib < nGrid; ib++) {
        const b = -1 + (2 * ib) / (nGrid - 1);
        if (Math.hypot(a, b) <= 1.0) ab.push([a, b]);
      }
    }
    const n = DEW_PER_PETAL * ab.length;
    const sArr = new Float32Array(n);
    const across = new Float32Array(n);
    const lift = new Float32Array(n);
    const tiltV = new Float32Array(n);
    const tiltS = new Float32Array(n);
    const color = new Float32Array(n * 3);
    const order = new Float32Array(n);

    let idx = 0;
    for (let d = 0; d < DEW_PER_PETAL; d++) {
      const [shape, lf] = this._surface(atS[d], atV[d], width, this.wavePhase);
      const baseCol = this._petalColor(atS[d], atV[d]);
      for (const [a, b] of ab) {
        const dome = Math.sqrt(Math.max(1.0 - a * a - b * b, 0.0));
        sArr[idx] = clamp(atS[d] + (a * radius[d]) / LILY_LENGTH, 0, 1);
        across[idx] = atV[d] * shape * width + b * radius[d];
        lift[idx] = lf + 0.008 + 0.75 * radius[d] * dome;
        tiltV[idx] = 1.1 * b;
        tiltS[idx] = 1.1 * a;
        const c = mixColor(baseCol, [255, 250, 255], 0.12 + 0.50 * smoothstep(0.2, 1.0, -a));
        const shade = 0.74 + 0.26 * dome;
        color[idx * 3] = c[0] * shade;
        color[idx * 3 + 1] = c[1] * shade;
        color[idx * 3 + 2] = c[2] * shade;
        order[idx] = idx / n;
        idx++;
      }
    }
    return this._fields(lily, k, sArr, across, lift, tiltV, tiltS, color, DEW_M, order);
  }

  _fields(lily, k, s, across, lift, tiltV, tiltS, color, material, order) {
    const n = s.length;
    const lilyArr = new Int32Array(n).fill(lily);
    const rowArr = new Int32Array(n).fill(lily * 2 + (k % 2));
    const stepArr = new Int32Array(n);
    for (let i = 0; i < n; i++) stepArr[i] = Math.round(s[i] * Lilies.STEPS);
    const phiArr = new Float32Array(n).fill((TAU * k) / 6);
    const matArr = new Uint8Array(n).fill(material);
    return { n, lily: lilyArr, row: rowArr, step: stepArr, phi: phiArr, across, lift, tiltV, tiltS, color, material: matArr, order };
  }

  _stamens(spacing) {
    const points = new Points();
    const up = [0, 1, 0];
    for (let k = 0; k < 7; k++) {
      const angle = (TAU * (k + 0.5)) / 6;
      const isPistil = k === 6;
      const out = [Math.cos(angle), 0, Math.sin(angle)];
      const reach = isPistil ? 0.90 : 0.72;
      const spread = isPistil ? 0.14 : 0.46;
      const path = bezier(
        [
          [0, 0.05, 0],
          [out[0] * 0.17 * spread, reach * 0.4, out[2] * 0.17 * spread],
          [out[0] * 0.38 * spread, reach * 0.8, out[2] * 0.38 * spread],
          [out[0] * spread, reach, out[2] * spread],
        ],
        24
      );
      const radius = isPistil ? [0.022, 0.018, 0.020] : [0.018, 0.013, 0.009];
      const t = tube(path, radius, spacing * 0.8);
      points.add(t.pos, t.nrm, FILAMENT_COLOR, STAMEN_M);
      if (isPistil) {
        const rng2 = new RNG(2);
        const bPos = new Float32Array(900 * 3);
        const bNrm = new Float32Array(900 * 3);
        const end = path[path.length - 1];
        for (let i = 0; i < 900; i++) {
          const b = norm3(rng2.normal(0, 1), rng2.normal(0, 1), rng2.normal(0, 1));
          const lobes = 1.0 + 0.22 * Math.cos(3 * Math.atan2(b[2], b[0]));
          bNrm[i * 3] = b[0];
          bNrm[i * 3 + 1] = b[1];
          bNrm[i * 3 + 2] = b[2];
          bPos[i * 3] = end[0] + b[0] * 0.058 * lobes;
          bPos[i * 3 + 1] = end[1] + b[1] * 0.035 * lobes;
          bPos[i * 3 + 2] = end[2] + b[2] * 0.058 * lobes;
        }
        points.add(bPos, bNrm, STIGMA_COLOR, STAMEN_M);
      } else {
        const tang = cross3(up, out);
        const end = path[path.length - 1];
        const bar = [];
        for (let i = 0; i < 14; i++) {
          const a = -1 + (2 * i) / 13;
          bar.push([
            end[0] + 0.100 * a * tang[0],
            end[1] - 0.030 * a * a,
            end[2] + 0.100 * a * tang[2],
          ]);
        }
        const bt = tube(bar, [0.016, 0.036, 0.040, 0.036, 0.016], spacing * 0.7);
        points.add(bt.pos, bt.nrm, ANTHER_COLOR, STAMEN_M);
      }
    }
    points.close();
    return points.build();
  }

  curves(bloom) {
    const steps = Lilies.STEPS;
    const knots = [0, 0.2, 0.4, 0.6, 0.8, 1.0];
    const closedDeg = [24, 14, 4, -4, -10, -15];
    const open0Deg = [22, 38, 56, 76, 108, 158];
    const open1Deg = [26, 43, 64, 88, 124, 176];
    const cols = steps + 1;
    const rows = this.count * 2;
    const sin = new Float32Array(rows * cols);
    const cos = new Float32Array(rows * cols);
    const r = new Float32Array(rows * cols);
    const h = new Float32Array(rows * cols);
    const step = LILY_LENGTH / steps;

    for (let lily = 0; lily < this.count; lily++) {
      const bl = bloom[lily];
      for (let kind = 0; kind < 2; kind++) {
        const openDeg = kind ? open1Deg : open0Deg;
        const rowOff = (lily * 2 + kind) * cols;
        let rAcc = 0.05;
        let hAcc = 0.0;
        for (let st = 0; st <= steps; st++) {
          const s = st / steps;
          const cl = interp1D(s, knots, closedDeg);
          const op = interp1D(s, knots, openDeg);
          const th = rad(cl + (op - cl) * bl);
          const sn = Math.sin(th);
          const cs = Math.cos(th);
          sin[rowOff + st] = sn;
          cos[rowOff + st] = cs;
          rAcc += sn * step;
          hAcc += cs * step;
          r[rowOff + st] = Math.max(rAcc, 0.01);
          h[rowOff + st] = hAcc;
        }
      }
    }
    return { sin, cos, r, h, bloom };
  }
}

export class Butterfly {
  constructor(spacing) {
    const half = BUTTERFLY_SPAN / 2;
    const step = (spacing * 0.75) / half;
    const wingPts = [];
    const wingCols = [];
    const foreX = [-12, 2, 22, 42, 58, 72];
    const foreY = [0.40, 0.74, 0.96, 1.08, 0.80, 0.0];
    const hindX = [-84, -70, -48, -28, -8, 6];
    const hindY = [0.0, 0.55, 0.80, 0.80, 0.66, 0.0];

    for (let x = -1.1; x < 1.1; x += step) {
      if (x <= 0) continue;
      for (let z = -1.1; z < 1.1; z += step) {
        const r = Math.hypot(x, z);
        const a = (Math.atan2(z, x) * 180) / Math.PI;
        const fore = a >= -12 && a <= 72 ? interp1D(a, foreX, foreY) : 0;
        const hind = a >= -84 && a <= 6 ? interp1D(a, hindX, hindY) : 0;
        const limit = Math.max(fore, hind);
        if (r < limit) {
          const q = r / limit;
          let col = mixColor(MORPHO_LIGHT, MORPHO_BLUE, smoothstep(0.10, 0.62, q));
          col = mixColor(col, MORPHO_EDGE, smoothstep(0.80, 0.88, q));
          if (Math.sin(a * 0.42) > 0.75) {
            col = mixColor(col, [230, 240, 255], smoothstep(0.90, 0.93, q));
          }
          wingPts.push(x * half, z * half);
          wingCols.push(col[0], col[1], col[2]);
        }
      }
    }

    this.wing = new Float32Array(wingPts);
    this.wingCount = wingPts.length / 2;

    const parts = [
      tube(
        [
          [0, 0, -0.52 * half],
          [0, 0.02 * half, 0],
          [0, 0.02 * half, 0.46 * half],
        ],
        [0.02 * half, 0.06 * half, 0.07 * half, 0.10 * half, 0.07 * half, 0.05 * half],
        spacing * 0.6
      ),
    ];
    for (const sign of [-1, 1]) {
      parts.push(
        tube(
          [
            [0, 0.03 * half, 0.42 * half],
            [sign * 0.12 * half, 0.12 * half, 0.62 * half],
            [sign * 0.24 * half, 0.16 * half, 0.80 * half],
          ],
          0.012,
          spacing * 0.6
        )
      );
    }
    this.body = concatFloat32(parts.map((p) => p.pos));
    this.bodyN = concatFloat32(parts.map((p) => p.nrm));
    const bodyCount = this.body.length / 3;

    this.color = new Float32Array(this.wingCount * 6 + bodyCount * 3);
    this.color.set(wingCols, 0);
    this.color.set(wingCols, this.wingCount * 3);
    for (let i = 0; i < bodyCount; i++) {
      const idx = this.wingCount * 6 + i * 3;
      this.color[idx] = 92;
      this.color[idx + 1] = 70;
      this.color[idx + 2] = 62;
    }
    this.material = new Uint8Array(this.wingCount * 2 + bodyCount);
    this.material.fill(WING_M);
    this.totalCount = this.material.length;
  }

  static path(seconds) {
    const phase = (TAU * seconds) / LOOP_SECONDS;
    const early = INTRO_SECONDS > 0 ? Math.max(0.0, -seconds / INTRO_SECONDS) : 0.0;
    const orbit = phase - TAU * INTRO_TURNS * Math.pow(early, 1.6);
    const height = 2.15 + 0.28 * Math.sin(2 * phase + 0.6) + 0.10 * Math.sin(5 * phase);
    return [
      2.30 * Math.sin(orbit) - 5.0 * Math.pow(early, 7),
      height - 6.6 * Math.pow(early, 1.4),
      (1.9 + 0.5 * early) * Math.cos(orbit),
    ];
  }

  pose(seconds) {
    const phase = (TAU * seconds) / LOOP_SECONDS;
    const beat = Math.sin(BUTTERFLY_FLAPS * phase);
    const flap = rad(24 + 40 * beat);
    const c = Math.cos(flap);
    const s = Math.sin(flap);

    const pPlus = Butterfly.path(seconds + 0.04);
    const pMinus = Butterfly.path(seconds - 0.04);
    const ahead = norm3(
      (pPlus[0] - pMinus[0]) * 1.0,
      (pPlus[1] - pMinus[1]) * 0.6,
      (pPlus[2] - pMinus[2]) * 1.0
    );
    const s0 = cross3([-0.15, 1.0, 0.75], ahead);
    const side = norm3(s0[0], s0[1], s0[2]);
    const up = cross3(ahead, side);
    const where = Butterfly.path(seconds);
    const wx = where[0];
    const wy = where[1] - 0.05 * beat;
    const wz = where[2];

    const pos = new Float32Array(this.totalCount * 3);
    const nrm = new Float32Array(this.totalCount * 3);

    for (let i = 0; i < this.wingCount; i++) {
      const x = this.wing[i * 2];
      const z = this.wing[i * 2 + 1];
      const rx = x * c;
      const ry = x * s;

      // Right wing
      const rIdx = i * 3;
      pos[rIdx] = rx * side[0] + ry * up[0] + z * ahead[0] + wx;
      pos[rIdx + 1] = rx * side[1] + ry * up[1] + z * ahead[1] + wy;
      pos[rIdx + 2] = rx * side[2] + ry * up[2] + z * ahead[2] + wz;
      nrm[rIdx] = -s * side[0] + c * up[0];
      nrm[rIdx + 1] = -s * side[1] + c * up[1];
      nrm[rIdx + 2] = -s * side[2] + c * up[2];

      // Left wing
      const lIdx = (this.wingCount + i) * 3;
      pos[lIdx] = -rx * side[0] + ry * up[0] + z * ahead[0] + wx;
      pos[lIdx + 1] = -rx * side[1] + ry * up[1] + z * ahead[1] + wy;
      pos[lIdx + 2] = -rx * side[2] + ry * up[2] + z * ahead[2] + wz;
      nrm[lIdx] = s * side[0] + c * up[0];
      nrm[lIdx + 1] = s * side[1] + c * up[1];
      nrm[lIdx + 2] = s * side[2] + c * up[2];
    }

    const bodyStart = this.wingCount * 2;
    const bodyCount = this.totalCount - bodyStart;
    for (let i = 0; i < bodyCount; i++) {
      const bx = this.body[i * 3];
      const by = this.body[i * 3 + 1];
      const bz = this.body[i * 3 + 2];
      const bnx = this.bodyN[i * 3];
      const bny = this.bodyN[i * 3 + 1];
      const bnz = this.bodyN[i * 3 + 2];
      const idx = (bodyStart + i) * 3;
      pos[idx] = bx * side[0] + by * up[0] + bz * ahead[0] + wx;
      pos[idx + 1] = bx * side[1] + by * up[1] + bz * ahead[1] + wy;
      pos[idx + 2] = bx * side[2] + by * up[2] + bz * ahead[2] + wz;
      nrm[idx] = bnx * side[0] + bny * up[0] + bnz * ahead[0];
      nrm[idx + 1] = bnx * side[1] + bny * up[1] + bnz * ahead[1];
      nrm[idx + 2] = bnx * side[2] + bny * up[2] + bnz * ahead[2];
    }
    return { pos, nrm };
  }
}
