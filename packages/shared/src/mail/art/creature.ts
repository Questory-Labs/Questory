import { INK, path, Pen, WHITE } from "./pen";

const SKIN = [
  "#ff3d81",
  "#00b383",
  "#3a12c9",
  "#ff7a1a",
  "#2ee6c5",
  "#c21f2f",
  "#7b3ff2",
  "#1976ff",
  "#ffd23f",
  "#0e6a5e",
] as const;
const SHAPES = ["dome", "box", "spike", "drop", "bumpy"] as const;
const TOPS = ["none", "horns", "antenna", "ears", "cap", "crown", "bunny", "sprout"] as const;
const MOUTHS = ["grin", "tooth", "oh", "smile", "teeth"] as const;
const MARKS = ["none", "spots", "belly", "stripes"] as const;
const EYES = {
  1: { at: [0], size: 0.32 },
  2: { at: [-0.32, 0.32], size: 0.2 },
  3: { at: [-0.5, 0, 0.5], size: 0.17 },
};

export type Traits = {
  color: (typeof SKIN)[number];
  shape: (typeof SHAPES)[number];
  eyes: keyof typeof EYES;
  top: (typeof TOPS)[number];
  mouth: (typeof MOUTHS)[number];
  mark: (typeof MARKS)[number];
};

