import type { Pen } from "./pen";

export function drawBackdrop(p: Pen, x: number, y: number, c: readonly string[]): void {
  p.background(c[0]);
  const k = p.int(0, 3);
  if (k === 0) p.rays(x, y, p.int(12, 20), c[1]);
  if (k === 1) for (const r of [330, 190]) p.circle(x, y, r, r > 200 ? c[1] : c[0]);
  if (k === 2)
    for (let i = 0; i < 13; i++)
      for (let j = 0; j < 7; j++) p.circle(i * 50 + (j % 2) * 25, j * 50, 9, c[1]);
  if (k === 3) {
    let d = "";
    for (let i = -7; i < 13; i += 2) d += `M${i * 50} 300l300 -300h50l-300 300Z`;
    p.fill(d, c[1]);
  }
}

export const BRIGHT = [
  ["#ff3b30", "#ff5a4d", "#ffd23f"],
  ["#ff7a1a", "#ff9140", "#ffe14d"],
  ["#00a37a", "#00b98b", "#ff3d81"],
  ["#7b3ff2", "#8f5bf6", "#2ee6c5"],
  ["#1976ff", "#3b8bff", "#ffd23f"],
  ["#d9145f", "#e8307a", "#2ee6c5"],
];
