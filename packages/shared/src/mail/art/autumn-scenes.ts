import { INK, path, TAU, WHITE, type Pen } from "./pen";
import type { SceneId } from "./calendar";

export const AUTUMN_SCENES = {
  moonfest(p) {
    const [a, b, h1, h2] = p.pick([
      ["#14205c", "#1f2f80", "#0a1a4a", "#050f2e"],
      ["#5a0f3c", "#74194f", "#3a0726", "#220416"],
    ]);
    p.background(a);
    const x = p.num(180, 420);
    p.circle(x, 140, 160, b);
    p.circle(x, 140, 104, "#ffe08a");
    p.circle(x - 34, 110, 16, "#f5cd62");
    p.circle(x + 40, 160, 22, "#f5cd62");
    p.circle(x + 10, 84, 9, "#f5cd62");
    p.stars(18, "#ffe98a", 180);
    p.slots(3, 0, 600).forEach((u) =>
      p.cloud(u - 50, p.num(170, 230), p.num(0.6, 0.9), p.pick(["#ffd9e6", "#cfd8ff"])),
    );
    p.slots(p.int(4, 6), 0, 600, 0.7).forEach((u) => {
      const y = p.num(40, 200),
        r = p.num(14, 24);
      p.rect(u - r, y - r, 2 * r, 2.3 * r, p.pick(["#ff5a36", "#ff7a1a"]), 5);
      p.rect(u - r * 0.6, y + r * 1.1, r * 1.2, 7, "#ffd23f");
      p.circle(u, y + r * 0.3, r * 0.45, "#ffe98a");
    });
    p.wave(264, 22, 2, h1);
    p.wave(284, 14, 3, h2);
  },
  halloween(p) {
    const [a, b] = p.pick([
      ["#3b0a6b", "#1a0433"],
      ["#06134a", "#030a28"],
      ["#0e4a3a", "#04211a"],
      ["#8f2a08", "#3a0f02"],
    ]);
    p.background(a);
    const mx = p.num(160, 440);
    p.circle(mx, 116, p.num(84, 108), "#ffe98a");
    for (let i = 0; i < p.int(3, 6); i++) {
      const x = mx + p.num(-170, 170),
        y = p.num(40, 150),
        s = p.num(0.7, 1.4);
      p.fill(
        "M-34 0q20 -20 34 0q14 -20 34 0q-20 0 -34 20q-14 -20 -34 -20Z",
        INK,
        path`translate(${x} ${y}) scale(${s})`,
      );
    }
    p.rect(0, 262, 600, 40, b);
    p.slots(p.int(3, 5), 20, 580, 0.3).forEach((x) => {
      const s = p.num(38, 72);
      if (p.next() < 0.28) {
        const y = 190;
        p.fill(
          path`M${x - 38} 280V${y}a38 38 0 0 1 76 0V280l-15 -14l-12 14l-11 -14l-11 14l-12 -14Z`,
          WHITE,
        );
        p.circle(x - 13, y, 6, INK);
        p.circle(x + 13, y, 6, INK);
        p.ellipse(x, y + 22, 7, 10, INK);
        return;
      }
      const y = 268 - s * 0.72,
        c = p.pick(["#ff7a1a", "#ff5a1f", "#ffb800"]);
      p.circle(x - s * 0.45, y, s * 0.8, c);
      p.circle(x + s * 0.45, y, s * 0.8, c);
      p.circle(x, y, s * 0.86, "#ff9d3d");
      p.rect(x - 7, y - s * 1.1, 14, s * 0.34, "#0e6a5e");
      const e = p.int(0, 1);
      for (const k of [-1, 1])
        e
          ? p.circle(x + k * s * 0.38, y - s * 0.2, s * 0.15, INK)
          : p.fill(
              path`M${x + k * s * 0.4 - s * 0.2} ${y - s * 0.1}l${s * 0.2} ${-s * 0.3}l${s * 0.2} ${s * 0.3}Z`,
              INK,
            );
      p.fill(
        path`M${x - s * 0.6} ${y + s * 0.15}H${x + s * 0.6}L${x + s * 0.3} ${y + s * 0.5}L${x + s * 0.1} ${y + s * 0.32}L${x - s * 0.1} ${y + s * 0.5}L${x - s * 0.3} ${y + s * 0.32}Z`,
        INK,
      );
    });
  },
  diwali(p) {
    const [a, b, fl] = p.pick([
      ["#2a0b52", "#3d1470", "#180533"],
      ["#7a0c3a", "#941848", "#4a0522"],
      ["#0c2470", "#143291", "#06134a"],
      ["#0b4a46", "#0f625c", "#052b29"],
    ]);
    p.background(a);
    p.stars(16, "#ffe98a", 150);
    const c = p.shuffle(["#ff3d81", "#ffb800", "#2ee6c5", "#ff7a1a", "#b18cff"]);
    const x = p.pick([180, 300, 420]) + p.num(-20, 20);
    const k = p.pick([12, 14, 16]);
    p.circle(x, 214, 156, b);
    const rings: [number, number, string][] = [
      [140, 24, c[0]],
      [106, 21, c[1]],
      [72, 17, c[2]],
      [42, 13, c[3]],
    ];
    rings.forEach(([r, s, f], j) => {
      for (let i = 0; i < k; i++) {
        const t = (TAU * (i + (j % 2) / 2)) / k;
        p.ellipse(
          x + r * Math.cos(t),
          214 + r * Math.sin(t),
          s * 1.1,
          s * 0.55,
          f,
          path`rotate(${(t * 360) / TAU} ${x + r * Math.cos(t)} ${214 + r * Math.sin(t)})`,
        );
      }
    });
    p.circle(x, 214, 22, "#ffe98a");
    p.slots(p.int(2, 3), 30, 570, 0.5).forEach((u, i) => {
      if (Math.abs(u - x) > 130) p.burst(u, p.num(80, 110), p.num(28, 46), c[(i + 1) % 5], 12, 5);
    });
    const st = 24;
    for (let u = 0, i = 0; u <= 600; u += st, i++) {
      const y = 10 + 22 * Math.abs(Math.sin((u / 600) * Math.PI * 4));
      p.circle(u, y, 12, i % 2 ? "#ffb800" : "#ff7a1a");
      p.circle(u, y, 5, i % 2 ? "#ff7a1a" : "#ffd23f");
    }
    p.rect(0, 272, 600, 30, fl);
    p.slots(p.int(4, 6), 0, 600, 0.3).forEach((u) => {
      const s = p.num(30, 46),
        y = 282 - s * 0.62;
      p.fill(
        path`M${u} ${y - s * 1.5}C${u + s * 0.62} ${y - s * 0.6} ${u + s * 0.4} ${y} ${u} ${y}S${u - s * 0.62} ${y - s * 0.6} ${u} ${y - s * 1.5}Z`,
        "#ffb800",
      );
      p.fill(
        path`M${u} ${y - s * 0.9}C${u + s * 0.3} ${y - s * 0.4} ${u + s * 0.2} ${y} ${u} ${y}S${u - s * 0.3} ${y - s * 0.4} ${u} ${y - s * 0.9}Z`,
        "#fff2b0",
      );
      p.fill(
        path`M${u - s} ${y - 4}Q${u} ${y + 8} ${u + s} ${y - 4}Q${u + s * 0.8} ${y + s * 0.7} ${u} ${y + s * 0.7}T${u - s} ${y - 4}Z`,
        "#e0592a",
      );
      p.circle(u - s * 0.4, y + s * 0.3, 3, "#ffd23f");
      p.circle(u, y + s * 0.38, 3, "#ffd23f");
      p.circle(u + s * 0.4, y + s * 0.3, 3, "#ffd23f");
    });
  },
  bonfire(p) {
    const [a, b, c, d] = p.pick([
      ["#0b2b3a", "#14485a", "#1f6b78", "#04131b"],
      ["#2a0b40", "#45175f", "#6b2480", "#12041c"],
      ["#14205c", "#22327f", "#3549a8", "#080e2b"],
    ]);
    p.background(a);
    const x = p.num(200, 400),
      s = p.num(0.85, 1.1);
    p.circle(x, 220, 210, b);
    p.circle(x, 220, 140, c);
    p.slots(p.int(5, 7), -40, 640, 0.5).forEach((u) => {
      if (Math.abs(u - x) > 120)
        p.fill(path`M${u - 50} 290L${u} ${p.int(40, 130)}L${u + 50} 290Z`, p.pick([d, a]));
    });
    const t = path`translate(${x} 262) scale(${s * p.pick([-1, 1])} ${s})`;
    p.fill(
      "M0 -172C60 -112 76 -82 60 -36C50 -4 -50 -4 -60 -36C-72 -78 -36 -92 -34 -132C-16 -118 0 -142 0 -172Z",
      "#ff3d2e",
      t,
    );
    p.fill(
      "M4 -116C40 -82 44 -58 34 -34C24 -12 -24 -12 -34 -34C-42 -58 -16 -66 -12 -88C-4 -82 4 -98 4 -116Z",
      "#ffb800",
      t,
    );
    p.fill("M2 -66C20 -50 20 -36 14 -26C8 -16 -10 -16 -14 -26C-18 -38 -4 -46 2 -66Z", "#fff2b0", t);
    p.line("M-66 0L66 -20M-66 -20L66 0", "#6b2b12", 18, t);
    for (let i = 0; i < 9; i++)
      p.circle(x + p.num(-110, 110), p.num(20, 130), p.num(2.5, 5), "#ffb800");
    p.rect(0, 272, 600, 30, d);
  },
  christmas(p) {
    const [a, b] = p.pick([
      ["#0d4fd6", "#1c62ee"],
      ["#8f0d2b", "#a81a3a"],
      ["#0b4a46", "#0f625c"],
      ["#4a1a9c", "#5c27b8"],
    ]);
    p.background(a);
    const x = p.pick([150, 300, 450]) + p.num(-20, 20),
      h = p.num(0.92, 1.04);
    p.circle(x, 170, 160, b);
    p.stars(40, WHITE, 250);
    const G = p.pick([
      ["#00b383", "#00936c"],
      ["#12a150", "#0c8040"],
    ]);
    p.rect(x - 14, 250, 28, 34, "#6b2b12");
    [
      [0, 120, 258],
      [1, 96, 204],
      [0, 70, 152],
    ].forEach(([k, w, y]) => p.fill(path`M${x} ${y - 104 * h}L${x + w} ${y}H${x - w}Z`, G[k]));
    p.poly(x, 152 - 104 * h, 24, 5, "#ffd23f", 0.45);
    const c = ["#ff3d2e", "#ffd23f", "#ff3d81", "#2ee6c5", WHITE];
    [
      [0, 120],
      [-24, 142],
      [30, 144],
      [-8, 172],
      [46, 190],
      [-50, 194],
      [10, 206],
      [-72, 244],
      [-26, 236],
      [30, 240],
      [78, 246],
    ].forEach(([u, y]) => {
      if (p.next() < 0.85) p.circle(x + u, y, p.num(7, 10), p.pick(c));
    });
    p.wave(282, 8, p.int(3, 5), WHITE);
    p.slots(p.int(3, 5), 0, 600, 0.4).forEach((u) => {
      if (Math.abs(u - x) < 110) return;
      if (p.next() < 0.55) {
        const w = p.num(50, 76),
          z = p.num(44, 74),
          A = p.pick(c.slice(0, 4)),
          B = A === "#ffd23f" ? "#ff3d2e" : WHITE;
        p.rect(u - w / 2, 284 - z, w, z, A, 4);
        p.rect(u - 6, 284 - z, 12, z, B);
        p.line(path`M${u} ${284 - z}q-22 -24 -26 -6t26 6q22 -24 26 -6t-26 6`, B, 6);
      } else {
        p.circle(u, 258, 34, WHITE);
        p.circle(u, 208, 24, WHITE);
        p.circle(u - 8, 204, 3, INK);
        p.circle(u + 8, 204, 3, INK);
        p.fill(path`M${u} 210l22 5l-22 4Z`, "#ff7a1a");
        p.rect(u - 22, 224, 44, 9, "#ff3d2e", 4);
        p.rect(u - 18, 158, 36, 28, INK, 3);
        p.rect(u - 26, 182, 52, 7, INK, 3);
      }
    });
  },
  snowtown(p) {
    const [a, b] = p.pick([
      ["#0d4fd6", "#06236b"],
      ["#3b1a8f", "#1c0a4f"],
      ["#08556b", "#032c38"],
    ]);
    p.background(a);
    p.stars(44, WHITE, 250);
    p.line("M0 24Q150 90 300 18T600 24", b, 5);
    const c = p.shuffle(["#ff3d2e", "#ffd23f", "#2ee6c5", "#ff3d81", "#ff7a1a"]);
    [
      [50, 46],
      [120, 62],
      [196, 56],
      [300, 30],
      [390, 56],
      [470, 62],
      [548, 46],
    ].forEach(([x, y], i) => p.circle(x, y, 11, c[i % 5]));
    let x = p.num(-10, 30),
      i = 0;
    while (x < 570) {
      const w = p.num(88, 130),
        y = p.num(150, 214);
      p.rect(
        x + 8,
        y,
        w - 16,
        300 - y,
        ["#c21f2f", "#ff7a1a", "#7b3ff2", "#d9145f", "#00936c"][(i++ + p.int(0, 1)) % 5],
      );
      p.fill(path`M${x} ${y + 1}l${w / 2} -46l${w / 2} 46Z`, WHITE);
      p.rect(x + w / 2 - 27, y + 22, 20, 24, "#ffe98a");
      p.rect(x + w / 2 + 7, y + 22, 20, 24, "#ffe98a");
      x += w + p.num(8, 30);
    }
    p.wave(284, 8, 4, WHITE);
  },
  leaves(p) {
    const [a, b] = p.pick([
      ["#ff8a1f", "#ff9d3d"],
      ["#7a0f45", "#8f1a55"],
      ["#0e6a5e", "#157a6d"],
    ]);
    p.background(a);
    p.circle(p.num(200, 400), 150, 210, b);
    const c = ["#c21f2f", "#ffd23f", "#7a0f45", "#ff5a1f", "#ffb800", "#0e6a5e", "#ffe98a"].filter(
      (v) => v !== a,
    );
    p.shuffle(p.slots(p.int(7, 9), -10, 610, 0.3)).forEach((x, i) => {
      const y = i % 2 ? p.num(40, 120) : p.num(170, 260),
        s = p.num(0.7, 1.6),
        t = path`translate(${x} ${y}) rotate(${p.int(0, 359)}) scale(${s})`;
      p.fill("M0 -50C40 -30 40 24 0 50C-40 24 -40 -30 0 -50Z", c[i % c.length], t);
      p.line("M0 -34V70M0 0L18 -14M0 18L-18 4", INK, 4, t);
    });
  },
} satisfies Partial<Record<SceneId, (p: Pen) => void>>;
