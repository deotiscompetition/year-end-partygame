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
export type AvatarBase = "male" | "female" | Outfit;
export function outfitKey(base?: AvatarBase): Outfit {
  return !base || base === "male" ? "cat" : base === "female" ? "bunny" : base;
}
export const DEFAULT_AVATAR_BASE: AvatarBase = "male";
