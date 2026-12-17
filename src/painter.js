import {
  BACKGROUND,
  BOLD,
  CELL_FILL,
  CHAR_SIZE,
  DUST_COLOR,
  FONT_FAMILY,
  HUD_COLOR,
  HUD_DIM,
  HUD_MARGIN,
  HUD_SIZE,
  INTRO_SECONDS,
  LINE_HEIGHT,
  LOOP_SECONDS,
  TOKENS,
  USERNAME,
  WIDTH,
} from "./config.js";
import { smoothstep, TAU } from "./math.js";
import { Scene } from "./scene.js";

export class Painter {
  constructor(canvas, width, height) {
    this.canvas = canvas;
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.k = width / WIDTH;
    this.width = width;
    this.height = height;

    const charPx = Math.max(5, Math.round(CHAR_SIZE * this.k));
    this.charFont = `${BOLD ? "bold " : ""}${charPx}px ${FONT_FAMILY}`;
    this.ctx.font = this.charFont;
    this.cellW = Math.max(3, Math.round(this.ctx.measureText("0").width));
    this.cellH = Math.max(1, Math.round(charPx * LINE_HEIGHT));

    this.hudPx = Math.max(11, Math.round(HUD_SIZE * this.k));
    this.hudFont = `${this.hudPx}px ${FONT_FAMILY}`;

    this.scene = new Scene(width, height, this.cellW, this.cellH);
    this.gridW = this.scene.cols * this.cellW;
    this.gridH = this.scene.rows * this.cellH;
    this.imgData = this.ctx.createImageData(width, height);
    this.buf32 = new Uint32Array(this.imgData.data.buffer);

    this._buildAtlas();
  }

  _buildAtlas() {
    const charSet = new Set();
    for (const group of TOKENS) {
      for (const tok of group) {
        for (const ch of tok) charSet.add(ch);
      }
    }
    const chars = Array.from(charSet).sort();
    this.blank = chars.indexOf(" ");

    const cellCanvas = document.createElement("canvas");
    cellCanvas.width = this.cellW;
    cellCanvas.height = this.cellH;
    const cctx = cellCanvas.getContext("2d");

    this.atlas = new Array(chars.length);
    for (let i = 0; i < chars.length; i++) {
      cctx.fillStyle = "#000000";
      cctx.fillRect(0, 0, this.cellW, this.cellH);
      cctx.font = this.charFont;
      cctx.fillStyle = "#ffffff";
      cctx.textBaseline = "middle";
      cctx.fillText(chars[i], 0, this.cellH / 2);

      const data = cctx.getImageData(0, 0, this.cellW, this.cellH).data;
      const gray = new Uint16Array(this.cellW * this.cellH);
      for (let p = 0; p < gray.length; p++) {
        const ink = data[p * 4] / 255.0;
        gray[p] = Math.round(256 * (CELL_FILL + (1.0 - CELL_FILL) * ink));
      }
      this.atlas[i] = gray;
    }

    const flat = [];
    for (const group of TOKENS) {
      for (const tok of group) flat.push(tok);
    }
    this.tokens = flat.map((text) => Array.from(text).map((c) => chars.indexOf(c)));
  }

