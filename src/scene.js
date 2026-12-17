import {
  BLOOM_END,
  BLOOM_START,
  BREATH,
  BRIGHTNESS,
  BUTTERFLY,
  CAMERA_DISTANCE,
  CAMERA_TILT,
  CENTER_HEIGHT,
  CLOSEUP_LILY,
  CLOSEUP_SLOWDOWN,
  CLOSEUP_TIMES,
  CLOSEUP_ZOOM,
  DEW_M,
  DUST_COLOR,
  FPS,
  INTRO_DOT_SIZE,
  INTRO_DOTS,
  INTRO_FLIGHT,
  INTRO_GLOW,
  INTRO_SECONDS,
  KEY_LIGHT,
  LILY_M,
  LOOP_SECONDS,
  OUTLINE,
  PAPER_GRAIN,
  PAPER_M,
  PETAL_SHADOW,
  PREVIEW_DETAIL,
  RIBBON_M,
  RIM_LIGHT,
  ROSE_CREAM,
  ROSE_CREAM_DARK,
  ROSE_CREAM_RATIO,
  ROSE_PINK,
  ROSE_PINK_DARK,
  SEED,
  STAMEN_M,
  START_ANGLE,
  VIEW_WIDTH,
  WIDTH,
} from "./config.js";
import {
  arrange,
  buildLeaves,
  buildPaper,
  buildRibbon,
  buildRose,
  Butterfly,
  concatFloat32,
  concatUint8,
  Lilies,
  Points,
  roseVisibility,
} from "./geometry.js";
import { clamp, deg, rad, RNG, smoothstep, TAU } from "./math.js";

const SHINE_TABLE = [0, 0.13, 0.25, 0.04, 0.12, 0.10, 0.38, 0.30, 0.20];
const AMBIENT_TABLE = [0, 0.50, 0.54, 0.46, 0.38, 0.60, 0.58, 0.66, 0.62];

export class Intro {
  constructor(width, height, arrive, weight, trail, dots) {
    const rng = new RNG(5);
    this.width = width;
    this.height = height;
    const n = arrive.length;
    this.arrive = new Float32Array(n);
    const keys = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const jitter = rng.uniform(-0.03, 0.03);
      this.arrive[i] = INTRO_FLIGHT + clamp(arrive[i] + jitter, 0.0, 1.0) * (0.98 - INTRO_FLIGHT);
      keys[i] = rng.random() / weight[i];
    }

    const dotCount = Math.floor(dots * Math.min(1.0, (1.2 * width) / WIDTH));
    const idx = new Int32Array(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    idx.sort((a, b) => keys[a] - keys[b]);
    this.pick = idx.subarray(0, dotCount);

    this.startX = new Float32Array(dotCount);
    this.startY = new Float32Array(dotCount);
    this.driftX = new Float32Array(dotCount);
    this.driftY = new Float32Array(dotCount);
    const tMax = trail.length - 1;

    for (let i = 0; i < dotCount; i++) {
      const pIdx = this.pick[i];
      const launch = clamp(this.arrive[pIdx] - INTRO_FLIGHT, 0, 1) * tMax;
      const lo = Math.floor(launch);
      const hi = Math.min(tMax, lo + 1);
      const frac = launch - lo;
      const tx = trail[lo][0] + (trail[hi][0] - trail[lo][0]) * frac;
      const ty = trail[lo][1] + (trail[hi][1] - trail[lo][1]) * frac;
      this.startX[i] = tx + rng.normal(0, 0.022 * width);
      this.startY[i] = ty + rng.normal(0, 0.022 * width);
      this.driftX[i] = rng.normal(0, 0.10) * width;
      this.driftY[i] = rng.uniform(0.02, 0.16) * width;
    }

    this.flyIdx = new Int32Array(dotCount);
    this.flyProg = new Float32Array(dotCount);
    this.dotSize = Math.max(1, Math.round((INTRO_DOT_SIZE * width) / WIDTH));
  }

  flying(t) {
    let count = 0;
    for (let i = 0; i < this.pick.length; i++) {
      const p = 1.0 + (t - this.arrive[this.pick[i]]) / INTRO_FLIGHT;
      if (p > 0 && p < 1) {
        this.flyIdx[count] = i;
        this.flyProg[count] = p;
        count++;
      }
    }
    return count;
  }
}

