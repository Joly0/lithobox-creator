// Ready-made Christmas pictures, drawn here in greys (a lithophane shows brightness only), so
// there is no licensed material in them. No text: a flat outline would always cut it somewhere.
import type { Outline } from '../core/types';
import { outlinePoints } from './mesh';
import { canvas, loadPhoto, type Photo } from './image';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Pt = [number, number];

/** A design for any picture, or (`kinds`) one drawn to fit those outlines exactly. */
export interface Design {
  id: string;
  kinds?: string[];
}

export const DESIGNS: Design[] = [{ id: 'village' }, { id: 'comet' }, { id: 'tree' }, { id: 'decorated', kinds: ['tree', 'bell'] }, { id: 'garland', kinds: ['tier'] }, { id: 'house', kinds: ['wall'] }];

/** The picture area a design is drawn for: its size (mm) and, for a shaped picture, its outline. */
export interface DesignArea {
  width: number;
  height: number;
  outline?: Outline;
  /** What the picture is on, when it has no outline (a tree's tier). */
  kind?: string;
  /** Which side it is (a house's front gets the door). */
  id?: string;
}

/** The designs that suit a picture area: every general one, and the fitted ones for its outline. */
export const designsFor = (area: DesignArea): Design[] => DESIGNS.filter((d) => !d.kinds || d.kinds.includes(area.outline?.kind ?? area.kind ?? ''));

/** A seeded random number generator, so a design looks the same every time. */
function random(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const grey = (v: number) => `rgb(${v},${v},${v})`;

/** A twinkling star: four long and four short points. */
function twinkle(g: Ctx, x: number, y: number, r: number): void {
  g.fillStyle = grey(255);
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, rr = i % 2 ? r * 0.22 : r;
    g.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
  }
  g.fill();
}

/** A fir in tiers, `h` tall standing at (x, y), snow on its tiers if `snow`. */
function fir(g: Ctx, x: number, y: number, h: number, v: number, snow: boolean): void {
  const tiers = 4, w = h * 0.5;
  g.fillStyle = grey(v);
  g.fillRect(x - h * 0.04, y - h * 0.12, h * 0.08, h * 0.14);
  for (let t = 0; t < tiers; t++) {
    const top = y - h + (t * h * 0.8) / tiers, bot = top + h * 0.38, half = (w * (0.35 + (0.65 * (t + 1)) / tiers)) / 2;
    g.fillStyle = grey(v);
    g.beginPath();
    g.moveTo(x, top);
    g.lineTo(x + half, bot);
    g.lineTo(x - half, bot);
    g.fill();
    if (snow) {
      g.fillStyle = grey(235);
      g.beginPath();
      g.moveTo(x, top);
      g.lineTo(x + half * 0.55, top + (bot - top) * 0.55);
      g.lineTo(x, top + (bot - top) * 0.4);
      g.lineTo(x - half * 0.55, top + (bot - top) * 0.55);
      g.fill();
    }
  }
}

/** A falling snowflake: six spokes, each with a branch to either side. */
function flake(g: Ctx, x: number, y: number, r: number): void {
  g.strokeStyle = grey(245);
  g.lineWidth = 7;
  g.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + r * Math.cos(a), y + r * Math.sin(a));
    g.stroke();
    const bx = x + r * 0.6 * Math.cos(a), by = y + r * 0.6 * Math.sin(a);
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(bx, by);
      g.lineTo(bx + r * 0.32 * Math.cos(a + s * 0.9), by + r * 0.32 * Math.sin(a + s * 0.9));
      g.stroke();
    }
  }
}

/** A snowy hill whose top runs along f(x), filled down to the bottom. */
function hill(g: Ctx, N: number, f: (x: number) => number, v: number): void {
  g.fillStyle = grey(v);
  g.beginPath();
  g.moveTo(0, N);
  for (let x = 0; x <= N; x += 5) g.lineTo(x, f(x));
  g.lineTo(N, N);
  g.fill();
}

