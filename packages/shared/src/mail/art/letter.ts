import { BRIGHT, drawBackdrop } from "./backdrop";
import { Pen, WHITE } from "./pen";

export function letterArt(seed: string): string {
  const p = new Pen(`letter|${seed}`);
  const c = p.pick(BRIGHT);
  drawBackdrop(p, 300, 150, c);
  const k = p.int(0, 2);
  const f = p.pick(["#ff3d81", "#ffd23f", "#2ee6c5"].filter((v) => v !== c[0] && v !== c[2]));
  if (k === 0) p.line("M40 110h100M20 156h106M56 202h78M470 90h90M490 210h70", c[2], 10);
  if (k === 1)
    for (const x of p.slots(6, 20, 580, 0.8))
      p.poly(x, p.pick([p.num(20, 50), p.num(250, 280)]), p.num(12, 24), 5, c[2], 0.45);
  if (k === 2) {
    p.cloud(30, p.int(90, 250), 0.9, WHITE);
    p.cloud(470, p.int(80, 260), 0.8, WHITE);
  }
  const r = `rotate(${p.int(-12, 12)} 315 150)`;
  p.rect(170, 66, 290, 176, WHITE, 12, r);
  p.fill("M176 236L290 146h50l114 90Z", "#e3dcff", r);
  p.fill("M170 78Q170 66 182 66H448Q460 66 460 78L315 180Z", f, r);
  p.circle(315, 168, 44, "#232326", r);
  p.circle(315, 168, 27, "#f2f1ee", r);
  p.circle(315, 168, 18, "#232326", r);
  p.fill("M312 172h14l20 24h-15Z", "#f26a0a", r);
  return p.svg();
}
