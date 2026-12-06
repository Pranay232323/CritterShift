// All coordinates are world-space pixels. +x = right, +y = down.

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  angle?: number;
}

export interface CourseObstacle extends Rect {
  kind: "crate" | "barrier" | "tower";
}

export interface BouncePad {
  id: string;
  x: number;
  y?: number;
  w?: number;
  power?: number;
  angle?: number;
}

export interface BoostPad {
  id: string;
  x: number;
  y?: number;
  w?: number;
  power?: number;
  angle?: number;
}

export interface MagnetSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  id: string;
}

export interface Collectible {
  id: string;
  x: number;
  y: number;
}

export interface Checkpoint {
  id: string;
  x: number;
  y: number;
}

export interface LevelDefinition {
  id: string;
  name: string;
  subtitle: string;
  groundTop: string;
  groundBottom: string;
  background: {
    scenery: "garden" | "hollow" | "canopy" | "desert" | "alpine";
    skyTop: string;
    skyMiddle: string;
    skyBottom: string;
    farHills: string;
    nearHills: string;
    flowerHue: number;
  };
  groundPolylines: Point[][];
  platforms: Rect[];
  hazards: Rect[];
  obstacles?: CourseObstacle[];
  bouncePads?: BouncePad[];
  boostPads?: BoostPad[];
  magnetSegments: MagnetSegment[];
  collectibles: Collectible[];
  hiddenCollectibles: Collectible[];
  flightZones: { id: string; startX: number; endX: number }[];
  checkpoints: Checkpoint[];
  finish: Rect;
  startPosition: Point;
  worldMinX: number;
  worldMaxX: number;
  deathY: number;
  landmarks: { x: number; y: number; label: string }[];
  /** The advertised journey length, kept separate from world pixels for the title card. */
  journeyDistanceKm?: number;
  /** Target time in ms for the 2nd star rating. */
  parTimeMs?: number;
}

const BASELINE = 560;

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/** Joins consecutive polyline segments while removing duplicate seam vertices. */
function joinChain(...segments: Point[][]): Point[] {
  const result: Point[] = [];
  for (const seg of segments) {
    for (const pt of seg) {
      const prev = result[result.length - 1];
      if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 0.5) {
        result.push({ x: pt.x, y: pt.y });
      }
    }
  }
  return result;
}

function flat(x1: number, x2: number, y: number, step = 100): Point[] {
  const pts: Point[] = [];
  for (let x = x1; x <= x2; x += step) pts.push({ x, y });
  if (pts.length && pts[pts.length - 1].x !== x2) pts.push({ x: x2, y });
  return pts;
}

function bumps(x1: number, x2: number, baseY: number, amp: number, period: number, step = 36): Point[] {
  const pts: Point[] = [];
  const span = x2 - x1;
  for (let x = x1; x <= x2; x += step) {
    const edgeFade = Math.min(smoothstep((x - x1) / 140), smoothstep((x2 - x) / 140));
    const y = baseY - Math.sin(((x - x1) / period) * Math.PI * 2) * amp * edgeFade;
    pts.push({ x, y });
  }
  if (pts.length && pts[pts.length - 1].x !== x2) {
    const edgeFade = span < 200 ? 0 : 0;
    pts.push({ x: x2, y: baseY - edgeFade });
  } else if (pts.length) {
    pts[pts.length - 1].y = baseY;
  }
  return pts;
}

function ramp(x1: number, y1: number, x2: number, y2: number, step = 30): Point[] {
  const pts: Point[] = [];
  const n = Math.max(2, Math.round(Math.abs(x2 - x1) / step));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t });
  }
  return pts;
}

function rollingTerrain(
  startX: number,
  endX: number,
  baseY: number,
  waves: { amplitude: number; wavelength: number; phase: number }[],
  step = 32,
  edgeEasePx = 220
): Point[] {
  const waveHeight = (x: number) =>
    waves.reduce(
      (sum, wave) => sum + wave.amplitude * Math.sin(((x + wave.phase) / wave.wavelength) * Math.PI * 2),
      0
    );
  const points: Point[] = [];
  const span = Math.max(1, endX - startX);
  const easeSpan = Math.min(edgeEasePx, span * 0.35);
  for (let x = startX; x <= endX; x += step) {
    const easeIn = smoothstep((x - startX) / easeSpan);
    const easeOut = smoothstep((endX - x) / easeSpan);
    const envelope = Math.min(easeIn, easeOut);
    const y = baseY - waveHeight(x) * envelope;
    points.push({ x, y });
  }
  if (!points.length || points[points.length - 1].x !== endX) {
    points.push({ x: endX, y: baseY });
  } else {
    points[points.length - 1].y = baseY;
  }
  return points;
}

// ---------------------------------------------------------------------------
// World 1: The Mechanical Garden
// ---------------------------------------------------------------------------
const gardenGround: Point[][] = [
  joinChain(
    flat(-340, 500, BASELINE),
    bumps(500, 1500, BASELINE, 22, 250),
    ramp(1500, BASELINE, 1750, BASELINE - 150)
  ),
  joinChain(ramp(2050, BASELINE - 150, 2300, BASELINE), flat(2300, 3080, BASELINE)),
  joinChain(flat(3440, 3900, BASELINE), ramp(3900, BASELINE, 4150, BASELINE - 150)),
  joinChain(ramp(4950, BASELINE - 150, 5150, BASELINE), flat(5150, 7050, BASELINE)),
];

const garden: LevelDefinition = {
  id: "mechanical-garden",
  name: "The Mechanical Garden",
  subtitle: "Build speed, jump the gaps, and glide through the garden.",
  groundTop: "#5fbf5f",
  groundBottom: "#4a3220",
  background: {
    scenery: "garden",
    skyTop: "#bdeaff", skyMiddle: "#d8f3ff", skyBottom: "#eafff1",
    farHills: "#bfe9c9", nearHills: "#a7e0b6", flowerHue: 330,
  },
  groundPolylines: gardenGround,
  platforms: [
    { x: 2560, y: 430, w: 140, h: 22 },
    { x: 2800, y: 380, w: 140, h: 22 },
    { x: 3040, y: 430, w: 140, h: 22 },
    { x: 3140, y: 500, w: 90, h: 20 },
    { x: 3300, y: 460, w: 90, h: 20 },
  ],
  hazards: [
    { x: 3100, y: 650, w: 320, h: 40 },
    { x: 4180, y: 650, w: 740, h: 40 },
  ],
  bouncePads: [
    { id: "g-bounce-1", x: 2440, w: 86, power: 12.5 },
    { id: "g-bounce-2", x: 6040, w: 86, power: 12 },
  ],
  boostPads: [
    { id: "g-boost-1", x: 1300, w: 120, power: 1.45 },
    { id: "g-boost-2", x: 3720, w: 120, power: 1.45 },
  ],
  magnetSegments: [
    { id: "mwall_up", x1: 5500, y1: 485, x2: 5500, y2: 230 },
    { id: "mceil", x1: 5500, y1: 230, x2: 5820, y2: 230 },
    { id: "mwall_down", x1: 5820, y1: 230, x2: 5820, y2: 485 },
    { id: "mwall_secret", x1: 5500, y1: 230, x2: 5500, y2: 90 },
  ],
  collectibles: [
    { id: "e1", x: 300, y: BASELINE - 60 },
    { id: "e2", x: 760, y: BASELINE - 90 },
    { id: "e3", x: 1040, y: BASELINE - 90 },
    { id: "e4", x: 1320, y: BASELINE - 90 },
    { id: "e5", x: 1900, y: BASELINE - 220 },
    { id: "e6", x: 2600, y: 390 },
    { id: "e7", x: 2840, y: 340 },
    { id: "e8", x: 3080, y: 390 },
    { id: "e9", x: 3180, y: 450 },
    { id: "e10", x: 3340, y: 410 },
    { id: "e11", x: 3650, y: BASELINE - 70 },
    { id: "e12", x: 4350, y: BASELINE - 250 },
    { id: "e13", x: 4600, y: BASELINE - 290 },
    { id: "e14", x: 4850, y: BASELINE - 250 },
    { id: "e15", x: 5300, y: BASELINE - 70 },
    { id: "e16", x: 5660, y: 190 },
    { id: "e17", x: 5950, y: BASELINE - 280 },
    { id: "e18", x: 6200, y: BASELINE - 70 },
    { id: "e19", x: 6450, y: BASELINE - 90 },
    { id: "e20", x: 6620, y: BASELINE - 70 },
  ],
  hiddenCollectibles: [{ id: "hidden1", x: 5500, y: 70 }],
  flightZones: [
    { id: "garden-jump-gap", startX: 1510, endX: 2160 },
    { id: "garden-chasm", startX: 3840, endX: 5200 },
  ],
  checkpoints: [
    { id: "cp0", x: -140, y: BASELINE - 44 },
    { id: "cp1", x: 2420, y: BASELINE - 44 },
    { id: "cp2", x: 3480, y: BASELINE - 44 },
    { id: "cp3", x: 5200, y: BASELINE - 44 },
  ],
  finish: { x: 6820, y: BASELINE - 110, w: 70, h: 220 },
  startPosition: { x: -40, y: BASELINE - 44 },
  worldMinX: -300,
  worldMaxX: 7000,
  deathY: 1000,
  landmarks: [
    { x: 1500, y: BASELINE, label: "jump" },
    { x: 3850, y: BASELINE, label: "glide" },
    { x: 5450, y: BASELINE, label: "magnet" },
    { x: 6750, y: BASELINE, label: "finish" },
  ],
};

// ---------------------------------------------------------------------------
// World 2: Mushroom Hollow
// ---------------------------------------------------------------------------
const hollowGround: Point[][] = [
  joinChain(
    flat(-340, 140, BASELINE),
    rollingTerrain(140, 1460, BASELINE, [
      { amplitude: 24, wavelength: 520, phase: 0 },
      { amplitude: 16, wavelength: 270, phase: 90 },
    ]),
    ramp(1460, BASELINE, 1740, BASELINE - 140, 24)
  ),
  joinChain(
    ramp(2280, BASELINE - 140, 2580, BASELINE, 24),
    rollingTerrain(2580, 4050, BASELINE, [
      { amplitude: 36, wavelength: 980, phase: 200 },
      { amplitude: 16, wavelength: 460, phase: 0 },
    ]),
    ramp(4050, BASELINE, 4330, BASELINE - 170, 24)
  ),
  joinChain(
    ramp(4860, BASELINE - 170, 5200, BASELINE, 24),
    rollingTerrain(5200, 6860, BASELINE, [
      { amplitude: 46, wavelength: 1200, phase: 420 },
      { amplitude: 16, wavelength: 480, phase: 50 },
    ])
  ),
  rollingTerrain(7240, 8800, BASELINE - 10, [
    { amplitude: 32, wavelength: 660, phase: 200 },
    { amplitude: 16, wavelength: 300, phase: 100 },
  ]),
];