/** A house with a snowy roof, a chimney, two lit windows and a door, standing at (x, y). */
function house(g: Ctx, x: number, y: number, w: number, h: number, roofH: number, v: number): void {
  g.fillStyle = grey(v);
  g.fillRect(x - w / 2, y - h, w, h);
  g.fillRect(x + w * 0.18, y - h - roofH * 0.9, w * 0.12, roofH * 0.6);
  g.fillStyle = grey(v - 15);
  g.beginPath();
  g.moveTo(x - w / 2 - 12, y - h);
  g.lineTo(x, y - h - roofH);
  g.lineTo(x + w / 2 + 12, y - h);
  g.fill();
  g.fillStyle = grey(245);
  g.beginPath();
  g.moveTo(x - w / 2 - 14, y - h + 2);
  g.lineTo(x, y - h - roofH - 4);
  g.lineTo(x + w / 2 + 14, y - h + 2);
  g.lineTo(x + w / 2 + 2, y - h + 2);
  g.lineTo(x, y - h - roofH + 16);
  g.lineTo(x - w / 2 - 2, y - h + 2);
  g.fill();
  for (const wx of [-w * 0.27, w * 0.27]) {
    if (Math.abs(wx) * 2 > w - 30) continue;
    g.fillStyle = grey(255);
    g.fillRect(x + wx - 15, y - h * 0.68, 30, 32);
    g.fillStyle = grey(v);
    g.fillRect(x + wx - 2.5, y - h * 0.68, 5, 32);
    g.fillRect(x + wx - 15, y - h * 0.68 + 14, 30, 5);
  }
  g.fillStyle = grey(200);
  g.fillRect(x - 11, y - 46, 22, 36);
}

/** A winter village under a crescent moon: a church, snowy roofs, lit windows, firs (N × N). */
function village(g: Ctx, N: number): void {
  const rnd = random(7);
  const sky = g.createLinearGradient(0, 0, 0, N * 0.7);
  sky.addColorStop(0, grey(40));
  sky.addColorStop(0.6, grey(85));
  sky.addColorStop(1, grey(130));
  g.fillStyle = sky;
  g.fillRect(0, 0, N, N);
  for (let i = 0; i < 80; i++) {
    g.fillStyle = grey(200 + Math.round(rnd() * 55));
    g.beginPath();
    g.arc(rnd() * N, rnd() * N * 0.5, 3 + rnd() * 4, 0, 7);
    g.fill();
  }
  for (let i = 0; i < 6; i++) twinkle(g, rnd() * N, 40 + rnd() * N * 0.35, 16 + rnd() * 14);
  // a crescent moon: a bright disc, the sky drawn back over most of it
  g.fillStyle = grey(250);
  g.beginPath();
  g.arc(190, 170, 78, 0, 7);
  g.fill();
  g.fillStyle = sky;
  g.beginPath();
  g.arc(224, 150, 70, 0, 7);
  g.fill();
  for (const [x, y, r] of [[700, 120, 34], [880, 300, 26], [420, 330, 24], [80, 400, 28]]) flake(g, x, y, r);
  const far = (x: number) => N * 0.6 + 30 * Math.sin(x / 130 + 0.3) + 14 * Math.sin(x / 47);
  hill(g, N, far, 170);
  for (let x = 20; x < N; x += 38 + rnd() * 60) if (rnd() < 0.7) fir(g, x, far(x) + 6, 40 + rnd() * 35, 95, false);
  const near = (x: number) => N * 0.74 + 22 * Math.sin(x / 260 + 1.1) + 10 * Math.sin(x / 90);
  hill(g, N, near, 222);
  // the church in the middle, its tower with a lit window and a star on top
  const cx = 500, cy = near(cx) + 10;
  house(g, cx + 70, near(cx + 70) + 10, 130, 95, 60, 65);
  g.fillStyle = grey(55);
  g.fillRect(cx - 32, cy - 210, 64, 210);
  g.beginPath();
  g.moveTo(cx - 40, cy - 210);
  g.lineTo(cx, cy - 330);
  g.lineTo(cx + 40, cy - 210);
  g.fill();
  g.fillStyle = grey(255);
  g.beginPath();
  g.arc(cx, cy - 150, 18, Math.PI, 0);
  g.lineTo(cx + 18, cy - 110);
  g.lineTo(cx - 18, cy - 110);
  g.fill();
  twinkle(g, cx, cy - 352, 22);
  for (const [x, w, h, r] of [[330, 120, 90, 55], [690, 100, 80, 50], [800, 130, 100, 60], [200, 95, 75, 45], [930, 90, 70, 45]]) house(g, x, near(x) + 10, w, h, r, 75);
  for (const [x, h] of [[60, 200], [120, 150], [260, 160], [890, 220], [990, 170]]) fir(g, x, near(x) + 18, h, 38, true);
  hill(g, N, (x) => N * 0.88 + 12 * Math.sin(x / 160 + 2.3), 242);
}