export function traitsOf(person: string): Traits {
  const p = new Pen(`person|${person}`);
  return {
    color: p.pick(SKIN),
    shape: p.pick(SHAPES),
    eyes: p.pick([1, 2, 2, 2, 3] as const),
    top: p.pick(TOPS),
    mouth: p.pick(MOUTHS),
    mark: p.pick(MARKS),
  };
}
export function drawCreature(
  p: Pen,
  t: Traits,
  x: number,
  y: number,
  r: number,
  look: number,
): void {
  const f = t.color;
  const lite = f === "#ffd23f" ? "#ffe98a" : f === "#2ee6c5" ? "#9ffbe9" : WHITE;
  if (t.top === "horns")
    for (const k of [-1, 1])
      p.fill(
        path`M${x + k * r * 0.85} ${y - r * 0.4}L${x + k * r * 0.98} ${y - r * 1.4}L${x + k * r * 0.25} ${y - r * 0.8}Z`,
        WHITE,
      );
  if (t.top === "antenna") {
    p.line(path`M${x} ${y - r * 0.8}V${y - r * 1.35}`, INK, 6);
    p.circle(x, y - r * 1.42, r * 0.14, f === "#ffd23f" ? "#ff3d2e" : "#ffd23f");
  }
  if (t.top === "ears")
    for (const k of [-1, 1]) {
      p.circle(x + k * r * 0.7, y - r * 0.78, r * 0.36, f);
      p.circle(x + k * r * 0.7, y - r * 0.78, r * 0.17, INK);
    }
  if (t.top === "bunny")
    for (const k of [-1, 1]) {
      const e = path`rotate(${k * 12} ${x + k * r * 0.4} ${y - r * 1.1})`;
      p.ellipse(x + k * r * 0.4, y - r * 1.15, r * 0.2, r * 0.55, f, e);
      p.ellipse(x + k * r * 0.4, y - r * 1.1, r * 0.09, r * 0.36, "#ffc2d9", e);
    }
  if (t.top === "sprout") {
    p.line(path`M${x} ${y - r * 0.8}V${y - r * 1.25}`, "#0e6a5e", 7);
    p.ellipse(
      x - r * 0.2,
      y - r * 1.32,
      r * 0.24,
      r * 0.12,
      "#5cf2b8",
      path`rotate(24 ${x - r * 0.2} ${y - r * 1.32})`,
    );
    p.ellipse(
      x + r * 0.2,
      y - r * 1.36,
      r * 0.24,
      r * 0.12,
      "#5cf2b8",
      path`rotate(-24 ${x + r * 0.2} ${y - r * 1.36})`,
    );
  }
  if (t.shape === "dome") p.fill(path`M${x - r} 330V${y}a${r} ${r} 0 0 1 ${2 * r} 0V330Z`, f);
  if (t.shape === "box") p.rect(x - r, y - r, 2 * r, 400, f, 26);
  if (t.shape === "spike") {
    let d = path`M${x - r} 330V${y - r * 0.5}`;
    for (let i = 0; i < 5; i++)
      d += path`L${x - r + r * (i + 0.5) * 0.4} ${y - r * 1.1}L${x - r + r * (i + 1) * 0.4} ${y - r * 0.6}`;
    p.fill(d + "V330Z", f);
  }
  if (t.shape === "drop")
    p.fill(
      path`M${x} ${y - r * 1.02}C${x + r * 0.9} ${y - r} ${x + r * 0.8} ${y + r * 0.4} ${x + r * 1.15} 330H${x - r * 1.15}C${x - r * 0.8} ${y + r * 0.4} ${x - r * 0.9} ${y - r} ${x} ${y - r * 1.02}Z`,
      f,
    );
  if (t.shape === "bumpy") {
    p.rect(x - r, y - r * 0.5, 2 * r, 400, f);
    for (const k of [-0.62, 0, 0.62]) p.circle(x + k * r, y - r * 0.56, r * 0.4, f);
    for (const k of [-0.96, 0.96])
      for (const v of [0, 0.7, 1.4]) p.circle(x + k * r, y + v * r, r * 0.3, f);
  }
  if (t.mark === "belly") p.ellipse(x, y + r * 1.35, r * 0.62, r * 0.6, lite);
  if (t.mark === "spots")
    for (const [u, v, s] of [
      [-0.68, 0.7, 0.13],
      [0.62, 0.9, 0.17],
      [-0.3, 1.15, 0.1],
      [0.7, 0.42, 0.08],
    ])
      p.circle(x + u * r, y + v * r, s * r, lite);
  if (t.mark === "stripes")
    p.line(
      [0.85, 1.15, 1.45].map((v) => path`M${x - r * 0.5} ${y + r * v}H${x + r * 0.5}`).join(""),
      lite,
      9,
    );
  if (t.top === "cap") {
    p.fill(
      path`M${x - r * 0.84} ${y - r * 0.52}a${r * 0.84} ${r * 0.66} 0 0 1 ${r * 1.68} 0Z`,
      INK,
    );
    p.rect(x - r * 0.84, y - r * 0.56, r * 2.1, r * 0.13, INK, 4);
  }
  if (t.top === "crown")
    p.fill(
      path`M${x - r * 0.5} ${y - r * 0.8}V${y - r * 1.4}l${r * 0.25} ${r * 0.28}l${r * 0.25} ${-r * 0.38}l${r * 0.25} ${r * 0.38}l${r * 0.25} ${-r * 0.28}V${y - r * 0.8}Z`,
      f === "#ffd23f" ? "#ff3d81" : "#ffb800",
    );
  const { at, size } = EYES[t.eyes];
  for (const e of at) {
    p.circle(x + e * r, y - r * 0.12, r * size, WHITE);
    p.circle(x + e * r + look, y - r * 0.1, r * size * 0.5, INK);
  }
  const my = y + r * 0.34;
  if (t.mouth === "grin")
    p.fill(path`M${x - r * 0.34} ${my}Q${x} ${my + r * 0.52} ${x + r * 0.34} ${my}Z`, INK);
  if (t.mouth === "tooth") {
    p.line(path`M${x - r * 0.3} ${my}H${x + r * 0.3}`, INK, 6);
    p.rect(x + r * 0.04, my, r * 0.16, r * 0.16, WHITE);
  }
  if (t.mouth === "oh") p.circle(x, my + r * 0.1, r * 0.15, INK);
  if (t.mouth === "smile")
    p.line(path`M${x - r * 0.28} ${my}Q${x} ${my + r * 0.3} ${x + r * 0.28} ${my}`, INK, 7);
  if (t.mouth === "teeth") {
    p.rect(x - r * 0.36, my - 2, r * 0.72, r * 0.24, INK, 6);
    p.rect(x - r * 0.3, my, r * 0.18, r * 0.11, WHITE);
    p.rect(x - r * 0.07, my, r * 0.18, r * 0.11, WHITE);
    p.rect(x + r * 0.16, my, r * 0.14, r * 0.11, WHITE);
  }
}