const hollow: LevelDefinition = {
  id: "mushroom-hollow",
  name: "Mushroom Hollow",
  subtitle: "Bounce between mushroom caps and ride the wind over the hollow.",
  groundTop: "#db7eaa",
  groundBottom: "#56304f",
  background: {
    scenery: "hollow",
    skyTop: "#f7cce2", skyMiddle: "#fbe4f1", skyBottom: "#fff1dd",
    farHills: "#e9b5c9", nearHills: "#c58caa", flowerHue: 285,
  },
  groundPolylines: hollowGround,
  platforms: [
    // Gap 1 (1740..2280)
    { x: 1800, y: 455, w: 140, h: 20 },
    { x: 2040, y: 415, w: 150, h: 20 },
    // Mid upper mushroom route (high above rollingTerrain)
    { x: 3000, y: 405, w: 150, h: 20 },
    { x: 3260, y: 345, w: 150, h: 20 },
    { x: 3520, y: 395, w: 150, h: 20 },
    // Gap 2 (4330..4860)
    { x: 4410, y: 440, w: 150, h: 20 },
    { x: 4650, y: 385, w: 150, h: 20 },
    // Upper route 2
    { x: 5680, y: 405, w: 160, h: 20 },
    { x: 5940, y: 350, w: 160, h: 20 },
    // Gap 3 (6860..7240)
    { x: 6920, y: 470, w: 130, h: 20 },
    { x: 7090, y: 440, w: 130, h: 20 },
  ],
  hazards: [
    { x: 1770, y: 670, w: 480, h: 60 },
    { x: 4360, y: 690, w: 470, h: 70 },
    { x: 6890, y: 670, w: 320, h: 60 },
  ],
  bouncePads: [
    { id: "h-bounce-1", x: 1825, y: 455, w: 96, power: 12.5 },
    { id: "h-bounce-2", x: 2065, y: 415, w: 96, power: 13 },
    { id: "h-bounce-3", x: 2840, w: 90, power: 13 },
    { id: "h-bounce-4", x: 4435, y: 440, w: 96, power: 13 },
    { id: "h-bounce-5", x: 5520, w: 90, power: 12.5 },
    { id: "h-bounce-6", x: 6940, y: 470, w: 92, power: 13 },
  ],
  boostPads: [
    { id: "h-boost-1", x: 1320, w: 120, power: 1.45 },
    { id: "h-boost-2", x: 3910, w: 120, power: 1.45 },
  ],
  magnetSegments: [
    { id: "hollow-wall", x1: 7500, y1: 480, x2: 7500, y2: 225 },
    { id: "hollow-ceiling", x1: 7500, y1: 225, x2: 7870, y2: 225 },
    { id: "hollow-drop", x1: 7870, y1: 225, x2: 7870, y2: 480 },
  ],
  collectibles: [
    { id: "h1", x: 300, y: 485 }, { id: "h2", x: 900, y: 455 }, { id: "h3", x: 1450, y: 480 },
    { id: "h4", x: 1960, y: 310 }, { id: "h5", x: 2350, y: 400 }, { id: "h6", x: 3075, y: 365 },
    { id: "h7", x: 3335, y: 305 }, { id: "h8", x: 3820, y: 440 }, { id: "h9", x: 4170, y: 360 },
    { id: "h10", x: 4580, y: 285 }, { id: "h11", x: 5100, y: 470 }, { id: "h12", x: 5760, y: 365 },
    { id: "h13", x: 6020, y: 310 }, { id: "h14", x: 7685, y: 185 }, { id: "h15", x: 8250, y: 470 },
  ],
  hiddenCollectibles: [{ id: "hollow-hidden", x: 7685, y: 165 }],
  flightZones: [
    { id: "hollow-gap-one", startX: 1430, endX: 2320 },
    { id: "hollow-gap-two", startX: 4020, endX: 4900 },
    { id: "hollow-gap-three", startX: 6820, endX: 7300 },
  ],
  checkpoints: [
    { id: "hollow-cp0", x: -120, y: BASELINE - 44 },
    { id: "hollow-cp1", x: 2585, y: BASELINE - 44 },
    { id: "hollow-cp2", x: 5210, y: BASELINE - 44 },
    { id: "hollow-cp3", x: 7265, y: BASELINE - 44 },
  ],
  finish: { x: 8550, y: 440, w: 80, h: 220 },
  startPosition: { x: -40, y: BASELINE - 44 },
  worldMinX: -300,
  worldMaxX: 8800,
  deathY: 1000,
  landmarks: [
    { x: 1440, y: BASELINE, label: "jump" },
    { x: 4030, y: BASELINE, label: "glide" },
    { x: 7440, y: BASELINE, label: "magnet" },
    { x: 8480, y: BASELINE, label: "finish" },
  ],
};

// ---------------------------------------------------------------------------
// World 3: Clockwork Canopy
// ---------------------------------------------------------------------------
const canopyGround: Point[][] = [
  joinChain(flat(-340, 700, BASELINE), ramp(700, BASELINE, 1380, BASELINE - 190, 24)),
  joinChain(
    ramp(1840, BASELINE - 190, 2150, BASELINE - 20, 24),
    rollingTerrain(2150, 3850, BASELINE - 20, [
      { amplitude: 44, wavelength: 900, phase: 210 },
      { amplitude: 18, wavelength: 430, phase: 80 },
    ]),
    ramp(3850, BASELINE - 20, 4200, BASELINE + 40, 24)
  ),
  joinChain(
    ramp(4700, BASELINE + 40, 5200, BASELINE - 100, 24),
    rollingTerrain(5200, 7600, BASELINE - 100, [
      { amplitude: 52, wavelength: 1100, phase: 0 },
      { amplitude: 20, wavelength: 500, phase: 130 },
    ]),
    ramp(7600, BASELINE - 100, 7980, BASELINE - 210, 24)
  ),
  joinChain(
    ramp(8460, BASELINE - 210, 8900, BASELINE - 30, 24),
    rollingTerrain(8900, 10550, BASELINE - 30, [
      { amplitude: 50, wavelength: 740, phase: 260 },
      { amplitude: 20, wavelength: 310, phase: 60 },
    ])
  ),
];

const canopy: LevelDefinition = {
  id: "clockwork-canopy",
  name: "Clockwork Canopy",
  subtitle: "A high-speed treetop run with long glides and magnetic shortcuts.",
  groundTop: "#77b8cf",
  groundBottom: "#28465b",
  background: {
    scenery: "canopy",
    skyTop: "#a9d5eb", skyMiddle: "#d1e7ef", skyBottom: "#e5f3ed",
    farHills: "#a6d2ca", nearHills: "#78aaa9", flowerHue: 190,
  },
  groundPolylines: canopyGround,
  platforms: [
    // Gap 1 (1380..1840)
    { x: 1440, y: 425, w: 150, h: 20 },
    { x: 1650, y: 368, w: 150, h: 20 },
    // High canopy platforms
    { x: 2500, y: 410, w: 180, h: 20 },
    { x: 2780, y: 360, w: 180, h: 20 },
    { x: 3060, y: 410, w: 180, h: 20 },
    // Gap 2 (4200..4700)
    { x: 4280, y: 490, w: 150, h: 20 },
    { x: 4490, y: 455, w: 150, h: 20 },
    // High canopy platforms 2
    { x: 6700, y: 310, w: 180, h: 20 },
    { x: 7000, y: 260, w: 180, h: 20 },
    // Gap 3 (7980..8460)
    { x: 8060, y: 410, w: 150, h: 20 },
    { x: 8260, y: 348, w: 150, h: 20 },
  ],
  hazards: [
    { x: 1410, y: 700, w: 400, h: 70 },
    { x: 4230, y: 720, w: 440, h: 80 },
    { x: 8010, y: 700, w: 420, h: 70 },
  ],
  bouncePads: [
    { id: "c-bounce-1", x: 2350, w: 90, power: 13 },
    { id: "c-bounce-2", x: 6540, w: 90, power: 13.5 },
  ],
  boostPads: [
    { id: "c-boost-1", x: 560, w: 130, power: 1.5 },
    { id: "c-boost-2", x: 5250, w: 130, power: 1.5 },
  ],
  magnetSegments: [
    { id: "canopy-rise", x1: 9250, y1: 495, x2: 9250, y2: 200 },
    { id: "canopy-bridge", x1: 9250, y1: 200, x2: 9650, y2: 200 },
    { id: "canopy-fall", x1: 9650, y1: 200, x2: 9650, y2: 410 },
  ],
  collectibles: [
    { id: "c1", x: 250, y: 490 }, { id: "c2", x: 800, y: 430 }, { id: "c3", x: 1200, y: 300 },
    { id: "c4", x: 1580, y: 265 }, { id: "c5", x: 2100, y: 445 }, { id: "c6", x: 2590, y: 370 },
    { id: "c7", x: 2870, y: 320 }, { id: "c8", x: 3350, y: 390 }, { id: "c9", x: 3900, y: 350 },
    { id: "c10", x: 4450, y: 270 }, { id: "c11", x: 5050, y: 370 }, { id: "c12", x: 5700, y: 290 },
    { id: "c13", x: 6790, y: 270 }, { id: "c14", x: 9450, y: 160 }, { id: "c15", x: 10100, y: 440 },
  ],
  hiddenCollectibles: [{ id: "canopy-hidden", x: 9450, y: 140 }],
  flightZones: [
    { id: "canopy-gap-one", startX: 1260, endX: 1880 },
    { id: "canopy-gap-two", startX: 3780, endX: 4740 },
    { id: "canopy-gap-three", startX: 7530, endX: 8500 },
  ],
  checkpoints: [
    { id: "canopy-cp0", x: -120, y: BASELINE - 44 },
    { id: "canopy-cp1", x: 2170, y: BASELINE - 64 },
    { id: "canopy-cp2", x: 5215, y: BASELINE - 144 },
    { id: "canopy-cp3", x: 8920, y: BASELINE - 74 },
  ],
  finish: { x: 10300, y: BASELINE - 140, w: 80, h: 220 },
  startPosition: { x: -40, y: BASELINE - 44 },
  worldMinX: -300,
  worldMaxX: 10500,
  deathY: 1000,
  landmarks: [
    { x: 1100, y: BASELINE, label: "jump" },
    { x: 4160, y: BASELINE, label: "glide" },
    { x: 9200, y: BASELINE, label: "magnet" },
    { x: 10200, y: BASELINE, label: "finish" },
  ],
};

// ---------------------------------------------------------------------------
// World 4: Sunscorch Dunes
// ---------------------------------------------------------------------------
const sunscorchGround: Point[][] = [
  joinChain(
    flat(-340, 140, BASELINE),
    rollingTerrain(140, 3900, BASELINE, [
      { amplitude: 62, wavelength: 1600, phase: 0 },
      { amplitude: 26, wavelength: 560, phase: 260 },
    ])
  ),
  rollingTerrain(4340, 8000, BASELINE + 12, [
    { amplitude: 66, wavelength: 1650, phase: 600 },
    { amplitude: 24, wavelength: 600, phase: 100 },
  ]),
  rollingTerrain(8500, 12550, BASELINE - 8, [
    { amplitude: 70, wavelength: 1850, phase: 150 },
    { amplitude: 26, wavelength: 650, phase: 300 },
  ]),
];

const sunscorch: LevelDefinition = {
  id: "sunscorch-dunes",
  name: "Sunscorch Dunes",
  subtitle: "Surf sweeping sand ridges, cross dry ravines, and chase the sunset.",
  groundTop: "#e7a54f",
  groundBottom: "#75452e",
  background: {
    scenery: "desert",
    skyTop: "#f6a969", skyMiddle: "#ffd39a", skyBottom: "#fff0c9",
    farHills: "#e9b27a", nearHills: "#c98555", flowerHue: 38,
  },
  groundPolylines: sunscorchGround,
  platforms: [
    { x: 3300, y: 420, w: 150, h: 22 }, { x: 3540, y: 375, w: 150, h: 22 },
    { x: 3780, y: 420, w: 150, h: 22 }, { x: 4000, y: 425, w: 150, h: 22 },
    { x: 4170, y: 460, w: 150, h: 22 }, { x: 7850, y: 410, w: 160, h: 22 },
    { x: 8110, y: 365, w: 170, h: 22 }, { x: 8330, y: 425, w: 140, h: 22 },
  ],
  hazards: [
    { x: 3930, y: 700, w: 380, h: 80 },
    { x: 8030, y: 700, w: 440, h: 80 },
  ],
  bouncePads: [
    { id: "s-bounce-1", x: 3160, w: 90, power: 13 },
    { id: "s-bounce-2", x: 7750, w: 90, power: 13.5 },
  ],
  boostPads: [
    { id: "s-boost-1", x: 2100, w: 130, power: 1.5 },
    { id: "s-boost-2", x: 6500, w: 130, power: 1.5 },
    { id: "s-boost-3", x: 11100, w: 130, power: 1.55 },
  ],
  magnetSegments: [
    { id: "dune-climb", x1: 10100, y1: 490, x2: 10100, y2: 185 },
    { id: "dune-arch", x1: 10100, y1: 185, x2: 10500, y2: 185 },
    { id: "dune-drop", x1: 10500, y1: 185, x2: 10500, y2: 555 },
  ],
  collectibles: [
    { id: "d1", x: 300, y: 455 }, { id: "d2", x: 950, y: 360 }, { id: "d3", x: 1650, y: 480 },
    { id: "d4", x: 2450, y: 390 }, { id: "d5", x: 3375, y: 380 }, { id: "d6", x: 3615, y: 335 },
    { id: "d7", x: 4075, y: 385 }, { id: "d8", x: 4900, y: 370 }, { id: "d9", x: 5850, y: 420 },
    { id: "d10", x: 6900, y: 380 }, { id: "d11", x: 7930, y: 370 }, { id: "d12", x: 8195, y: 325 },
    { id: "d13", x: 8750, y: 430 }, { id: "d14", x: 9600, y: 330 }, { id: "d15", x: 10300, y: 145 },
    { id: "d16", x: 10950, y: 400 }, { id: "d17", x: 11600, y: 350 }, { id: "d18", x: 12100, y: 420 },
  ],
  hiddenCollectibles: [{ id: "dune-hidden", x: 10300, y: 125 }],
  flightZones: [
    { id: "dune-gap-one", startX: 3760, endX: 4440 },
    { id: "dune-gap-two", startX: 7850, endX: 8580 },
  ],
  checkpoints: [
    { id: "dune-cp0", x: -120, y: BASELINE - 44 },
    { id: "dune-cp1", x: 4365, y: BASELINE - 44 },
    { id: "dune-cp2", x: 6250, y: BASELINE - 44 },
    { id: "dune-cp3", x: 9150, y: BASELINE - 44 },
  ],
  finish: { x: 12250, y: BASELINE - 110, w: 80, h: 220 },
  startPosition: { x: -40, y: BASELINE - 44 },
  worldMinX: -300,
  worldMaxX: 12500,
  deathY: 1150,
  landmarks: [
    { x: 1800, y: BASELINE, label: "jump" }, { x: 3860, y: BASELINE, label: "glide" },
    { x: 7950, y: BASELINE, label: "jump" }, { x: 10040, y: BASELINE, label: "magnet" },
    { x: 12150, y: BASELINE, label: "finish" },
  ],
};