/** The winter village all the way round a ball: seamless left to right, 2400 × 950. */
function villageRound(g: Ctx): void {
  const W = 2400, H = 950, rnd = random(7);
  // draw something at x, and again one turn round, so it crosses the seam whole
  const wrap = (x: number, f: (x: number) => void) => {
    f(x);
    if (x < 300) f(x + W);
    if (x > W - 300) f(x - W);
  };
  // smooth ridge lines with whole numbers of waves round the ball
  const ridge = (base: number, amp: number, waves: [number, number][], phase: number) => (x: number) =>
    base + amp * waves.reduce((s, [n, a], i) => s + a * Math.sin((2 * Math.PI * n * x) / W + phase + i * 1.7), 0);
  const sky = g.createLinearGradient(0, 0, 0, H * 0.7);
  sky.addColorStop(0, grey(40));
  sky.addColorStop(0.6, grey(85));
  sky.addColorStop(1, grey(130));
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 170; i++) {
    const x = rnd() * W, y = rnd() * H * 0.5, r = 3 + rnd() * 4;
    g.fillStyle = grey(200 + Math.round(rnd() * 55));
    wrap(x, (xx) => {
      g.beginPath();
      g.arc(xx, y, r, 0, 7);
      g.fill();
    });
  }
  for (let i = 0; i < 14; i++) {
    const x = rnd() * W, y = 40 + rnd() * H * 0.38, r = 16 + rnd() * 16;
    wrap(x, (xx) => twinkle(g, xx, y, r));
  }
  g.fillStyle = grey(250);
  g.beginPath();
  g.arc(420, 170, 78, 0, 7);
  g.fill();
  g.fillStyle = sky;
  g.beginPath();
  g.arc(454, 150, 70, 0, 7);
  g.fill();
  const tail = g.createLinearGradient(1170, 10, 1500, 120);
  tail.addColorStop(0, 'rgba(255,255,255,0)');
  tail.addColorStop(1, 'rgba(255,255,255,0.95)');
  g.strokeStyle = tail;
  g.lineCap = 'round';
  for (const [w, o] of [[14, 0], [7, 18], [7, -16]]) {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(1170, 10 + o);
    g.lineTo(1500, 120);
    g.stroke();
  }
  twinkle(g, 1500, 120, 30);
  const far = ridge(H * 0.6, H * 0.045, [[2, 1], [3, 0.6], [7, 0.25]], 0.3);
  const fill = (f: (x: number) => number, v: number) => {
    g.fillStyle = grey(v);
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W; x += 6) g.lineTo(x, f(x));
    g.lineTo(W, H);
    g.fill();
  };
  fill(far, 170);
  for (let x = 20; x < W; x += 38 + rnd() * 60) if (rnd() < 0.7) {
    const h = 40 + rnd() * 35;
    wrap(x, (xx) => fir(g, xx, far(x) + 6, h, 95, false));
  }
  const near = ridge(H * 0.74, H * 0.035, [[1, 1], [3, 0.5], [5, 0.3]], 1.1);
  fill(near, 222);
  for (const [x, w, h, r] of [[1010, 120, 90, 55], [1350, 100, 80, 50], [1460, 130, 100, 60], [880, 95, 75, 45], [2050, 120, 95, 58], [2170, 95, 75, 48], [250, 110, 85, 55], [140, 90, 70, 45], [1250, 130, 95, 60]])
    wrap(x, (xx) => house(g, xx, near(x) + 10, w, h, r, 75));
  // the church, its tower with a lit window and a star on top
  wrap(1180, (xx) => {
    const y = near(1180) + 10;
    g.fillStyle = grey(55);
    g.fillRect(xx - 32, y - 210, 64, 210);
    g.beginPath();
    g.moveTo(xx - 40, y - 210);
    g.lineTo(xx, y - 330);
    g.lineTo(xx + 40, y - 210);
    g.fill();
    g.fillStyle = grey(255);
    g.beginPath();
    g.arc(xx, y - 150, 18, Math.PI, 0);
    g.lineTo(xx + 18, y - 110);
    g.lineTo(xx - 18, y - 110);
    g.fill();
    twinkle(g, xx, y - 352, 22);
  });
  for (const [x, h] of [[700, 230], [770, 170], [560, 150], [1620, 210], [1700, 160], [1880, 240], [1960, 170], [2320, 190], [40, 175], [380, 140]])
    wrap(x, (xx) => fir(g, xx, near(x) + 18, h, 38, true));
  fill(ridge(H * 0.86, H * 0.02, [[2, 1], [4, 0.5]], 2.3), 242);
  for (const [x, y, r] of [[230, 380, 30], [640, 90, 34], [900, 300, 26], [1080, 150, 36], [1290, 360, 24], [1790, 260, 32], [1990, 110, 38], [2210, 340, 28], [1650, 420, 22]])
    wrap(x, (xx) => flake(g, xx, y, r));
}

