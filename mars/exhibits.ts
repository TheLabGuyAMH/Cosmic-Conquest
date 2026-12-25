import type { Stage } from "./paint";
import type { Mystery } from "./mysteries";

// The same exhibit appears on the workbench and again in the closing panel.
// Everything is drawn around the local origin in the 96 x 60 inspection window.
export function exhibit(
  stage: Stage,
  world: number,
  x: number,
  y: number,
  t: number,
  size = 1,
  option = -1,
  device = false,
) {
  const { c, paper, ink, gold, red, ice } = stage;
  const clock = stage.reduce ? 0 : t / 1000;
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  function line(points: number[][], color: string, width = 2, fill = false) {
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
    if (fill) {
      c.closePath();
      c.fillStyle = color;
      c.fill();
    }
  }
  const brass = (a: number, b: number, r: number) => {
    stage.oval(a, b, r, r, gold);
    stage.oval(a, b, r * 0.79, r * 0.79, ink);
    stage.oval(a, b, r * 0.26, r * 0.26, paper);
  };
  const gear = (r: number) => {
    for (let i = 0; i < 12; i++) {
      c.rotate(Math.PI / 6);
      stage.box(-3, -r - 3, 6, 8, gold, 1);
    }
    brass(0, 0, r);
    for (let i = 0; i < 6; i++) {
      c.rotate(Math.PI / 3);
      stage.box(-1.5, -r * 0.84, 3, r * 0.84, gold);
    }
  };
  if (device) {
    if (world === 0) {
      line(
        [
          [-36, -13],
          [-17, -13],
          [0, 4],
          [17, 4],
          [32, option === 0 ? -16 : option === 1 ? 4 : 19],
        ],
        paper,
        7,
      );
      const d = clock % 1;
      stage.oval(-32 + 60 * d, -14 + 20 * d - 10 * Math.sin(Math.PI * d), 7, 7, "#fc5134");
    } else if (world === 2) {
      c.rotate(option === 0 ? 0 : (option === 1 ? -clock : clock) * 2.6);
      for (let i = 0; i < 5; i++) {
        c.rotate((Math.PI * 2) / 5);
        stage.oval(5, -12, 6, 12, ice);
      }
      brass(0, 0, 6);
    } else if (world === 3) {
      c.rotate(option === 1 ? 0 : clock * 1.8);
      gear(15);
      stage.oval(23, 0, 4, 4, ice);
    } else {
      const dir = option === 0 ? -1 : 1;
      for (let j = 0; j < 3; j++) {
        const u = (clock * 0.9 + j / 3) % 1;
        stage.oval(
          option === 2 ? u * 52 - 26 : Math.sin(7 * u) * 6,
          option === 2 ? 0 : dir * (u * 34 - 17),
          4,
          4,
          ice,
        );
      }
      stage.box(-23, 18, 46, 4, gold, 2);
    }
  } else if (option < 0) {
    if (world === 0 || world === 2) {
      if (world === 2) {
        c.beginPath();
        c.arc(0, -11, 28, 0, Math.PI);
        c.strokeStyle = gold;
        c.lineWidth = 3;
        c.stroke();
        c.translate(0, 14);
        c.scale(0.65, 0.65);
      }
      const hue = world === 0 ? ice : "#ff739c";
      line(
        [
          [-24, -7],
          [-13, -20],
          [13, -20],
          [24, -7],
          [0, 21],
          [-24, -7],
        ],
        hue,
        2,
        true,
      );
      line(
        [
          [-23, -7],
          [23, -7],
        ],
        paper,
      );
      line(
        [
          [0, 20],
          [-10, -7],
          [0, -20],
          [10, -7],
          [0, 20],
        ],
        paper,
      );
      stage.text("✦", 19, -16, 13 + 5 * Math.cos(clock * 5), paper);
    } else if (world === 3) {
      c.rotate(clock * 0.62);
      gear(22);
    } else {
      stage.box(-8, -21, 16, 13, gold, 3);
      stage.box(0, -25, 13, 5, paper, 2);
      line(
        [
          [-22, -2],
          [-38, -13],
          [-38, 10],
          [-22, 2],
        ],
        red,
        2,
        true,
      );
      stage.oval(0, 0, 31, 15, gold);
      for (const a of [-15, 0, 15]) {
        stage.oval(a, 0, 6, 6, ink);
        stage.oval(a, 0, 4, 4, ice);
      }
    }
  } else if (world === 0) {
    if (option === 2) {
      stage.box(-11, -21, 22, 12, gold, 4);
      stage.box(-7, -18, 14, 8, ink, 2);
      stage.box(-24, -13, 48, 30, red, 4);
      stage.box(-24, -4, 48, 3, gold);
      stage.box(-4, -6, 8, 9, paper, 1);
    } else {
      const a = option === 0 ? 13 : 21;
      stage.box(-a, -13, a * 2, 29, option === 0 ? red : paper, 5);
      stage.box(-a * 0.69, -19, a * 1.38, 7, gold, 1);
      stage.box(-a + 3, -5, 2 * a - 6, 13, ink);
      stage.text(option === 0 ? "M" : "S", 0, 2, 12, paper);
    }
  } else if (world === 2) {
    for (let j = 0; j < 3; j++) {
      const cx = 24 * (j - 1);
      stage.box(cx - 10, -15, 20, 30, paper, 2);
      stage.text(["418", "814", "481"][option][j], cx, 1, 19, ink, "center", stage.title);
    }
  } else if (world === 3) {
    if (option === 0) stage.oval(0, 0, 25, 15, gold);
    else stage.box(-29, -14, 58, 29, option === 1 ? "#b33254" : "#977954", 5);
    if (option === 1) {
      stage.oval(-5, 0, 11, 11, ink);
      brass(-5, 0, 9);
    }
    if (option === 2) for (const x of [-15, 15]) stage.box(x, -13, 4, 27, ink);
    stage.box(13, -7, 19, 14, paper, 1);
    stage.text(option === 0 ? "H" : "T", 22, 0, 9, ink);
  } else {
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 5; i++)
        stage.box(
          -35 + 14 * i,
          -19 + 13 * j,
          13,
          12,
          i > 2 && j > 0 ? "#bc8938" : i === 2 ? "#155378" : "#44898e",
        );
    const px = [-14, 14, 0][option];
    stage.oval(px, 0, 5, 5, paper);
    stage.oval(px, 0, 3, 3, red);
  }
  c.restore();
}