// ---------------------------------------------------------------------------
// World 5: Frostpeak Ridge
// ---------------------------------------------------------------------------
const frostpeakGround: Point[][] = [
  joinChain(flat(-340, 700, BASELINE), ramp(700, BASELINE, 1380, BASELINE - 200, 24)),
  joinChain(
    ramp(1860, BASELINE - 200, 2500, BASELINE - 20, 24),
    rollingTerrain(2500, 4680, BASELINE - 20, [
      { amplitude: 48, wavelength: 1300, phase: 240 },
      { amplitude: 20, wavelength: 500, phase: 80 },
    ])
  ),
  joinChain(
    rollingTerrain(5220, 7900, BASELINE + 10, [
      { amplitude: 48, wavelength: 1450, phase: 20 },
      { amplitude: 22, wavelength: 520, phase: 200 },
    ]),
    ramp(7900, BASELINE + 10, 8680, BASELINE - 225, 24)
  ),
  joinChain(
    ramp(9120, BASELINE - 225, 9750, BASELINE + 18, 24),
    rollingTerrain(9750, 12380, BASELINE + 18, [
      { amplitude: 52, wavelength: 1500, phase: 400 },
      { amplitude: 20, wavelength: 560, phase: 90 },
    ])
  ),
  joinChain(ramp(12880, BASELINE + 10, 13550, BASELINE - 190, 24), flat(13550, 15250, BASELINE - 190)),
];

const frostpeak: LevelDefinition = {
  id: "frostpeak-ridge",
  name: "Frostpeak Ridge",
  subtitle: "Climb the high country, master icy drops, and make one last mountain run.",
  groundTop: "#a8e7f2",
  groundBottom: "#365878",
  background: {
    scenery: "alpine",
    skyTop: "#9bd2f2", skyMiddle: "#d9f1ff", skyBottom: "#f3fbff",
    farHills: "#b6d9e8", nearHills: "#86b3cf", flowerHue: 205,
  },
  groundPolylines: frostpeakGround,
  platforms: [
    // Gap 1 (1380..1860)
    { x: 1460, y: 420, w: 150, h: 20 }, { x: 1660, y: 358, w: 150, h: 20 },
    // Gap 2 (4680..5220)
    { x: 4740, y: 450, w: 160, h: 20 }, { x: 4980, y: 405, w: 160, h: 20 },
    // Gap 3 (8680..9120)
    { x: 8730, y: 395, w: 150, h: 20 }, { x: 8920, y: 333, w: 150, h: 20 },
    // Gap 4 (12380..12880)
    { x: 12000, y: 410, w: 170, h: 20 },
    { x: 12440, y: 455, w: 170, h: 20 },
    { x: 12660, y: 420, w: 170, h: 20 },
  ],
  hazards: [
    { x: 1410, y: 700, w: 420, h: 80 }, { x: 4710, y: 700, w: 480, h: 80 },
    { x: 8710, y: 700, w: 380, h: 80 }, { x: 12410, y: 700, w: 440, h: 80 },
  ],
  bouncePads: [
    { id: "f-bounce-1", x: 4400, w: 90, power: 13 },
    { id: "f-bounce-2", x: 11820, w: 90, power: 13.5 },
  ],
  boostPads: [
    { id: "f-boost-1", x: 560, w: 130, power: 1.5 },
    { id: "f-boost-2", x: 7720, w: 130, power: 1.55 },
    { id: "f-boost-3", x: 13800, w: 140, power: 1.6 },
  ],
  magnetSegments: [
    { id: "ice-rise", x1: 10700, y1: 450, x2: 10700, y2: 190 },
    { id: "ice-ceiling", x1: 10700, y1: 190, x2: 11100, y2: 190 },
    { id: "ice-drop", x1: 11100, y1: 190, x2: 11100, y2: 545 },
  ],
  collectibles: [
    { id: "f1", x: 350, y: 490 }, { id: "f2", x: 1000, y: 370 }, { id: "f3", x: 1580, y: 270 },
    { id: "f4", x: 2250, y: 420 }, { id: "f5", x: 3100, y: 340 }, { id: "f6", x: 4300, y: 450 },
    { id: "f7", x: 4820, y: 330 }, { id: "f8", x: 5060, y: 360 }, { id: "f9", x: 5500, y: 420 },
    { id: "f10", x: 6500, y: 390 }, { id: "f11", x: 7700, y: 390 }, { id: "f12", x: 8360, y: 350 },
    { id: "f13", x: 8890, y: 260 }, { id: "f14", x: 10200, y: 380 }, { id: "f15", x: 10900, y: 150 },
    { id: "f16", x: 11700, y: 430 }, { id: "f17", x: 12085, y: 370 }, { id: "f18", x: 12740, y: 380 },
    { id: "f19", x: 14000, y: 340 }, { id: "f20", x: 14700, y: 340 },
  ],
  hiddenCollectibles: [{ id: "frost-hidden", x: 10900, y: 130 }],
  flightZones: [
    { id: "frost-gap-one", startX: 1330, endX: 1920 },
    { id: "frost-gap-two", startX: 4620, endX: 5290 },
    { id: "frost-gap-three", startX: 7840, endX: 9160 },
    { id: "frost-gap-four", startX: 12280, endX: 13000 },
  ],
  checkpoints: [
    { id: "frost-cp0", x: -120, y: BASELINE - 44 },
    { id: "frost-cp1", x: 2515, y: BASELINE - 64 },
    { id: "frost-cp2", x: 5235, y: BASELINE - 44 },
    { id: "frost-cp3", x: 9770, y: BASELINE - 44 },
    { id: "frost-cp4", x: 13700, y: BASELINE - 234 },
  ],
  finish: { x: 14950, y: BASELINE - 310, w: 90, h: 240 },
  startPosition: { x: -40, y: BASELINE - 44 },
  worldMinX: -300,
  worldMaxX: 15200,
  deathY: 1250,
  landmarks: [
    { x: 1100, y: BASELINE, label: "jump" }, { x: 4640, y: BASELINE, label: "glide" },
    { x: 8200, y: BASELINE, label: "jump" }, { x: 10640, y: BASELINE, label: "magnet" },
    { x: 14850, y: BASELINE - 190, label: "finish" },
  ],
};

// ---------------------------------------------------------------------------
// Worlds 6–20: Escalating Biome Expeditions (bug-free, punchy, distinct!)
// ---------------------------------------------------------------------------
const EXPEDITION_SCENES: Array<LevelDefinition["background"]["scenery"]> = [
  "garden", "hollow", "canopy", "desert", "alpine",
];
const EXPEDITION_PALETTES = [
  ["#65c96b", "#3b281d", "#b9edff", "#e7fff0", "#9bd8aa", "#68bd87"],
  ["#e58bb2", "#4b2948", "#f7d4ee", "#fff3dc", "#d9a8c3", "#b477a0"],
  ["#63b879", "#254331", "#bde8df", "#f0ffe4", "#8dcc9b", "#4f9d70"],
  ["#e5a84e", "#63371f", "#ffd6a0", "#fff0c7", "#e6b26e", "#bb7544"],
  ["#92cbe0", "#29405e", "#d9f3ff", "#f3fbff", "#a9d8e8", "#6ca9ca"],
];

type SegmentSpec =
  | {
      type: "hills";
      len: number;
      dy?: number;
      amp1: number;
      wl1: number;
      amp2?: number;
      wl2?: number;
      boost?: boolean;
      crates?: number;
    }
  | {
      type: "rampGap";
      width: number;
      rampRise?: number;
      landDrop?: number;
      stones?: number;
      bounce?: boolean;
      boost?: boolean;
      updraft?: boolean;
    }
  | {
      type: "bounceCanyon";
      width: number;
      caps: number;
      updraft?: boolean;
    }
  | {
      type: "thermalGorge";
      width: number;
      islands: number;
    }
  | {
      type: "spikeTrench";
      width: number;
      platforms: number;
      bounce?: boolean;
    }
  | {
      type: "gauntlet";
      style: "crates" | "hurdles" | "bypass";
      count: number;
    }
  | {
      type: "magnet";
      style: "arch" | "stepped" | "twin" | "hanging" | "dualBar";
      overPit: boolean;
      spire?: boolean;
    }
  | {
      type: "plunge";
      drop: number;
      len: number;
      gapWidth: number;
      updraft?: boolean;
    };

interface WorldBlueprint {
  name: string;
  subtitle: string;
  biomeIndex: number; // 0=Copper, 1=Hollow, 2=Switchback, 3=Sunflare, 4=Glacier
  tier: number; // 0..3 difficulty scaling
  segments: SegmentSpec[];
}