/** A comet over a snowy forest, the sky bright round it (N × N). */
function comet(g: Ctx, N: number): void {
  const rnd = random(11);
  const sky = g.createRadialGradient(620, 300, 20, 620, 300, 900);
  sky.addColorStop(0, grey(140));
  sky.addColorStop(0.5, grey(70));
  sky.addColorStop(1, grey(35));
  g.fillStyle = sky;
  g.fillRect(0, 0, N, N);
  for (let i = 0; i < 140; i++) {
    g.fillStyle = grey(190 + rnd() * 65);
    g.beginPath();
    g.arc(rnd() * N, rnd() * 620, 2.5 + rnd() * 4, 0, 7);
    g.fill();
  }
  for (let i = 0; i < 9; i++) twinkle(g, 60 + rnd() * 880, 40 + rnd() * 450, 14 + rnd() * 14);
  const tail = g.createLinearGradient(140, 520, 640, 280);
  tail.addColorStop(0, 'rgba(255,255,255,0)');
  tail.addColorStop(1, 'rgba(255,255,255,0.95)');
  g.strokeStyle = tail;
  g.lineCap = 'round';
  for (const [w, o] of [[26, 0], [12, 26], [12, -24], [6, 48]]) {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(140, 520 + o);
    g.lineTo(640, 280);
    g.stroke();
  }
  g.fillStyle = grey(255);
  g.beginPath();
  g.arc(640, 280, 26, 0, 7);
  g.fill();
  twinkle(g, 640, 280, 70);
  hill(g, N, (x) => 720 + 30 * Math.sin(x / 140), 175);
  for (let x = 10; x < N; x += 34 + rnd() * 40) fir(g, x, 722 + 30 * Math.sin(x / 140), 70 + rnd() * 40, 90, false);
  hill(g, N, (x) => 830 + 25 * Math.sin(x / 210), 228);
  for (const [x, h] of [[90, 260], [210, 190], [800, 280], [920, 210], [470, 150]]) fir(g, x, 840 + 25 * Math.sin(x / 210), h, 40, true);
  hill(g, N, (x) => 930 + 15 * Math.sin(x / 160), 245);
}

/** A bauble with its cap and a highlight. */
function bauble(g: Ctx, x: number, y: number, r: number, hook: boolean): void {
  if (hook) {
    g.strokeStyle = grey(150);
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x, y - r - 16);
    g.lineTo(x, y - r);
    g.stroke();
    g.fillStyle = grey(160);
    g.fillRect(x - 6, y - r - 6, 12, 8);
  }
  g.fillStyle = grey(205);
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
  if (hook) {
    g.strokeStyle = grey(240);
    g.lineWidth = 4;
    g.beginPath();
    g.arc(x, y, r * 0.65, 0.2, 2.9);
    g.stroke();
  }
  g.fillStyle = grey(255);
  g.beginPath();
  g.arc(x - r * 0.35, y - r * 0.35, r * 0.28, 0, 7);
  g.fill();
}

/** A five-pointed star at (x, y). */
function star(g: Ctx, x: number, y: number, r: number): void {
  g.fillStyle = grey(255);
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.42 : r;
    g.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
  }
  g.fill();
}

/** Points spread evenly: random tries, each kept only if it is `ok` and `gap` from the others. */
function spread(n: number, gap: number, at: () => Pt, ok: (x: number, y: number) => boolean): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < 6000 && out.length < n; i++) {
    const [x, y] = at();
    if (ok(x, y) && out.every(([a, b]) => Math.hypot(a - x, b - y) > gap)) out.push([x, y]);
  }
  return out;
}

