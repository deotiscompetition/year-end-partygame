"use client";

import { useLayoutEffect, useRef } from "react";
import { AvatarArt } from "@/components/AvatarArt";
import { decodeStyle, styleColor, type AvatarBase, type Style } from "@/game/avatar";
import { RACE_METERS, RACE_STRIDE, STROOP_COLORS, type GameDef, type GameInput, type Run } from "@/game/engine";
import styles from "./PlayerStage.module.css";

type Props = {
  def: GameDef;
  run: Run;
  avatar: string | null;
  avatarBase: AvatarBase;
  input: GameInput | { type: "observed" } | null;
  broadcast?: boolean;
  done: boolean;
};

const colors = ["#ff627e", "#5dcaff", "#55e8ad", "#ffd050"];
const ink = "#20204d";
const gold = "#ffcc47";
const cream = "#fff4d4";
const pink = "#ff668b";
const mint = "#52f5cc";
const sky = "#6ddaff";
const sides = [-1, 1];
const tau = Math.PI * 2;

// 하늘, 지평선, 바닥색. 장면의 높이를 100으로 두고 양옆으로 배경을 확장한다.
const themes: Record<string, [string, string, string]> = {
  tap: ["#381869", "#bb3b92", "#552678"],
  mole: ["#3a97ce", "#caf88a", "#758e39"],
  rub: ["#2a285f", "#846ec2", "#493e89"],
  race: ["#269eee", "#9ae7ff", "#dc5142"],
  keys: ["#251453", "#9953b2", "#4c2f73"],
  gauge: ["#8f4337", "#f8a854", "#884433"],
  tilt: ["#2a6fbf", "#67e1e6", "#237ac1"],
  rhythm: ["#190c47", "#9e309f", "#311675"],
  typing: ["#143963", "#4ca4ba", "#305376"],
  reflex: ["#1d2e53", "#475595", "#293962"],
  oddEven: ["#a93e5e", "#ff9774", "#ac3b59"],
  leftRight: ["#7554db", "#ff9a97", "#4e3c85"],
  stroop: ["#2d76a9", "#9cdbde", "#3b6298"],
  rps: ["#6d1949", "#ff6555", "#89265e"],
  times: ["#114357", "#208976", "#164440"],
  order: ["#2678bf", "#79c7eb", "#177c81"],
  memory: ["#15184d", "#5957a4", "#262862"],
  updown: ["#4364c8", "#f9aaac", "#815aab"],
};