const WORLD_BLUEPRINTS: WorldBlueprint[] = [
  // World 6
  {
    name: "Copper Circuit 6",
    subtitle: "Smash through turbo crate runs and ride your first mechanical skyway.",
    biomeIndex: 0,
    tier: 0,
    segments: [
      { type: "gauntlet", style: "crates", count: 3 },
      { type: "rampGap", width: 460, stones: 2, bounce: true, updraft: true },
      { type: "hills", len: 2600, dy: -40, amp1: 24, wl1: 720, amp2: 12, wl2: 340, boost: true },
      { type: "magnet", style: "arch", overPit: false, spire: false },
      { type: "rampGap", width: 480, rampRise: 165, stones: 2, updraft: true },
    ],
  },
  // World 7
  {
    name: "Moonlit Hollow 7",
    subtitle: "Chain bouncy mushroom caps across wide moonlit canyons.",
    biomeIndex: 1,
    tier: 0,
    segments: [
      { type: "bounceCanyon", width: 640, caps: 3, updraft: true },
      { type: "hills", len: 2400, dy: -80, amp1: 28, wl1: 680, amp2: 14, wl2: 310 },
      { type: "magnet", style: "hanging", overPit: true },
      { type: "hills", len: 2200, dy: 80, amp1: 26, wl1: 780, boost: true, crates: 2 },
      { type: "rampGap", width: 520, stones: 2, bounce: true, updraft: true },
    ],
  },
  // World 8
  {
    name: "Verdant Switchback 8",
    subtitle: "Climb stepped magnet skybridges and choose high or low forest routes.",
    biomeIndex: 2,
    tier: 0,
    segments: [
      { type: "gauntlet", style: "bypass", count: 3 },
      { type: "hills", len: 2300, dy: -50, amp1: 30, wl1: 740, amp2: 12, wl2: 350 },
      { type: "magnet", style: "stepped", overPit: true, spire: false },
      { type: "rampGap", width: 540, rampRise: 175, stones: 2, updraft: true },
      { type: "gauntlet", style: "hurdles", count: 3 },
    ],
  },
  // World 9
  {
    name: "Sunflare Run 9",
    subtitle: "Drop into desert ski-jumps and soar across shimmering thermal gorges.",
    biomeIndex: 3,
    tier: 1,
    segments: [
      { type: "hills", len: 1600, dy: -110, amp1: 22, wl1: 760 },
      { type: "plunge", drop: 110, len: 900, gapWidth: 620, updraft: true },
      { type: "thermalGorge", width: 780, islands: 2 },
      { type: "hills", len: 2300, dy: 0, amp1: 34, wl1: 920, amp2: 14, wl2: 410, boost: true },
      { type: "magnet", style: "arch", overPit: true, spire: true },
    ],
  },
  // World 10
  {
    name: "Glacier Relay 10",
    subtitle: "Cross recessed ice-spike trenches and master elevated frost bridges.",
    biomeIndex: 4,
    tier: 1,
    segments: [
      { type: "rampGap", width: 520, rampRise: 170, stones: 2, bounce: true, updraft: true },
      { type: "spikeTrench", width: 640, platforms: 3, bounce: true },
      { type: "hills", len: 2500, dy: -70, amp1: 32, wl1: 820, amp2: 15, wl2: 360, crates: 2 },
      { type: "magnet", style: "stepped", overPit: true, spire: true },
      { type: "gauntlet", style: "crates", count: 4 },
    ],
  },
  // World 11
  {
    name: "Copper Circuit 11",
    subtitle: "Launch mid-air between twin magnetic arches over factory spike pits.",
    biomeIndex: 0,
    tier: 1,
    segments: [
      { type: "gauntlet", style: "crates", count: 5 },
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "hills", len: 2400, dy: -60, amp1: 34, wl1: 760, amp2: 16, wl2: 340, boost: true },
      { type: "bounceCanyon", width: 720, caps: 3, updraft: true },
      { type: "gauntlet", style: "bypass", count: 4 },
    ],
  },
  // World 12
  {
    name: "Moonlit Hollow 12",
    subtitle: "Ride hanging magnetic vines above deep spike trenches and bounce gorges.",
    biomeIndex: 1,
    tier: 1,
    segments: [
      { type: "bounceCanyon", width: 780, caps: 4, updraft: true },
      { type: "hills", len: 2200, dy: -90, amp1: 34, wl1: 700, amp2: 16, wl2: 320 },
      { type: "magnet", style: "hanging", overPit: true },
      { type: "spikeTrench", width: 720, platforms: 3, bounce: true },
      { type: "thermalGorge", width: 820, islands: 2 },
    ],
  },
  // World 13
  {
    name: "Verdant Switchback 13",
    subtitle: "Thread stepped canopy rails and high-speed ridge hurdles.",
    biomeIndex: 2,
    tier: 2,
    segments: [
      { type: "magnet", style: "stepped", overPit: true, spire: true },
      { type: "hills", len: 2500, dy: -80, amp1: 36, wl1: 820, amp2: 18, wl2: 360, boost: true },
      { type: "gauntlet", style: "hurdles", count: 4 },
      { type: "magnet", style: "arch", overPit: true, spire: true },
      { type: "plunge", drop: 95, len: 850, gapWidth: 680, updraft: true },
      { type: "rampGap", width: 580, stones: 2, updraft: true },
    ],
  },
  // World 14
  {
    name: "Sunflare Run 14",
    subtitle: "Glide scorching thermal canyons and leap between twin dune magnets.",
    biomeIndex: 3,
    tier: 2,
    segments: [
      { type: "thermalGorge", width: 860, islands: 2 },
      { type: "hills", len: 2600, dy: -60, amp1: 42, wl1: 980, amp2: 18, wl2: 430, boost: true },
      { type: "spikeTrench", width: 760, platforms: 3, bounce: true },
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "plunge", drop: 110, len: 920, gapWidth: 700, updraft: true },
    ],
  },
  // World 15
  {
    name: "Glacier Relay 15",
    subtitle: "Scale the alpine ridge, swing across hanging rails, and plunge to the finish.",
    biomeIndex: 4,
    tier: 2,
    segments: [
      { type: "hills", len: 2400, dy: -130, amp1: 36, wl1: 840, amp2: 16, wl2: 360, crates: 3 },
      { type: "bounceCanyon", width: 800, caps: 4, updraft: true },
      { type: "magnet", style: "hanging", overPit: true },
      { type: "gauntlet", style: "hurdles", count: 5 },
      { type: "plunge", drop: 130, len: 980, gapWidth: 760, updraft: true },
    ],
  },
  // World 16
  {
    name: "Copper Circuit 16",
    subtitle: "High-velocity crate gauntlets, twin relays, and stepped skyways.",
    biomeIndex: 0,
    tier: 2,
    segments: [
      { type: "gauntlet", style: "crates", count: 5 },
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "spikeTrench", width: 820, platforms: 3, bounce: true },
      { type: "hills", len: 2600, dy: -80, amp1: 40, wl1: 780, amp2: 18, wl2: 340, boost: true },
      { type: "rampGap", width: 640, rampRise: 180, stones: 2, bounce: true, updraft: true },
      { type: "magnet", style: "stepped", overPit: true, spire: true },
    ],
  },
  // World 17
  {
    name: "Moonlit Hollow 17",
    subtitle: "Soar from mushroom chains into midnight thermals and hanging rails.",
    biomeIndex: 1,
    tier: 3,
    segments: [
      { type: "bounceCanyon", width: 840, caps: 4, updraft: true },
      { type: "thermalGorge", width: 900, islands: 2 },
      { type: "hills", len: 2400, dy: -70, amp1: 42, wl1: 760, amp2: 18, wl2: 330 },
      { type: "magnet", style: "hanging", overPit: true },
      { type: "gauntlet", style: "bypass", count: 5 },
      { type: "bounceCanyon", width: 760, caps: 3, updraft: true },
    ],
  },
  // World 18
  {
    name: "Verdant Switchback 18",
    subtitle: "Master dual magnet puzzles, split canopies, and relentless hurdle sprints.",
    biomeIndex: 2,
    tier: 3,
    segments: [
      { type: "magnet", style: "stepped", overPit: true, spire: true },
      { type: "gauntlet", style: "bypass", count: 5 },
      { type: "hills", len: 2800, dy: -90, amp1: 44, wl1: 860, amp2: 20, wl2: 360, boost: true },
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "gauntlet", style: "hurdles", count: 5 },
      { type: "rampGap", width: 680, rampRise: 185, stones: 2, bounce: true, updraft: true },
    ],
  },
  // World 19
  {
    name: "Sunflare Run 19",
    subtitle: "Endure twin thermal gorges, spike trenches, and blazing desert plunges.",
    biomeIndex: 3,
    tier: 3,
    segments: [
      { type: "hills", len: 1800, dy: -120, amp1: 30, wl1: 800 },
      { type: "plunge", drop: 120, len: 940, gapWidth: 740, updraft: true },
      { type: "thermalGorge", width: 960, islands: 2 },
      { type: "spikeTrench", width: 840, platforms: 3, bounce: true },
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "gauntlet", style: "hurdles", count: 5 },
      { type: "thermalGorge", width: 880, islands: 2 },
    ],
  },
  // World 20
  {
    name: "Glacier Relay 20",
    subtitle: "Alpine canyons, twin magnet spires, and an icy summit plunge.",
    biomeIndex: 4,
    tier: 3,
    segments: [
      { type: "hills", len: 2200, dy: -130, amp1: 42, wl1: 820, amp2: 18, wl2: 350, boost: true, crates: 3 },
      { type: "bounceCanyon", width: 860, caps: 4, updraft: true },
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "thermalGorge", width: 1000, islands: 2 },
      { type: "spikeTrench", width: 880, platforms: 3, bounce: true },
      { type: "gauntlet", style: "hurdles", count: 5 },
      { type: "plunge", drop: 135, len: 980, gapWidth: 780, updraft: true },
    ],
  },
  // Worlds 21–25: Chapter 3 — Skyway & Canyon Trials (13,000–14,500 px)
  {
    name: "Piston Overdrive 21",
    subtitle: "Six-crate turbo bursts, dual-side magnet bars, and factory plunges.",
    biomeIndex: 0,
    tier: 3,
    segments: [
      { type: "gauntlet", style: "crates", count: 6 },
      { type: "magnet", style: "dualBar", overPit: true, spire: true },
      { type: "hills", len: 2200, dy: -100, amp1: 40, wl1: 760, amp2: 18, wl2: 330, boost: true },
      { type: "plunge", drop: 120, len: 920, gapWidth: 740, updraft: true },
      { type: "bounceCanyon", width: 840, caps: 4, updraft: true },
      { type: "hills", len: 1900, dy: 60, amp1: 38, wl1: 720, crates: 3 },
      { type: "magnet", style: "stepped", overPit: true, spire: true },
    ],
  },
  {
    name: "Sporelight Gorge 22",
    subtitle: "Thread suspended mushroom rails above glowing spore canyons.",
    biomeIndex: 1,
    tier: 3,
    segments: [
      { type: "bounceCanyon", width: 860, caps: 4, updraft: true },
      { type: "magnet", style: "hanging", overPit: true },
      { type: "hills", len: 2000, dy: -90, amp1: 40, wl1: 700, amp2: 18, wl2: 310, boost: true },
      { type: "thermalGorge", width: 940, islands: 2 },
      { type: "gauntlet", style: "bypass", count: 5 },
      { type: "magnet", style: "dualBar", overPit: true, spire: true },
      { type: "bounceCanyon", width: 900, caps: 5, updraft: true },
    ],
  },
  {
    name: "Canopy Vortex 23",
    subtitle: "Leap between stepped treetop rails and spike-lined forest trenches.",
    biomeIndex: 2,
    tier: 3,
    segments: [
      { type: "magnet", style: "stepped", overPit: true, spire: true },
      { type: "gauntlet", style: "bypass", count: 5 },
      { type: "hills", len: 2100, dy: -85, amp1: 42, wl1: 780, amp2: 18, wl2: 340, boost: true },
      { type: "spikeTrench", width: 860, platforms: 3, bounce: true },
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "hills", len: 2200, dy: -60, amp1: 44, wl1: 800, crates: 3 },
      { type: "rampGap", width: 720, rampRise: 185, stones: 2, bounce: true, updraft: true },
    ],
  },
  {
    name: "Mirage Ridge 24",
    subtitle: "Climb scorching dunes into sweeping thermal gorges and dual-side rails.",
    biomeIndex: 3,
    tier: 3,
    segments: [
      { type: "hills", len: 2200, dy: -120, amp1: 40, wl1: 820, boost: true },
      { type: "plunge", drop: 130, len: 960, gapWidth: 760, updraft: true },
      { type: "thermalGorge", width: 980, islands: 2 },
      { type: "magnet", style: "dualBar", overPit: true, spire: true },
      { type: "hills", len: 2100, dy: 50, amp1: 42, wl1: 790, amp2: 18, wl2: 350 },
      { type: "spikeTrench", width: 880, platforms: 3, bounce: true },
      { type: "gauntlet", style: "hurdles", count: 5 },
    ],
  },
  {
    name: "Permafrost Peak 25",
    subtitle: "Bridge frozen crevasses on hanging rails before a steep glacier drop.",
    biomeIndex: 4,
    tier: 3,
    segments: [
      { type: "rampGap", width: 700, rampRise: 180, stones: 2, bounce: true, updraft: true },
      { type: "bounceCanyon", width: 880, caps: 4, updraft: true },
      { type: "hills", len: 2200, dy: -100, amp1: 42, wl1: 770, crates: 3 },
      { type: "magnet", style: "hanging", overPit: true },
      { type: "gauntlet", style: "hurdles", count: 5 },
      { type: "thermalGorge", width: 980, islands: 2 },
      { type: "plunge", drop: 135, len: 980, gapWidth: 780, updraft: true },
    ],
  },
  // Worlds 26–35: Chapter 4 — Turbo & Magnet Masters (14,600–17,500 px)
  {
    name: "Gearworks Relay 26",
    subtitle: "Chain stepped and twin magnet skyways across brass spike pits.",
    biomeIndex: 0,
    tier: 4,
    segments: [
      { type: "gauntlet", style: "crates", count: 6 },
      { type: "magnet", style: "stepped", overPit: true, spire: true },
      { type: "hills", len: 2100, dy: -80, amp1: 44, wl1: 760, amp2: 20, wl2: 330, boost: true },
      { type: "spikeTrench", width: 900, platforms: 3, bounce: true },
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "gauntlet", style: "bypass", count: 5 },
      { type: "hills", len: 1800, dy: -50, amp1: 42, wl1: 720, crates: 3 },
      { type: "plunge", drop: 130, len: 960, gapWidth: 780, updraft: true },
    ],
  },
  {
    name: "Glowcap Abyss 27",
    subtitle: "Two multi-cap mushroom canyons split by a dual-side magnet bar.",
    biomeIndex: 1,
    tier: 4,
    segments: [
      { type: "bounceCanyon", width: 900, caps: 4, updraft: true },
      { type: "thermalGorge", width: 980, islands: 2 },
      { type: "hills", len: 2100, dy: -90, amp1: 44, wl1: 720, boost: true },
      { type: "magnet", style: "dualBar", overPit: true, spire: true },
      { type: "bounceCanyon", width: 920, caps: 5, updraft: true },
      { type: "spikeTrench", width: 900, platforms: 3, bounce: true },
      { type: "hills", len: 1900, dy: 40, amp1: 42, wl1: 740, crates: 3 },
      { type: "rampGap", width: 740, rampRise: 185, stones: 3, bounce: true, updraft: true },
    ],
  },
  {
    name: "Timberline Twist 28",
    subtitle: "High-speed treetop switchbacks and back-to-back rail transfers.",
    biomeIndex: 2,
    tier: 4,
    segments: [
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "gauntlet", style: "hurdles", count: 6 },
      { type: "hills", len: 2500, dy: -100, amp1: 46, wl1: 800, amp2: 20, wl2: 340, boost: true },
      { type: "magnet", style: "hanging", overPit: true },
      { type: "gauntlet", style: "bypass", count: 5 },
      { type: "hills", len: 2200, dy: -60, amp1: 44, wl1: 760, crates: 3 },
      { type: "thermalGorge", width: 1020, islands: 2 },
    ],
  },
  {
    name: "Sirocco Dunes 29",
    subtitle: "Soar across twin desert thermals and smash dune-top crate runs.",
    biomeIndex: 3,
    tier: 4,
    segments: [
      { type: "plunge", drop: 125, len: 940, gapWidth: 760, updraft: true },
      { type: "thermalGorge", width: 1020, islands: 2 },
      { type: "hills", len: 2500, dy: -70, amp1: 45, wl1: 900, amp2: 18, wl2: 390, boost: true, crates: 4 },
      { type: "magnet", style: "dualBar", overPit: true, spire: true },
      { type: "spikeTrench", width: 920, platforms: 3, bounce: true },
      { type: "hills", len: 2000, dy: -70, amp1: 44, wl1: 800, boost: true },
      { type: "plunge", drop: 135, len: 980, gapWidth: 800, updraft: true },
    ],
  },
  {
    name: "Avalanche Run 30",
    subtitle: "Five-cap ice bounces, stepped spires, and a roaring alpine plunge.",
    biomeIndex: 4,
    tier: 4,
    segments: [
      { type: "hills", len: 2400, dy: -140, amp1: 44, wl1: 800, boost: true, crates: 3 },
      { type: "bounceCanyon", width: 940, caps: 5, updraft: true },
      { type: "magnet", style: "stepped", overPit: true, spire: true },
      { type: "thermalGorge", width: 1000, islands: 2 },
      { type: "hills", len: 2200, dy: 60, amp1: 44, wl1: 760, boost: true },
      { type: "gauntlet", style: "hurdles", count: 6 },
      { type: "plunge", drop: 135, len: 1000, gapWidth: 820, updraft: true },
    ],
  },
  {
    name: "Foundry Blitz 31",
    subtitle: "Relentless mechanical crate runs, twin arches, and stepped spires.",
    biomeIndex: 0,
    tier: 4,
    segments: [
      { type: "gauntlet", style: "crates", count: 6 },
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "hills", len: 2300, dy: -80, amp1: 46, wl1: 760, amp2: 20, wl2: 330, boost: true },
      { type: "spikeTrench", width: 940, platforms: 3, bounce: true },
      { type: "magnet", style: "dualBar", overPit: true, spire: true },
      { type: "gauntlet", style: "hurdles", count: 6 },
      { type: "hills", len: 2000, dy: -40, amp1: 44, wl1: 740, crates: 4 },
      { type: "rampGap", width: 760, rampRise: 190, stones: 3, bounce: true, updraft: true },
    ],
  },
  {
    name: "Lumina Hollow 32",
    subtitle: "Glide through midnight updrafts into five-cap bounce chains.",
    biomeIndex: 1,
    tier: 4,
    segments: [
      { type: "thermalGorge", width: 980, islands: 2 },
      { type: "bounceCanyon", width: 940, caps: 5, updraft: true },
      { type: "hills", len: 2200, dy: -90, amp1: 45, wl1: 740, boost: true },
      { type: "magnet", style: "hanging", overPit: true },
      { type: "gauntlet", style: "bypass", count: 6 },
      { type: "spikeTrench", width: 920, platforms: 3, bounce: true },
      { type: "hills", len: 2100, dy: 50, amp1: 44, wl1: 750, crates: 3 },
      { type: "bounceCanyon", width: 900, caps: 5, updraft: true },
    ],
  },
  {
    name: "Switchback Spire 33",
    subtitle: "Master dual-spire magnet skyways above winding ridge hurdles.",
    biomeIndex: 2,
    tier: 5,
    segments: [
      { type: "magnet", style: "stepped", overPit: true, spire: true },
      { type: "rampGap", width: 740, rampRise: 185, stones: 2, bounce: true, updraft: true },
      { type: "hills", len: 2400, dy: -90, amp1: 46, wl1: 780, amp2: 20, wl2: 340, boost: true },
      { type: "gauntlet", style: "hurdles", count: 6 },
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "plunge", drop: 125, len: 940, gapWidth: 780, updraft: true },
      { type: "hills", len: 2100, dy: -50, amp1: 45, wl1: 760, crates: 3 },
      { type: "thermalGorge", width: 1020, islands: 2 },
    ],
  },
  {
    name: "Sunburst Canyon 34",
    subtitle: "Ride massive desert updrafts and thread dual-side rails over spikes.",
    biomeIndex: 3,
    tier: 5,
    segments: [
      { type: "hills", len: 2400, dy: -95, amp1: 46, wl1: 860, boost: true, crates: 3 },
      { type: "thermalGorge", width: 1040, islands: 2 },
      { type: "plunge", drop: 130, len: 960, gapWidth: 800, updraft: true },
      { type: "magnet", style: "dualBar", overPit: true, spire: true },
      { type: "hills", len: 2300, dy: 40, amp1: 46, wl1: 820, amp2: 20, wl2: 360, boost: true },
      { type: "spikeTrench", width: 960, platforms: 3, bounce: true },
      { type: "thermalGorge", width: 1040, islands: 2 },
    ],
  },
  {
    name: "Iceberg Gauntlet 35",
    subtitle: "Slick icy hills, twin magnet towers, and precision hurdle sprints.",
    biomeIndex: 4,
    tier: 5,
    segments: [
      { type: "bounceCanyon", width: 920, caps: 5, updraft: true },
      { type: "spikeTrench", width: 960, platforms: 3, bounce: true },
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "hills", len: 2600, dy: -110, amp1: 48, wl1: 800, amp2: 22, wl2: 340, boost: true },
      { type: "gauntlet", style: "hurdles", count: 6 },
      { type: "hills", len: 2200, dy: -40, amp1: 46, wl1: 760, crates: 4 },
      { type: "plunge", drop: 140, len: 1000, gapWidth: 830, updraft: true },
    ],
  },
  // Worlds 36–50: Chapter 5 — Apex Grand Prix (17,600–23,000+ px)
  {
    name: "Dynamo Expressway 36",
    subtitle: "Apex-tier clockwork sprints with twin relays and mega-gaps.",
    biomeIndex: 0,
    tier: 5,
    segments: [
      { type: "gauntlet", style: "crates", count: 7 },
      { type: "rampGap", width: 780, rampRise: 190, stones: 3, bounce: true, updraft: true },
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "hills", len: 2400, dy: -90, amp1: 46, wl1: 780, amp2: 20, wl2: 330, boost: true },
      { type: "spikeTrench", width: 960, platforms: 3, bounce: true },
      { type: "gauntlet", style: "bypass", count: 6 },
      { type: "magnet", style: "stepped", overPit: true, spire: true },
      { type: "plunge", drop: 135, len: 980, gapWidth: 820, updraft: true },
    ],
  },
  {
    name: "Moonshade Chasm 37",
    subtitle: "Endless mushroom bounce chains and midnight thermal flights.",
    biomeIndex: 1,
    tier: 5,
    segments: [
      { type: "bounceCanyon", width: 940, caps: 5, updraft: true },
      { type: "thermalGorge", width: 1040, islands: 2 },
      { type: "hills", len: 2400, dy: -95, amp1: 46, wl1: 740, boost: true, crates: 3 },
      { type: "magnet", style: "hanging", overPit: true },
      { type: "spikeTrench", width: 960, platforms: 3, bounce: true },
      { type: "gauntlet", style: "bypass", count: 6 },
      { type: "hills", len: 2200, dy: 50, amp1: 45, wl1: 720, boost: true },
      { type: "bounceCanyon", width: 960, caps: 5, updraft: true },
    ],
  },
  {
    name: "Verdant Apex 38",
    subtitle: "Triple-threat forest rails, elevated bypasses, and ridge jumps.",
    biomeIndex: 2,
    tier: 5,
    segments: [
      { type: "magnet", style: "stepped", overPit: true, spire: true },
      { type: "gauntlet", style: "hurdles", count: 6 },
      { type: "hills", len: 2400, dy: -90, amp1: 48, wl1: 800, amp2: 22, wl2: 340, boost: true },
      { type: "magnet", style: "dualBar", overPit: true, spire: true },
      { type: "hills", len: 2300, dy: -60, amp1: 46, wl1: 780, crates: 4 },
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "gauntlet", style: "bypass", count: 6 },
      { type: "rampGap", width: 800, rampRise: 190, stones: 3, bounce: true, updraft: true },
    ],
  },
  {
    name: "Solaris Drop 39",
    subtitle: "Double desert plunges across colossal sunflare updraft canyons.",
    biomeIndex: 3,
    tier: 5,
    segments: [
      { type: "hills", len: 2400, dy: -120, amp1: 44, wl1: 820, boost: true, crates: 3 },
      { type: "plunge", drop: 135, len: 980, gapWidth: 820, updraft: true },
      { type: "thermalGorge", width: 1060, islands: 2 },
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "hills", len: 2400, dy: 60, amp1: 48, wl1: 840, amp2: 22, wl2: 360, boost: true },
      { type: "spikeTrench", width: 980, platforms: 3, bounce: true },
      { type: "gauntlet", style: "hurdles", count: 6 },
      { type: "plunge", drop: 140, len: 1000, gapWidth: 840, updraft: true },
    ],
  },
  {
    name: "Frostbite Circuit 40",
    subtitle: "Sub-zero hurdles, five-cap bounces, and twin glacier spires.",
    biomeIndex: 4,
    tier: 5,
    segments: [
      { type: "bounceCanyon", width: 940, caps: 5, updraft: true },
      { type: "gauntlet", style: "hurdles", count: 7 },
      { type: "hills", len: 2400, dy: -100, amp1: 48, wl1: 800, amp2: 22, wl2: 340, boost: true },
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "thermalGorge", width: 1060, islands: 2 },
      { type: "spikeTrench", width: 980, platforms: 3, bounce: true },
      { type: "hills", len: 2200, dy: -40, amp1: 46, wl1: 780, crates: 4 },
      { type: "plunge", drop: 140, len: 1020, gapWidth: 850, updraft: true },
    ],
  },
  {
    name: "Clockwork Titan 41",
    subtitle: "Full-throttle crate destruction into twin and stepped brass skyways.",
    biomeIndex: 0,
    tier: 6,
    segments: [
      { type: "gauntlet", style: "crates", count: 7 },
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "hills", len: 2600, dy: -95, amp1: 48, wl1: 790, amp2: 22, wl2: 330, boost: true },
      { type: "spikeTrench", width: 980, platforms: 4, bounce: true },
      { type: "magnet", style: "stepped", overPit: true, spire: true },
      { type: "gauntlet", style: "hurdles", count: 7 },
      { type: "hills", len: 2300, dy: -45, amp1: 48, wl1: 760, crates: 4 },
      { type: "rampGap", width: 820, rampRise: 195, stones: 3, bounce: true, updraft: true },
    ],
  },
  {
    name: "Nebula Capway 42",
    subtitle: "Bounce across glowing mushroom spires and dual-side night rails.",
    biomeIndex: 1,
    tier: 6,
    segments: [
      { type: "bounceCanyon", width: 960, caps: 5, updraft: true },
      { type: "magnet", style: "dualBar", overPit: true, spire: true },
      { type: "hills", len: 2500, dy: -90, amp1: 48, wl1: 740, boost: true, crates: 3 },
      { type: "thermalGorge", width: 1060, islands: 2 },
      { type: "gauntlet", style: "bypass", count: 6 },
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "hills", len: 2300, dy: 45, amp1: 46, wl1: 720, boost: true },
      { type: "bounceCanyon", width: 980, caps: 5, updraft: true },
    ],
  },
  {
    name: "Emerald Gauntlet 43",
    subtitle: "Precision platforming, hanging vines, and relentless ridge hurdles.",
    biomeIndex: 2,
    tier: 6,
    segments: [
      { type: "magnet", style: "stepped", overPit: true, spire: true },
      { type: "spikeTrench", width: 980, platforms: 4, bounce: true },
      { type: "gauntlet", style: "hurdles", count: 7 },
      { type: "hills", len: 2500, dy: -100, amp1: 48, wl1: 800, amp2: 22, wl2: 340, boost: true },
      { type: "magnet", style: "hanging", overPit: true },
      { type: "hills", len: 2500, dy: -50, amp1: 48, wl1: 780, crates: 4 },
      { type: "gauntlet", style: "bypass", count: 6 },
      { type: "thermalGorge", width: 1080, islands: 2 },
    ],
  },
  {
    name: "Inferno Thermal 44",
    subtitle: "Blazing dune launches into colossal thermal chasms and twin rails.",
    biomeIndex: 3,
    tier: 6,
    segments: [
      { type: "plunge", drop: 135, len: 980, gapWidth: 820, updraft: true },
      { type: "thermalGorge", width: 1080, islands: 2 },
      { type: "hills", len: 2500, dy: -80, amp1: 50, wl1: 860, amp2: 22, wl2: 370, boost: true },
      { type: "gauntlet", style: "crates", count: 7 },
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "spikeTrench", width: 1000, platforms: 4, bounce: true },
      { type: "hills", len: 2300, dy: -40, amp1: 48, wl1: 820, boost: true },
      { type: "thermalGorge", width: 1080, islands: 2 },
    ],
  },
  {
    name: "Polar Vortex 45",
    subtitle: "High-altitude ice ridges, six-cap bounces, and twin glacier arches.",
    biomeIndex: 4,
    tier: 6,
    segments: [
      { type: "hills", len: 2500, dy: -135, amp1: 48, wl1: 800, boost: true, crates: 4 },
      { type: "bounceCanyon", width: 1020, caps: 6, updraft: true },
      { type: "magnet", style: "stepped", overPit: true, spire: true },
      { type: "thermalGorge", width: 1080, islands: 2 },
      { type: "hills", len: 2400, dy: 50, amp1: 48, wl1: 780, boost: true },
      { type: "gauntlet", style: "hurdles", count: 7 },
      { type: "spikeTrench", width: 1000, platforms: 4, bounce: true },
      { type: "plunge", drop: 145, len: 1040, gapWidth: 860, updraft: true },
    ],
  },
  {
    name: "Omega Gearworks 46",
    subtitle: "Turbo speedway into twin arches, spike trenches, and dual-side rods.",
    biomeIndex: 0,
    tier: 6,
    segments: [
      { type: "gauntlet", style: "crates", count: 7 },
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "hills", len: 2500, dy: -90, amp1: 50, wl1: 790, amp2: 24, wl2: 330, boost: true },
      { type: "gauntlet", style: "bypass", count: 7 },
      { type: "spikeTrench", width: 1020, platforms: 4, bounce: true },
      { type: "magnet", style: "dualBar", overPit: true, spire: true },
      { type: "hills", len: 2300, dy: -40, amp1: 48, wl1: 760, crates: 4 },
      { type: "plunge", drop: 140, len: 1020, gapWidth: 860, updraft: true },
    ],
  },
  {
    name: "Starlight Hollow 47",
    subtitle: "Master rapid bounce chains, hanging rails, and midnight thermals.",
    biomeIndex: 1,
    tier: 6,
    segments: [
      { type: "bounceCanyon", width: 980, caps: 5, updraft: true },
      { type: "thermalGorge", width: 1080, islands: 2 },
      { type: "hills", len: 2600, dy: -95, amp1: 50, wl1: 740, boost: true, crates: 4 },
      { type: "magnet", style: "hanging", overPit: true },
      { type: "gauntlet", style: "hurdles", count: 7 },
      { type: "spikeTrench", width: 1020, platforms: 4, bounce: true },
      { type: "hills", len: 2400, dy: 40, amp1: 48, wl1: 720, boost: true },
      { type: "bounceCanyon", width: 1040, caps: 6, updraft: true },
    ],
  },
  {
    name: "Skyline Switchback 48",
    subtitle: "Every canopy trick combined: twin arches, hanging vines, and thermals.",
    biomeIndex: 2,
    tier: 6,
    segments: [
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "gauntlet", style: "bypass", count: 7 },
      { type: "hills", len: 2600, dy: -100, amp1: 50, wl1: 790, amp2: 24, wl2: 340, boost: true },
      { type: "magnet", style: "hanging", overPit: true },
      { type: "spikeTrench", width: 1020, platforms: 4, bounce: true },
      { type: "magnet", style: "stepped", overPit: true, spire: true },
      { type: "hills", len: 2400, dy: -45, amp1: 48, wl1: 760, crates: 4 },
      { type: "thermalGorge", width: 1120, islands: 2 },
    ],
  },
  {
    name: "Supernova Run 49",
    subtitle: "Penultimate desert trial of colossal plunges, thermals, and twin rails.",
    biomeIndex: 3,
    tier: 6,
    segments: [
      { type: "hills", len: 2500, dy: -130, amp1: 50, wl1: 840, boost: true, crates: 4 },
      { type: "plunge", drop: 140, len: 1020, gapWidth: 860, updraft: true },
      { type: "thermalGorge", width: 1120, islands: 2 },
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "hills", len: 2500, dy: 50, amp1: 50, wl1: 820, amp2: 24, wl2: 350, boost: true },
      { type: "spikeTrench", width: 1040, platforms: 4, bounce: true },
      { type: "gauntlet", style: "hurdles", count: 8 },
      { type: "magnet", style: "dualBar", overPit: true, spire: true },
      { type: "plunge", drop: 145, len: 1040, gapWidth: 880, updraft: true },
    ],
  },
  // World 50: Grand Championship Finale!
  {
    name: "Apex Glacier 50",
    subtitle: "The ultimate 50th-world finale: 6-cap ice bounces, twin & stepped spires, mega-thermal, and summit plunge.",
    biomeIndex: 4,
    tier: 6,
    segments: [
      { type: "hills", len: 2600, dy: -140, amp1: 52, wl1: 800, amp2: 24, wl2: 340, boost: true, crates: 5 },
      { type: "bounceCanyon", width: 1060, caps: 6, updraft: true },
      { type: "magnet", style: "twin", overPit: true, spire: true },
      { type: "thermalGorge", width: 1160, islands: 2 },
      { type: "hills", len: 2500, dy: 55, amp1: 50, wl1: 780, boost: true },
      { type: "spikeTrench", width: 1060, platforms: 4, bounce: true },
      { type: "magnet", style: "stepped", overPit: true, spire: true },
      { type: "gauntlet", style: "hurdles", count: 8 },
      { type: "plunge", drop: 150, len: 1060, gapWidth: 900, updraft: true },
    ],
  },
];