export class Scene {
  constructor(width, height, cellW, cellH) {
    this.cellW = cellW;
    this.cellH = cellH;
    this.cols = Math.ceil(width / cellW);
    this.rows = Math.ceil(height / cellH);
    this.cx = width / 2;
    this.cy = height / 2;
    this.focal = (width * CAMERA_DISTANCE) / VIEW_WIDTH;
    const coarse = ((0.80 * cellW) / this.focal) * CAMERA_DISTANCE;
    const spacing = Math.max(0.0125, coarse / CLOSEUP_ZOOM);

    const { lilies: lilyDirs, roses: roseDirs } = arrange();
    const rng = new RNG(SEED + 1);
    const points = new Points();
    buildPaper(points, spacing * PAPER_GRAIN);
    buildRibbon(points, coarse / 1.5);
    buildLeaves(points, rng, spacing, roseDirs, lilyDirs);
    const kept = roseVisibility(spacing * 1.1);
    for (const axis of roseDirs) {
      const cream = rng.random() < ROSE_CREAM_RATIO;
      const [light, dark] = cream ? [ROSE_CREAM, ROSE_CREAM_DARK] : [ROSE_PINK, ROSE_PINK_DARK];
      buildRose(points, axis, light, dark, rng.uniform(0, TAU), spacing * 1.1, lilyDirs, kept);
    }

    const built = points.build();
    this.pos = built.pos;
    this.nrm = built.nrm;
    // Pre-transform fixed geometry since yaw = 0.0 and tilt = CAMERA_TILT are constant
    const tilt0 = rad(CAMERA_TILT);
    const cx0 = Math.cos(tilt0), sx0 = Math.sin(tilt0);
    for (let i = 0; i < this.pos.length; i += 3) {
      const y = this.pos[i + 1], z = this.pos[i + 2];
      this.pos[i + 1] = y * cx0 - z * sx0;
      this.pos[i + 2] = y * sx0 + z * cx0;
      const ny = this.nrm[i + 1], nz = this.nrm[i + 2];
      this.nrm[i + 1] = ny * cx0 - nz * sx0;
      this.nrm[i + 2] = ny * sx0 + nz * cx0;
    }
    this.lilies = new Lilies(lilyDirs, spacing);
    this.butterfly = BUTTERFLY ? new Butterfly(coarse / 2.0) : null;

    const colParts = [built.color, this.lilies.color];
    const matParts = [built.material, this.lilies.material];
    if (this.butterfly) {
      colParts.push(this.butterfly.color);
      matParts.push(this.butterfly.material);
    }
    this.color = concatFloat32(colParts);
    this.material = concatUint8(matParts);

    this.fixed = built.material.length;
    this.petalEnd = this.fixed + this.lilies.petals;
    this.bouquet = this.fixed + this.lilies.material.length;

    const chunks = built.chunks.concat(
      this.lilies.chunks.map((c) => [this.fixed + c[0], c[1], c[2], c[3], c[4], c[5]])
    );
    this.chunkCount = chunks.length;
    this.cStart = new Int32Array(this.chunkCount);
    this.cLen = new Int32Array(this.chunkCount);
    this.cCenter = new Float32Array(this.chunkCount * 3);
    this.cRadius = new Float32Array(this.chunkCount);
    this.cAxis = new Float32Array(this.chunkCount * 3);
    this.cHidden = new Float32Array(this.chunkCount);
    this.cPaper = new Uint8Array(this.chunkCount);

    for (let i = 0; i < this.chunkCount; i++) {
      const [st, ln, ctr, r, ax, hid] = chunks[i];
      this.cStart[i] = st;
      this.cLen[i] = ln;
      this.cCenter[i * 3] = ctr[0];
      this.cCenter[i * 3 + 1] = ctr[1];
      this.cCenter[i * 3 + 2] = ctr[2];
      this.cRadius[i] = r;
      this.cAxis[i * 3] = ax[0];
      this.cAxis[i * 3 + 1] = ax[1];
      this.cAxis[i * 3 + 2] = ax[2];
      this.cHidden[i] = hid;
      this.cPaper[i] = this.material[st] === PAPER_M ? 1 : 0;
    }

    this.detail = 1.0;
    const hOrigin = this.lilies.origins[CLOSEUP_LILY];
    const hAxis = this.lilies.frames[CLOSEUP_LILY][1];
    this.hero = [
      hOrigin[0] + hAxis[0] * 0.45,
      hOrigin[1] + hAxis[1] * 0.45,
      hOrigin[2] + hAxis[2] * 0.45,
    ];

    this.intro = new Intro(width, height, ...this._introPlan(), this._trail(), INTRO_DOTS);

    const totalCells = this.rows * this.cols;
    this.near = new Float32Array(totalCells);
    this.nearFilled = new Float32Array(totalCells);
    this.cellCount = new Int32Array(totalCells);
    this.sumR = new Float32Array(totalCells);
    this.sumG = new Float32Array(totalCells);
    this.sumB = new Float32Array(totalCells);
    this.sparkle = new Float32Array(totalCells);
    this.cellMat = new Uint8Array(totalCells);
    this.cellRGB = new Float32Array(totalCells * 3);

    // Scratch buffers for projected points
    const maxPts = this.material.length;
    this.pIds = new Int32Array(maxPts);
    this.pCell = new Int32Array(maxPts);
    this.pDepth = new Float32Array(maxPts);
    this.pPosX = new Float32Array(maxPts);
    this.pPosY = new Float32Array(maxPts);
    this.pPosZ = new Float32Array(maxPts);
    this.pNrmX = new Float32Array(maxPts);
    this.pNrmY = new Float32Array(maxPts);
    this.pNrmZ = new Float32Array(maxPts);
  }

