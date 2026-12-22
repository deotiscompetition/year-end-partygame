import { OUTFITS, type Outfit, type Style } from "@/game/avatar";

// 크기는 지름 기준이며 +Y는 머리 쪽, +Z는 카메라 쪽이다. 2D도 같은 부품 순서를 따른다.
type Shape = "round" | "box" | "point" | "skirt" | "star" | "ring" | "hood";
export type Place = (shape: Shape, color: string, x: number, y: number, z: number,
  width: number, height: number, depth: number, tilt?: number) => void;

const cream = "#fff5d9", gold = "#ffbd21", pink = "#ff5483", navy = "#244a9b";
const dark = "#27223e", red = "#ed3354", silver = "#c4e4ff", brown = "#854021";
const sides = [-1, 1];

export function animal(suit: Outfit, step: number, p: Place) {
  const { color: fur, accent } = OUTFITS[suit];
  if (suit === "cat" || suit === "dino" || suit === "fox" || suit === "dragon") {
    p("round", fur, 0.71, -0.85 + step * 0.05, -0.61, 1.04, 0.32, 0.32, 0.52 + step * 0.14);
    p("round", suit === "cat" || suit === "fox" ? cream : accent, 1.08 - step * 0.04, -0.61 + step * 0.11, -0.61, 0.29, 0.36, 0.3, -0.44 + step * 0.17);
  }
  if (suit === "lion" || suit === "sheep") {
    for (let i = -4; i <= 4; i++) {
      const a = i * 0.5;
      p("round", suit === "lion" ? accent : cream, Math.sin(a) * 0.85, Math.cos(a) * 0.73, -0.16, 0.58, 0.58, 0.55);
    }
  } else if (suit === "dino") {
    for (let i = 0; i < 4; i++) p("round", accent, 0.87 * Math.sin(i * 0.5), 0.77 * Math.cos(i * 0.5), -0.1, 0.46, 0.54, 0.38, -i * 0.5);
  } else if (suit === "shark") {
    p("point", fur, -0.24, 0.94, -0.1, 0.79, 1.01, 0.34, 0.46);
  }
  for (const s of sides) {
    switch (suit) {
      case "cat": case "fox": case "owl": case "pig": {
        const fox = suit === "fox";
        const tilt = -s * 0.33 + step * (fox ? 0.16 : 0.1);
        p("point", fox ? dark : fur, s * 0.57 - step * 0.03, 0.8, 0, 0.82, fox ? 1.19 : 0.88, 0.72, tilt);
        p("point", fox ? cream : accent, s * 0.59 - step * 0.03, 0.83, 0.175, 0.46, 0.54, 0.4, tilt);
        break;
      }
      case "bunny": {
        const tilt = -s * 0.2 + step * 0.23;
        const x = s * 0.43 - step * 0.09;
        p("round", fur, x, 0.98, -0.05, 0.48, 1.26, 0.44, tilt);
        p("round", accent, x, 1.01, 0.13, 0.25, 0.92, 0.17, tilt);
        break;
      }
      case "bear": case "panda": case "koala": case "tiger": case "lion": {
        const size = suit === "koala" ? 0.92 : 0.71;
        const y = 0.65 + s * step * 0.055;
        p("round", suit === "panda" ? dark : fur, s * 0.69, y, 0, size, size, 0.52);
        p("round", suit === "koala" ? cream : accent, s * 0.69, y, 0.2, size * 0.6, size * 0.6, 0.19);
        break;
      }
      case "dog": case "sheep":
        p("round", accent, s * 0.86 + step * 0.08, 0.2, 0.11, 0.53, suit === "dog" ? 1.35 : 0.74, 0.48, s * 0.29 + step * 0.22);
        break;
      case "deer": case "cow": case "dragon":
        p("round", fur, s * 0.85, 0.56 + step * s * 0.04, 0.01, 0.68, 0.36, 0.29, s * 0.38 + step * 0.15);
        if (suit === "deer") {
          p("box", brown, s * 0.62, 0.99, 0, 0.15, 0.92, 0.17, -s * 0.26);
          p("box", brown, s * 0.8, 1.1, 0, 0.14, 0.56, 0.15, -s * 0.98);
        } else p("point", gold, s * 0.63, 0.87, 0, 0.38, suit === "cow" ? 0.66 : 1.05, 0.39, -s * 0.36);
        if (suit === "dragon") p("point", accent, s * 0.92, -0.43, -0.58, 0.79, 1.17, 0.22, -s * 0.72);
        break;
      case "frog":
        p("round", fur, s * 0.56, 0.68, 0, 0.72, 0.76, 0.49);
        break;
      case "chick":
        p("round", fur, s * 0.11, 0.86, 0, 0.22, 0.55, 0.19, -s * 0.54);
        break;
      case "shark": case "penguin":
        p("point", fur, s * 0.85, -0.45, -0.26, 0.51, 0.91, 0.38, s * 2.5);
    }
  }
  p("hood", fur, 0, 0, 0, 1.77, 1.49, 1.31);
  if (suit === "koala" || suit === "dog") p("round", dark, 0, 0.55, 0.6, 0.35, suit === "koala" ? 0.38 : 0.23, 0.22);
  if (suit === "pig" || suit === "cow") p("round", "#f78fa7", 0, 0.55, 0.61, 0.52, 0.3, 0.21);
  if (suit === "chick" || suit === "penguin" || suit === "owl") p("point", gold, 0, 0.48, 0.72, 0.39, 0.31, 0.32, Math.PI);
  for (const s of sides) {
    if (suit === "cat" || suit === "tiger" || suit === "dragon") {
      for (const y of [-0.14, 0.08]) p("round", dark, s * 0.74, y, 0.48, 0.28, 0.095, 0.15, s * y);
      if (suit === "tiger") p("point", dark, s * 0.24, 0.58, 0.53, 0.23, 0.38, 0.28, Math.PI);
    }
    if (suit === "dino" || suit === "shark" || suit === "dragon") {
      p("round", dark, s * 0.39, 0.56, 0.49, 0.15, 0.17, 0.16);
      for (const x of [0.15, 0.42]) p("point", cream, s * x, 0.39, 0.72, 0.21, 0.29, 0.18, Math.PI);
    }
    if (suit === "owl" || suit === "frog" || suit === "penguin" || suit === "chick") {
      const frog = suit === "frog", owl = suit === "owl";
      const x = s * (frog ? 0.56 : 0.36), y = frog ? 0.81 : 0.56;
      p("round", owl ? gold : cream, x, y, 0.54, frog || owl ? 0.42 : 0.26, frog || owl ? 0.39 : 0.24, 0.23);
      p("round", dark, x, y, 0.67, 0.17, 0.2, 0.09);
    }
    if (suit === "pig" || suit === "cow") p("round", brown, s * 0.1, 0.55, 0.73, 0.078, 0.12, 0.06);
    if (suit === "cow" || suit === "panda" || suit === "fox") p("round", suit === "fox" ? cream : dark, s * 0.66, 0.27, 0.45, 0.47, 0.59, 0.23, -s * 0.54);
    if (suit === "deer") for (const y of [-0.17, 0.1, 0.34]) p("round", cream, s * 0.72, y, 0.53, 0.13, 0.13, 0.08);
  }
}