/** A decorated Christmas tree with presents under it (N × N). */
function tree(g: Ctx, N: number): void {
  const rnd = random(5);
  g.fillStyle = grey(70);
  g.fillRect(0, 0, N, N);
  for (let i = 0; i < 90; i++) {
    g.fillStyle = grey(150 + rnd() * 60);
    g.beginPath();
    g.arc(rnd() * N, rnd() * N, 2 + rnd() * 3, 0, 7);
    g.fill();
  }
  const half = 400, tiers: [number, number, number][] = [[120, 430, 0.45], [300, 680, 0.75], [520, 900, 1]];
  g.fillStyle = grey(45);
  for (const [t, b, w] of tiers) {
    g.beginPath();
    g.moveTo(500, t);
    g.lineTo(500 + half * w, b);
    g.lineTo(500 - half * w, b);
    g.fill();
  }
  g.fillRect(455, 900, 90, 70);
  // the tree's half width at y: the widest tier there (the tiers step in between)
  const tierHalf = (y: number) => Math.max(0, ...tiers.filter(([t, b]) => y >= t && y <= b).map(([t, b, w]) => (half * w * (y - t)) / (b - t)));
  g.strokeStyle = grey(230);
  g.lineWidth = 14;
  g.lineCap = 'round';
  for (const y of [330, 540, 760]) {
    const w = tierHalf(y - 40) - 12;
    g.beginPath();
    g.moveTo(500 - w, y - 40);
    g.quadraticCurveTo(500, y + 60, 500 + w, y - 40);
    g.stroke();
  }
  const inTree = (x: number, y: number) => Math.abs(x - 500) < tierHalf(y) - 28;
  const at = (): Pt => [100 + rnd() * 800, 200 + rnd() * 680];
  const balls = spread(30, 95, at, inTree);
  for (const [x, y] of balls) bauble(g, x, y, 18 + rnd() * 10, false);
  for (const [x, y] of spread(45, 35, at, (x, y) => inTree(x, y) && balls.every(([a, b]) => Math.hypot(a - x, b - y) > 35))) {
    g.fillStyle = grey(255);
    g.beginPath();
    g.arc(x, y, 6, 0, 7);
    g.fill();
  }
  twinkle(g, 500, 95, 85);
  star(g, 500, 105, 55);
  for (const [x, w, h, v] of [[300, 120, 90, 190], [690, 140, 100, 170], [420, 80, 60, 215]]) {
    g.fillStyle = grey(v);
    g.fillRect(x - w / 2, 970 - h, w, h);
    g.fillStyle = grey(250);
    g.fillRect(x - 7, 970 - h, 14, h);
    g.fillRect(x - w / 2, 970 - h * 0.6, w, 12);
  }
}

/**
 * The outline itself decorated as a Christmas tree: needles, slanting garlands, fairy lights and
 * baubles, a star on top, or a bow for a bell. `P` is the outline in pixels on the W × H picture.
 */
