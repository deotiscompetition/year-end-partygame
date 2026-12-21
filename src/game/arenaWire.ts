import type { ArenaFrame } from "./arena";

// 모든 행이 같은 필드를 갖는 배열만 표로 보낸다. 이전 프레임 의존성 없이
// 좌표 정밀도, 행 순서, 애니메이션 타이머와 전체 맵을 매번 그대로 복원한다.
type Table = { columns: string[]; rows: unknown[][] };
export type ArenaPacket = { t: "arena1"; startedAt: number; frame: Record<string, unknown> };

export function encodeArena(frame: ArenaFrame, startedAt: number): string {
  const packet: ArenaPacket = { t: "arena1", startedAt, frame: {} };
  for (const [key, value] of Object.entries(frame)) {
    packet.frame[key] = value;
    if (!Array.isArray(value) || value.length < 3 || typeof value[0] !== "object") continue;
    const columns = Object.keys(value[0]);
    const rows: unknown[][] = [];
    for (const row of value) {
      const keys = Object.keys(row);
      if (keys.length !== columns.length || keys.some((k,i) => k !== columns[i])) break;
      const fields = Object.values(row);
      if (fields.includes(undefined)) break;
      rows.push(fields);
    }
    if (rows.length === value.length) packet.frame[key] = { columns, rows } satisfies Table;
  }
  return JSON.stringify(packet);
}

export function decodeArena(packet: ArenaPacket): { t: "tag"; startedAt: number; frame: ArenaFrame } {
  const frame: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(packet.frame)) {
    if (!value || typeof value !== "object" || Array.isArray(value) || !("columns" in value)) {
      frame[key] = value;
      continue;
    }
    const {columns, rows} = value as Table;
    frame[key] = rows.map(values => {
      const row: Record<string, unknown> = {};
      for (let i = 0; i < columns.length; i++) row[columns[i]] = values[i];
      return row;
    });
  }
  return { t: "tag", startedAt: packet.startedAt, frame: frame as ArenaFrame };
}