function clothing(clothes: Style["clothes"], color: string, place: Place) {
  if (clothes === "tee") {
    place("box", color, 0, -0.91, -0.15, 0.99, 0.58, 0.73);
    place("box", cream, 0, -1.12, 0.23, 0.95, 0.09, 0.07);
    place("star", cream, 0, -0.89, 0.27, 0.42, 0.42, 0.07);
  } else if (clothes === "overalls") {
    place("box", cream, 0, -0.83, 0.1, 0.96, 0.36, 0.16);
    place("box", color, 0, -1.07, 0.14, 1.04, 0.44, 0.28);
    for (const s of [-1, 1]) {
      place("box", color, s * 0.3, -0.79, 0.27, 0.16, 0.47, 0.1, s * -0.14);
      place("round", gold, s * 0.28, -0.92, 0.35, 0.145, 0.145, 0.09);
    }
    place("box", navy, 0, -1.08, 0.3, 0.39, 0.23, 0.08);
  } else if (clothes === "dress") {
    place("skirt", color, 0, -0.98, -0.15, 1.5, 0.66, 1.05);
    place("round", cream, 0, -1.28, -0.12, 1.54, 0.13, 1.09);
    for (const s of [-1, 1]) place("round", cream, s * 0.15, -0.84, 0.35, 0.31, 0.22, 0.13, s * 0.35);
    place("round", pink, 0, -0.84, 0.43, 0.16, 0.16, 0.11);
  } else if (clothes !== "basic") {
    const trim = color === "#fffdf8" ? navy : cream;
    const panel = (fill: string, x: number, y: number, w: number, h: number, angle = 0, z = 0.33) =>
      place("box", fill, x, y, z, w, h, 0.08, angle);
    const button = (x: number, y: number, fill = gold) => place("round", fill, x, y, 0.44, 0.13, 0.13, 0.08);
    const coat = ["robe", "kimono", "raincoat", "tutu"].includes(clothes);
    place(coat ? "skirt" : "box", color, 0, -0.94, -0.13, coat ? 1.29 : 1.02, coat ? 0.73 : 0.59, 0.8);
    switch (clothes) {
      case "hoodie":
        for (const s of sides) {
          place("round", color, s * 0.45, -0.65, 0.06, 0.52, 0.43, 0.44);
          panel(trim, s * 0.14, -0.82, 0.07, 0.32);
        }
        place("skirt", navy, 0, -1.09, 0.32, 0.63, 0.22, 0.13);
        break;
      case "sailor":
        for (const s of sides) panel(cream, s * 0.23, -0.8, 0.6, 0.16, s * 0.52);
        place("point", red, 0, -1, 0.47, 0.34, 0.42, 0.15);
        break;
      case "suit":
        place("point", cream, 0, -0.9, 0.36, 0.69, 0.55, 0.1, Math.PI);
        for (const s of sides) place("point", dark, s * 0.12, -0.8, 0.49, 0.23, 0.3, 0.18, s * Math.PI / 2);
        break;
      case "jersey":
        for (const s of sides) panel(trim, s * 0.43, -0.92, 0.1, 0.51);
        panel(trim, 0, -0.75, 0.37, 0.11);
        panel(trim, 0.05, -0.95, 0.13, 0.44, -0.4);
        break;
      case "robe":
        for (const s of sides) panel(gold, s * 0.23, -0.9, 0.13, 0.74, -s * 0.38);
        panel(brown, 0, -1.06, 1.17, 0.13, 0, 0.4);
        button(0, -1.06);
        break;
      case "knight":
        for (const s of sides) place("round", silver, s * 0.57, -0.69, 0.14, 0.58, 0.45, 0.57);
        for (let i = 0; i < 3; i++) panel(silver, 0, -0.81 - i * 0.17, 0.88 - i * 0.12, 0.14);
        place("star", gold, 0, -0.9, 0.48, 0.38, 0.38, 0.08);
        break;
      case "chef":
        panel(cream, 0, -0.96, 0.7, 0.55);
        panel(red, 0, -0.72, 0.85, 0.14, 0, 0.42);
        for (const s of sides) for (const y of [-0.91, -1.11]) button(s * 0.19, y, dark);
        break;
      case "doctor":
        for (const s of sides) panel(cream, s * 0.3, -0.95, 0.43, 0.62);
        panel(red, 0.3, -0.91, 0.35, 0.11, 0, 0.4);
        panel(red, 0.3, -0.91, 0.11, 0.35, 0, 0.4);
        break;
      case "pirate":
        for (const y of [-0.79, -1, -1.2]) panel(trim, 0, y, 0.96, 0.09);
        panel(dark, 0, -0.94, 1.19, 0.18, 0.53, 0.41);
        button(0, -0.94);
        break;
      case "jacket":
        panel(silver, 0, -0.96, 0.08, 0.57);
        for (const s of sides) panel(dark, s * 0.29, -1, 0.26, 0.12, s * 0.5);
        break;
      case "sweater":
        for (const y of [-0.73, -1.16]) panel(trim, 0, y, 1, 0.11);
        for (const i of [-1, 0, 1]) panel(trim, i * 0.27, -0.94, 0.18, 0.18, Math.PI / 4);
        break;
      case "kimono":
        for (const s of sides) {
          place("skirt", color, s * 0.62, -0.87, 0, 0.53, 0.65, 0.48, s * 0.33);
          panel(trim, s * 0.12, -0.81, 0.12, 0.66, s * -0.9);
        }
        panel(pink, 0, -1.03, 1.12, 0.21, 0, 0.4);
        break;
      case "cape":
        for (const s of sides) place("skirt", color, s * 0.76, -0.96, -0.42, 0.8, 0.94, 0.49, s * 0.44);
        place("star", gold, 0, -0.91, 0.38, 0.62, 0.62, 0.12);
        break;
      case "vest":
        panel(cream, 0, -0.94, 0.35, 0.6);
        for (const y of [-0.83, -1.06]) button(0, y, dark);
        break;
      case "tutu":
        for (let i = -3; i <= 3; i++) place("round", i % 2 ? trim : pink, i * 0.22, -1.13, 0.31, 0.42, 0.44, 0.28, i * 0.3);
        panel(gold, 0, -0.96, 1.07, 0.12, 0, 0.47);
        break;
      case "raincoat":
        panel("#ffff67", 0, -1.17, 1.22, 0.13);
        for (const y of [-0.8, -1]) button(0, y, dark);
        for (const s of sides) panel(gold, s * 0.31, -0.99, 0.26, 0.19);
    }
  }
}