  _trail() {
    const tilt = rad(CAMERA_TILT);
    const st = Math.sin(tilt);
    const ct = Math.cos(tilt);
    const out = new Array(240);
    for (let i = 0; i < 240; i++) {
      const t = i / 239;
      const [x, y, z] = Butterfly.path((t - 1.0) * INTRO_SECONDS);
      const zoom = this.focal / (CAMERA_DISTANCE - y * st - z * ct);
      const lifted = y * ct - z * st + CENTER_HEIGHT;
      out[i] = [this.cx + zoom * x, this.cy - zoom * lifted];
    }
    return out;
  }

  _introPlan() {
    const arrive = new Float32Array(this.bouquet);
    const weight = new Float32Array(this.bouquet);
    for (let i = 0; i < this.bouquet; i++) {
      const y = i < this.fixed ? this.pos[i * 3 + 1] : this.lilies.origins[this.lilies.owner[i - this.fixed]][1];
      const climb = clamp((y + 5.2) / 7.0, 0, 1);
      const m = this.material[i];
      if (m === PAPER_M || m === RIBBON_M) {
        arrive[i] = 0.70 * climb;
        weight[i] = 1.0;
      } else if (m === LILY_M || m === STAMEN_M || m === DEW_M) {
        arrive[i] = 0.02 + 0.80 * climb;
        weight[i] = 2.0;
      } else {
        arrive[i] = 0.05 + 0.80 * climb;
        weight[i] = 1.0;
      }
    }
    return [arrive, weight];
  }

