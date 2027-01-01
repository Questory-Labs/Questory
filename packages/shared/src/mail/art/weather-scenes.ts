import { INK, path, PARTY, TAU, WHITE, type Pen } from "./pen";
import type { SceneId } from "./calendar";

export const WEATHER_SCENES = {
  kites(p) {
    const [s, h1, h2] = p.pick([
      ["#18b6ff", "#00b383", "#0e6a5e"],
      ["#ff9d3d", "#7a0f45", "#4d0b42"],
      ["#2ee6c5", "#1976ff", "#0c2470"],
    ]);
    p.background(s);
    if (s === "#ff9d3d") p.circle(p.num(120, 480), 190, 90, "#ffd23f");
    p.slots(3, 0, 600).forEach((x) => p.cloud(x - 50, p.num(70, 200), p.num(0.5, 0.9), WHITE));
    const c = p.shuffle(["#ff3d81", "#ffd23f", "#7b3ff2", "#ff4d3d", "#1976ff", WHITE, "#16061f"]);
    const n = p.int(4, 6);
    p.slots(n, 40, 580).forEach((x, i) => {
      const y = p.num(54, 160),
        z = p.num(30, 62),
        t = x - p.num(40, 150),
        A = c[i % 7],
        B = c[(i + 2) % 7];
      p.line(path`M${x} ${y + z}Q${x - 40} ${y + z + 60} ${t} 310`, WHITE, 3);
      const r = path`rotate(${p.num(-22, 22)} ${x} ${y})`;
      p.fill(path`M${x} ${y - z}l${z * 0.75} ${z}l${-z * 0.75} ${z}l${-z * 0.75} ${-z}Z`, A, r);
      p.fill(
        path`M${x} ${y - z}l${z * 0.75} ${z}h${-z * 0.75}ZM${x} ${y}v${z}l${-z * 0.75} ${-z}Z`,
        B,
        r,
      );
    });
    p.wave(266, 20, 2, h1);
    p.wave(286, 14, 3, h2);
  },
  rain(p) {
    const [a, b, c] = p.pick([
      ["#3a4bff", "#8fa0ff", "#1c249c"],
      ["#0e6a7a", "#5cc4d1", "#063a44"],
      ["#5b2bd9", "#a98bff", "#2f1180"],
    ]);
    p.background(a);
    let d = "";
    for (let i = 0; i < 46; i++) d += `M${p.int(0, 610)} ${p.int(-10, 260)}l-10 26`;
    p.line(d, b, 4);
    const k = p.shuffle(PARTY.slice(0, 6));
    const n = p.int(3, 4);
    p.slots(n, 20, 580, 0.25).forEach((x, i) => {
      const r = p.num(66, 104),
        y = p.num(140, 206),
        A = k[i],
        B = p.pick([WHITE, k[(i + 2) % 6]]);
      p.line(path`M${x} ${y}V290`, INK, 6);
      p.fill(path`M${x - r} ${y}a${r} ${r} 0 0 1 ${2 * r} 0Z`, A);
      p.fill(
        path`M${x - r * 0.34} ${y}Q${x - r * 0.3} ${y - r * 0.8} ${x} ${y - r}Q${x + r * 0.3} ${y - r * 0.8} ${x + r * 0.34} ${y}Z`,
        B,
      );
      p.circle(x, y - r, 5, INK);
    });
    p.rect(0, 282, 600, 20, c);
  },
  flowers(p) {
    const [a, b, h] = p.pick([
      ["#ffb3d1", "#ff8fb9", "#00b383"],
      ["#8fe3ff", "#5fd0f7", "#0e6a5e"],
      ["#ffe08a", "#ffd057", "#00a37a"],
    ]);
    p.background(a);
    p.circle(p.num(160, 440), 300, 220, b);
    const c = p.shuffle(["#ff3d2e", WHITE, "#7b3ff2", "#ffb800", "#d9145f", "#1976ff", "#ff7a1a"]);
    const n = p.int(5, 7);
    p.slots(n, 10, 590, 0.3).forEach((x, i) => {
      const y = p.num(74, 190),
        r = p.num(44, 74),
        k = p.int(5, 8),
        A = c[i % 7];
      p.line(path`M${x} ${y}V310`, "#0a4f46", 8);
      for (let j = 0; j < k; j++) {
        const t = (TAU * j) / k;
        p.circle(
          x + r * 0.6 * Math.cos(t),
          y + r * 0.6 * Math.sin(t),
          r * (k > 6 ? 0.34 : 0.42),
          A,
        );
      }
      p.circle(x, y, r * 0.38, A === "#ffb800" ? "#d9145f" : "#ffd23f");
    });
    p.wave(280, 12, p.int(4, 7), h);
  },
  beach(p) {
    const f = p.next() < 0.5,
      X = (x: number) => (f ? 600 - x : x);
    const [s, a, b] = p.pick([
      ["#ffd88a", "#00c2d1", "#008fb3"],
      ["#ffc2a0", "#2ee6c5", "#0aa5a0"],
      ["#fff0b8", "#18b6ff", "#1976ff"],
    ]);
    p.background(s);
    const e = f ? 0 : 600;
    const tides: [number, string][] = [
      [330, WHITE],
      [354, a],
      [446, b],
    ];
    tides.forEach(([x, c]) =>
      p.fill(
        `M${e} 0H${X(x)}Q${X(x - 50)} 60 ${X(x + 10)} 120T${X(x)} 230T${X(x + 40)} 300H${e}Z`,
        c,
      ),
    );
    const c = p.shuffle(["#ff3d2e", "#7b3ff2", "#ff3d81", "#1976ff", "#ff7a1a"]);
    const umbrella = (x: number, y: number, r: number, A: string) => {
      p.circle(x, y, r, WHITE);
      const z = p.next();
      for (let i = 0; i < 5; i++) {
        const t = z + (TAU * i) / 5;
        p.fill(
          path`M${x} ${y}L${x + r * Math.cos(t)} ${y + r * Math.sin(t)}A${r} ${r} 0 0 1 ${x + r * Math.cos(t + TAU / 10)} ${y + r * Math.sin(t + TAU / 10)}Z`,
          A,
        );
      }
      p.circle(x, y, 7, INK);
    };
    const tx = X(p.num(70, 110)),
      ty = p.num(80, 200);
    umbrella(tx, ty, p.num(64, 84), c[0]);
    const ux = X(p.num(232, 262)),
      uy = ty > 140 ? 70 : 226;
    const tr = path`rotate(${p.int(-30, 30)} ${ux} ${uy})`;
    p.rect(ux - 24, uy - 50, 48, 100, c[1], 6, tr);
    p.rect(ux - 24, uy - 8, 48, 16, WHITE, 0, tr);
    p.circle(X(p.num(170, 200)), uy, 20, c[2]);
    p.line(`M${X(500)} 70q14 -14 28 0t28 0M${X(490)} 210q14 -14 28 0t28 0`, WHITE, 6);
  },
  storm(p) {
    const [a, b, h1, h2] = p.pick([
      ["#4a0f8f", "#260552", "#12b886", "#086b52"],
      ["#0c2470", "#050f38", "#00b383", "#07594a"],
      ["#7a0f45", "#3d0524", "#ff7a1a", "#b34a05"],
    ]);
    p.background(a);
    const n = p.int(2, 4),
      c = p.shuffle(["#ffe14d", "#ff3d81", "#2ee6c5", WHITE]);
    p.slots(n, 60, 540).forEach((x, i) => {
      const s = p.num(0.7, 1.25);
      p.fill(
        path`M${x} 70l${-60 * s} ${104 * s}h${40 * s}l${-34 * s} ${92 * s}l${104 * s} ${-124 * s}h${-44 * s}l${44 * s} ${-72 * s}Z`,
        c[i],
      );
    });
    for (let x = -10; x < 640; x += p.int(54, 84)) p.circle(x, p.num(10, 50), p.num(50, 76), b);
    p.wave(266, 12, p.int(3, 6), h1);
    p.wave(284, 9, p.int(4, 7), h2);
  },
  camp(p) {
    const [a, m, gnd] = p.pick([
      ["#06134a", "#0c2470", "#04222b"],
      ["#2a0b40", "#4a1a6b", "#16061f"],
      ["#063a44", "#0b5563", "#03191e"],
    ]);
    p.background(a);
    p.stars(26, WHITE, 170);
    let d = "";
    const e: [number, number][] = [];
    p.slots(p.int(3, 5), 0, 560).forEach((x) => {
      const y = p.num(20, 100),
        l = p.num(50, 110);
      d += path`M${x} ${y}l${l} ${l * 0.45}`;
      e.push([x + l, y + l * 0.45]);
    });
    p.line(d, WHITE, 5);
    e.forEach(([x, y]) => p.circle(x, y, 8, "#ffd23f"));
    let r = "M-10 300V250";
    for (let x = 0; x < 720; x += p.int(50, 90)) r += `L${x} ${p.int(160, 250)}`;
    p.fill(r + "V300H-10Z", m);
    p.rect(0, 268, 600, 40, gnd);
    const c = p.shuffle(["#ff7a1a", "#ff3d81", "#2ee6c5"]);
    p.slots(p.int(1, 2), 100, 500, 0.4).forEach((x, i) => {
      const s = p.num(0.85, 1.1);
      p.fill(path`M${x} ${270 - 126 * s}L${x + 120 * s} 270H${x - 120 * s}Z`, c[i]);
      p.fill(path`M${x} ${270 - 126 * s}L${x + 42 * s} 270H${x - 42 * s}Z`, "#ffe98a");
    });
  },
} satisfies Partial<Record<SceneId, (p: Pen) => void>>;