function headwear(hat: Style["hat"], color: string, place: Place) {
  if (hat === "cap") {
    place("round", color, 0, 0.86, 0.32, 1.04, 0.79, 0.82);
    place("round", cream, 0, 0.94, 0.72, 0.28, 0.28, 0.08);
    place("round", color, 0.11, 0.71, 0.75, 1.23, 0.18, 0.6);
    place("round", navy, 0, 1.26, 0.34, 0.19, 0.12, 0.18);
  } else if (hat === "crown") {
    place("box", gold, 0, 0.84, 0.47, 1.05, 0.32, 0.48);
    for (const s of [-1, 0, 1]) {
      const h = s ? 0.42 : 0.6;
      place("point", gold, s * 0.39, 0.9 + h / 2, 0.49, 0.47, h, 0.36, -s * 0.34);
      place("round", cream, s * 0.46, 0.9 + h, 0.5, 0.14, 0.14, 0.14);
    }
    place("round", "#ee235d", 0, 0.92, 0.73, 0.25, 0.27, 0.12);
  } else if (hat === "party") {
    place("point", color, 0, 1.15, 0.44, 0.9, 0.97, 0.85);
    place("round", cream, 0, 0.82, 0.44, 0.85, 0.18, 0.85);
    place("round", cream, 0, 1.13, 0.44, 0.58, 0.18, 0.58);
    place("round", gold, 0, 1.59, 0.44, 0.3, 0.3, 0.3);
  } else {
    const band = (fill: string, y: number, width = 1.18, h = 0.17) => place("round", fill, 0, y, 0.52, width, h, 0.88);
    switch (hat) {
      case "beanie":
        band(color, 0.96, 1.13, 0.84);
        place("box", navy, 0, 0.76, 0.86, 1.2, 0.23, 0.23);
        band(cream, 1.4, 0.34, 0.32);
        break;
      case "cowboy":
        place("skirt", brown, 0, 1.05, 0.43, 1.09, 0.67, 0.8);
        band(brown, 0.74, 1.68);
        for (const i of sides) place("round", brown, i * 0.69, 0.88, 0.57, 0.52, 0.17, 0.62, i * 0.63);
        place("star", gold, 0, 1, 0.89, 0.34, 0.34, 0.1);
        break;
      case "witch": case "wizard": {
        const witch = hat === "witch";
        place("point", witch ? dark : navy, 0, 1.18, 0.48, 1, 1.07, 0.75, witch ? 0.34 : 0);
        band(witch ? dark : navy, 0.73, witch ? 1.57 : 1.16);
        if (witch) place("box", "#bd42e1", 0.09, 0.9, 0.85, 0.82, 0.17, 0.09, -0.1);
        else place("star", gold, 0, 1.09, 0.8, 0.43, 0.43, 0.09);
        break;
      }
      case "santa":
        place("point", red, 0.1, 1.12, 0.45, 1.31, 0.91, 0.8, -0.37);
        place("round", red, 0.39, 1.28, 0.48, 0.42, 0.64, 0.42, 0.91);
        place("round", cream, 0.68, 1.09, 0.66, 0.41, 0.41, 0.41);
        band(cream, 0.76, 1.35, 0.26);
        break;
      case "chef":
        place("box", cream, 0, 0.96, 0.55, 0.92, 0.61, 0.61);
        for (const i of [-1, 0, 1]) place("round", cream, i * 0.37, i ? 1.28 : 1.41, 0.51, 0.69, 0.66, 0.66);
        break;
      case "helmet":
        band(gold, 0.92, 1.35, 0.95);
        place("box", cream, 0, 1.14, 0.93, 0.15, 0.53, 0.12);
        band(gold, 0.75, 1.61);
        break;
      case "beret":
        place("round", red, -0.08, 0.98, 0.52, 1.43, 0.61, 0.8, 0.18);
        place("box", dark, -0.07, 1.28, 0.54, 0.1, 0.24, 0.11, -0.3);
        band(dark, 0.75, 1);
        break;
      case "sailor":
        band(cream, 1.03, 1.37, 0.64);
        place("box", navy, 0, 0.81, 0.74, 1.14, 0.23, 0.32);
        place("star", gold, 0, 0.91, 0.96, 0.33, 0.33, 0.08);
        break;
      case "halo":
        place("ring", "#fff56d", 0, 1.4, 0.72, 1.59, 0.47, 0.58, 0.09);
        break;
      case "bow":
        for (const i of sides) place("round", pink, i * 0.33, 1, 0.47, 0.65, 0.64, 0.42, i * 0.45);
        place("round", red, 0, 1, 0.71, 0.36, 0.39, 0.34);
        break;
      case "top":
        place("box", dark, 0, 1.13, 0.54, 0.99, 0.89, 0.7);
        place("box", red, 0, 0.94, 0.91, 1, 0.17, 0.09);
        band(dark, 0.73, 1.42);
        break;
      case "visor":
        place("box", cream, 0, 0.8, 0.62, 1.06, 0.25, 0.48);
        place("round", color, 0.21, 0.7, 0.88, 1.31, 0.2, 0.6, 0.1);
        break;
      case "straw":
        band("#f5c066", 0.97, 1.15, 0.83);
        band("#f5c066", 0.74, 1.72, 0.22);
        place("box", red, 0, 0.92, 0.93, 1.08, 0.13, 0.09);
        break;
      case "flower":
        for (let i = -2; i <= 2; i++) {
          const y = 1 - 0.06 * i * i;
          place("round", i % 2 ? cream : pink, i * 0.31, y, 0.55, 0.44, 0.43, 0.4);
          place("round", gold, i * 0.31, y, 0.77, 0.18, 0.19, 0.1);
        }
        break;
      case "pilot":
        band(brown, 0.9, 1.36, 0.84);
        for (const i of sides) {
          place("round", gold, i * 0.31, 0.91, 0.88, 0.61, 0.55, 0.19);
          place("round", "#2786bf", i * 0.31, 0.91, 0.99, 0.45, 0.39, 0.15);
        }
    }
  }
}