  draw(seconds) {
    const phase = TAU * ((((seconds - INTRO_SECONDS) / LOOP_SECONDS) % 1.0 + 1.0) % 1.0);
    const t = INTRO_SECONDS > 0 ? seconds / INTRO_SECONDS : 1.0;
    const { color, material, angle, bloom, flyCount, dotTargets } = this.scene.render(phase, t);

    const rows = this.scene.rows;
    const cols = this.scene.cols;
    const cellW = this.cellW;
    const cellH = this.cellH;
    const w = this.width;
    const h = this.height;
    const bgPacked = (255 << 24) | (BACKGROUND[2] << 16) | (BACKGROUND[1] << 8) | BACKGROUND[0];
    this.buf32.fill(bgPacked);

    const bgR = BACKGROUND[0];
    const bgG = BACKGROUND[1];
    const bgB = BACKGROUND[2];
    let letters = 0;

    for (let r = 0; r < rows; r++) {
      const yBase = r * cellH;
      const yMax = Math.min(cellH, h - yBase);
      if (yMax <= 0) break;
      for (let c = 0; c < cols; c++) {
        const cell = r * cols + c;
        const cr = color[cell * 3];
        const cg = color[cell * 3 + 1];
        const cb = color[cell * 3 + 2];
        const light = 0.30 * cr + 0.59 * cg + 0.11 * cb;
        if (light < 6) continue;

        letters++;
        const tier = (light > 52 ? 1 : 0) + (light > 118 ? 1 : 0);
        const tok = this.tokens[material[cell] * 3 + tier];
        const chIdx = tok[(c + 5 * r) % tok.length];
        const glyph = this.atlas[chIdx];

        const xBase = c * cellW;
        const xMax = Math.min(cellW, w - xBase);
        if (xMax <= 0) continue;

        for (let dy = 0; dy < yMax; dy++) {
          const rowOut = (yBase + dy) * w + xBase;
          const rowGly = dy * cellW;
          for (let dx = 0; dx < xMax; dx++) {
            const gVal = glyph[rowGly + dx];
            let pr = (cr * gVal) >> 8;
            let pg = (cg * gVal) >> 8;
            let pb = (cb * gVal) >> 8;
            if (pr < bgR) pr = bgR; else if (pr > 255) pr = 255;
            if (pg < bgG) pg = bgG; else if (pg > 255) pg = 255;
            if (pb < bgB) pb = bgB; else if (pb > 255) pb = 255;
            this.buf32[rowOut + dx] = (255 << 24) | (pb << 16) | (pg << 8) | pr;
          }
        }
      }
    }

    if (flyCount > 0 && dotTargets) {
      const intro = this.scene.intro;
      const dot = intro.dotSize;
      for (let i = 0; i < flyCount; i++) {
        const fIdx = intro.flyIdx[i];
        const p = intro.flyProg[i];
        const ease = smoothstep(0.0, 1.0, p);
        const arc = Math.sin(Math.PI * p);
        const tx = dotTargets[i * 5];
        const ty = dotTargets[i * 5 + 1];
        const x = Math.round(intro.startX[fIdx] * (1 - ease) + tx * ease + intro.driftX[fIdx] * arc);
        const y = Math.round(intro.startY[fIdx] * (1 - ease) + ty * ease + intro.driftY[fIdx] * arc);
        if (x < 0 || y < 0 || x >= w - dot || y >= h - dot) continue;

        const dustMix = 0.85 * Math.pow(1.0 - p, 1.5);
        const tr = dotTargets[i * 5 + 2];
        const tg = dotTargets[i * 5 + 3];
        const tb = dotTargets[i * 5 + 4];
        const pr = Math.min(255, Math.max(0, (tr + (DUST_COLOR[0] - tr) * dustMix) | 0));
        const pg = Math.min(255, Math.max(0, (tg + (DUST_COLOR[1] - tg) * dustMix) | 0));
        const pb = Math.min(255, Math.max(0, (tb + (DUST_COLOR[2] - tb) * dustMix) | 0));
        const packed = (255 << 24) | (pb << 16) | (pg << 8) | pr;

        for (let dy = 0; dy < dot; dy++) {
          const rowOff = (y + dy) * w + x;
          for (let dx = 0; dx < dot; dx++) {
            this.buf32[rowOff + dx] = packed;
          }
        }
      }
    }

    this.ctx.putImageData(this.imgData, 0, 0);
  }

  _drawHud(angle, bloom, letters) {
    const margin = Math.round(HUD_MARGIN * this.k);
    const lineH = Math.round(this.hudPx * 1.45);
    const ang = (((angle % 360) + 360) % 360).toFixed(2).padStart(6, "0");
    const blm = `${Math.round(bloom * 100)}%`.padStart(4, " ");
    const letStr = letters.toLocaleString("en-US");

    const lines = [
      [USERNAME, HUD_COLOR],
      [`rotation ${ang}°   bloom ${blm}`, HUD_DIM],
      [`letters ${letStr}`, HUD_DIM],
    ];

    this.ctx.font = this.hudFont;
    this.ctx.textBaseline = "top";
    const top = this.height - margin - lineH * lines.length;
    for (let i = 0; i < lines.length; i++) {
      this.ctx.fillStyle = lines[i][1];
      this.ctx.fillText(lines[i][0], margin, top + i * lineH);
    }
  }
}
