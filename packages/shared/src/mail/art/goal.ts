import { drawCreature, traitsOf } from "./creature";
import { INK, PARTY, path, Pen, WHITE } from "./pen";

const confetti = (p: Pen, n: number, y: number): void => {
  const c = PARTY.concat(WHITE);
  for (let i = 0; i < n; i++) {
    const x = p.num(0, 600),
      v = p.num(0, y);
    p.rect(
      x,
      v,
      p.num(7, 13),
      p.num(14, 24),
      p.pick(c),
      0,
      path`rotate(${p.int(0, 179)} ${x} ${v})`,
    );
  }
};
const COLORS = [
  ["#3a12c9", "#4a1ee0", "#ffd23f"],
  ["#d9145f", "#e8307a", "#ffd23f"],
  ["#00936c", "#00a87c", "#ffd23f"],
  ["#0c2470", "#143291", "#ff7a1a"],
  ["#7a0f45", "#8f1a55", "#2ee6c5"],
  ["#1976ff", "#3b8bff", "#ffd23f"],
];
const SCENES = {
  trophy(p, c) {
    const x = p.pick([200, 300, 400]);
    p.rays(x, 140, p.int(14, 22), c[1]);
    confetti(p, 34, 250);
    const g = "#ffb800",
      h = "#ffd23f";
    p.line(`M${x - 62} 78h-34q-4 62 50 72M${x + 62} 78h34q4 62 -50 72`, g, 14);
    p.fill(`M${x - 72} 50h144q0 130 -72 138q-72 -8 -72 -138Z`, h);
    p.fill(`M${x + 20} 50h52q0 130 -72 138q36 -40 20 -138Z`, g);
    p.rect(x - 12, 184, 24, 40, g);
    p.rect(x - 46, 220, 92, 18, h, 4);
    p.rect(x - 64, 238, 128, 70, INK, 6);
    const k = p.int(0, 2);
    if (k === 0) p.poly(x, 110, 32, 5, WHITE, 0.45);
    if (k === 1) p.line(`M${x - 24} 110l18 20l34 -40`, WHITE, 13);
    if (k === 2) p.fill(`M${x} 140c-50 -34 -24 -68 0 -44c24 -24 50 10 0 44Z`, WHITE);
  },
  podium(p, c, winner) {
    p.rays(300, 120, p.int(14, 22), c[1]);
    confetti(p, 30, 200);
    const t = traitsOf(winner);
    drawCreature(p, t, 300, 134, 62, p.pick([-4, 0, 4]));
    p.line("M244 180Q206 150 214 104M356 180Q394 150 386 104", t.color, 20);
    p.rect(120, 236, 130, 80, "#dfe6f5");
    p.rect(350, 252, 130, 70, "#b9c4dc");
    p.rect(230, 200, 140, 110, WHITE);
    p.poly(300, 250, 32, 5, "#ffb800", 0.45);
    const q = p.int(0, 1);
    if (q) {
      p.circle(386, 84, 22, "#ffd23f");
      p.circle(386, 84, 13, "#ffb800");
    } else {
      p.fill("M362 62h48q0 42 -24 44q-24 -2 -24 -44Z", "#ffd23f");
      p.rect(380, 102, 12, 12, "#ffb800");
    }
  },
  summit(p, c) {
    const x = p.int(220, 380),
      y = p.int(84, 110);
    p.circle(p.pick([110, 490]), 90, p.int(44, 64), c[2]);
    p.cloud(p.int(10, 80), p.int(140, 190), 0.9, WHITE);
    p.cloud(p.int(440, 500), p.int(150, 200), 0.8, WHITE);
    p.fill(
      `M-20 320L${x - 210} ${p.int(160, 200)}L${x - 120} 260L${x + 130} ${p.int(160, 210)}L640 320Z`,
      c[1],
    );
    p.fill(`M${x - 250} 320L${x} ${y}L${x + 250} 320Z`, INK);
    p.fill(`M${x} ${y}l54 50l-22 -4l-20 22l-18 -20l-22 14l-20 -16Z`, WHITE);
    p.line(`M${x} ${y + 4}V${y - 68}`, WHITE, 7);
    const f = p.pick([-1, 1]);
    p.fill(
      `M${x} ${y - 70}q${24 * f} -16 ${42 * f} 0t${42 * f} 0v46q${-20 * f} 16 ${-42 * f} 0t${-42 * f} 0Z`,
      p.pick(["#ff3d81", "#ff4d3d", "#2ee6c5"]),
    );
    let d = "";
    for (let i = 0; i < 7; i++)
      d += path`M${x + (i % 2 ? 1 : -1) * (14 + i * 9)} ${y + 70 + i * 24}l${i % 2 ? -18 : 18} 10`;
    p.line(d, c[2], 6);
  },
  rocket(p, c) {
    p.stars(34, WHITE, 300);
    p.circle(p.pick([80, 520]), p.int(50, 90), p.int(36, 56), c[2]);
    const f = p.pick([-1, 1]),
      t = path`translate(300 150) rotate(${f * p.int(28, 52)}) scale(${p.num(0.95, 1.15)})`,
      b = p.pick(["#ff3d81", "#2ee6c5", "#ff4d3d"]);
    p.fill("M-22 70Q-34 120 0 168Q34 120 22 70Z", "#ff7a1a", t);
    p.fill("M-12 70Q-18 102 0 132Q18 102 12 70Z", "#ffe98a", t);
    p.fill("M-36 20L-72 84L-32 70ZM36 20L72 84L32 70Z", b, t);
    p.fill("M0 -110C52 -60 46 30 30 76H-30C-46 30 -52 -60 0 -110Z", WHITE, t);
    p.fill("M0 -110C22 -89 33 -64 37 -40H-37C-33 -64 -22 -89 0 -110Z", b, t);
    p.circle(0, -4, 19, INK, t);
    p.circle(0, -4, 12, "#18b6ff", t);
    for (const [x, y, r] of [
      [0, 300, 60],
      [90, 316, 54],
      [520, 310, 64],
      [600, 300, 52],
      [430, 326, 50],
      [180, 330, 50],
    ])
      p.circle(x, y, r, WHITE);
  },
  chest(p, c) {
    const x = p.pick([210, 300, 390]);
    p.rays(x, 180, p.int(14, 22), c[1]);
    for (let i = 0; i < 16; i++) {
      const a = -Math.PI * (0.12 + (0.76 * (i + p.next())) / 16),
        z = p.num(110, 190),
        u = x + Math.cos(a) * z * 1.3,
        v = 190 + Math.sin(a) * z;
      i % 4 === 3
        ? p.poly(u, v, p.num(13, 20), 4, p.pick(["#ff3d81", "#2ee6c5", WHITE]))
        : (p.circle(u, v, 13, "#ffb800"), p.circle(u, v, 8, "#ffe98a"));
    }
    p.fill(`M${x - 96} 190l-14 -60q${110} -44 220 0l-14 60Z`, "#6b2b12");
    p.rect(x - 96, 178, 192, 16, INK);
    p.fill(`M${x - 84} 196q14 -34 34 -10q16 -36 38 -6q20 -34 40 2q24 -28 56 14Z`, "#ffd23f");
    p.rect(x - 100, 194, 200, 110, "#a8501a", 6);
    p.rect(x - 76, 194, 18, 110, "#ffb800");
    p.rect(x + 58, 194, 18, 110, "#ffb800");
    p.rect(x - 20, 212, 40, 42, "#ffd23f", 6);
    p.circle(x, 230, 7, INK);
  },
  finish(p, c, winner) {
    p.cloud(p.int(20, 90), 90, 0.9, WHITE);
    p.cloud(p.int(410, 470), 70, 0.8, WHITE);
    p.rect(0, 236, 600, 70, INK);
    p.line("M-10 268H610", "#ffd23f", 6);
    p.rect(96, 50, 14, 200, WHITE);
    p.rect(490, 50, 14, 200, WHITE);
    let a = "",
      b = "";
    for (let i = 0; i < 20; i++)
      for (let j = 0; j < 3; j++) {
        const q = `M${100 + i * 20} ${40 + j * 20}h20v20h-20Z`;
        (i + j) % 2 ? (a += q) : (b += q);
      }
    p.fill(a, WHITE);
    p.fill(b, INK);
    const t = traitsOf(winner),
      x = p.int(250, 350);
    drawCreature(p, t, x, 192, 52, 5);
    p.line(
      `M${x - 46} 224Q${x - 90} 200 ${x - 84} 156M${x + 46} 224Q${x + 90} 200 ${x + 84} 156`,
      t.color,
      18,
    );
    p.rect(
      x - 76,
      244,
      152,
      18,
      t.color === "#ffd23f" ? "#ff3d2e" : "#ffd23f",
      0,
      `rotate(-3 ${x} 250)`,
    );
    confetti(p, 24, 200);
  },
} satisfies Record<string, (p: Pen, c: string[], winner: string) => void>;

export function goalArt(winner: string, seed: string): string {
  const p = new Pen(`goal|${winner}|${seed}`);
  const draw = p.pick(Object.values(SCENES));
  const colors = p.pick(COLORS);
  p.background(colors[0]);
  draw(p, colors, winner);
  return p.svg();
}