export function wardrobe(style: Style, color: string, step: number, place: Place, lag = 0) {
  clothing(style.clothes, color, place);
  headwear(style.hat, color, place);
  const { item } = style;
  if (item === "none") return;

  // 오른손이 움직이는 높이와 깊이에 맞춰 손잡이와 끝부분을 함께 움직인다.
  const lift = step * 0.15;
  const z = 0.28 + step * 0.17;
  // 손잡이를 축으로 모든 부품에 같은 후행 회전을 적용한다.
  const angle = -0.365 + lag;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const part: Place = (shape, fill, x, y, depth, w, h, d, tilt = 0) =>
    place(shape, fill, 0.81 + x * cos - y * sin, lift - 0.82 + y * cos + x * sin,
      z + depth, w, h, d, tilt + angle);
  if (item === "hammer") {
    part("box", "#b86322", 0, 0.36, 0, 0.155, 1.08, 0.155);
    part("box", "#ef364a", 0, 0.88, 0, 0.82, 0.44, 0.45);
    for (const s of [-1, 1]) {
      part("box", gold, s * 0.39, 0.88, 0, 0.16, 0.49, 0.5);
    }
    part("star", gold, 0, 0.88, 0.26, 0.34, 0.34, 0.06);
  } else if (item === "flower") {
    part("box", "#2eba5e", 0, 0.4, 0, 0.105, 1.04, 0.1);
    part("round", "#73ef60", 0.23, 0.47, 0, 0.44, 0.2, 0.17, 0.9);
    for (let i = 0; i < 5; i++) {
      const a = 2 * Math.PI * i / 5;
      part("round", pink, Math.sin(a) * 0.26, 0.91 + Math.cos(a) * 0.26, 0, 0.37, 0.4, 0.29);
    }
    part("round", "#ffe140", 0, 0.91, 0.17, 0.37, 0.37, 0.2);
  } else if (item === "icecream") {
    part("point", "#f49b44", 0, 0.34, 0, 0.51, 0.92, 0.52, Math.PI);
    part("round", cream, 0, 0.75, 0, 0.62, 0.35, 0.6);
    part("round", "#ff88af", 0, 1.05, 0, 0.51, 0.49, 0.5);
    part("round", "#ff234a", 0, 1.3, 0, 0.18, 0.18, 0.2);
  } else {
    const grip = (fill: string, width = 0.13, h = 0.88) => part("box", fill, 0, h / 2 - 0.1, 0, width, h, width);
    switch (item) {
      case "wand":
        grip("#a064ed", 0.15, 1.2);
        part("star", gold, 0, 1.16, 0, 0.82, 0.81, 0.21);
        part("round", pink, 0, 1.16, 0.14, 0.23, 0.22, 0.18);
        break;
      case "sword":
        grip(brown, 0.15, 0.54);
        part("box", silver, 0, 0.8, 0, 0.26, 0.87, 0.12);
        part("point", silver, 0, 1.36, 0, 0.26, 0.32, 0.16);
        part("box", gold, 0, 0.35, 0, 0.7, 0.14, 0.19);
        break;
      case "shield":
        part("point", gold, 0.13, 0.27, 0, 0.84, 0.6, 0.29, Math.PI);
        part("box", gold, 0.13, 0.64, 0, 0.85, 0.54, 0.22);
        part("round", navy, 0.13, 0.56, 0.14, 0.74, 0.74, 0.18);
        part("star", cream, 0.13, 0.58, 0.26, 0.53, 0.53, 0.08);
        break;
      case "balloon":
        grip(cream, 0.05, 1.14);
        part("point", red, 0, 0.86, 0, 0.17, 0.19, 0.17);
        part("round", red, 0, 1.37, 0, 0.72, 0.94, 0.72);
        part("round", cream, -0.12, 1.57, 0.29, 0.1, 0.23, 0.09);
        break;
      case "star":
        part("star", gold, 0.13, 0.46, 0, 1.04, 1.05, 0.25);
        for (const i of sides) part("round", dark, 0.13 + 0.1 * i, 0.5, 0.15, 0.07, 0.16, 0.07);
        break;
      case "heart":
        for (const i of sides) part("round", red, 0.14 + i * 0.16, 0.52, 0, 0.54, 0.85, 0.43, -i * 0.69);
        break;
      case "candy":
        grip(cream);
        part("round", pink, 0.08, 0.99, 0, 0.77, 0.77, 0.39);
        part("ring", cream, 0.08, 0.99, 0.17, 0.53, 0.53, 0.31);
        break;
      case "donut":
        part("ring", brown, 0.12, 0.46, 0, 0.96, 0.96, 1.44);
        part("ring", pink, 0.12, 0.46, 0.12, 0.93, 0.93, 0.95);
        for (const i of sides) part("box", cream, 0.12 + i * 0.27, 0.67, 0.22, 0.08, 0.16, 0.06, i);
        break;
      case "carrot":
        part("point", "#ff701a", 0, 0.48, 0, 0.58, 1.18, 0.57, Math.PI);
        for (const i of [-1, 0, 1]) part("round", "#46c949", i * 0.14, 1.25, 0, 0.22, 0.53, 0.24, -i * 0.5);
        break;
      case "fish":
        part("point", gold, 0, 0.22, 0, 0.63, 0.47, 0.24);
        part("round", "#39ddee", 0, 0.86, 0, 0.63, 1.03, 0.41);
        part("round", dark, -0.09, 1.1, 0.19, 0.15, 0.15, 0.09);
        part("point", navy, 0.32, 0.74, 0, 0.33, 0.37, 0.19, -1.22);
        break;
      case "guitar":
        grip(brown, 0.15, 1.46);
        for (const y of [0.19, 0.51]) part("round", "#ff8b24", 0, y, 0, y < 0.3 ? 0.76 : 0.59, 0.61, 0.29);
        part("round", dark, 0, 0.41, 0.15, 0.28, 0.29, 0.09);
        part("box", gold, 0, 1.31, 0, 0.28, 0.34, 0.18);
        break;
      case "mic":
        grip(dark, 0.23, 0.94);
        part("round", silver, 0, 0.92, 0, 0.59, 0.64, 0.57);
        part("box", dark, 0, 0.91, 0.27, 0.58, 0.08, 0.12);
        break;
      case "flag":
        grip(cream, 0.09, 1.38);
        part("point", red, 0.29, 0.98, 0, 0.68, 0.6, 0.12, -Math.PI / 2);
        break;
      case "bat":
        grip(brown, 0.14, 0.79);
        part("round", "#ffce82", 0, 0.99, 0, 0.32, 1.21, 0.33);
        part("box", red, 0, 0.37, 0, 0.19, 0.16, 0.2);
        break;
      case "gift":
        part("box", red, 0.11, 0.49, 0, 0.83, 0.75, 0.63);
        part("box", gold, 0.11, 0.49, 0.32, 0.16, 0.75, 0.09);
        part("box", gold, 0.11, 0.62, 0.33, 0.84, 0.13, 0.09);
        for (const i of sides) part("round", gold, 0.11 + i * 0.15, 0.97, 0, 0.41, 0.2, 0.19, i * 0.52);
        break;
      case "lantern":
        part("ring", dark, 0.05, 1.11, 0, 0.47, 0.56, 0.39);
        part("round", "#fff666", 0.05, 0.56, 0, 0.68, 0.87, 0.64);
        for (const y of [0.19, 0.95]) part("box", brown, 0.05, y, 0, 0.62, 0.17, 0.58);
        for (const i of sides) part("box", dark, 0.05 + i * 0.28, 0.57, 0.18, 0.07, 0.79, 0.08);
    }
  }
  place("round", "#ffe2c9", 0.81, -0.82 + lift, z + 0.08, 0.32, 0.33, 0.31);
}