function brush(c: CanvasRenderingContext2D) {
  function box(x: number, y: number, w: number, h: number, color: string, r = 0, depth = 0) {
    function fill(dy: number, paint: string | CanvasGradient) {
      c.beginPath();
      c.roundRect(x, y + dy, w, h, r);
      c.fillStyle = paint;
      c.fill();
    }
    if (depth) {
      fill(depth, color);
      fill(depth, "#08062e70");
    }
    fill(0, color);
    if (depth) {
      const shine = c.createLinearGradient(0, y, 0, y + h);
      shine.addColorStop(0, "#ffffff55");
      shine.addColorStop(0.25, "#ffffff08");
      shine.addColorStop(1, "#0b063126");
      fill(0, shine);
    }
  }
  function oval(x: number, y: number, rx: number, ry: number, color: string) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, tau);
    c.fillStyle = color;
    c.fill();
  }
  function line(x: number, y: number, u: number, v: number, color: string, width = 2) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.stroke();
  }
  function label(text: string | number, x: number, y: number, font: number, color = "white", max = 200) {
    c.font = `900 ${font}px Pretendard,system-ui,sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = color;
    c.fillText(String(text), x, y, max);
  }
  return { box, oval, line, label };
}

function scenery(c: CanvasRenderingContext2D, id: string, width: number) {
  const { box, oval, line, label } = brush(c);
  const [top, bottom, floor] = themes[id];
  const bg = c.createLinearGradient(0, 0, 0, 100);
  bg.addColorStop(0, top);
  bg.addColorStop(0.68, bottom);
  bg.addColorStop(0.69, floor);
  bg.addColorStop(1, top);
  c.fillStyle = bg;
  c.fillRect(-width / 2, 0, width, 100);
  const spread = Math.min(155, width * 0.39);
  if (["race", "tilt", "order", "updown"].includes(id)) {
    oval(spread * 0.72, 21, 14, 14, "#fff1a7");
    for (let i = -Math.ceil(width / 160); i <= width / 160; i++) {
      const x = i * 80 + 24;
      const y = 19 + (i % 3) * 7;
      oval(x, y, 12, 9, "#ffffffaa");
      box(x - 21, y, 48, 8, "#ffffffaa", 6);
      oval(x, 72, 58, 17 + Math.abs(i % 3) * 7, id === "order" ? "#49ca94" : "#37549d55");
    }
    if (id === "race") {
      box(-width / 2, 47, width, 16, "#2966ae");
      for (let i = -width / 2; i < width / 2; i += 6) {
        for (let j = 0; j < 2; j++) oval(i + j * 2, 51 + j * 6, 2, 2, colors[Math.floor(i + width + j) % 4]);
      }
      box(-width / 2, 63, width, 7, "#57d285");
      box(-width / 2, 70, width, 30, "#e46552");
      for (const y of [71, 82, 96]) box(-width / 2, y, width, 1.3, "#ffdfca");
      const goal = width * 0.39;
      for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++)
        box(goal + j * 4, 70 + i * 4, 4, 4, (i + j) % 2 ? ink : "white");
      line(goal, 70, goal, 23, "white", 3);
      box(goal - 25, 23, 25, 15, "#ee354e", 2, 2);
      label("100", goal - 13, 31, 10);
    }
    if (id === "tilt") for (let i = -width / 2; i < width / 2; i += 31) {
      oval(i, 75, 13, 3, "#87faff88");
      oval(i + 12, 91, 7, 2, "#c2ffff99");
    }
  } else if (["typing", "gauge", "rub", "stroop", "times"].includes(id)) {
    for (const s of sides) {
      const x = s * spread;
      if (id === "times") {
        box(x - 37, 7, 74, 49, "#bc7754", 5, 4);
        box(x - 33, 11, 66, 41, "#125050", 3);
        label(s < 0 ? "×" : "=", x, 30, 35, "#affee7");
      } else if (id === "gauge") {
        box(x - 28, 6, 56, 52, "#62312c", 5, 4);
        box(x - 25, 9, 50, 46, "#416496", 3);
        for (let j = 0; j < 16; j++) oval(x + j * 13 % 44 - 22, 13 + j * 7 % 40, 1.3, 1.3, "white");
        line(x, 9, x, 55, "#bd7451", 3);
        line(x - 25, 32, x + 25, 32, "#bd7451", 3);
      } else if (id === "rub") {
        for (let j = 0; j < 4; j++) {
          const u = x + (j - 1.5) * 14;
          for (let i = 0; i <= j; i++) {
            box(u - 8, 61 - i * 5, 16, 5, "#d99733", 2, 2);
            oval(u, 61 - i * 5, 8, 2, gold);
          }
        }
        label("✦", x + 7, 30, 21, cream);
      } else if (id === "stroop") {
        for (let j = 0; j < 4; j++) {
          const px = x + (j - 1.5) * 14;
          const paint = STROOP_COLORS[j].value;
          box(px - 7, -7, 14, 25 + (j * 11) % 24, paint, 7);
          oval(px, 53 + j % 2 * 7, 2.5, 3, paint);
        }
      } else {
        for (let i = 0; i < 2; i++) {
          const y = 27 + i * 29;
          box(x - 34, y, 68, 4, "#ffffff65", 2, 3);
          for (let j = 0; j < 5; j++) {
            const h = 10 + (i * 7 + j * 3) % 10;
            box(x - 28 + j * 12, y - h, 9, h, colors[(i + j) % 4], 1, 1);
            box(x - 27 + j * 12, y - 7, 7, 3, "#ffffff99");
          }
        }
      }
    }
    box(-width / 2, 69, width, 4, "#ffe1ae88");
  } else {
    for (let x = -width / 2; x < width / 2; x += 20) {
      oval(x, 6, 1.7, 1.7, "#fff6a9b0");
      line(x, 69, x * 1.6, 101, "#ffffff1f", 1);
    }
    for (const s of sides) {
      const x = spread * s;
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x * 0.5 + 38, 68);
      c.lineTo(x * 0.5 - 38, 68);
      c.fillStyle = "#ffffff16";
      c.fill();
      if (id === "rhythm" || id === "keys") {
        box(x - 16, 23, 32, 51, "#211945", 5, 4);
        for (const [y, r] of [[36, 8], [58, 12]]) {
          oval(x, y, r, r, s < 0 ? sky : pink);
          oval(x, y, r - 2, r - 2, ink);
          oval(x, y, r * 0.38, r * 0.38, "#665596");
        }
      } else if (id === "rps") {
        box(x - 6, 17, 12, 62, s < 0 ? sky : pink, 4, 3);
        for (const y of [27, 44, 61]) line(0, y, x, y, "#ffe9dd8c", 2);
      } else if (id === "leftRight") {
        for (let i = 0; i < 3; i++) {
          const u = x + (i - 1) * s * 13;
          for (const dy of sides) line(u, 45, u - 11 * s, 45 + dy * 14, "#ffffff74", 6);
        }
      } else if (id === "memory") {
        for (let i = 0; i < 4; i++) {
          for (let j = 0; j < 4; j++) {
            box(x + i * 11 - 21, 18 + j * 11, 9, 9, (i + j) % 3 ? "#9981ff66" : "#74eaff88", 2, 1);
          }
        }
      } else if (id === "reflex") {
        for (const dy of sides) {
          const y = 48 + dy * 30;
          line(x, y, x - s * 20, y, "#d6f6ffb0", 3);
          line(x, y, x, y - dy * 15, "#d6f6ffb0", 3);
        }
      } else if (id === "oddEven") {
        for (let i = 0; i < 4; i++) oval(x + i * s * 11, 0, 11, 35 + i * 11, i % 2 ? "#ae2456" : "#cb3863");
        line(x - 6 * s, 28, x + 37 * s, 44, gold, 4);
      } else {
        for (let i = 0; i < 6; i++) box(x - 13, 19 + i * 9, 26, 4, "#ffffff40", 2);
      }
    }
  }
}

type Scene = Pick<Props, "def" | "run" | "input" | "done" | "avatarBase"> & { style: Style };
function draw(back: CanvasRenderingContext2D, front: CanvasRenderingContext2D, actor: HTMLDivElement,
  state: Scene, width: number, t: number, miss: boolean) {
  const { def, run, input, done, style } = state;
  const { id } = def;
  const { box, line, oval, label } = brush(front);
  const bg = brush(back);
  const choice = input?.type === "answer" ? input.choice : -1;
  const lane = input?.type === "tap" ? input.lane : 2;
  const side = id === "race" && !run.lastFoot ? (Math.floor(run.value/RACE_STRIDE)%2 ? 1 : -1) : run.lastFoot ? (run.lastFoot === "L" ? -1 : 1) : run.value % 2 ? 1 : -1;
  const punch = Math.sin(Math.PI * Math.min(1, t * 1.4));
  const beat = id==="race" && t<1 ? Math.abs(Math.sin(Math.PI*run.value/RACE_STRIDE)) : Math.sin(t * Math.PI);
  const { suit, hat, item, clothes } = style;
  const color = styleColor(style);
  const reach = Math.min(1, width / 235);
  let x = 0;
  let y = 0;
  let angle = 0;
  let scale = 0.94;
  if (id === "race") {
    x = (run.value / RACE_METERS - 0.5) * width * 0.78;
    angle = 4 + side * punch * 7;
    y = -beat * 6;
  } else if (id === "rhythm") {
    x = (lane - 2) * 32 * reach;
    angle = (lane - 2 || side) * 6 * beat;
    y = -beat * 9 - (lane % 2 ? 8 : 0);
    scale = 0.82;
  } else if (id === "keys") {
    x = choice < 0 ? 0 : (choice - 1.5) * 31 * reach;
    y = -9 + punch * 6;
    angle = (choice - 1.5) * punch * 6;
  } else if (id === "order") {
    x = ((Math.max(1, run.value) - 1) / 15 - 0.5) * width * 0.76;
    y = -8 - beat * 10;
    scale = 0.84;
  } else if (id === "updown") {
    y = input?.type === "guess" ? 9 - input.value * 0.2 : 0;
    scale = 0.76;
  } else if (id === "leftRight" || id === "oddEven") {
    x = choice < 0 ? 0 : (choice ? 1 : -1) * punch * 26 * reach;
    angle = x * 0.32;
  } else if (id === "times" || id === "stroop" || id === "typing") {
    const key = input?.type === "typed" ? (input.text.length % 10 - 4.5) / 3 : choice < 0 ? 0 : choice - 1.5;
    x = key * 18 * reach;
    angle = key * punch * 4;
    y = -4 + punch * 5;
  } else if (id === "tilt") {
    angle = 7 * Math.sin(t * tau * 2) * (1 - t);
  } else if (id === "reflex" || id === "rps") {
    x = -28 * reach;
    y = -beat * 6;
    angle = punch * 12;
  } else {
    angle = side * beat * 5;
    y = (id === "tap" || id === "typing" ? 5 : -5) * punch;
  }
  if (miss) angle += Math.sin(t * tau * 2) * 9 * (1 - t);
  if (done && !run.out) y -= 9 * beat;
  // 회전 중심(높이 78%) 기준으로 점프 중 모자와 트랙 양 끝의 손 소품 여백을 남긴다.
  const rotation = Math.abs(Math.sin(angle * Math.PI / 180));
  if (hat !== "none") scale = Math.min(scale, (76 + y) / (82 + rotation * 20));
  if (item !== "none") {
    const edge = width / 2 - 2;
    x = Math.max(-edge + (30 + 62 * rotation) * scale, Math.min(x, edge - (44 + 42 * rotation) * scale));
  }
  // 옷장 이미지의 사분면별 얼굴 중심 차이를 보정한다.
  const center = suit === "cat" || suit === "bear" ? -2.5 : suit === "bunny" || suit === "dino" ? 5.6 : 0;
  actor.style.transform = `translate(${x + center * scale - 50}%, ${y}%) rotate(${angle}deg) scale(${scale})`;
  actor.style.clipPath = id === "race" && beat > 0.01
    ? `inset(-10% -10% ${["dress", "overalls", "robe", "kimono", "tutu", "raincoat", "cape"].includes(clothes) ? 12 : 18}% -10%)` : "";
  bg.oval(x, 88, 27, 5, "#10133355");
  function hand(s: number, px: number, py: number) {
    const ax = x + s * 14 * scale + angle * 0.19;
    const ay = y + 78 - 10 * scale + s * angle * 0.24;
    line(ax, ay + 2, px, py + 2, "#11163888", 11);
    line(ax, ay, px, py, color, 11);
    line(ax - 1, ay - 2, px - 1, py - 2, "#ffffff40", 3);
    oval(px, py, 6, 5.7, cream);
    oval(px - 1, py - 2, 3, 1.4, "white");
  }

  switch (id) {
    case "tap": {
      box(-48, 78, 96, 16, ink, 6, 4);
      for (let i = 0; i < 7; i++) box(-38 + i * 11, 86, 9, 4, i <= run.value % 7 && run.played ? gold : "#595178", 2);
      oval(0, 78, 32, 8, "#ffc274");
      box(-27, 65 + 7 * punch, 54, 14 - 7 * punch, "#b91d4b", 5, 2);
      oval(0, 66 + 7 * punch, 27, 7, "#ff4264");
      oval(-7, 64 + 7 * punch, 15, 2, "#ffb5ae");
      for (const s of sides) hand(s, s * 11, 58 + 13 * punch);
      break;
    }
    case "mole": {
      const px = 50 * reach;
      oval(px, 85, 22, 7, "#583830");
      const head = 65 + 11*punch;
      box(px-14, head-10, 28, 26-9*punch, "#cb7641", 12, 2);
      oval(px, head+5, 9, 5, cream);
      for (const s of sides) oval(px+s*6, head-2, 1.6, 2.3, ink);
      line(x+17, 59, px, 17+30*punch, "#e3b06a", 6);
      box(px-20, 7+30*punch, 40, 17, "#fa456e", 5, 3);
      box(px-7, 7+30*punch, 14, 17, gold, 3, 2);
      hand(1, x+19, 57);
      if (punch>.1) label("✦",px+24,45,punch*20,gold);
      break;
    }
    case "rub": {
      const dx = side * (25 - 50 * (1 - t) ** 3);
      box(-42, 83, 84, 11, "#673a59", 3, 3);
      oval(0, 78, 36, 14, "#d37927");
      oval(0, 74, 36, 14, gold);
      oval(0, 72, 28, 10, "#ffea92");
      label("★", 0, 73, 18, "#de882a");
      box(dx - 16, 66, 32, 10, mint, 5, 3);
      hand(side, dx, 66);
      for (const s of sides) label("✦", s * (41 + 7 * beat), 54 - 12 * beat, 10 + beat * 10, cream);
      break;
    }
    case "race":
      if (beat > 0.01) {
        for (const s of sides) {
          const step = s * side * beat;
          hand(s, x + s * 20 - 6 * step, y + 63 + 9 * step);
          line(x + s * 8, y + 73, x + s * 13 + step * 7, 84 - 6 * step, color, 10);
          box(x + s * 13 + step * 7 - 7, 81 - 6 * step, 16, 7, cream, 3, 2);
        }
        for (let i = 0; i < 3; i++) line(x - 32, 57 + i * 10, x - 32 - beat * (23 - i * 4), 57 + i * 10, cream);
      }
      break;
    case "keys": {
      const k = 38 * reach;
      box(-2 * k - 6, 63, 4 * k + 12, 32, ink, 5, 4);
      for (let i = 0; i < 4; i++) {
        const px = (i - 1.5) * k;
        const press = i === choice ? punch : 0;
        box(px - k / 2 + 1, 67 + 4 * press, k - 2, 22, press > 0.01 ? (miss ? pink : gold) : "#fffdf6", 3, 5 - 4 * press);
        label(i + 1, px, 81 + press * 4, 10, ink);
      }
      for (const i of [-1, 0, 1]) box(i * k - 5, 65, 10, 11, ink, 1, 3);
      const s = choice < 2 ? -1 : 1;
      hand(s, choice < 0 ? -14 : (choice - 1.5) * k, 61 + punch * 11);
      hand(-s, x - s * 17, 62 - beat * 4);
      if (beat > 0.01) label("♫", x + s * 36, 43 - 26 * t, 17 * beat, gold);
      break;
    }
    case "gauge": {
      box(29, 63, 20, 22, cream, 9, 3);
      box(33, 67, 12, 13, "#834a32", 6);
      box(-34, 60, 70, 32, "#df5f55", 13, 4);
      oval(1, 61, 35, 8, cream);
      oval(1, 61, 30, 6, "#692e23");
      label("♥", 0, 79, 20, cream);
      for (const s of sides) {
        oval(s * 15, 61, 6, 2, "#cd8753");
        line(s * 47, 61 - beat * 9, s * 43, 53 - beat * 9, "#ffe9cdab", 3);
      }
      const dx = 11 * Math.sin(t * tau);
      line(dx, 61, 28 + dx, 46, "#efe3ce", 4);
      hand(1, 25 + dx, 49);
      break;
    }
    case "tilt":
      front.save();
      front.translate(0, 87);
      front.rotate(angle * Math.PI / 180);
      box(-79, -6, 158, 9, gold, 5, 4);
      box(-23, -6, 46, 9, mint, 4);
      oval(-angle * 4, -14, 8, 8, pink);
      oval(-angle * 4 - 2, -17, 3, 2, cream);
      front.restore();
      for (const s of sides) hand(s, s * 33, 56 + s * angle);
      break;
    case "rhythm":
      for (let i = 0; i < 5; i++) {
        const px = (i - 2) * 32 * reach;
        const py = i % 2 ? 71 : 80;
        bg.box(px - 15 * reach, py, 30 * reach, 12, lane === i ? mint : "#6448ba", 4, 5);
        bg.label(["↙", "↖", "◆", "↗", "↘"][i], px, py + 7, 11, lane === i ? ink : cream);
        for (const s of sides) bg.box(s * (88 + 5 * i) * reach, 67 - (i + 1) * (beat + 0.5) * 4, 3, (i + 1) * (beat + 0.5) * 4, colors[i % 4], 2);
      }
      for (const s of sides) hand(s, x + s * (24 + beat * 13), 65 + y - beat * (s === (lane < 2 ? -1 : 1) ? 28 : 13));
      break;
    case "typing": {
      const text = input?.type === "typed" ? input.text : "";
      const i = (input?.type === "observed" ? run.value : text.length) % 10;
      box(-56, 65, 112, 28, "#1b3154", 6, 5);
      for (let j = 0; j < 20; j++) {
        const pressed = j === i && punch > 0.1;
        box(-51 + (j % 10) * 10.4, (j < 10 ? 69 : 80) + (pressed ? 2 : 0), 9, 7, pressed ? gold : "#dfecfa", 2, pressed ? 0 : 2);
      }
      box(-24, 84, 48, 6, sky, 2, 2);
      hand(i < 5 ? -1 : 1, (i - 4.5) * 10.4, 62 + punch * 11);
      hand(i < 5 ? 1 : -1, x + (i < 5 ? 19 : -19), 64);
      if (text) {
        const paper = x < 0 ? 65 : -65;
        box(paper - 23, 28 - beat * 6, 46, 25, cream, 4, 3);
        label(text.slice(-3), paper, 41 - beat * 6, 13, ink, 40);
      }
      break;
    }
    case "reflex":
      box(x + 16, 50, 66, 35, ink, 8, 5);
      box(x + 25, 44 + 4 * punch, 13, 8, pink, 2);
      box(x + 58, 39, 18, 13, cream, 3);
      for (const [r, fill] of [[17, "#91a4ca"], [14, ink], [10, "#197698"], [7, "#152449"]] as const)
        oval(x + 49, 68, r, r, fill);
      oval(x + 45, 64, 4, 3, "#fff9");
      hand(1, x + 26, 48 + 4 * punch);
      if (punch > 0.01 && !run.out) label("✦", x + 67, 39, punch * 50, cream);
      break;

    case "oddEven":
    case "leftRight":
      for (const s of sides) {
        const selected = choice === (s + 1) / 2;
        const px = x + s * 44 * reach;
        const py = 52 - (selected ? 13 + punch * 14 : 0);
        line(px, py, px, py + 27, cream, 4);
        const arrow = id === "leftRight";
        box(px - 17, py - 17, 34, 32, selected ? (miss ? pink : gold) : s < 0 ? "#246fbf" : "#d34274", arrow ? 6 : 16, 4);
        label(arrow ? (s < 0 ? "←" : "→") : (s < 0 ? "홀" : "짝"), px, py, arrow ? 23 : 17, selected ? ink : "white");
        hand(s, px, py + 22);
      }
      break;
    case "stroop": {
      const selected = choice < 0 ? 2 : choice;
      const px = (selected - 1.5) * 36 * reach;
      for (let i = 0; i < 4; i++) {
        const u = (i - 1.5) * 36 * reach;
        box(u - 13, 76, 26, 16, "#e9eeff", 5, 3);
        oval(u, 76, 13, 4, STROOP_COLORS[i].value);
        box(u - 9, 80, 18, 8, STROOP_COLORS[i].value, 2);
      }
      const py = 56 + 17 * punch;
      line(px, py, px + 11, py - 28, "#ffcc75", 4);
      oval(px, py, 5, 8, STROOP_COLORS[selected].value);
      hand(selected < 2 ? -1 : 1, px + 5, py - 13);
      break;
    }
    case "rps": {
      const px = x + 62 + punch * 13;
      const py = 56 - punch * 10;
      hand(1, px - 11, py + 9);
      for (let i = 0; i < 4; i++) {
        const open = choice === 2 || (choice === 0 && (i === 1 || i === 2));
        line(px + (i - 1.5) * 7, py - 5, px + (i - 1.5) * (open ? 15 : 7), py - (open ? 30 : 10), cream, 8);
      }
      box(px - 16, py - 7, 32, 24, cream, 10, 3);
      line(px - 12, py + 7, px - (choice === 2 ? 23 : 1), py - 4, "#ffcf99", 9);
      if (choice < 0) label("?", px, py + 4, 17, ink);
      break;
    }
    case "times":
      for (let i = 0; i < 4; i++) {
        const px = (i - 1.5) * 34 * reach;
        const py = 76 + (i === choice ? punch * 6 : 0);
        box(px - 15, 83, 30, 10, ink, 4, 3);
        box(px - 12, py, 24, 10, colors[i], 5, 3);
        oval(px, py, 12, 4, i === choice ? cream : colors[i]);
      }
      if (choice >= 0) hand(choice < 2 ? -1 : 1, (choice - 1.5) * 34 * reach, 61 + punch * 18);
      break;
    case "order": {
      const gap = width * 0.76 / 15;
      for (let i = 0; i < 16; i++) {
        const px = (i - 7.5) * gap;
        const half = Math.min(16, gap * 0.47);
        const py = 82 - (i + 1 === run.value ? 5 * beat : 0);
        box(px - half, py, half * 2, 13, i < run.value ? gold : "#416cab", 2, 4);
        label(i + 1, px, py + 7, Math.min(9, half * 1.4), i < run.value ? ink : "white");
      }
      if (choice >= 0) hand(choice % 4 < 2 ? -1 : 1, x + (choice % 4 - 1.5) * 17, 64 - 14 * beat);
      break;
    }
    case "memory": {
      const cells = input?.type === "memory" ? input.cells : [];
      const px = 69 * reach;
      box(px - 35, 13, 70, 70, ink, 6, 5);
      for (let i = 0; i < 16; i++) {
        const lit = cells.includes(i) && t < 0.95;
        box(px - 30 + (i % 4) * 15.5, 18 + Math.floor(i / 4) * 15.5, 13, 12, lit ? (miss ? pink : mint) : "#6559ba", 3, 2);
      }
      hand(1, 28 + 15 * punch, 58 - 8 * punch);
      break;
    }
    case "updown": {
      for (const s of sides) line(s * 32, 0, s * 24, y + 69, cream, 2);
      box(-27, y + 66, 54, 20, "#d67936", 4, 4);
      box(-29, y + 64, 58, 6, gold, 3, 2);
      label(input?.type === "guess" ? input.value : "?", 0, y + 78, 13);
      const sign = run.hint === "up" ? "↑" : run.hint === "down" ? "↓" : run.hint ? "✓" : "";
      if (sign) {
        hand(1, 40, y + 49);
        box(38, y + 26, 30, 32, ink, 9, 4);
        label(sign, 53, y + 42, 22, gold);
      }
      break;
    }
  }
  if (beat>.01 && !miss && id!=="race" && id!=="reflex") {
    // 반동의 중심을 손 가까이에 두고 각 동작이 끝나면 입자를 지운다.
    front.globalAlpha = beat;
    for (let i=0; i<7; i++) {
      const theta = i*tau/7 + side*.26;
      const r = 25 + t*27;
      const px = x + Math.cos(theta)*r, py = 56 + Math.sin(theta)*r*.72 - t*12;
      line(px,py,px+Math.cos(theta)*beat*6,py+Math.sin(theta)*beat*6,i%2?gold:cream,2*beat);
    }
    front.globalAlpha = 1;
  }
  if (beat > 0.01 && (miss || done || (input?.type==="observed" && def.kind==="quiz") || input?.type === "answer" || input?.type === "memory" || input?.type === "tap")) {
    const px = x + (x > 0 ? -1 : 1) * 39;
    const py = 31 - 17 * t;
    front.globalAlpha = beat;
    oval(px, py, 10, 10, miss ? "#c82756" : "#00785f");
    label(miss ? "×" : "✓", px, py, 15);
    front.globalAlpha = 1;
  }
}

export function PlayerStage({ def, run, input, done, avatar, avatarBase, broadcast=false }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const actor = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const update = useRef<(state: Scene) => void>(null);
  const enabled = Object.hasOwn(themes, def.id);

  useLayoutEffect(() => {
    const host = stage.current;
    const character = actor.current;
    const a = back.current?.getContext("2d");
    const b = front.current?.getContext("2d");
    if (!host || !character || !a || !b) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    // Reuse the static set while animating props, feedback and the player at full rate.
    const backdrop=document.createElement("canvas");
    const base=backdrop.getContext("2d");
    let painted="";
    let current: Scene | undefined;
    let miss = false;
    let width = 0;
    let start = 0;
    let animation = 0;
    let duration = 0;
    let fromMeters = 0, meters = 0;
    function paint(now: number) {
      if (!current || !width) return;
      const t = duration ? Math.min(1, Math.max(0, (now - start) / duration)) : 1;
      b!.clearRect(-width / 2, 0, width, 100);
      if(base){
        if(painted!==current.def.id){
          base.setTransform(a!.getTransform());
          scenery(base,current.def.id,width);
          painted=current.def.id;
        }
        a!.drawImage(backdrop,-width/2,0,width,100);
      }else scenery(a!, current.def.id, width);
      if (current.def.kind === "race") {
        meters = fromMeters + (current.run.value-fromMeters)*(1-(1-t)**2);
        draw(a!, b!, character!, {...current, run:{...current.run,value:meters}}, width, t, miss);
      } else draw(a!, b!, character!, current, width, t, miss);
      if (t < 1) animation = requestAnimationFrame(paint);
    }
    function resize() {
      const { clientWidth: w, clientHeight: h } = host!;
      if (!w || !h) return;
      if(width===100*w/h&&a!.canvas.height===Math.round(h*Math.min(2,window.devicePixelRatio||1)))return;
      width = 100 * w / h;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      for (const ctx of [a!, b!]) {
        ctx.canvas.width = Math.round(w * dpr);
        ctx.canvas.height = Math.round(h * dpr);
        ctx.setTransform(ctx.canvas.width / width, 0, 0, ctx.canvas.height / 100, ctx.canvas.width / 2, 0);
      }
      backdrop.width=a!.canvas.width;backdrop.height=a!.canvas.height;painted="";
      cancelAnimationFrame(animation);
      paint(performance.now());
    }
    update.current = next => {
      const observed = next.input?.type === "observed";
      if (observed && current && current.avatarBase===next.avatarBase && current.run.value===next.run.value && current.run.wrong===next.run.wrong &&
          current.done===next.done && current.run.played===next.run.played) return;
      if (current?.input === next.input && current.run === next.run && current.done === next.done &&
          current.avatarBase === next.avatarBase && current.def.id === next.def.id) return;
      miss = next.run.out || next.run.wrong > (current?.run.wrong ?? next.run.wrong);
      const animate = !observed || !!current;
      fromMeters = meters;
      current = next;
      start = performance.now();
      duration = reduced.matches || !next.input || !animate ? 0 : next.done ? 550 : observed ? 415 :
        next.def.kind === "counter" || next.def.kind === "race" ? 180 : 320;
      cancelAnimationFrame(animation);
      paint(start);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(animation);
      update.current = null;
    };
  }, [enabled]);

  useLayoutEffect(() => {
    update.current?.({ def, run, input, done, avatarBase, style: decodeStyle(avatarBase) });
  }, [def, run, input, done, avatarBase]);

  if (!enabled) return null;
  return (
    <div ref={stage} data-broadcast={broadcast} className={styles.stage} aria-hidden="true">
      <canvas ref={back} className={styles.layer} />
      <div ref={actor} className={styles.actor}><AvatarArt avatar={avatar} base={avatarBase} motion="play" className={styles.art} /></div>
      <canvas ref={front} className={styles.layer} />
    </div>
  );
}
