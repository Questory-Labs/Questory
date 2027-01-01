import { pickFrom, seededRandom } from "./random";

export const WHITE = "#ffffff";
export const INK = "#16061f";
export const PARTY = ["#ff3d81", "#ffd23f", "#2ee6c5", "#ff4d3d", "#7b3ff2", "#ff7a1a", "#1976ff"];
export const TAU = Math.PI * 2;
export const ART_WIDTH = 600;
export const ART_HEIGHT = 300;

const round = (value: number): number => Math.round(value * 10) / 10;

export function path(strings: TemplateStringsArray, ...values: (number | string)[]): string {
  return strings.reduce((out, part, i) => {
    const value = values[i - 1];
    return out + (typeof value === "number" ? round(value) : value) + part;
  });
}

function rectPath(x: number, y: number, w: number, h: number, r: number): string {
  if (!r) return path`M${x} ${y}h${w}v${h}h${-w}Z`;
  const across = w - 2 * r;
  const down = h - 2 * r;
  return path`M${x + r} ${y}h${across}a${r} ${r} 0 0 1 ${r} ${r}v${down}a${r} ${r} 0 0 1 ${-r} ${r}h${-across}a${r} ${r} 0 0 1 ${-r} ${-r}v${-down}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
}

const ellipsePath = (x: number, y: number, rx: number, ry: number): string =>
  path`M${x - rx} ${y}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;

const transformAttr = (transform: string): string =>
  transform ? ` transform="${transform}"` : "";

export class Pen {
  private readonly shapes: string[] = [];
  readonly next: () => number;

  constructor(seed: string) {
    this.next = seededRandom(seed);
  }

  svg(): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ART_WIDTH} ${ART_HEIGHT}" stroke-linecap="round" stroke-linejoin="round">${this.shapes.join("")}</svg>`;
  }

  num(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  int(min: number, max: number): number {
    return Math.floor(min + this.next() * (max - min + 1));
  }

  pick<T>(list: readonly T[]): T {
    return pickFrom(this.next, list);
  }

  shuffle<T>(list: readonly T[]): T[] {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  slots(count: number, from: number, to: number, jitter = 0.5): number[] {
    const step = (to - from) / count;
    return Array.from(
      { length: count },
      (_, i) => from + step * (i + 0.5) + (this.next() - 0.5) * jitter * step,
    );
  }

  fill(d: string, color: string, transform = ""): void {
    this.shapes.push(`<path d="${d}" fill="${color}"${transformAttr(transform)}/>`);
  }

  line(d: string, color: string, width: number, transform = ""): void {
    this.shapes.push(
      `<path d="${d}" fill="none" stroke="${color}" stroke-width="${round(width)}"${transformAttr(transform)}/>`,
    );
  }

  circle(x: number, y: number, r: number, color: string, transform = ""): void {
    this.fill(ellipsePath(x, y, r, r), color, transform);
  }

  ellipse(x: number, y: number, rx: number, ry: number, color: string, transform = ""): void {
    this.fill(ellipsePath(x, y, rx, ry), color, transform);
  }

  rect(x: number, y: number, w: number, h: number, color: string, r = 0, transform = ""): void {
    this.fill(rectPath(x, y, w, h, r), color, transform);
  }

  background(color: string): void {
    this.rect(0, 0, ART_WIDTH, ART_HEIGHT, color);
  }

  rays(x: number, y: number, count: number, color: string): void {
    const start = this.next() * TAU;
    let d = "";
    for (let i = 0; i < count; i++) {
      const a = start + (TAU * i) / count;
      const b = a + Math.PI / count;
      d += path`M${x} ${y}L${x + 800 * Math.cos(a)} ${y + 800 * Math.sin(a)}L${x + 800 * Math.cos(b)} ${y + 800 * Math.sin(b)}Z`;
    }
    this.fill(d, color);
  }

  wave(y: number, height: number, count: number, color: string): void {
    const w = ART_WIDTH / count;
    let d = path`M${-this.next() * w} ${y}`;
    for (let i = 0; i <= count + 1; i++) d += path`q${w / 4} ${-height} ${w / 2} 0t${w / 2} 0`;
    this.fill(`${d}V320H-620Z`, color);
  }

  burst(x: number, y: number, r: number, color: string, count: number, width: number): void {
    let d = "";
    for (let i = 0; i < count; i++) {
      const cos = Math.cos((TAU * i) / count);
      const sin = Math.sin((TAU * i) / count);
      d += path`M${x + r * 0.35 * cos} ${y + r * 0.35 * sin}L${x + r * cos} ${y + r * sin}`;
    }
    this.line(d, color, width);
  }

  stars(count: number, color: string, maxY: number): void {
    for (let i = 0; i < count; i++) {
      this.circle(this.next() * ART_WIDTH, this.next() * maxY, 1.5 + this.next() * 2.5, color);
    }
  }

  poly(x: number, y: number, r: number, sides: number, color: string, inner = 1): void {
    const points = inner === 1 ? sides : sides * 2;
    let d = "";
    for (let i = 0; i < points; i++) {
      const a = -Math.PI / 2 + (TAU * i) / points;
      const reach = i % 2 ? r * inner : r;
      d += `${i ? "L" : "M"}${path`${x + reach * Math.cos(a)} ${y + reach * Math.sin(a)}`}`;
    }
    this.fill(`${d}Z`, color);
  }

  cloud(x: number, y: number, s: number, color: string): void {
    this.fill(
      path`M${x} ${y}h${110 * s}a${24 * s} ${24 * s} 0 0 0 ${-6 * s} ${-46 * s}a${38 * s} ${38 * s} 0 0 0 ${-70 * s} ${-4 * s}a${26 * s} ${26 * s} 0 0 0 ${-34 * s} ${50 * s}Z`,
      color,
    );
  }

  city(color: string, lit: string, minHeight: number, maxHeight: number): void {
    let x = -10;
    while (x < ART_WIDTH) {
      const w = this.int(44, 86);
      const h = this.int(minHeight, maxHeight);
      this.rect(x, ART_HEIGHT - h, w, h, color);
      let d = "";
      for (let wx = x + 10; wx < x + w - 12; wx += 18) {
        for (let wy = ART_HEIGHT - h + 14; wy < 288; wy += 24) {
          if (this.next() < 0.5) d += `M${wx} ${wy}h8v11h-8Z`;
        }
      }
      if (d) this.fill(d, lit);
      x += w + 4;
    }
  }
}