  bloom(phase, t) {
    const n = this.lilies.count;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const order = 0.30 * (1 - i / Math.max(1, n - 1));
      const opened = smoothstep(0, 1, ((t - BLOOM_START) / (BLOOM_END - BLOOM_START)) * 1.30 - order);
      out[i] = opened * (1.0 - BREATH * (0.5 + 0.5 * Math.sin(2 * phase + this.lilies.offset[i])));
    }
    return out;
  }

  adapt(elapsed) {
    const change = elapsed > 0.85 / FPS ? 0.90 : 1.02;
    this.detail = Math.min(1.0, Math.max(PREVIEW_DETAIL, this.detail * change));
  }

  closeness(phase, t) {
    if (t < 1) return 0.0;
    const [begin, full, leave, end] = CLOSEUP_TIMES;
    const u = phase / TAU;
    return smoothstep(begin, full, u) * smoothstep(end, leave, u);
  }

  render(phase, t) {
    const seconds = t < 1 ? (t - 1.0) * INTRO_SECONDS : (phase * LOOP_SECONDS) / TAU;
    const yaw = 0.0;
    const tilt = rad(CAMERA_TILT);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cx = Math.cos(tilt), sx = Math.sin(tilt);

    // turn = (view @ Ry(yaw)).T
    const t00 = cy, t01 = sy * sx, t02 = -sy * cx;
    const t10 = 0, t11 = cx, t12 = sx;
    const t20 = -sy, t21 = -cy * sx, t22 = cy * cx;

    const close = this.closeness(phase, t);
    const zoom = Math.pow(CLOSEUP_ZOOM, close);
    const shift = (1.0 - 1.0 / zoom) / (1.0 - 1.0 / CLOSEUP_ZOOM);
    const heroX = this.hero[0] * t00 + this.hero[1] * t10 + this.hero[2] * t20;
    const heroY = this.hero[0] * t01 + this.hero[1] * t11 + this.hero[2] * t21;
    const panX = heroX * shift;
    const panY = -CENTER_HEIGHT * (1.0 - shift) + heroY * shift;

    const bloomArr = this.bloom(phase, t);
    const curves = this.lilies.curves(bloomArr);
    const forming = t < 1;

    // Precompute lily frame * turn and origin * turn
    const lilyTurnFrames = new Array(this.lilies.count);
    const lilyTurnOrigins = new Array(this.lilies.count);
    for (let l = 0; l < this.lilies.count; l++) {
      const f = this.lilies.frames[l];
      const o = this.lilies.origins[l];
      const tf = new Float32Array(9);
      for (let r = 0; r < 3; r++) {
        tf[r * 3] = f[r][0] * t00 + f[r][1] * t10 + f[r][2] * t20;
        tf[r * 3 + 1] = f[r][0] * t01 + f[r][1] * t11 + f[r][2] * t21;
        tf[r * 3 + 2] = f[r][0] * t02 + f[r][1] * t12 + f[r][2] * t22;
      }
      lilyTurnFrames[l] = tf;
      lilyTurnOrigins[l] = [
        o[0] * t00 + o[1] * t10 + o[2] * t20,
        o[0] * t01 + o[1] * t11 + o[2] * t21,
        o[0] * t02 + o[1] * t12 + o[2] * t22,
      ];
    }

    // Project and bin points
    const totalCells = this.rows * this.cols;
    this.near.fill(Infinity);
    let pCount = 0;
    const zoomRatio2 = Math.pow(zoom / CLOSEUP_ZOOM, 2);
    const fZoom = this.focal * zoom;

    const projectAndStore = (id, px, py, pz, nx, ny, nz) => {
      const depth = CAMERA_DISTANCE - pz;
      const scale = fZoom / depth;
      const sxScreen = this.cx + scale * (px - panX);
      const syScreen = this.cy - scale * (py - panY);
      const col = Math.floor(sxScreen / this.cellW);
      const row = Math.floor(syScreen / this.cellH);
      if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return;
      const cell = row * this.cols + col;
      if (depth < this.near[cell]) this.near[cell] = depth;
      this.pIds[pCount] = id;
      this.pCell[pCount] = cell;
      this.pDepth[pCount] = depth;
      this.pPosX[pCount] = px;
      this.pPosY[pCount] = py;
      this.pPosZ[pCount] = pz;
      this.pNrmX[pCount] = nx;
      this.pNrmY[pCount] = ny;
      this.pNrmZ[pCount] = nz;
      pCount++;
    };

    const steps1 = Lilies.STEPS + 1;
    const lSin = curves.sin, lCos = curves.cos, lR = curves.r, lH = curves.h;

    for (let ch = 0; ch < this.chunkCount; ch++) {
      const cx0 = this.cCenter[ch * 3], cy0 = this.cCenter[ch * 3 + 1], cz0 = this.cCenter[ch * 3 + 2];
      const ccx = cx0 * t00 + cy0 * t10 + cz0 * t20;
      const ccy = cx0 * t01 + cy0 * t11 + cz0 * t21;
      const ccz = cx0 * t02 + cy0 * t12 + cz0 * t22;
      const scale = fZoom / (CAMERA_DISTANCE - ccz);
      const reach = this.cRadius[ch] * scale * 1.15;
      if (Math.abs(scale * (ccx - panX)) >= this.cx + reach) continue;
      if (Math.abs(scale * (ccy - panY)) >= this.cy + reach) continue;
      const ax2 = this.cAxis[ch * 3] * t02 + this.cAxis[ch * 3 + 1] * t12 + this.cAxis[ch * 3 + 2] * t22;
      if (ax2 <= this.cHidden[ch] && !(forming && this.cPaper[ch])) continue;

      const grain = this.cPaper[ch] ? PAPER_GRAIN * PAPER_GRAIN : 1.0;
      const share = Math.min(1.0, 0.90 * this.detail * grain * zoomRatio2);
      const start = this.cStart[ch];
      const end = start + Math.ceil(this.cLen[ch] * share);

      for (let id = start; id < end; id++) {
        if (forming && t < this.intro.arrive[id]) continue;
        if (id < this.fixed) {
          const i3 = id * 3;
          projectAndStore(
            id,
            this.pos[i3],
            this.pos[i3 + 1],
            this.pos[i3 + 2],
            this.nrm[i3],
            this.nrm[i3 + 1],
            this.nrm[i3 + 2]
          );
        } else if (id < this.petalEnd) {
          const pid = id - this.fixed;
          const l = this.lilies.lily[pid];
          const key = this.lilies.row[pid] * steps1 + this.lilies.step[pid];
          const sn = lSin[key], cs = lCos[key];
          const lf = this.lilies.lift[pid];
          const radial = lR[key] - lf * cs;
          const height = lH[key] + lf * sn;
          const across = this.lilies.across[pid] * (0.55 + 0.45 * bloomArr[l]);
          const cp = this.lilies.cosPhi[pid], sp = this.lilies.sinPhi[pid];
          const sz = this.lilies.size[l];
          const lx = (radial * cp - across * sp) * sz;
          const ly = height * sz;
          const lz = (radial * sp + across * cp) * sz;
          const tf = lilyTurnFrames[l];
          const to = lilyTurnOrigins[l];

          const along = this.lilies.tiltS[pid], side = this.lilies.tiltV[pid];
          const nRad = along * sn - cs;
          const nH = sn + along * cs;
          const lnx = nRad * cp - side * sp;
          const lny = nH;
          const lnz = nRad * sp + side * cp;
          const wnx = lnx * tf[0] + lny * tf[3] + lnz * tf[6];
          const wny = lnx * tf[1] + lny * tf[4] + lnz * tf[7];
          const wnz = lnx * tf[2] + lny * tf[5] + lnz * tf[8];
          const nLen = Math.max(Math.hypot(wnx, wny, wnz), 1e-9);

          projectAndStore(
            id,
            lx * tf[0] + ly * tf[3] + lz * tf[6] + to[0],
            lx * tf[1] + ly * tf[4] + lz * tf[7] + to[1],
            lx * tf[2] + ly * tf[5] + lz * tf[8] + to[2],
            wnx / nLen,
            wny / nLen,
            wnz / nLen
          );
        } else {
          const sid = id - this.petalEnd;
          const l = Math.floor(sid / this.lilies.stamenCount);
          const pt = sid % this.lilies.stamenCount;
          const grow = 0.35 + 0.65 * bloomArr[l];
          const sz = this.lilies.size[l];
          const pt3 = pt * 3;
          const lx = this.lilies.stamenPos[pt3] * grow * grow * sz;
          const ly = this.lilies.stamenPos[pt3 + 1] * grow * sz;
          const lz = this.lilies.stamenPos[pt3 + 2] * grow * grow * sz;
          const lnx = this.lilies.stamenNrm[pt3];
          const lny = this.lilies.stamenNrm[pt3 + 1];
          const lnz = this.lilies.stamenNrm[pt3 + 2];
          const tf = lilyTurnFrames[l];
          const to = lilyTurnOrigins[l];
          projectAndStore(
            id,
            lx * tf[0] + ly * tf[3] + lz * tf[6] + to[0],
            lx * tf[1] + ly * tf[4] + lz * tf[7] + to[1],
            lx * tf[2] + ly * tf[5] + lz * tf[8] + to[2],
            lnx * tf[0] + lny * tf[3] + lnz * tf[6],
            lnx * tf[1] + lny * tf[4] + lnz * tf[7],
            lnx * tf[2] + lny * tf[5] + lnz * tf[8]
          );
        }
      }
    }

    if (this.butterfly) {
      const { pos: fPos, nrm: fNrm } = this.butterfly.pose(seconds);
      for (let i = 0; i < this.butterfly.totalCount; i++) {
        const i3 = i * 3;
        const x = fPos[i3], y = fPos[i3 + 1], z = fPos[i3 + 2];
        const nx = fNrm[i3], ny = fNrm[i3 + 1], nz = fNrm[i3 + 2];
        projectAndStore(
          this.bouquet + i,
          x,
          y * cx - z * sx,
          y * sx + z * cx,
          nx,
          ny * cx - nz * sx,
          ny * sx + nz * cx
        );
      }
    }

    // Shade front-most points per cell
    this.cellCount.fill(0);
    this.sumR.fill(0);
    this.sumG.fill(0);
    this.sumB.fill(0);
    this.sparkle.fill(0);
    this.cellMat.fill(0);

    const depthTol = 0.040 / Math.sqrt(zoom);
    const kl0 = KEY_LIGHT[0], kl1 = KEY_LIGHT[1], kl2 = KEY_LIGHT[2];
    const rl0 = RIM_LIGHT[0], rl1 = RIM_LIGHT[1], rl2 = RIM_LIGHT[2];

    for (let i = 0; i < pCount; i++) {
      const cell = this.pCell[i];
      const d = this.pDepth[i];
      const nNear = this.near[cell];
      if (d > nNear + depthTol) continue;

      const id = this.pIds[i];
      const mat = this.material[id];
      if (d === nNear) this.cellMat[cell] = mat;

      const px = this.pPosX[i], py = this.pPosY[i], pz = this.pPosZ[i];
      const vx0 = -px, vy0 = -py, vz0 = CAMERA_DISTANCE - pz;
      const vLen = Math.max(Math.hypot(vx0, vy0, vz0), 1e-9);
      const vx = vx0 / vLen, vy = vy0 / vLen, vz = vz0 / vLen;

      let nx = this.pNrmX[i], ny = this.pNrmY[i], nz = this.pNrmZ[i];
      let facing = nx * vx + ny * vy + nz * vz;
      if (facing < 0) {
        nx = -nx;
        ny = -ny;
        nz = -nz;
        facing = -facing;
      }

      const key = nx * kl0 + ny * kl1 + nz * kl2;
      const diffuse = Math.max((key + 0.35) / 1.35, 0.0);
      const oneMinusFacing = 1.0 - facing;
      const rim = Math.max(nx * rl0 + ny * rl1 + nz * rl2, 0.0) * oneMinusFacing * oneMinusFacing;

      const hx0 = kl0 + vx, hy0 = kl1 + vy, hz0 = kl2 + vz;
      const hLen = Math.max(Math.hypot(hx0, hy0, hz0), 1e-9);
      const mirror = Math.max((nx * hx0 + ny * hy0 + nz * hz0) / hLen, 0.0);
      const m2 = mirror * mirror;
      const m4 = m2 * m2;
      const m8 = m4 * m4;
      const m24 = m8 * m8 * m8;

      const shine = SHINE_TABLE[mat];
      const ambient = AMBIENT_TABLE[mat];
      const light = ambient + (1.10 - ambient) * diffuse + 0.30 * rim;

      let r = this.color[id * 3] * light;
      let g = this.color[id * 3 + 1] * light;
      let b = this.color[id * 3 + 2] * light;

      if (mat === LILY_M || mat === DEW_M) {
        const sh = clamp(1.05 - light, 0.0, 0.5) * 2.0;
        if (sh > 0) {
          r *= 1.0 + sh * (PETAL_SHADOW[0] / 255.0 - 1.0);
          g *= 1.0 + sh * (PETAL_SHADOW[1] / 255.0 - 1.0);
          b *= 1.0 + sh * (PETAL_SHADOW[2] / 255.0 - 1.0);
        }
      }

      const spec = 255.0 * shine * m24;
      r += spec;
      g += spec;
      b += spec;

      if (mat === DEW_M) {
        const glint = smoothstep(0.90, 0.985, mirror);
        if (glint > 0.2 && glint > this.sparkle[cell]) {
          this.sparkle[cell] = glint;
        }
      }

      if (forming && id < this.bouquet) {
        const age = (t - this.intro.arrive[id]) * INTRO_SECONDS;
        const fresh = 0.7 * Math.exp(-age / INTRO_GLOW);
        r += (255 - r) * fresh;
        g += (244 - g) * fresh;
        b += (248 - b) * fresh;
      }

      this.cellCount[cell]++;
      this.sumR[cell] += r;
      this.sumG[cell] += g;
      this.sumB[cell] += b;
    }

    // Contact AO + sparkle + brightness
    const rows = this.rows;
    const cols = this.cols;
    for (let i = 0; i < totalCells; i++) {
      this.nearFilled[i] = Number.isFinite(this.near[i]) ? this.near[i] : 99.0;
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = r * cols + c;
        const cnt = this.cellCount[cell];
        let cr = 0, cg = 0, cb = 0;
        if (cnt > 0) {
          const nTop = r > 0 ? this.nearFilled[(r - 1) * cols + c] : 99.0;
          const nBot = r < rows - 1 ? this.nearFilled[(r + 1) * cols + c] : 99.0;
          const nLft = c > 0 ? this.nearFilled[r * cols + (c - 1)] : 99.0;
          const nRgt = c < cols - 1 ? this.nearFilled[r * cols + (c + 1)] : 99.0;
          const closest = Math.min(nTop, nBot, nLft, nRgt);
          const contact = (1.0 - OUTLINE * smoothstep(0.10, 0.50, this.nearFilled[cell] - closest)) * BRIGHTNESS;
          const inv = contact / cnt;
          cr = this.sumR[cell] * inv;
          cg = this.sumG[cell] * inv;
          cb = this.sumB[cell] * inv;
        }
        const sp = this.sparkle[cell];
        if (sp > 0.45) this.cellMat[cell] = DEW_M;
        if (sp > 0) {
          const mixSp = Math.min(sp, 1.0);
          cr += (255 - cr) * mixSp;
          cg += (255 - cg) * mixSp;
          cb += (255 - cb) * mixSp;
        }
        this.cellRGB[cell * 3] = cr;
        this.cellRGB[cell * 3 + 1] = cg;
        this.cellRGB[cell * 3 + 2] = cb;
      }
    }

    // Close 1-cell gaps
    for (let pass = 0; pass < 2; pass++) {
      for (const axis of [1, 0]) {
        const dr = axis ? 0 : 1;
        const dc = axis ? 1 : 0;
        for (let r = 0; r < rows; r++) {
          const rPrev = (r - dr + rows) % rows;
          const rNext = (r + dr) % rows;
          for (let c = 0; c < cols; c++) {
            const cPrev = (c - dc + cols) % cols;
            const cNext = (c + dc) % cols;
            const cell = r * cols + c;
            const prevCell = rPrev * cols + cPrev;
            const nextCell = rNext * cols + cNext;
            const before = this.nearFilled[prevCell];
            const after = this.nearFilled[nextCell];
            const mx = before > after ? before : after;
            if (mx < 99.0 && this.nearFilled[cell] > mx + 0.09 && Math.abs(before - after) < 0.35) {
              this.cellRGB[cell * 3] = 0.5 * (this.cellRGB[prevCell * 3] + this.cellRGB[nextCell * 3]);
              this.cellRGB[cell * 3 + 1] = 0.5 * (this.cellRGB[prevCell * 3 + 1] + this.cellRGB[nextCell * 3 + 1]);
              this.cellRGB[cell * 3 + 2] = 0.5 * (this.cellRGB[prevCell * 3 + 2] + this.cellRGB[nextCell * 3 + 2]);
              this.cellMat[cell] = this.cellMat[prevCell];
              this.nearFilled[cell] = mx;
            }
          }
        }
      }
    }

    // Bottom fade during closeup
    if (close > 0) {
      for (let r = 0; r < rows; r++) {
        const hNorm = (r + 0.5) / rows;
        const fade = 1.0 - 0.92 * close * smoothstep(0.76, 0.93, hNorm);
        if (fade < 1.0) {
          const rowStart = r * cols * 3;
          const rowEnd = rowStart + cols * 3;
          for (let j = rowStart; j < rowEnd; j++) {
            this.cellRGB[j] *= fade;
          }
        }
      }
    }

    // Clamp RGB to [0, 255]
    for (let i = 0; i < totalCells * 3; i++) {
      const v = this.cellRGB[i];
      this.cellRGB[i] = v < 0 ? 0 : v > 255 ? 255 : v;
    }

    // Intro flying dust dots
    let flyCount = 0;
    let dotTargets = null;
    if (forming) {
      flyCount = this.intro.flying(t);
      if (flyCount > 0) {
        dotTargets = new Float32Array(flyCount * 5); // x, y, r, g, b
        for (let i = 0; i < flyCount; i++) {
          const fIdx = this.intro.flyIdx[i];
          const id = this.intro.pick[fIdx];
          let wx = 0, wy = 0, wz = 0;
          if (id < this.fixed) {
            const i3 = id * 3;
            wx = this.pos[i3];
            wy = this.pos[i3 + 1];
            wz = this.pos[i3 + 2];
          } else if (id < this.petalEnd) {
            const pid = id - this.fixed;
            const l = this.lilies.lily[pid];
            const key = this.lilies.row[pid] * steps1 + this.lilies.step[pid];
            const sn = lSin[key], cs = lCos[key];
            const lf = this.lilies.lift[pid];
            const radial = lR[key] - lf * cs;
            const height = lH[key] + lf * sn;
            const across = this.lilies.across[pid] * (0.55 + 0.45 * bloomArr[l]);
            const cp = this.lilies.cosPhi[pid], sp = this.lilies.sinPhi[pid];
            const sz = this.lilies.size[l];
            const lx = (radial * cp - across * sp) * sz;
            const ly = height * sz;
            const lz = (radial * sp + across * cp) * sz;
            const tf = lilyTurnFrames[l];
            const to = lilyTurnOrigins[l];
            wx = lx * tf[0] + ly * tf[3] + lz * tf[6] + to[0];
            wy = lx * tf[1] + ly * tf[4] + lz * tf[7] + to[1];
            wz = lx * tf[2] + ly * tf[5] + lz * tf[8] + to[2];
          } else {
            const sid = id - this.petalEnd;
            const l = Math.floor(sid / this.lilies.stamenCount);
            const pt = sid % this.lilies.stamenCount;
            const grow = 0.35 + 0.65 * bloomArr[l];
            const sz = this.lilies.size[l];
            const pt3 = pt * 3;
            const lx = this.lilies.stamenPos[pt3] * grow * grow * sz;
            const ly = this.lilies.stamenPos[pt3 + 1] * grow * sz;
            const lz = this.lilies.stamenPos[pt3 + 2] * grow * grow * sz;
            const tf = lilyTurnFrames[l];
            const to = lilyTurnOrigins[l];
            wx = lx * tf[0] + ly * tf[3] + lz * tf[6] + to[0];
            wy = lx * tf[1] + ly * tf[4] + lz * tf[7] + to[1];
            wz = lx * tf[2] + ly * tf[5] + lz * tf[8] + to[2];
          }

          const sc = fZoom / (CAMERA_DISTANCE - wz);
          const tx = this.cx + sc * (wx - panX);
          const ty = this.cy - sc * (wy - panY);
          const cr = this.color[id * 3];
          const cg = this.color[id * 3 + 1];
          const cb = this.color[id * 3 + 2];
          const peak = Math.max(cr, cg, cb, 1.0);
          const boost = Math.max(1.0, 185.0 / peak);
          dotTargets[i * 5] = tx;
          dotTargets[i * 5 + 1] = ty;
          dotTargets[i * 5 + 2] = cr * boost;
          dotTargets[i * 5 + 3] = cg * boost;
          dotTargets[i * 5 + 4] = cb * boost;
        }
      }
    }

    let bloomSum = 0;
    for (let i = 0; i < bloomArr.length; i++) bloomSum += bloomArr[i];

    return {
      color: this.cellRGB,
      material: this.cellMat,
      angle: deg(yaw),
      bloom: bloomSum / bloomArr.length,
      flyCount,
      dotTargets,
    };
  }
}