export function ending(page: Stage, m: Mystery, elapsed: number) {
  const { c, w, h, ink, gold, paper, ice, title } = page;
  const time = page.reduce ? 0 : elapsed / 1000;
  const cut = elapsed < 4350;
  const img = page.art[cut ? "depot" : "farm"];
  const z = Math.max(w / img.width, (h - 112) / img.height);
  const top = h - 112;
  c.drawImage(img, (w - img.width * z) / 2, (top - img.height * z) / 2, img.width * z, img.height * z);
  const x = w / 2,
    y = top / 2;
  const scale = w > 400 ? 1 : 0.83;
  c.save();
  c.translate(x, y);
  for (let i = 0; i < 18; i++) {
    c.rotate(Math.PI / 9);
    c.fillStyle = gold + "60";
    c.beginPath();
    c.moveTo(0, 0);
    const r = scale * (100 + 10 * Math.sin(i + time * 3));
    c.lineTo(-5, r);
    c.lineTo(6, r);
    c.fill();
  }
  page.oval(0, 0, 76 * scale, 76 * scale, ink);
  page.oval(0, 0, 71 * scale, 71 * scale, gold);
  page.oval(0, 0, 67 * scale, 67 * scale, ink);
  exhibit(page, m.world, 0, 3 * Math.sin(time * 2), elapsed, scale * 1.64);
  c.restore();
  if (!cut) {
    page.box(x - 70, y + 55 * scale, 140, 26, page.red, 2);
    page.text("RECOVERED", x, y + 55 * scale + 14, 18, paper, "center", title);
    for (let i = 0; i < 30; i++)
      page.text("✦", (i * 173 + time * 13) % w, (time * 41 + i * 57) % top, 9, i % 2 ? ice : gold);
  }
  page.box(0, top, w, 112, ink);
  page.text(cut ? m.finale : m.planet + "  •  Case closed", x, top + 23, 24, gold, "center", title);
}