function makeExpedition(index: number): LevelDefinition {
  const number = index + 6;
  const bp = WORLD_BLUEPRINTS[index];
  const distanceKm = 75 + index * 5;
  const palette = EXPEDITION_PALETTES[bp.biomeIndex];

  const chains: Point[][] = [];
  let activeChain: Point[] = flat(-340, 220, BASELINE);
  let cursorX = 220;
  let cursorY = BASELINE;

  const platforms: Rect[] = [];
  const hazards: Rect[] = [];
  const obstacles: CourseObstacle[] = [];
  const bouncePads: BouncePad[] = [];
  const boostPads: BoostPad[] = [];
  const magnetSegments: MagnetSegment[] = [];
  const collectibles: Collectible[] = [];
  const hiddenCollectibles: Collectible[] = [];
  const flightZones: { id: string; startX: number; endX: number }[] = [];
  const checkpoints: Checkpoint[] = [{ id: `exp${number}-cp-0`, x: -120, y: BASELINE - 44 }];
  const landmarks: { x: number; y: number; label: string }[] = [];

  let uid = 0;
  const nextId = (prefix: string) => `exp${number}-${prefix}-${uid++}`;

  const appendGround = (pts: Point[]) => {
    activeChain = joinChain(activeChain, pts);
    const last = activeChain[activeChain.length - 1];
    cursorX = last.x;
    cursorY = last.y;
  };

  const splitGroundAt = (nextX: number, nextY: number) => {
    chains.push(activeChain);
    activeChain = [{ x: nextX, y: nextY }];
    cursorX = nextX;
    cursorY = nextY;
  };

  const addFlatApron = (len: number, withCheckpoint = false) => {
    const startX = cursorX;
    appendGround(flat(cursorX, cursorX + len, cursorY));
    if (withCheckpoint) {
      checkpoints.push({ id: nextId("cp"), x: startX + Math.min(130, len * 0.45), y: cursorY - 44 });
    }
  };

  // Warm-up orb near start
  collectibles.push({ id: nextId("e"), x: 140, y: BASELINE - 60 });

  for (let sIdx = 0; sIdx < bp.segments.length; sIdx++) {
    const seg = bp.segments[sIdx];
    const addCpHere = sIdx > 0;

    if (seg.type === "hills") {
      addFlatApron(220, addCpHere);
      const targetY = Math.max(390, Math.min(600, cursorY + (seg.dy ?? 0)));
      const dy = targetY - cursorY;
      const startX = cursorX;
      const startY = cursorY;
      const pts: Point[] = [];
      const easeSpan = Math.min(240, seg.len * 0.3);
      for (let dx = 0; dx <= seg.len; dx += 32) {
        const x = startX + dx;
        const progress = smoothstep(dx / seg.len);
        const envelope = Math.min(smoothstep(dx / easeSpan), smoothstep((seg.len - dx) / easeSpan));
        const w1 = seg.amp1 * Math.sin((dx / seg.wl1) * Math.PI * 2);
        const w2 = (seg.amp2 ?? 0) * Math.sin((dx / (seg.wl2 ?? 350)) * Math.PI * 2);
        const y = startY + dy * progress - (w1 + w2) * envelope;
        pts.push({ x, y });
      }
      pts[pts.length - 1] = { x: startX + seg.len, y: targetY };
      appendGround(pts);

      if (seg.boost) {
        boostPads.push({ id: nextId("boost"), x: startX + Math.round(seg.len * 0.28), w: 125, power: 1.52 + Math.min(0.2, bp.tier * 0.04) });
      }
      if (seg.crates) {
        for (let c = 0; c < seg.crates; c++) {
          obstacles.push({
            x: startX + Math.round(seg.len * (0.42 + c * 0.14)),
            y: targetY - 42,
            w: 44,
            h: 42,
            kind: "crate",
          });
        }
      }
      collectibles.push(
        { id: nextId("e"), x: startX + Math.round(seg.len * 0.35), y: startY - 75 },
        { id: nextId("e"), x: startX + Math.round(seg.len * 0.72), y: targetY - 75 }
      );
    } else if (seg.type === "rampGap") {
      addFlatApron(260, addCpHere);
      const rise = seg.rampRise ?? 155;
      const drop = seg.landDrop ?? rise;
      const rampLen = 260;
      if (seg.boost !== false) {
        boostPads.push({ id: nextId("boost"), x: cursorX - 150, w: 125, power: 1.5 + Math.min(0.2, bp.tier * 0.04) });
      }
      landmarks.push({ x: cursorX + 40, y: cursorY, label: seg.updraft ? "glide" : "jump" });
      const topY = Math.max(350, cursorY - rise);
      appendGround(ramp(cursorX, cursorY, cursorX + rampLen, topY));
      const gapStart = cursorX;
      const gapEnd = gapStart + seg.width;
      const stones = seg.stones ?? 2;
      for (let i = 0; i < stones; i++) {
        const t = (i + 0.5) / stones;
        const px = Math.round(gapStart + seg.width * t - 70);
        const progress = stones <= 1 ? 1 : i / (stones - 1);
        const py = Math.round(topY + 28 - progress * 34);
        platforms.push({ x: px, y: py, w: 140, h: 20 });
        if (seg.bounce && i === 0) {
          bouncePads.push({ id: nextId("bounce"), x: px + 22, y: py, w: 94, power: 13.2 });
        }
        collectibles.push({ id: nextId("e"), x: px + 70, y: py - 95 });
      }
      hazards.push({ x: gapStart + 25, y: Math.max(680, topY + 230), w: seg.width - 50, h: 55 });
      if (seg.updraft) {
        flightZones.push({ id: nextId("flight"), startX: gapStart - 120, endX: gapEnd + 130 });
      }
      const landEndY = Math.min(600, topY + drop);
      splitGroundAt(gapEnd, topY);
      appendGround(ramp(gapEnd, topY, gapEnd + 250, landEndY));
      addFlatApron(180, false);
    } else if (seg.type === "bounceCanyon") {
      addFlatApron(240, addCpHere);
      landmarks.push({ x: cursorX - 30, y: cursorY, label: "jump" });
      const canyonStart = cursorX;
      const canyonEnd = canyonStart + seg.width;
      const baseTop = cursorY;
      for (let i = 0; i < seg.caps; i++) {
        const px = Math.round(canyonStart + 45 + (i / seg.caps) * (seg.width - 140));
        const waveY = i % 2 === 0 ? -45 : -95;
        const py = baseTop + waveY;
        platforms.push({ x: px, y: py, w: 130, h: 20 });
        bouncePads.push({ id: nextId("bounce"), x: px + 18, y: py, w: 94, power: 13.2 + Math.min(1.1, bp.tier * 0.2) });
        collectibles.push({ id: nextId("e"), x: px + 65, y: py - 105 });
      }
      hazards.push({ x: canyonStart + 20, y: Math.max(685, baseTop + 135), w: seg.width - 40, h: 55 });
      if (seg.updraft) {
        flightZones.push({ id: nextId("flight"), startX: canyonStart - 80, endX: canyonEnd + 120 });
      }
      splitGroundAt(canyonEnd, baseTop);
      addFlatApron(200, false);
    } else if (seg.type === "thermalGorge") {
      addFlatApron(280, addCpHere);
      boostPads.push({ id: nextId("boost"), x: cursorX - 150, w: 130, power: 1.56 });
      landmarks.push({ x: cursorX + 20, y: cursorY, label: "glide" });
      const rampY = Math.max(350, cursorY - 140);
      appendGround(ramp(cursorX, cursorY, cursorX + 240, rampY));
      const gorgeStart = cursorX;
      const gorgeEnd = gorgeStart + seg.width;
      flightZones.push({ id: nextId("flight"), startX: gorgeStart - 180, endX: gorgeEnd + 160 });
      hazards.push({ x: gorgeStart + 25, y: Math.max(690, rampY + 250), w: seg.width - 50, h: 60 });
      for (let i = 0; i < seg.islands; i++) {
        const t = (i + 1) / (seg.islands + 1);
        const ix = Math.round(gorgeStart + seg.width * t - 75);
        const iy = rampY + 60 - (i % 2) * 35;
        platforms.push({ x: ix, y: iy, w: 150, h: 20 });
        if (i === 0) bouncePads.push({ id: nextId("bounce"), x: ix + 28, y: iy, w: 92, power: 13.5 });
      }
      // Mid-air orb rings rewarding high glide!
      for (let k = 1; k <= 3; k++) {
        collectibles.push({
          id: nextId("e"),
          x: Math.round(gorgeStart + (seg.width * k) / 4),
          y: rampY - 50 - (k === 2 ? 40 : 0),
        });
      }
      splitGroundAt(gorgeEnd, rampY + 20);
      appendGround(ramp(gorgeEnd, rampY + 20, gorgeEnd + 240, Math.min(585, rampY + 140)));
      addFlatApron(180, false);
    } else if (seg.type === "spikeTrench") {
      addFlatApron(240, addCpHere);
      const topY = cursorY;
      const trenchY = topY + 95;
      const startX = cursorX;
      appendGround(ramp(startX, topY, startX + 110, trenchY));
      appendGround(flat(cursorX, cursorX + seg.width, trenchY));
      hazards.push({ x: startX + 125, y: trenchY - 24, w: seg.width - 30, h: 24 });
      for (let i = 0; i < seg.platforms; i++) {
        const px = Math.round(startX + 120 + (i / seg.platforms) * (seg.width - 100));
        const py = topY - 15 - (i % 2) * 45;
        platforms.push({ x: px, y: py, w: 140, h: 20 });
        if (seg.bounce && i % 2 === 0) {
          bouncePads.push({ id: nextId("bounce"), x: px + 24, y: py, w: 90, power: 12.8 });
        }
        collectibles.push({ id: nextId("e"), x: px + 70, y: py - 55 });
      }
      appendGround(ramp(cursorX, trenchY, cursorX + 110, topY));
      addFlatApron(180, false);
    } else if (seg.type === "gauntlet") {
      const runwayLen = 320 + seg.count * 220;
      const startX = cursorX;
      addFlatApron(runwayLen, addCpHere);
      if (seg.style === "crates") {
        boostPads.push({ id: nextId("boost"), x: startX + 200, w: 135, power: 1.62 });
        for (let i = 0; i < seg.count; i++) {
          const cx = startX + 410 + i * 155;
          obstacles.push({ x: cx, y: cursorY - 44, w: 46, h: 44, kind: "crate" });
          if (i % 2 === 0) collectibles.push({ id: nextId("e"), x: cx + 23, y: cursorY - 95 });
        }
      } else if (seg.style === "hurdles") {
        boostPads.push({ id: nextId("boost"), x: startX + 190, w: 125, power: 1.52 });
        for (let i = 0; i < seg.count; i++) {
          const hx = startX + 400 + i * 225;
          const h = Math.min(46, 33 + bp.tier * 3 + (i % 2) * 6);
          obstacles.push({ x: hx, y: cursorY - h, w: 38, h, kind: i % 2 === 0 ? "barrier" : "tower" });
          collectibles.push({ id: nextId("e"), x: hx + 19, y: cursorY - h - 65 });
        }
      } else {
        // Elevated bypass over dense barriers
        const bPos = startX + 230;
        bouncePads.push({ id: nextId("bounce"), x: bPos, w: 92, power: 13.5 });
        for (let i = 0; i < seg.count; i++) {
          const hx = startX + 380 + i * 200;
          obstacles.push({ x: hx, y: cursorY - 42, w: 40, h: 42, kind: i % 2 === 0 ? "barrier" : "crate" });
        }
        platforms.push(
          { x: startX + 360, y: cursorY - 135, w: 165, h: 20 },
          { x: startX + 620, y: cursorY - 165, w: 165, h: 20 }
        );
        collectibles.push(
          { id: nextId("e"), x: startX + 440, y: cursorY - 175 },
          { id: nextId("e"), x: startX + 700, y: cursorY - 205 }
        );
      }
    } else if (seg.type === "magnet") {
      addFlatApron(260, addCpHere);
      landmarks.push({ x: cursorX - 30, y: cursorY, label: "magnet" });
      const baseGroundY = cursorY;
      const railBottom = baseGroundY - 75;
      const ceilY = baseGroundY - 325;
      const mStart = cursorX;

      if (seg.style === "arch") {
        const span = 400 + bp.tier * 25;
        const spireX = mStart + Math.round(span * 0.5);
        magnetSegments.push(
          { id: nextId("mag-rise"), x1: mStart, y1: railBottom, x2: mStart, y2: ceilY },
          ...(seg.spire
            ? [
                { id: nextId("mag-ceil-l"), x1: mStart, y1: ceilY, x2: spireX, y2: ceilY },
                { id: nextId("mag-ceil-r"), x1: spireX, y1: ceilY, x2: mStart + span, y2: ceilY },
                { id: nextId("mag-spire"), x1: spireX, y1: ceilY, x2: spireX, y2: ceilY - 105 },
              ]
            : [{ id: nextId("mag-ceil"), x1: mStart, y1: ceilY, x2: mStart + span, y2: ceilY }]),
          { id: nextId("mag-drop"), x1: mStart + span, y1: ceilY, x2: mStart + span, y2: railBottom }
        );
        collectibles.push(
          { id: nextId("e"), x: mStart + Math.round(span * 0.25), y: ceilY - 40 },
          { id: nextId("e"), x: mStart + Math.round(span * 0.75), y: ceilY - 40 }
        );
        hiddenCollectibles.push({
          id: nextId("hidden"),
          x: spireX,
          y: seg.spire ? ceilY - 125 : ceilY - 55,
        });
        if (seg.overPit) {
          const pitEnd = mStart + span - 20;
          platforms.push({ x: mStart + Math.round(span * 0.35), y: baseGroundY - 60, w: 120, h: 20 });
          hazards.push({ x: mStart + 35, y: baseGroundY + 115, w: span - 70, h: 55 });
          splitGroundAt(pitEnd, baseGroundY);
        } else {
          appendGround(flat(mStart, mStart + span + 80, baseGroundY));
        }
        addFlatApron(200, false);
      } else if (seg.style === "stepped") {
        const w1 = 230;
        const w2 = 240;
        const midX = mStart + w1;
        const endX = midX + w2;
        const lowCeil = baseGroundY - 235;
        const highCeil = baseGroundY - 355;
        const spireX = midX + Math.round(w2 * 0.5);
        magnetSegments.push(
          { id: nextId("mag-rise"), x1: mStart, y1: railBottom, x2: mStart, y2: lowCeil },
          { id: nextId("mag-low"), x1: mStart, y1: lowCeil, x2: midX, y2: lowCeil },
          { id: nextId("mag-step"), x1: midX, y1: lowCeil, x2: midX, y2: highCeil },
          ...(seg.spire
            ? [
                { id: nextId("mag-high-l"), x1: midX, y1: highCeil, x2: spireX, y2: highCeil },
                { id: nextId("mag-high-r"), x1: spireX, y1: highCeil, x2: endX, y2: highCeil },
                { id: nextId("mag-spire"), x1: spireX, y1: highCeil, x2: spireX, y2: highCeil - 95 },
              ]
            : [{ id: nextId("mag-high"), x1: midX, y1: highCeil, x2: endX, y2: highCeil }]),
          { id: nextId("mag-drop"), x1: endX, y1: highCeil, x2: endX, y2: railBottom }
        );
        collectibles.push(
          { id: nextId("e"), x: mStart + 115, y: lowCeil - 40 },
          { id: nextId("e"), x: midX + 120, y: highCeil - 40 }
        );
        hiddenCollectibles.push({
          id: nextId("hidden"),
          x: seg.spire ? spireX : midX + 120,
          y: seg.spire ? highCeil - 115 : highCeil - 55,
        });
        if (seg.overPit) {
          platforms.push(
            { x: mStart + 70, y: baseGroundY - 55, w: 120, h: 20 },
            { x: midX + 70, y: baseGroundY - 85, w: 120, h: 20 }
          );
          hazards.push({ x: mStart + 35, y: baseGroundY + 115, w: w1 + w2 - 70, h: 55 });
          splitGroundAt(endX - 10, baseGroundY);
        } else {
          appendGround(flat(mStart, endX + 80, baseGroundY));
        }
        addFlatApron(200, false);
      } else if (seg.style === "twin") {
        // Twin magnet arches over a wide pit with a mid-air Space jump + Q re-attach!
        const a1W = 240;
        const midGap = 190;
        const a2Start = mStart + a1W + midGap;
        const a2W = 250;
        const spireX = a2Start + Math.round(a2W * 0.5);
        magnetSegments.push(
          { id: nextId("mag-1-rise"), x1: mStart, y1: railBottom, x2: mStart, y2: ceilY },
          { id: nextId("mag-1-ceil"), x1: mStart, y1: ceilY, x2: mStart + a1W, y2: ceilY },
          { id: nextId("mag-1-drop"), x1: mStart + a1W, y1: ceilY, x2: mStart + a1W, y2: railBottom },
          { id: nextId("mag-2-rise"), x1: a2Start, y1: railBottom, x2: a2Start, y2: ceilY },
          ...(seg.spire
            ? [
                { id: nextId("mag-2-ceil-l"), x1: a2Start, y1: ceilY, x2: spireX, y2: ceilY },
                { id: nextId("mag-2-ceil-r"), x1: spireX, y1: ceilY, x2: a2Start + a2W, y2: ceilY },
                { id: nextId("mag-2-spire"), x1: spireX, y1: ceilY, x2: spireX, y2: ceilY - 100 },
              ]
            : [{ id: nextId("mag-2-ceil"), x1: a2Start, y1: ceilY, x2: a2Start + a2W, y2: ceilY }]),
          { id: nextId("mag-2-drop"), x1: a2Start + a2W, y1: ceilY, x2: a2Start + a2W, y2: railBottom }
        );
        collectibles.push(
          { id: nextId("e"), x: mStart + 120, y: ceilY - 40 },
          { id: nextId("e"), x: mStart + a1W + Math.round(midGap / 2), y: ceilY - 45 },
          { id: nextId("e"), x: a2Start + 125, y: ceilY - 40 }
        );
        hiddenCollectibles.push({
          id: nextId("hidden"),
          x: spireX,
          y: seg.spire ? ceilY - 120 : ceilY - 55,
        });
        const totalPit = a1W + midGap + a2W;
        if (seg.overPit) {
          platforms.push(
            { x: mStart + 80, y: baseGroundY - 60, w: 120, h: 20 },
            { x: mStart + a1W + 30, y: baseGroundY - 85, w: 130, h: 20 },
            { x: a2Start + 70, y: baseGroundY - 55, w: 120, h: 20 }
          );
          hazards.push({ x: mStart + 30, y: baseGroundY + 120, w: totalPit - 60, h: 55 });
          flightZones.push({ id: nextId("flight"), startX: mStart + a1W - 40, endX: a2Start + 40 });
          splitGroundAt(mStart + totalPit - 15, baseGroundY);
        } else {
          appendGround(flat(mStart, mStart + totalPit + 80, baseGroundY));
        }
        addFlatApron(200, false);
      } else if (seg.style === "dualBar") {
        // Dual-side horizontal magnet rail over a spike canyon: flip Top <-> Bottom & Left <-> Right on the spire!
        const barW = 480 + Math.min(120, bp.tier * 20);
        const barY = baseGroundY - 215;
        const spireX = mStart + Math.round(barW * 0.5);
        magnetSegments.push(
          { id: nextId("mag-rise"), x1: mStart, y1: railBottom, x2: mStart, y2: barY },
          ...(seg.spire
            ? [
                { id: nextId("mag-bar-l"), x1: mStart, y1: barY, x2: spireX, y2: barY },
                { id: nextId("mag-bar-r"), x1: spireX, y1: barY, x2: mStart + barW, y2: barY },
                { id: nextId("mag-spire"), x1: spireX, y1: barY, x2: spireX, y2: barY - 105 },
              ]
            : [{ id: nextId("mag-bar"), x1: mStart, y1: barY, x2: mStart + barW, y2: barY }]),
          { id: nextId("mag-drop"), x1: mStart + barW, y1: barY, x2: mStart + barW, y2: railBottom }
        );
        // Orbs on BOTH top and bottom of the bar to reward switching sides!
        collectibles.push(
          { id: nextId("e"), x: mStart + Math.round(barW * 0.25), y: barY - 42 },
          { id: nextId("e"), x: mStart + Math.round(barW * 0.25), y: barY + 46 },
          { id: nextId("e"), x: mStart + Math.round(barW * 0.75), y: barY + 46 },
          { id: nextId("e"), x: mStart + Math.round(barW * 0.75), y: barY - 42 }
        );
        hiddenCollectibles.push({
          id: nextId("hidden"),
          x: spireX,
          y: seg.spire ? barY - 125 : barY - 60,
        });
        if (seg.overPit) {
          platforms.push(
            { x: mStart + 90, y: baseGroundY - 55, w: 120, h: 20 },
            { x: mStart + barW - 210, y: baseGroundY - 55, w: 120, h: 20 }
          );
          hazards.push({ x: mStart + 35, y: baseGroundY + 120, w: barW - 70, h: 55 });
          splitGroundAt(mStart + barW - 15, baseGroundY);
        } else {
          appendGround(flat(mStart, mStart + barW + 80, baseGroundY));
        }
        addFlatApron(200, false);
      } else {
        // Hanging overhead magnet rail over a canyon (bounce up -> Q grab -> ride -> launch!)
        const pitW = 620 + bp.tier * 40;
        const railY = baseGroundY - 195;
        const railStart = mStart + 110;
        const railEnd = mStart + pitW - 110;
        bouncePads.push({ id: nextId("bounce"), x: mStart - 110, w: 92, power: 13.5 });
        magnetSegments.push({ id: nextId("mag-hang"), x1: railStart, y1: railY, x2: railEnd, y2: railY });
        collectibles.push(
          { id: nextId("e"), x: railStart + 80, y: railY - 40 },
          { id: nextId("e"), x: railEnd - 80, y: railY - 40 }
        );
        hiddenCollectibles.push({ id: nextId("hidden"), x: Math.round((railStart + railEnd) / 2), y: railY - 65 });
        platforms.push({ x: mStart + Math.round(pitW * 0.42), y: baseGroundY - 50, w: 135, h: 20 });
        hazards.push({ x: mStart + 30, y: baseGroundY + 130, w: pitW - 60, h: 55 });
        flightZones.push({ id: nextId("flight"), startX: mStart - 60, endX: mStart + pitW + 80 });
        splitGroundAt(mStart + pitW, baseGroundY);
        addFlatApron(200, false);
      }
    } else if (seg.type === "plunge") {
      addFlatApron(200, addCpHere);
      const startY = cursorY;
      const valleyY = Math.min(605, startY + seg.drop);
      const launchY = Math.max(365, valleyY - 125);
      const dropLen = Math.round(seg.len * 0.62);
      const upLen = seg.len - dropLen;
      appendGround(ramp(cursorX, startY, cursorX + dropLen, valleyY));
      boostPads.push({ id: nextId("boost"), x: cursorX - 50, w: 125, power: 1.58 });
      landmarks.push({ x: cursorX + 40, y: valleyY, label: seg.updraft ? "glide" : "jump" });
      appendGround(ramp(cursorX, valleyY, cursorX + upLen, launchY));
      const gapStart = cursorX;
      const gapEnd = gapStart + seg.gapWidth;
      platforms.push(
        { x: gapStart + Math.round(seg.gapWidth * 0.25), y: launchY + 28, w: 140, h: 20 },
        { x: gapStart + Math.round(seg.gapWidth * 0.62), y: launchY - 8, w: 140, h: 20 }
      );
      bouncePads.push({ id: nextId("bounce"), x: gapStart + Math.round(seg.gapWidth * 0.25) + 24, y: launchY + 28, w: 92, power: 13.4 });
      collectibles.push(
        { id: nextId("e"), x: gapStart + Math.round(seg.gapWidth * 0.45), y: launchY - 75 },
        { id: nextId("e"), x: gapStart + Math.round(seg.gapWidth * 0.78), y: launchY - 55 }
      );
      hazards.push({ x: gapStart + 25, y: Math.max(690, valleyY + 120), w: seg.gapWidth - 50, h: 55 });
      if (seg.updraft) {
        flightZones.push({ id: nextId("flight"), startX: gapStart - 100, endX: gapEnd + 140 });
      }
      const landY = Math.min(585, launchY + 115);
      splitGroundAt(gapEnd, launchY);
      appendGround(ramp(gapEnd, launchY, gapEnd + 240, landY));
      addFlatApron(200, false);
    }
  }

  // Guarantee strictly increasing world distance for Worlds 21–50 while keeping action dense
  if (number >= 21) {
    const targetEnd = 12900 + (number - 21) * 320;
    const needed = targetEnd - 520 - cursorX;
    if (needed > 300) {
      addFlatApron(200, true);
      const runLen = Math.max(360, targetEnd - 520 - cursorX);
      const startX = cursorX;
      const startY = cursorY;
      const targetY = BASELINE;
      const dy = targetY - startY;
      const pts: Point[] = [];
      const easeSpan = Math.min(240, runLen * 0.3);
      for (let dx = 0; dx <= runLen; dx += 32) {
        const x = startX + dx;
        const progress = smoothstep(dx / runLen);
        const envelope = Math.min(smoothstep(dx / easeSpan), smoothstep((runLen - dx) / easeSpan));
        const wave = (38 + bp.tier * 2) * Math.sin((dx / 760) * Math.PI * 2) + 16 * Math.sin((dx / 330) * Math.PI * 2);
        pts.push({ x, y: startY + dy * progress - wave * envelope });
      }
      pts[pts.length - 1] = { x: startX + runLen, y: targetY };
      appendGround(pts);
      boostPads.push({ id: nextId("boost"), x: startX + Math.round(runLen * 0.25), w: 125, power: 1.65 });
      const midCrates = Math.min(4, 1 + Math.floor(bp.tier / 2));
      for (let c = 0; c < midCrates; c++) {
        obstacles.push({
          x: startX + Math.round(runLen * (0.45 + c * 0.1)),
          y: targetY - 42,
          w: 44,
          h: 42,
          kind: c % 2 === 0 ? "crate" : "barrier",
        });
      }
      collectibles.push(
        { id: nextId("e"), x: startX + Math.round(runLen * 0.35), y: targetY - 75 },
        { id: nextId("e"), x: startX + Math.round(runLen * 0.75), y: targetY - 75 }
      );
    }
  }

  // Final sprint & finish gate
  addFlatApron(520, false);
  const finishX = cursorX - 240;
  landmarks.push({ x: finishX - 180, y: cursorY, label: "finish" });
  chains.push(activeChain);

  const worldNames = ["Copper Circuit", "Moonlit Hollow", "Verdant Switchback", "Sunflare Run", "Glacier Relay"];
  return {
    id: `expedition-${number}`,
    name: bp.name || `${worldNames[bp.biomeIndex]} ${number}`,
    subtitle: `${bp.subtitle} (${distanceKm} km stage)`,
    groundTop: palette[0],
    groundBottom: palette[1],
    background: {
      scenery: EXPEDITION_SCENES[bp.biomeIndex],
      skyTop: palette[2],
      skyMiddle: palette[3],
      skyBottom: "#fff8e8",
      farHills: palette[4],
      nearHills: palette[5],
      flowerHue: (index * 47) % 360,
    },
    groundPolylines: chains,
    platforms,
    hazards,
    obstacles,
    bouncePads,
    boostPads,
    magnetSegments,
    collectibles,
    hiddenCollectibles,
    flightZones,
    checkpoints,
    finish: { x: finishX, y: cursorY - 120, w: 90, h: 240 },
    startPosition: { x: -40, y: BASELINE - 44 },
    worldMinX: -300,
    worldMaxX: cursorX + 80,
    deathY: 1250,
    landmarks,
    journeyDistanceKm: distanceKm,
  };
}

