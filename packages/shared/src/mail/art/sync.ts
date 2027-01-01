import { BRIGHT } from "./backdrop";
import { INK, Pen, WHITE } from "./pen";

const SCENES = {
  plug(p, c) {
    p.rays(300, 150, p.int(12, 20), c[1]);
    const y = p.int(120, 170),
      g = p.int(44, 74);
    p.line(`M-10 ${p.int(60, 260)}C60 ${p.int(40, 280)} 70 ${y} 150 ${y}`, INK, 18);
    p.rect(262 - g - 30 - 62, y - 46, 92, 92, INK, 18);
    const l = 262 - g;
    p.rect(l, y - 28, 34, 14, WHITE, 4);
    p.rect(l, y + 14, 34, 14, WHITE, 4);
    p.line(`M610 ${p.int(60, 260)}C540 ${p.int(40, 280)} 530 ${y} 450 ${y}`, INK, 18);
    const r = 338 + g;
    p.rect(r, y - 46, 92, 92, INK, 18);
    p.rect(r, y - 28, 26, 14, "#ffd23f");
    p.rect(r, y + 14, 26, 14, "#ffd23f");
    p.fill(`M${322} ${y - 90}l-30 78h22l-18 94l50 -106h-24l20 -66Z`, c[2]);
  },
  bridge(p, c) {
    p.circle(p.int(260, 340), p.int(100, 130), p.int(66, 92), c[2]);
    const a = p.int(150, 200),
      b = 600 - p.int(150, 200),
      y = p.int(126, 156);
    p.fill(`M0 ${y}H${a}l-30 70l20 120H0Z`, INK);
    p.fill(`M600 ${y}H${b}l30 70l-20 120H600Z`, INK);
    p.line(`M${a - 4} ${y + 2}q40 28 34 98M${b + 4} ${y + 2}q-40 28 -34 98`, WHITE, 7);
    p.line(
      `M${a + 10} ${y + 30}l20 -14M${a + 20} ${y + 56}l24 -6M${a + 22} ${y + 82}h22M${b - 10} ${y + 30}l-20 -14M${b - 20} ${y + 56}l-24 -6M${b - 22} ${y + 82}h-22`,
      WHITE,
      8,
    );
    for (let i = 0; i < 3; i++)
      p.rect(
        p.num(260, 330),
        y + 70 + i * 34,
        36,
        13,
        WHITE,
        0,
        `rotate(${p.int(-40, 40)} 300 ${y + 76 + i * 34})`,
      );
  },
  robot(p, c) {
    const x = p.pick([200, 300, 400]);
    p.rays(x, 160, 14, c[1]);
    p.line(`M${x} 70q10 -30 40 -24`, INK, 7);
    p.circle(x + 44, 46, 11, c[2]);
    p.line(`M${x - 64} 232q-46 18 -56 78M${x + 64} 232q46 18 56 78`, WHITE, 18);
    p.rect(x - 64, 208, 128, 110, "#dfe6f5", 16);
    p.rect(x - 90, 70, 180, 130, WHITE, 24);
    p.rect(x - 66, 98, 132, 62, INK, 14);
    p.next() < 0.5
      ? p.line(`M${x - 46} 116l24 26m0 -26l-24 26M${x + 22} 116l24 26m0 -26l-24 26`, c[2], 8)
      : p.line(`M${x - 50} 130h30M${x + 20} 130h30`, c[2], 8);
    p.line(`M${x - 30} 182q30 -14 60 0`, INK, 7);
    const z = x > 350 ? x - 190 : x + 140;
    p.line(`M${z} 110h26l-26 30h26M${z + 40} 54h34l-34 38h34`, INK, 8);
  },
  cloud(p, c) {
    const x = p.pick([200, 300, 400]);
    p.circle(x, 150, 180, c[1]);
    p.fill(`M${x - 104} 130a46 46 0 0 1 4 -90a72 72 0 0 1 134 -10a56 56 0 0 1 82 100Z`, WHITE);
    p.circle(x - 24, 84, 8, INK);
    p.circle(x + 30, 84, 8, INK);
    p.line(`M${x - 16} 112q19 -16 38 0`, INK, 6);
    let d = "";
    for (let i = 0; i < 7; i++) d += `M${x - 96 + i * 32} ${p.int(146, 162)}l-10 30`;
    p.line(d, c[2], 9);
    p.rect(x - 68, 206, 136, 110, INK, 10);
    p.rect(x - 38, 206, 76, 38, "#b8b8c4");
    p.rect(x + 10, 212, 16, 26, INK);
    p.rect(x - 50, 260, 100, 50, "#ffd23f");
    p.wave(290, 8, 4, c[2]);
  },
  satellite(p, c) {
    p.stars(26, WHITE, 300);
    const e = p.pick([90, 510]);
    p.circle(e, 330, 150, c[1]);
    const r = `rotate(${p.int(-34, 34)} 300 140)`;
    p.rect(150, 112, 92, 56, c[2], 4, r);
    p.rect(358, 112, 92, 56, c[2], 4, r);
    p.line("M196 112v56M404 112v56M242 140h116", INK, 6, r);
    p.rect(256, 92, 88, 96, WHITE, 14, r);
    p.line("M300 92v-30", WHITE, 7, r);
    p.circle(300, 56, 9, "#ff3d2e", r);
    p.line("M284 126l14 14m0 -14l-14 14M306 126l14 14m0 -14l-14 14", INK, 6, r);
    p.line("M286 168q16 -12 30 0", INK, 6, r);
    p.line(`M${600 - e} 210q20 -20 40 0m-54 -18q34 -34 68 0`, WHITE, 7);
  },
} satisfies Record<string, (p: Pen, c: string[]) => void>;

export function syncStoppedArt(seed: string): string {
  const p = new Pen(`sync|${seed}`);
  const draw = p.pick(Object.values(SCENES));
  const colors = p.pick(BRIGHT);
  p.background(colors[0]);
  draw(p, colors);
  return p.svg();
}
