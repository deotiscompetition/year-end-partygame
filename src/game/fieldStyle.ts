// 조 번호는 기존 조 색과 일치한다. 색이 비슷한 깃발은 번호로 구분한다.
import { TEAM_COLORS } from "./protocol";
export function fieldColor(side: number) {
  if (side <= 0) return "#e9e1c9";
  return TEAM_COLORS[side - 1] ?? `hsl(${Math.floor((side * 137.5) % 360)},85%,60%)`;
}
