import { DurableObject } from "cloudflare:workers";
import type { RoomEntry } from "../src/game/protocol";

const PREFIX = "room:";
const PASS_PREFIX = "pass:";

export type RoomPass = {
  id: string;
  codeHash: string;
  issuedAt: number;
  expiresAt: number;
  redeemedAt: number | null;
  roomCode: string | null;
  revokedAt: number | null;
};

export type PublicRoomPass = Omit<RoomPass, "codeHash">;

/** 대시보드용 방 목록. 계정 전체에 하나만 있고, 각 방이 상태가 바뀔 때 알려 줍니다. */
export class Registry extends DurableObject {
  async upsert(entry: RoomEntry): Promise<void> {
    await this.ctx.storage.put(PREFIX + entry.code, entry);
  }

  async remove(code: string): Promise<void> {
    await this.ctx.storage.delete(PREFIX + code);
  }

  async list(): Promise<RoomEntry[]> {
    const stored = await this.ctx.storage.list<RoomEntry>({ prefix: PREFIX });
    const now = Date.now();
    const alive = [...stored.values()].filter(entry => entry.expiresAt > now);
    const expired = [...stored.entries()].filter(([, entry]) => entry.expiresAt <= now).map(([key]) => key).slice(0, 128);
    if (expired.length) await this.ctx.storage.delete(expired);
    return alive.sort((a, b) => b.createdAt - a.createdAt);
  }

  async issuePass(pass: RoomPass): Promise<void> {
    await this.ctx.storage.put(PASS_PREFIX + pass.id, pass);
  }

  async listPasses(): Promise<PublicRoomPass[]> {
    const stored = await this.ctx.storage.list<RoomPass>({ prefix: PASS_PREFIX });
    return [...stored.values()]
      .sort((a, b) => b.issuedAt - a.issuedAt)
      .slice(0, 100)
      .map(pass => ({ id: pass.id, issuedAt: pass.issuedAt, expiresAt: pass.expiresAt, redeemedAt: pass.redeemedAt, roomCode: pass.roomCode, revokedAt: pass.revokedAt }));
  }

  /** Registry 한 곳에서 조회·소진을 직렬 처리해 같은 이용권으로 두 방을 만들지 못하게 합니다. */
  async redeemPass(codeHash: string, now: number, roomCode: string): Promise<boolean> {
    return this.ctx.storage.transaction(async storage => {
      const stored = await storage.list<RoomPass>({ prefix: PASS_PREFIX });
      const match = [...stored.entries()].find(([, pass]) => pass.codeHash === codeHash);
      if (!match) return false;
      const [key, pass] = match;
      if (pass.expiresAt <= now || pass.redeemedAt !== null || pass.revokedAt !== null) return false;
      await storage.put(key, { ...pass, redeemedAt: now, roomCode });
      return true;
    });
  }

  async releasePass(codeHash: string, roomCode: string): Promise<void> {
    await this.ctx.storage.transaction(async storage => {
      const stored = await storage.list<RoomPass>({ prefix: PASS_PREFIX });
      const match = [...stored.entries()].find(([, pass]) => pass.codeHash === codeHash && pass.roomCode === roomCode);
      if (!match) return;
      const [key, pass] = match;
      await storage.put(key, { ...pass, redeemedAt: null, roomCode: null });
    });
  }

  async revokePass(id: string, now: number): Promise<boolean> {
    return this.ctx.storage.transaction(async storage => {
      const key = PASS_PREFIX + id;
      const pass = await storage.get<RoomPass>(key);
      if (!pass || pass.redeemedAt !== null || pass.revokedAt !== null) return false;
      await storage.put(key, { ...pass, revokedAt: now });
      return true;
    });
  }
}
