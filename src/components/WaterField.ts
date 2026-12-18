import type { WaterFrame } from "@/game/water";

// 같은 모양의 바닥·벽·상자를 한 번씩 그려 보드에 찍는다. 좌표계는 한 칸에 100단위다.
function tile(pixels: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const image = document.createElement("canvas");
  image.width = image.height = pixels;
  const ctx = image.getContext("2d")!;
  ctx.scale(pixels / 100, pixels / 100);
  draw(ctx);
  return image;
}

function ramp(ctx: CanvasRenderingContext2D, top: string, bottom: string, y = 0, end = 100) {
  const color = ctx.createLinearGradient(0, y, 0, end);
  color.addColorStop(0, top);
  color.addColorStop(1, bottom);
  return color;
}

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number,
  color: string | CanvasGradient) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function path(ctx: CanvasRenderingContext2D, data: string, color: string, width: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.stroke(new Path2D(data));
}

function water(ctx: CanvasRenderingContext2D, pale: boolean) {
  ctx.fillStyle = pale ? "#78e1dc" : "#65d7da";
  ctx.fillRect(0, 0, 100, 100);
  box(ctx, 1, 1, 98, 98, 9, ramp(ctx, "#ffffff22", "#13adcd18"));
  if (pale) {
    path(ctx, "M7 38 Q22 45 40 33 T85 31 M31 92 Q41 77 67 77", "#ecfff942", 3);
    path(ctx, "M57 26 Q69 38 83 35", "#f4ffff64", 2);
  } else {
    path(ctx, "M14 63 Q24 74 41 67 T87 57", "#a3f8ed66", 3);
    box(ctx, 25, 21, 5, 5, 3, "#d2ffff99");
    box(ctx, 34, 17, 3, 3, 2, "#d2ffff88");
  }
}

function pontoon(ctx: CanvasRenderingContext2D) {
  box(ctx, 1, 11, 98, 89, 19, "#14618477");
  box(ctx, 2, 4, 96, 91, 18, ramp(ctx, "#316ec3", "#143a8f"));
  box(ctx, 2, 1, 96, 82, 17, ramp(ctx, "#f5ffff", "#7fb8fe"));
  box(ctx, 6, 5, 88, 73, 14, ramp(ctx, "#56b6ff", "#3060c5"));
  box(ctx, 11, 9, 78, 63, 12, ramp(ctx, "#89d9ff", "#498de4"));
  path(ctx, "M22 12 H67", "#c3f6ff", 4);
  for (const x of [18, 76]) for (const y of [16, 58]) {
    box(ctx, x, y, 7, 8, 4, "#2852a4");
    box(ctx, x, y, 7, 5, 3, "#d7faff");
  }
  for (const y of [35, 46]) {
    path(ctx, `M28 ${y} q6 -6 13 0 t13 0 t14 0`, "#2458b6", 5);
  }
}

function crate(ctx: CanvasRenderingContext2D) {
  box(ctx, 4, 10, 94, 90, 12, "#0b759080");
  box(ctx, 3, 6, 94, 89, 10, ramp(ctx, "#c57428", "#863d18"));
  box(ctx, 3, 2, 94, 82, 10, ramp(ctx, "#ffdf84", "#f8912e"));
  box(ctx, 11, 10, 78, 66, 4, "#9a461f");
  for (let i = 0; i < 4; i++) {
    box(ctx, 14 + i * 18.5, 14, 16.5, 58, 2, ramp(ctx, "#ea8126", "#ffb951"));
  }
  for (const d of ["M14 13 L85 73", "M14 73 L85 13"]) {
    path(ctx, d, "#af541d", 16);
    path(ctx, d, "#ffd579", 11);
  }
  for (const x of [10, 82]) for (const y of [9, 69]) box(ctx, x, y, 7, 7, 4, "#6d3b2a");
  path(ctx, "M22 6 H78", "#ffefab", 3);
}

type Field = Pick<WaterFrame, "size" | "walls" | "crates">;

export function paintField(canvas: HTMLCanvasElement, { size, walls, crates }: Field) {
  const pixels = Math.min(100, Math.floor(2400 / size));
  canvas.width = canvas.height = pixels * size;
  const ctx = canvas.getContext("2d")!;
  const pool = [tile(pixels, c => water(c, true)), tile(pixels, c => water(c, false))];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) ctx.drawImage(pool[(x + y) % 2], x * pixels, y * pixels);
  }
  function stamp(cells: number[], sprite: HTMLCanvasElement) {
    for (const cell of cells) ctx.drawImage(sprite, (cell % size) * pixels, Math.floor(cell / size) * pixels);
  }
  stamp(walls, tile(pixels, pontoon));
  stamp(crates, tile(pixels, crate));
}
