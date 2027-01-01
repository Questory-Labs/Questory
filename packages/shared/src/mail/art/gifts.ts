import { INK, WHITE, type Pen } from "./pen";

export const GIFTS = {
  controller(p, x, y) {
    p.rect(x - 52, y - 26, 104, 52, INK, 26);
    p.rect(x - 36, y - 4, 24, 8, WHITE);
    p.rect(x - 28, y - 12, 8, 24, WHITE);
    p.circle(x + 22, y + 6, 6, "#ffd23f");
    p.circle(x + 34, y - 6, 6, "#ff3d81");
  },
  popcorn(p, x, y) {
    for (const [a, b] of [
      [-26, 24],
      [-4, 32],
      [20, 25],
      [8, 40],
      [-16, 40],
    ])
      p.circle(x + a, y - b, 13, "#ffe98a");
    p.fill(`M${x - 36} ${y - 20}h72l-10 60h-52Z`, WHITE);
    p.fill(`M${x - 13} ${y - 20}h26l-4 60h-18Z`, "#ff3d2e");
  },
  book(p, x, y) {
    p.rect(x - 38, y - 36, 76, 74, INK, 6);
    p.rect(x - 28, y - 26, 56, 54, "#ffd23f", 3);
    p.rect(x - 18, y - 12, 36, 8, INK);
    p.rect(x - 18, y + 4, 24, 8, INK);
  },
  record(p, x, y) {
    p.circle(x, y, 42, INK);
    p.circle(x, y, 29, "#3a2a48");
    p.circle(x, y, 15, "#ff4d3d");
    p.circle(x, y, 4, WHITE);
  },
  gift(p, x, y) {
    p.rect(x - 36, y - 24, 72, 62, WHITE, 5);
    p.rect(x - 7, y - 24, 14, 62, "#ff3d2e");
    p.line(`M${x} ${y - 24}q-26 -28 -30 -8t30 8q26 -28 30 -8t-30 8`, "#ff3d2e", 7);
  },
  pizza(p, x, y) {
    p.fill(`M${x - 40} ${y - 30}Q${x} ${y - 52} ${x + 40} ${y - 30}L${x} ${y + 46}Z`, "#ffb800");
    p.line(`M${x - 40} ${y - 30}Q${x} ${y - 52} ${x + 40} ${y - 30}`, "#a8501a", 12);
    p.circle(x - 10, y - 14, 8, "#c21f2f");
    p.circle(x + 12, y - 2, 8, "#c21f2f");
    p.circle(x - 2, y + 18, 6, "#c21f2f");
  },
} satisfies Record<string, (p: Pen, x: number, y: number) => void>;

export type Gift = keyof typeof GIFTS;
