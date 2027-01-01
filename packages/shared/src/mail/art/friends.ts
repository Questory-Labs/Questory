import { drawBackdrop } from "./backdrop";
import { drawCreature, traitsOf, type Traits } from "./creature";
import { GIFTS, type Gift } from "./gifts";
import { INK, Pen, WHITE } from "./pen";

const BACKDROPS = {
  yellow: ["#ffd23f", "#ffc21a"],
  blue: ["#1976ff", "#2f86ff"],
  red: ["#ff4d3d", "#ff6650"],
  green: ["#00b383", "#00c492"],
  purple: ["#7b3ff2", "#8a55f5"],
  pink: ["#ff8fb9", "#ffa3c6"],
};
type Backdrop = keyof typeof BACKDROPS;

const READABLE_ON: Record<Traits["color"], Backdrop[]> = {
  "#ff3d81": ["yellow", "blue", "green"],
  "#00b383": ["pink", "yellow", "purple"],
  "#3a12c9": ["red", "yellow", "pink"],
  "#ff7a1a": ["blue", "purple", "green"],
  "#2ee6c5": ["purple", "red", "blue"],
  "#c21f2f": ["green", "yellow", "pink"],
  "#7b3ff2": ["yellow", "green", "pink"],
  "#1976ff": ["yellow", "red", "pink"],
  "#ffd23f": ["blue", "purple", "red"],
  "#0e6a5e": ["yellow", "pink", "red"],
};

export function friendGiftArt(friend: string, seed: string, gift?: Gift): string {
  const p = new Pen(`gift|${friend}|${seed}`);
  const t = traitsOf(friend);
  const side = p.pick([1, -1]);
  const x = side === 1 ? 210 : 390;
  drawBackdrop(p, x, 190, BACKDROPS[p.pick(READABLE_ON[t.color])]);
  drawCreature(p, t, x, 166, 94, 8 * side);
  p.line(`M${x + 80 * side} 240Q${x + 142 * side} 250 ${x + 180 * side} 208`, t.color, 30);
  GIFTS[gift ?? p.pick(Object.keys(GIFTS) as Gift[])](p, x + 226 * side, 182);
  p.line(
    `M${x + 296 * side} 120l${22 * side} -22M${x + 308 * side} 160l${32 * side} -4`,
    INK,
    8,
  );
  return p.svg();
}

export function friendsArt(a: string, b: string): string {
  const p = new Pen(`friends|${a}|${b}`);
  const left = traitsOf(a);
  const right = traitsOf(b);
  const shared = READABLE_ON[left.color].filter((id) => READABLE_ON[right.color].includes(id));
  drawBackdrop(p, 300, 190, BACKDROPS[p.pick(shared.length ? shared : READABLE_ON[left.color])]);
  drawCreature(p, left, 186, 168, 90, 8);
  drawCreature(p, right, 414, 168, 90, -8);
  const spark = p.pick(["burst", "star", "heart"]);
  if (spark === "burst") p.burst(300, 92, 46, WHITE, 10, 8);
  if (spark === "star") p.poly(300, 92, 44, 5, WHITE, 0.45);
  if (spark === "heart") p.fill("M300 134c-70 -46 -34 -92 0 -60c34 -32 70 14 0 60Z", WHITE);
  return p.svg();
}