function surfaceYOnSegment(level: LevelDefinition, x: number): number | null {
  for (const chain of level.groundPolylines) {
    for (let index = 0; index < chain.length - 1; index++) {
      const a = chain[index];
      const b = chain[index + 1];
      const minX = Math.min(a.x, b.x);
      const maxX = Math.max(a.x, b.x);
      if (x >= minX && x <= maxX) {
        const t = (x - a.x) / (b.x - a.x || 1);
        return a.y + (b.y - a.y) * t;
      }
    }
  }
  return null;
}

function surfaceAngleOnSegment(level: LevelDefinition, x: number): number {
  for (const chain of level.groundPolylines) {
    for (let index = 0; index < chain.length - 1; index++) {
      const a = chain[index];
      const b = chain[index + 1];
      const minX = Math.min(a.x, b.x);
      const maxX = Math.max(a.x, b.x);
      if (x >= minX && x <= maxX && Math.hypot(b.x - a.x, b.y - a.y) >= 1) {
        return Math.atan2(b.y - a.y, b.x - a.x);
      }
    }
  }
  return 0;
}

function surfaceYAt(level: LevelDefinition, x: number): number {
  const exact = surfaceYOnSegment(level, x);
  if (exact !== null) return exact;
  let closest = { distance: Number.POSITIVE_INFINITY, y: BASELINE };
  for (const chain of level.groundPolylines) {
    for (const point of chain) {
      const distance = Math.abs(point.x - x);
      if (distance < closest.distance) closest = { distance, y: point.y };
    }
  }
  return closest.y;
}

