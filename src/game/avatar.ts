export const AVATAR_SIZE = 20;
export const AVATAR_CELLS = AVATAR_SIZE ** 2;
export const AVATAR_PALETTE = [
  ["흰색", "#f8fafc"], ["노랑", "#ffd84d"], ["분홍", "#ff6b91"],
  ["주황", "#ff9652"], ["초록", "#4fd88a"], ["파랑", "#59abff"],
  ["보라", "#c98bff"], ["검정", "#141521"],
] as const;
export const BLANK_AVATAR = "0".repeat(AVATAR_CELLS);

/** 편집기 표시 순서와 저장할 수 있는 ID를 함께 관리합니다. */
export const STYLE_LABELS = {
  suit: {
    cat: "고양이", bunny: "토끼", bear: "곰", dino: "공룡",
    dog: "강아지", fox: "여우", panda: "판다", koala: "코알라",
    tiger: "호랑이", lion: "사자", penguin: "펭귄", owl: "부엉이",
    frog: "개구리", chick: "병아리", pig: "돼지", cow: "젖소",
    sheep: "양", deer: "사슴", shark: "상어", dragon: "용",
  },
  clothes: {
    basic: "기본", tee: "별 티셔츠", overalls: "멜빵바지", dress: "원피스",
    hoodie: "후드티", sailor: "세일러복", suit: "정장", jersey: "유니폼",
    robe: "로브", knight: "기사 갑옷", chef: "요리사복", doctor: "의사 가운",
    pirate: "해적복", jacket: "재킷", sweater: "스웨터", kimono: "기모노",
    cape: "망토", vest: "조끼", tutu: "발레복", raincoat: "우비",
  },
  hat: {
    none: "벗기", cap: "볼캡", crown: "왕관", party: "고깔모자",
    beanie: "비니", cowboy: "카우보이모자", witch: "마녀 모자", santa: "산타 모자",
    chef: "요리사 모자", helmet: "헬멧", beret: "베레모", sailor: "수병모",
    wizard: "마법사 모자", halo: "천사 링", bow: "리본", top: "실크해트",
    visor: "선캡", straw: "밀짚모자", flower: "화관", pilot: "비행모",
  },
  color: {
    default: "기본색", red: "코랄", blue: "파랑", purple: "보라",
    yellow: "노랑", mint: "민트", pink: "분홍", orange: "주황",
    peach: "복숭아", lime: "라임", green: "초록", teal: "청록",
    sky: "하늘", navy: "남색", lavender: "연보라", burgundy: "와인",
    brown: "갈색", white: "흰색", gray: "회색", black: "검정",
  },
  item: {
    none: "빈손", hammer: "망치", flower: "꽃", icecream: "아이스크림",
    wand: "마법봉", sword: "검", shield: "방패", balloon: "풍선",
    star: "별", heart: "하트", candy: "사탕", donut: "도넛",
    carrot: "당근", fish: "물고기", guitar: "기타", mic: "마이크",
    flag: "깃발", bat: "야구 방망이", gift: "선물", lantern: "랜턴",
  },
} as const;

export type Style = { -readonly [K in keyof typeof STYLE_LABELS]: keyof (typeof STYLE_LABELS)[K] };
export type Outfit = Style["suit"];

export const OUTFITS = {
  cat: { name: "민트 고양이", color: "#28dec2", accent: "#ff91aa" },
  bunny: { name: "핑크 토끼", color: "#ff62a2", accent: "#ffc3ac" },
  bear: { name: "허니 곰", color: "#ffb324", accent: "#ffdf9c" },
  dino: { name: "라임 공룡", color: "#a2de32", accent: "#ff8727" },
  dog: { name: "크림 강아지", color: "#ffe1ad", accent: "#b87548" },
  fox: { name: "주황 여우", color: "#ff8038", accent: "#fff1d7" },
  panda: { name: "흑백 판다", color: "#fafbff", accent: "#262739" },
  koala: { name: "회색 코알라", color: "#a9b8cf", accent: "#f6c4d2" },
  tiger: { name: "주황 호랑이", color: "#ff982d", accent: "#4b3029" },
  lion: { name: "노랑 사자", color: "#ffc637", accent: "#c96529" },
  penguin: { name: "남색 펭귄", color: "#324779", accent: "#ffb639" },
  owl: { name: "갈색 부엉이", color: "#a26a48", accent: "#ffe0ab" },
  frog: { name: "초록 개구리", color: "#55cf58", accent: "#d9fa90" },
  chick: { name: "노랑 병아리", color: "#ffe452", accent: "#ff8c31" },
  pig: { name: "핑크 돼지", color: "#ff9ab5", accent: "#f75083" },
  cow: { name: "흰검 젖소", color: "#fffdf2", accent: "#30303e" },
  sheep: { name: "흰 양", color: "#fffaf4", accent: "#debaa2" },
  deer: { name: "황갈색 사슴", color: "#d89550", accent: "#80492f" },
  shark: { name: "파랑 상어", color: "#4599ef", accent: "#caedff" },
  dragon: { name: "보라 용", color: "#9b65f3", accent: "#ffcf50" },
} as const satisfies Record<Outfit, { name: string; color: string; accent: string }>;

const COLORS = {
  red: "#ff5d67", blue: "#4b91ff", purple: "#ab74ff", yellow: "#ffd84d", mint: "#28dec2",
  pink: "#ff70ad", orange: "#ff8a2b", peach: "#ffbd96", lime: "#b3e537", green: "#36bf59",
  teal: "#008f89", sky: "#7ad9ff", navy: "#314486", lavender: "#d6baff", burgundy: "#a42d58",
  brown: "#a96b48", white: "#fffdf8", gray: "#9ca7bd", black: "#252538",
} as const satisfies Record<Exclude<Style["color"], "default">, string>;

// 320만 조합을 타입으로 열거하지 않고 개별 ID는 저장 시 validStyle로 검증합니다.
export type AvatarBase = "male" | "female" | Outfit | `${Outfit}:${string}:${string}:${string}:${string}`;
export const DEFAULT_AVATAR_BASE: AvatarBase = "male";

const BASIC = { clothes: "basic", hat: "none", color: "default", item: "none" } as const;

function hasChoice(group: keyof Style, value: unknown): boolean {
  return typeof value === "string" && Object.hasOwn(STYLE_LABELS[group], value);
}

function validStyle(style: Record<keyof Style, unknown>): style is Style {
  const { suit, clothes, hat, color, item } = style;
  return hasChoice("suit", suit) && hasChoice("clothes", clothes) && hasChoice("hat", hat)
    && hasChoice("color", color) && hasChoice("item", item);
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
  return [suit, clothes, hat, color, item].join(":") as AvatarBase;
}

export function outfitKey(base?: AvatarBase): Outfit {
  return decodeStyle(base).suit;
}

export function styleColor({ suit, color }: Style): string {
  return color === "default" ? OUTFITS[suit].color : COLORS[color];
}