function decorated(g: Ctx, W: number, H: number, P: Pt[], bow: boolean): void {
  const rnd = random(21), N = Math.max(W, H);
  const inside = (x: number, y: number) => {
    let n = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [xi, yi] = P[i], [xj, yj] = P[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) n = !n;
    }
    return n;
  };
  const edge = (x: number, y: number) => {
    let d = Infinity;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [ax, ay] = P[j], [bx, by] = P[i], dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      d = Math.min(d, Math.hypot(x - ax - t * dx, y - ay - t * dy));
    }
    return d;
  };
  const span = (y: number): [number, number] => {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [xi, yi] = P[i], [xj, yj] = P[j];
      if ((yi - y) * (yj - y) <= 0 && yi !== yj) {
        const x = xi + ((y - yi) * (xj - xi)) / (yj - yi);
        lo = Math.min(lo, x);
        hi = Math.max(hi, x);
      }
    }
    return [lo, hi];
  };
  const Y0 = Math.min(...P.map((p) => p[1])), Y1 = Math.max(...P.map((p) => p[1]));
  // dark needles: short strokes in two greys
  g.fillStyle = grey(45);
  g.fillRect(0, 0, W, H);
  g.lineCap = 'round';
  for (let i = 0; i < (2600 * W * H) / (N * N); i++) {
    const x = rnd() * W, y = rnd() * H, a = Math.PI / 2 + (rnd() - 0.5) * 1.6, l = (14 + rnd() * 16) * (N / 1000);
    g.strokeStyle = grey(rnd() < 0.5 ? 30 : 70);
    g.lineWidth = 3 * (N / 1000);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + l * Math.cos(a) * (x < W / 2 ? -1 : 1), y + l * Math.sin(a));
    g.stroke();
  }
  const u = N / 1000;
  // garland swags from side to side, slanting down as if wound round a tree
  type Curve = [Pt, Pt, Pt];
  const on = ([[x0, y0], [x1, y1], [x2, y2]]: Curve, t: number): Pt => {
    const v = 1 - t;
    return [v * v * x0 + 2 * v * t * x1 + t * t * x2, v * v * y0 + 2 * v * t * y1 + t * t * y2];
  };
  const swags = 4, curves: Curve[] = [];
  for (let k = 0; k < swags; k++) {
    const yl = Y0 + (Y1 - Y0) * (0.22 + (k * 0.68) / swags), yr = yl + (Y1 - Y0) * 0.07;
    const [l] = span(yl), [, r] = span(yr), sag = (r - l) * 0.12;
    curves.push([[l - 10 * u, yl], [(l + r) / 2, (yl + yr) / 2 + sag], [r + 10 * u, yr]]);
  }
  for (const cv of curves) {
    g.strokeStyle = grey(215);
    g.lineWidth = 18 * u;
    g.beginPath();
    g.moveTo(...cv[0]);
    g.quadraticCurveTo(...cv[1], ...cv[2]);
    g.stroke();
    // tinsel: little ticks along it
    g.strokeStyle = grey(250);
    g.lineWidth = 4 * u;
    for (let t = 0; t <= 1; t += 0.02) {
      const [x, y] = on(cv, t);
      g.beginPath();
      g.moveTo(x - 6 * u, y - 9 * u);
      g.lineTo(x + 6 * u, y + 9 * u);
      g.stroke();
    }
  }
  // fairy lights between the swags: a thin wire, a bright bulb with a glow
  const lights: Pt[] = [];
  for (let k = 0; k < swags; k++) {
    const y = Y0 + (Y1 - Y0) * (0.22 + (k * 0.68) / swags), [l, r] = span(y), cv: Curve = [[l, y + 30 * u], [(l + r) / 2, y + 75 * u], [r, y + 30 * u]];
    g.strokeStyle = grey(25);
    g.lineWidth = 3 * u;
    g.beginPath();
    g.moveTo(...cv[0]);
    g.quadraticCurveTo(...cv[1], ...cv[2]);
    g.stroke();
    const n = Math.max(2, Math.round((r - l) / (70 * u)));
    for (let i = 1; i < n; i++) {
      const [x, yy] = on(cv, i / n);
      if (inside(x, yy) && edge(x, yy) > 22 * u) lights.push([x, yy]);
    }
  }
  for (const [x, y] of lights) {
    const gl = g.createRadialGradient(x, y, 2 * u, x, y, 34 * u);
    gl.addColorStop(0, 'rgba(255,255,255,0.9)');
    gl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gl;
    g.beginPath();
    g.arc(x, y, 34 * u, 0, 7);
    g.fill();
    g.fillStyle = grey(255);
    g.beginPath();
    g.ellipse(x, y + 4 * u, 7 * u, 11 * u, 0, 0, 7);
    g.fill();
  }
  // baubles: spread evenly inside, clear of the edge, the swags, the lights and the bow
  const near = (x: number, y: number, d: number) => curves.some((cv) => {
    for (let t = 0; t <= 1; t += 0.05) {
      const [a, b] = on(cv, t);
      if (Math.hypot(a - x, b - y) < d) return true;
    }
    return false;
  });
  const balls = spread(24, 120 * u, () => [rnd() * W, Y0 + 140 * u + rnd() * (Y1 - Y0 - 160 * u)], (x, y) =>
    inside(x, y) && edge(x, y) > 45 * u && !near(x, y, 50 * u) && lights.every(([a, b]) => Math.hypot(a - x, b - y) > 55 * u) && !(bow && Math.abs(x - W / 2) < 200 * u && y < Y0 + 380 * u));
  for (const [x, y] of balls) bauble(g, x, y, (24 + rnd() * 10) * u, true);
  const tx = W / 2;
  if (!bow) {
    twinkle(g, tx, Y0 + 90 * u, 90 * u);
    star(g, tx, Y0 + 95 * u, 62 * u);
    return;
  }
  // a ribbon bow under the bell's crown, its tails hanging down
  const by = Y0 + 150 * u;
  g.fillStyle = grey(225);
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(tx, by);
    g.bezierCurveTo(tx + s * 140 * u, by - 110 * u, tx + s * 170 * u, by + 60 * u, tx, by);
    g.fill();
    g.beginPath();
    g.moveTo(tx + s * 10 * u, by + 10 * u);
    g.lineTo(tx + s * 90 * u, by + 190 * u);
    g.lineTo(tx + s * 60 * u, by + 200 * u);
    g.lineTo(tx + s * 40 * u, by + 170 * u);
    g.lineTo(tx - s * 5 * u, by + 20 * u);
    g.fill();
  }
  g.fillStyle = grey(250);
  g.beginPath();
  g.arc(tx, by, 26 * u, 0, 7);
  g.fill();
}