function alignLevelSpawns(level: LevelDefinition): LevelDefinition {
  const collectibles = level.collectibles.map((collectible) => {
    const exactGroundY = surfaceYOnSegment(level, collectible.x);
    const terrainY = exactGroundY ?? surfaceYAt(level, collectible.x);
    const platformY = level.platforms
      .filter((platform) => collectible.x >= platform.x && collectible.x <= platform.x + platform.w)
      .map((platform) => platform.y)
      .filter((y) => y >= collectible.y && y < terrainY)
      .sort((a, b) => a - b)[0];
    const supportY = platformY ?? terrainY;
    const nearMagnet = level.magnetSegments.some(
      (m) =>
        collectible.x >= Math.min(m.x1, m.x2) - 45 &&
        collectible.x <= Math.max(m.x1, m.x2) + 45 &&
        collectible.y <= Math.max(m.y1, m.y2) + 20
    );
    const inFlightZone = level.flightZones.some(
      (z) => collectible.x >= z.startX && collectible.x <= z.endX
    );
    const nearBounce = (level.bouncePads ?? []).some(
      (b) => collectible.x >= b.x - 40 && collectible.x <= b.x + (b.w ?? 86) + 180
    );
    const overObstacle = (level.obstacles ?? []).some(
      (o) => collectible.x >= o.x - 30 && collectible.x <= o.x + o.w + 30
    );

    let y = collectible.y;
    if (y > supportY - 34) {
      y = supportY - 40;
    } else if (exactGroundY !== null && !nearMagnet && !inFlightZone && !nearBounce) {
      const maxJumpClearance = overObstacle ? 115 : 85;
      if (supportY - y > maxJumpClearance) {
        y = supportY - 44;
      }
    }
    return { ...collectible, y };
  });

  const finishSurfaceY = surfaceYAt(level, level.finish.x);
  return {
    ...level,
    collectibles,
    obstacles: level.obstacles?.map((obstacle) => {
      const midX = obstacle.x + obstacle.w / 2;
      const midY = surfaceYAt(level, midX);
      const angle = obstacle.angle ?? surfaceAngleOnSegment(level, midX);
      return {
        ...obstacle,
        y: midY - obstacle.h,
        angle,
      };
    }),
    startPosition: { ...level.startPosition, y: surfaceYAt(level, level.startPosition.x) - 44 },
    checkpoints: level.checkpoints.map((checkpoint) => ({
      ...checkpoint,
      y: surfaceYAt(level, checkpoint.x) - 44,
    })),
    landmarks: level.landmarks.map((landmark) => ({
      ...landmark,
      y: surfaceYOnSegment(level, landmark.x) ?? landmark.y,
    })),
    bouncePads: level.bouncePads?.map((pad) => {
      const midX = pad.x + (pad.w ?? 86) / 2;
      const onPlatform = pad.y !== undefined;
      return {
        ...pad,
        y: pad.y ?? surfaceYAt(level, midX),
        angle: pad.angle ?? (onPlatform ? 0 : surfaceAngleOnSegment(level, midX)),
      };
    }),
    boostPads: level.boostPads?.map((pad) => {
      const midX = pad.x + (pad.w ?? 120) / 2;
      const onPlatform = pad.y !== undefined;
      return {
        ...pad,
        y: pad.y ?? surfaceYAt(level, midX),
        angle: pad.angle ?? (onPlatform ? 0 : surfaceAngleOnSegment(level, midX)),
      };
    }),
    finish: {
      ...level.finish,
      y: finishSurfaceY - level.finish.h / 2,
    },
  };
}

export const LEVELS: LevelDefinition[] = [
  garden,
  hollow,
  canopy,
  sunscorch,
  frostpeak,
  ...Array.from({ length: WORLD_BLUEPRINTS.length }, (_, index) => makeExpedition(index)),
].map((level, index) => {
  const aligned = alignLevelSpawns(level);
  const parTimeMs = aligned.parTimeMs ?? Math.round((aligned.finish.x / 320) * 1000 + aligned.checkpoints.length * 2200);
  return {
    ...aligned,
    journeyDistanceKm: aligned.journeyDistanceKm ?? 50 + index * 5,
    parTimeMs,
  };
});

export const FIRST_LEVEL_ID = garden.id;

export function getLevelById(id: string): LevelDefinition {
  return LEVELS.find((level) => level.id === id) ?? garden;
}

export function getNextLevel(levelId: string): LevelDefinition | null {
  const index = LEVELS.findIndex((level) => level.id === levelId);
  return index >= 0 ? LEVELS[index + 1] ?? null : null;
}
