export const AVATAR_SIZE = 20;
export const AVATAR_CELLS = AVATAR_SIZE ** 2;
export const AVATAR_PALETTE = [
  ["흰색", "#f8fafc"], ["노랑", "#ffd84d"], ["분홍", "#ff6b91"],
  ["주황", "#ff9652"], ["초록", "#4fd88a"], ["파랑", "#59abff"],
  ["보라", "#c98bff"], ["검정", "#141521"],
] as const;
export const BLANK_AVATAR = "0".repeat(AVATAR_CELLS);
export const OUTFITS = {
  cat: { name: "민트 고양이", color: "#28dec2", accent: "#ff91aa" },
  bunny: { name: "핑크 토끼", color: "#ff62a2", accent: "#ffc3ac" },
  bear: { name: "허니 곰", color: "#ffb324", accent: "#ffdf9c" },
  dino: { name: "라임 공룡", color: "#a2de32", accent: "#ff8727" },
} as const;
export type Outfit = keyof typeof OUTFITS;

const CLOTHES = ["basic", "tee", "overalls", "dress"] as const;
const HATS = ["none", "cap", "crown", "party"] as const;
const ITEMS = ["none", "hammer", "flower", "icecream"] as const;
const COLORS = { red: "#ff5d67", blue: "#4b91ff", purple: "#ab74ff", yellow: "#ffd84d", mint: "#28dec2" } as const;

export type Style = {
  suit: Outfit;
  clothes: typeof CLOTHES[number];
  hat: typeof HATS[number];
  color: "default" | keyof typeof COLORS;
  item: typeof ITEMS[number];
};

// 기존 저장 필드 하나에 동물:옷:모자:색:아이템 순으로 기록합니다.
export type AvatarBase = "male" | "female" | Outfit
  | `${Outfit}:${Style["clothes"]}:${Style["hat"]}:${Style["color"]}:${Style["item"]}`;
export const DEFAULT_AVATAR_BASE: AvatarBase = "male";

const BASIC = { clothes: "basic", hat: "none", color: "default", item: "none" } as const;

function validStyle(style: Record<keyof Style, unknown>): style is Style {
  const { suit, clothes, hat, color, item } = style;
  return typeof suit === "string" && Object.hasOwn(OUTFITS, suit)
    && CLOTHES.some(option => option === clothes)
    && HATS.some(option => option === hat)
    && typeof color === "string" && (color === "default" || Object.hasOwn(COLORS, color))
    && ITEMS.some(option => option === item);
}

function parseStyle(base: unknown): Style | undefined {
  if (typeof base !== "string" || base.length > 48) return;
  const parts = base.split(":");
  if (parts.length !== 1 && parts.length !== 5) return;
  const [suit, clothes, hat, color, item] = parts;
  const style = parts.length === 1
    ? { ...BASIC, suit: base === "male" ? "cat" : base === "female" ? "bunny" : base }
    : { suit, clothes, hat, color, item };
  return validStyle(style) ? style : undefined;
}

/** 네트워크 입력은 기본값으로 대체하지 않고 거부합니다. */
export function isAvatarBase(value: unknown): value is AvatarBase {
  return parseStyle(value) !== undefined;
}

export function decodeStyle(base?: AvatarBase): Style {
  return parseStyle(base) ?? { ...BASIC, suit: "cat" };
}

export function encodeStyle(style: Style): AvatarBase {
  if (!validStyle(style)) throw new TypeError("잘못된 캐릭터 꾸미기 값입니다.");
  const { suit, clothes, hat, color, item } = style;
  if (clothes === "basic" && hat === "none" && color === "default" && item === "none") return suit;
  return `${suit}:${clothes}:${hat}:${color}:${item}`;
}

export function outfitKey(base?: AvatarBase): Outfit {
  return decodeStyle(base).suit;
}

export function styleColor({ suit, color }: Style): string {
  return color === "default" ? OUTFITS[suit].color : COLORS[color];
}
