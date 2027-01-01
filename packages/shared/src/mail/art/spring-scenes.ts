import { path, PARTY, TAU, WHITE, type Pen } from "./pen";
import type { SceneId } from "./calendar";

export const SPRING_SCENES = {
  newyear(p) {
    const [a, b] = p.pick([
      ["#1b0b5e", "#0b0430"],
      ["#06134a", "#030a28"],
      ["#3b0a6b", "#1a0433"],
    ]);
    p.background(a);
    const n = p.int(3, 5),
      c = p.shuffle(PARTY);
    p.slots(n, 40, 560).forEach((x, i) => {
      const y = p.num(50, 130),
        r = p.num(44, 88);
      p.burst(x, y, r, c[i], p.int(10, 16), 7);
      if (r > 56) p.burst(x, y, r * 0.5, c[i + 2], 10, 6);
    });
    p.city(b, "#ffd23f", 50, 140);
  },
  lunarnewyear(p) {
    const [a, b] = p.pick([
      ["#c2101f", "#d9242f"],
      ["#8f0d2b", "#a81636"],
      ["#e0301e", "#ee4630"],
    ]);
    p.background(a);
    p.circle(p.num(160, 440), 150, 130, b);
    p.slots(3, 0, 600).forEach((x) => {
      const y = p.num(210, 280);
      p.line(path`M${x - 60} ${y}h110a18 18 0 0 0 0 -36a26 26 0 0 0 -50 -6`, "#ffd23f", 7);
    });
    const n = p.int(3, 5);
    p.slots(n, 20, 580, 0.3).forEach((x) => {
      const r = p.num(34, 56),
        y = p.num(80, 160);
      p.line(path`M${x} -10V${y - r}M${x} ${y + r}v34`, "#ffd23f", 5);
      p.ellipse(x, y, r * 1.15, r, "#ff5a36");
      p.ellipse(x, y, r * 0.72, r, "#ff7a4a");
      p.ellipse(x, y, r * 0.28, r, "#ffb26b");
      p.rect(x - r * 0.5, y - r - 5, r, 11, "#ffd23f", 4);
      p.rect(x - r * 0.5, y + r - 6, r, 11, "#ffd23f", 4);
      p.rect(x - 7, y + r + 18, 14, 26, "#ffd23f", 3);
    });
  },
  valentine(p) {
    const [a, b, c, d] = p.pick([
      ["#c2104f", "#d91c5f", "#f0316f", "#6d0636"],
      ["#ff8fb3", "#ffa6c2", "#ffbfd3", "#d9145f"],
      ["#4a0f8f", "#5c1aad", "#7b3ff2", "#260552"],
    ]);
    p.background(a);
    const x = p.num(200, 400);
    p.circle(x, 140, 190, b);
    p.circle(x, 140, 120, c);
    const heart = (x: number, y: number, s: number, f: string, r: number) =>
      p.fill(
        path`M${x} ${y + s}c${-s * 1.6} ${-s * 1.1} ${-s * 0.8} ${-s * 2.1} 0 ${-s * 1.35}c${s * 0.8} ${-s * 0.75} ${s * 1.6} ${s * 0.25} 0 ${s * 1.35}Z`,
        f,
        path`rotate(${r} ${x} ${y})`,
      );
    heart(x, 140, p.num(62, 84), p.pick(["#ffd23f", WHITE, "#ff3d2e"]), p.num(-14, 14));
    p.slots(p.int(6, 9), 0, 600, 0.9).forEach((u) => {
      if (Math.abs(u - x) > 80)
        heart(
          u,
          p.num(36, 230),
          p.num(14, 42),
          p.pick([WHITE, "#ffd23f", "#ff3d81", "#ffc2d9"]),
          p.num(-26, 26),
        );
    });
    p.wave(276, 12, p.int(3, 6), d);
  },
  holi(p) {
    const a = p.pick(["#fff3d6", "#26103f", "#1b0b5e", "#ffe3ef"]);
    p.background(a);
    const c = p.shuffle(["#ff3d81", "#ffd23f", "#00c98d", "#7b3ff2", "#ff7a1a", "#18b6ff"]);
    p.slots(p.int(5, 6), -20, 620, 0.4).forEach((x, i) => {
      const y = p.num(70, 170),
        r = p.num(50, 86);
      p.circle(x, y, r, c[i]);
      for (let k = 0; k < 9; k++) {
        const t = p.next() * TAU;
        p.circle(
          x + Math.cos(t) * r * 0.85,
          y + Math.sin(t) * r * 0.85,
          r * p.num(0.2, 0.45),
          c[i],
        );
      }
      for (let k = 0; k < 7; k++) {
        const t = p.next() * TAU,
          z = r * p.num(1.3, 1.8);
        p.circle(x + Math.cos(t) * z, y + Math.sin(t) * z, p.num(3, 9), c[i]);
      }
    });
    const m = p.int(3, 4);
    p.slots(m, 40, 560, 0.2).forEach((x, i) => {
      const w = p.num(46, 62);
      p.fill(path`M${x - w * 0.9} 236Q${x} ${236 - w * 1.5} ${x + w * 0.9} 236Z`, c[(i + 3) % 6]);
      p.fill(path`M${x - w} 234H${x + w}Q${x + w * 0.8} 296 ${x} 296T${x - w} 234Z`, "#d8703a");
      p.rect(x - w - 4, 228, w * 2 + 8, 13, "#b5523e", 6);
    });
  },
  eid(p) {
    const [a, b, c] = p.pick([
      ["#0a3d3a", "#0e5a50", "#062624"],
      ["#14205c", "#1f2f80", "#0a1238"],
      ["#4a1a6b", "#5f2788", "#2a0b40"],
    ]);
    p.background(a);
    const x = p.num(200, 400),
      y = 130;
    p.circle(x, y, 140, b);
    p.stars(20, "#ffe98a", 200);
    p.circle(x, y, 88, "#ffd23f");
    p.circle(x + p.pick([-1, 1]) * 36, y - 16, 76, b);
    p.slots(p.int(4, 5), 0, 600, 0.3).forEach((u) => {
      if (Math.abs(u - x) < 90) return;
      const l = p.num(30, 110),
        h = p.num(56, 78);
      p.line(path`M${u} -10V${l}`, "#ffd23f", 4);
      p.fill(path`M${u - 20} ${l + 14}L${u} ${l - 8}L${u + 20} ${l + 14}Z`, "#ffd23f");
      p.rect(u - 20, l + 14, 40, h, p.pick(["#ff7a1a", "#2ee6c5", "#ff3d81"]), 6);
      p.fill(path`M${u - 10} ${l + h}v${-h * 0.45}a10 12 0 0 1 20 0v${h * 0.45}Z`, "#fff2b0");
      p.rect(u - 24, l + 8 + h, 48, 9, "#ffd23f", 4);
    });
    let d = "M-10 320V262";
    for (let k = -10; k < 620; ) {
      const w = p.int(70, 120),
        t = p.int(18, 34);
      d += path`H${k + 14}v-${t}c0 ${-w * 0.34} ${w * 0.42} ${-w * 0.34} ${w * 0.5} ${-w * 0.72}c${w * 0.08} ${w * 0.38} ${w * 0.5} ${w * 0.38} ${w * 0.5} ${w * 0.72}v${t}h14`;
      k += w + 28;
      if (p.next() < 0.6) {
        d += `V176l9 -22l9 22V262`;
        k += 18;
      }
    }
    p.fill(d + "V320Z", c);
  },
  easter(p) {
    const [s, h] = p.pick([
      ["#8fe3ff", "#00b383"],
      ["#ffd88a", "#2aa84a"],
      ["#d8c2ff", "#00b383"],
    ]);
    p.background(s);
    p.cloud(p.num(30, 200), p.num(70, 110), 0.8, WHITE);
    p.cloud(p.num(340, 460), p.num(70, 120), 0.7, WHITE);
    p.wave(214, 20, 2, h);
    const c = p.shuffle(PARTY);
    p.slots(p.int(4, 5), 20, 580, 0.25).forEach((x, i) => {
      const r = p.num(36, 52),
        y = p.num(200, 226),
        A = c[i],
        B = c[(i + 2) % 7];
      const rot = path`rotate(${p.num(-16, 16)} ${x} ${y})`;
      p.fill(
        path`M${x} ${y - r * 1.4}C${x + r * 0.9} ${y - r * 1.4} ${x + r} ${y + r} ${x} ${y + r}S${x - r * 0.9} ${y - r * 1.4} ${x} ${y - r * 1.4}Z`,
        A,
        rot,
      );
      const k = p.int(0, 2);
      if (k === 0)
        for (const e of [-0.45, 0.05, 0.5])
          p.line(
            path`M${x - r * 0.52} ${y + r * e}l${r * 0.26} ${-r * 0.2}l${r * 0.26} ${r * 0.2}l${r * 0.26} ${-r * 0.2}l${r * 0.26} ${r * 0.2}`,
            e ? B : WHITE,
            6,
            rot,
          );
      if (k === 1)
        for (const [u, v] of [
          [0, -0.8],
          [-0.3, -0.3],
          [0.32, -0.3],
          [0, 0.1],
          [-0.4, 0.4],
          [0.4, 0.4],
          [0, 0.66],
        ])
          p.circle(x + u * r, y + v * r, r * 0.13, u ? B : WHITE, rot);
      if (k === 2) {
        p.line(path`M${x - r * 0.56} ${y}H${x + r * 0.56}`, WHITE, r * 0.3, rot);
        p.line(
          path`M${x - r * 0.4} ${y - r * 0.6}H${x + r * 0.4}M${x - r * 0.45} ${y + r * 0.5}H${x + r * 0.45}`,
          B,
          r * 0.16,
          rot,
        );
      }
    });
    p.wave(276, 10, p.int(6, 9), "#0e6a5e");
  },
} satisfies Partial<Record<SceneId, (p: Pen) => void>>;