/**
 * A band of garlands right round a tree's tier (W × H, seamless left to right): needles, two rows
 * of scalloped garlands, a bauble where each scallop is hung, fairy lights between.
 */
function garland(g: Ctx, W: number, H: number): void {
  const rnd = random(31), u = H / 300;
  g.fillStyle = grey(45);
  g.fillRect(0, 0, W, H);
  g.lineCap = 'round';
  for (let i = 0; i < (W * H) / (60 * u * u * 30); i++) {
    const x = rnd() * W, y = rnd() * H, a = Math.PI / 2 + (rnd() - 0.5) * 1.6, l = (14 + rnd() * 16) * u;
    g.strokeStyle = grey(rnd() < 0.5 ? 30 : 70);
    g.lineWidth = 3 * u;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + l * Math.cos(a), y + l * Math.sin(a));
    g.stroke();
  }
  // whole scallops round, so the band meets itself
  const n = Math.max(3, Math.round(W / (H * 0.9))), p = W / n;
  for (const [row, shift] of [[0.3, 0], [0.72, 0.5]]) {
    const y = H * row;
    for (let i = -1; i <= n; i++) {
      const x0 = (i + shift) * p, x1 = x0 + p;
      // the lights' wire under the garland, bulbs along it
      g.strokeStyle = grey(25);
      g.lineWidth = 3 * u;
      g.beginPath();
      g.moveTo(x0, y + 10 * u);
      g.quadraticCurveTo((x0 + x1) / 2, y + 90 * u, x1, y + 10 * u);
      g.stroke();
      for (let j = 1; j < 5; j++) {
        const t = j / 5, v = 1 - t, lx = v * v * x0 + 2 * v * t * ((x0 + x1) / 2) + t * t * x1, ly = v * v * (y + 10 * u) + 2 * v * t * (y + 90 * u) + t * t * (y + 10 * u);
        const gl = g.createRadialGradient(lx, ly, 2 * u, lx, ly, 30 * u);
        gl.addColorStop(0, 'rgba(255,255,255,0.9)');
        gl.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gl;
        g.beginPath();
        g.arc(lx, ly, 30 * u, 0, 7);
        g.fill();
        g.fillStyle = grey(255);
        g.beginPath();
        g.ellipse(lx, ly + 3 * u, 6 * u, 9 * u, 0, 0, 7);
        g.fill();
      }
      g.strokeStyle = grey(215);
      g.lineWidth = 16 * u;
      g.beginPath();
      g.moveTo(x0, y - 20 * u);
      g.quadraticCurveTo((x0 + x1) / 2, y + 50 * u, x1, y - 20 * u);
      g.stroke();
      bauble(g, x0, y + 20 * u, 26 * u, true);
    }
  }
  twinkle(g, rnd() * W, H * 0.08, 24 * u);
}

/**
 * A house's wall (W × H): vertical boards, two lit windows with a cross, a garland swag over
 * them, snow along the bottom; the front (`door`) has a door with a lit pane between them.
 */
