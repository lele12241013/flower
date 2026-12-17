export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FPS = 30;
export const LOOP_SECONDS = 11.0;
export const START_ANGLE = 30.0;
export const BACKGROUND = [5, 5, 5];
export const SEED = 4;

export const INTRO_SECONDS = 4.0;
export const INTRO_FLIGHT = 0.22;
export const INTRO_DOTS = 40000;
export const INTRO_DOT_SIZE = 2.6;
export const INTRO_TURNS = 1.3;
export const INTRO_GLOW = 0.14;
export const BLOOM_START = 0.52;
export const BLOOM_END = 1.0;

export const LILY_RINGS = [
  [1, 8.0, 0.0],
  [4, 35.0, 18.0],
  [6, 65.0, 48.0],
];
export const LILY_LENGTH = 1.22;
export const PETAL_WIDTH = 0.33;
export const SEPAL_WIDTH = 0.22;
export const DEW_PER_PETAL = 4;
export const ROSE_SIZE = 0.43;
export const ROSE_CREAM_RATIO = 0.40;
export const LEAF_COUNT = 26;
export const BREATH = 0.05;

export const BUTTERFLY = true;
export const BUTTERFLY_SPAN = 1.35;
export const BUTTERFLY_FLAPS = 30;

export const CLOSEUP_LILY = 1;
export const CLOSEUP_ZOOM = 2.3;
export const CLOSEUP_TIMES = [0.16, 0.42, 0.62, 0.88];
export const CLOSEUP_SLOWDOWN = 0.62;

export const CAMERA_TILT = 30.0;
export const CAMERA_DISTANCE = 17.0;
export const VIEW_WIDTH = 6.7;
export const CENTER_HEIGHT = 1.05;

export const CHAR_SIZE = 8;
export const LINE_HEIGHT = 0.95;
export const BOLD = true;
export const CELL_FILL = 0.56;
export const BRIGHTNESS = 1.22;
export const OUTLINE = 0.55;
export const PREVIEW_DETAIL = 0.85;

export const LILY_WHITE = [255, 242, 248];
export const LILY_PINK = [250, 98, 168];
export const LILY_DEEP = [214, 14, 100];
export const LILY_SPOT = [122, 0, 44];
export const LILY_THROAT = [190, 216, 84];
export const PETAL_SHADOW = [236, 128, 184];
export const FILAMENT_COLOR = [224, 226, 172];
export const ANTHER_COLOR = [164, 60, 16];
export const STIGMA_COLOR = [150, 70, 110];
export const ROSE_PINK = [244, 150, 150];
export const ROSE_PINK_DARK = [128, 34, 52];
export const ROSE_CREAM = [250, 230, 188];
export const ROSE_CREAM_DARK = [146, 98, 56];
export const LEAF_LIGHT = [104, 158, 74];
export const LEAF_DARK = [16, 46, 26];
export const PAPER_LIGHT = [246, 164, 184];
export const PAPER_DARK = [150, 62, 92];
export const RIBBON_LIGHT = [255, 236, 226];
export const RIBBON_DARK = [176, 120, 124];
export const MORPHO_LIGHT = [120, 222, 255];
export const MORPHO_BLUE = [26, 120, 246];
export const MORPHO_EDGE = [22, 34, 84];
export const DUST_COLOR = [150, 226, 255];

export const USERNAME = "halilcolak.dev";
export const HUD_SIZE = 25;
export const HUD_MARGIN = 56;
export const HUD_COLOR = "rgb(190, 190, 190)";
export const HUD_DIM = "rgb(130, 130, 130)";
export const FONT_FAMILY = 'Consolas, "JetBrains Mono", "Courier New", "DejaVu Sans Mono", Menlo, monospace';

export const EMPTY_M = 0;
export const LILY_M = 1;
export const STAMEN_M = 2;
export const ROSE_M = 3;
export const LEAF_M = 4;
export const PAPER_M = 5;
export const RIBBON_M = 6;
export const WING_M = 7;
export const DEW_M = 8;

export const TOKENS = [
  [" ", " ", " "],
  ["te amo ", "te amo ", "te amo "],
  ["te amo ", "te amo ", "te amo "],
  ["te amo ", "te amo ", "te amo "],
  ["te amo ", "te amo ", "te amo "],
  ["te amo ", "te amo ", "te amo "],
  ["te amo ", "te amo ", "te amo "],
  ["te amo ", "te amo ", "te amo "],
  ["te amo ", "te amo ", "te amo "],
];

export const PAPER_GRAIN = 1.5;
export const DOME_CENTER = [0.0, -0.45, 0.0];

function normalizeVec(v) {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
}

export const KEY_LIGHT = normalizeVec([-0.50, 0.68, 0.54]);
export const RIM_LIGHT = normalizeVec([0.80, 0.35, 0.10]);