function houseWall(g: Ctx, W: number, H: number, door: boolean): void {
  const rnd = random(41), u = Math.min(W, H) / 300;
  g.fillStyle = grey(110);
  g.fillRect(0, 0, W, H);
  // boards: darker joints, a little grain
  const board = 34 * u;
  for (let x = 0; x < W; x += board) {
    g.fillStyle = grey(70);
    g.fillRect(x, 0, 3 * u, H);
    for (let i = 0; i < 6; i++) {
      g.fillStyle = grey(95 + rnd() * 20);
      g.fillRect(x + 6 * u + rnd() * (board - 14 * u), rnd() * H, 2 * u, 20 * u + rnd() * 40 * u);
    }
  }
  const win = (cx: number, cy: number, w: number, h: number) => {
    g.fillStyle = grey(45);
    g.fillRect(cx - w / 2 - 8 * u, cy - h / 2 - 8 * u, w + 16 * u, h + 16 * u);
    g.fillStyle = grey(255);
    g.fillRect(cx - w / 2, cy - h / 2, w, h);
    g.fillStyle = grey(60);
    g.fillRect(cx - 3 * u, cy - h / 2, 6 * u, h);
    g.fillRect(cx - w / 2, cy - 3 * u, w, 6 * u);
    // snow on the sill
    g.fillStyle = grey(235);
    g.beginPath();
    g.ellipse(cx, cy + h / 2 + 10 * u, w / 2 + 12 * u, 7 * u, 0, Math.PI, 0);
    g.fill();
  };
  const wy = H * 0.42, ww = Math.min(W * 0.22, H * 0.3), wh = ww * 1.1;
  win(W * 0.25, wy, ww, wh);
  win(W * 0.75, wy, ww, wh);
  if (door) {
    const dw = Math.min(W * 0.2, H * 0.28), dh = H * 0.42, dx = W / 2 - dw / 2, dy = H * 0.86 - dh;
    g.fillStyle = grey(50);
    g.fillRect(dx, dy, dw, dh);
    g.fillStyle = grey(240);
    g.fillRect(dx + dw * 0.25, dy + dh * 0.12, dw * 0.5, dh * 0.22);
    g.fillStyle = grey(200);
    g.beginPath();
    g.arc(dx + dw * 0.8, dy + dh * 0.6, 4 * u, 0, 7);
    g.fill();
  }
  // a garland swag across the top, with small lights
  g.strokeStyle = grey(215);
  g.lineWidth = 12 * u;
  g.lineCap = 'round';
  const n = Math.max(2, Math.round(W / (H * 0.5)));
  for (let i = 0; i < n; i++) {
    const x0 = (i * W) / n, x1 = ((i + 1) * W) / n;
    g.beginPath();
    g.moveTo(x0, H * 0.08);
    g.quadraticCurveTo((x0 + x1) / 2, H * 0.2, x1, H * 0.08);
    g.stroke();
    twinkle(g, (x0 + x1) / 2, H * 0.15, 10 * u);
  }
  // snow along the bottom
  g.fillStyle = grey(240);
  g.beginPath();
  g.moveTo(0, H);
  for (let x = 0; x <= W; x += 6 * u) g.lineTo(x, H * 0.9 + 6 * u * Math.sin(x / (40 * u)));
  g.lineTo(W, H);
  g.fill();
}

/**
 * Draw design `id` for a picture area onto a new canvas `size` px on its long side. A general
 * design is square (the picture covers the area, cropped); a fitted one has the area's shape,
 * so the picture lands exactly on the outline.
 */
export function drawDesign(id: string, area: DesignArea, size = 1000): OffscreenCanvas | HTMLCanvasElement {
  const fitted = DESIGNS.find((d) => d.id === id)?.kinds;
  if (id === 'house') {
    const s = size / Math.max(area.width, area.height), c = canvas(Math.round(area.width * s), Math.round(area.height * s));
    houseWall(c.getContext('2d') as Ctx, c.width, c.height, area.id === 'front');
    return c;
  }
  if (id === 'garland') {
    const s = size / Math.max(area.width, area.height), c = canvas(Math.round(area.width * s), Math.round(area.height * s));
    garland(c.getContext('2d') as Ctx, c.width, c.height);
    return c;
  }
  const pts = area.outline ? outlinePoints(area.outline) : null;
  const s = size / Math.max(area.width, area.height);
  const W = fitted ? Math.round(area.width * s) : size, H = fitted ? Math.round(area.height * s) : size;
  const c = canvas(W, H);
  const g = c.getContext('2d') as Ctx;
  if (fitted && pts) {
    // the outline in pixels: the area is centred on the outline's own origin, y up
    const k = 1000 / Math.max(W, H);
    g.scale(1 / k, 1 / k);
    const P = pts.map(([x, y]): Pt => [(x + area.width / 2) * s * k, (area.height / 2 - y) * s * k]);
    decorated(g, W * k, H * k, P, area.outline?.kind === 'bell');
    return c;
  }
  // a picture right round a ball is wide: the village goes all the way round, seamless
  if (id === 'village' && area.width / area.height > 1.8) {
    const r = canvas(Math.round(size * 2.4), Math.round(size * 0.95));
    const rg = r.getContext('2d') as Ctx;
    rg.scale(size / 1000, size / 1000);
    villageRound(rg);
    return r;
  }
  g.scale(size / 1000, size / 1000);
  if (id === 'comet') comet(g, 1000);
  else if (id === 'tree') tree(g, 1000);
  else village(g, 1000);
  return c;
}

/** Design `id` as a photo for the library, named `name`. */
export async function designPhoto(id: string, area: DesignArea, name: string): Promise<Photo> {
  const c = drawDesign(id, area);
  const blob = c instanceof HTMLCanvasElement ? await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/png')) : await c.convertToBlob({ type: 'image/png' });
  return loadPhoto(blob, name);
}
