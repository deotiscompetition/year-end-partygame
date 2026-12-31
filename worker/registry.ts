import { DurableObject } from "cloudflare:workers";
import type { RoomEntry } from "../src/game/protocol";

const PREFIX = "room:";
type StoredRoom = RoomEntry & { recoveryHash?: string };
const PASS_PREFIX = "pass:";

export type RoomPass = {
  source?: "toss";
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
  /** 한국 시간 자정마다 갱신. 동시 요청도 하나만 승인합니다. */
  async reserveDailyRoom(hash: string, code: string): Promise<boolean> {
    const day = 86_400_000;
    const offset = 9 * 3_600_000;
    const today = Math.floor((Date.now() + offset) / day);
    const key = `daily:${today}:${hash}`;
    return this.ctx.storage.transaction(async tx => {
      if (await tx.get(key)) return false;
      await tx.put(key, code);
      if (await tx.getAlarm() === null) await tx.setAlarm((today + 1) * day - offset);
      return true;
    });
  }

  async releaseDailyRoom(hash: string, code: string): Promise<void> {
    const today = Math.floor((Date.now() + 32_400_000) / 86_400_000);
    const key = `daily:${today}:${hash}`;
    await this.ctx.storage.transaction(async tx => {
      if (await tx.get(key) === code) await tx.delete(key);
    });
  }

  async alarm(): Promise<void> {
    const today = Math.floor((Date.now() + 32_400_000) / 86_400_000);
    const expired = await this.ctx.storage.list({ prefix: "daily:", end: `daily:${today}:`, limit: 128 });
    if (expired.size) await this.ctx.storage.delete([...expired.keys()]);
    if (expired.size === 128) await this.ctx.storage.setAlarm(Date.now() + 1000);
    else if ((await this.ctx.storage.list({ prefix: "daily:", limit: 1 })).size)
      await this.ctx.storage.setAlarm((today + 1) * 86_400_000 - 32_400_000);
  }

  async upsert(entry: StoredRoom): Promise<void> {
    await this.ctx.storage.put(PREFIX + entry.code, entry);
  }

  async recoverCreatedRoom(hash: string) {
    const rooms = await this.ctx.storage.list<StoredRoom>({ prefix: PREFIX });
    for (const room of rooms.values()) {
      if (room.recoveryHash === hash && room.expiresAt > Date.now()) {
        return { code: room.code, adminToken: room.adminToken };
      }
    }
    return null;
  }

  async remove(code: string): Promise<void> {
    await this.ctx.storage.delete(PREFIX + code);
  }

  async list(): Promise<RoomEntry[]> {
    const stored = await this.ctx.storage.list<StoredRoom>({ prefix: PREFIX });
    const now = Date.now();
    const alive = [...stored.values()].filter(entry => entry.expiresAt > now);
    const expired = [...stored.entries()].filter(([, entry]) => entry.expiresAt <= now).map(([key]) => key).slice(0, 128);
    if (expired.length) await this.ctx.storage.delete(expired);
    return alive.sort((a, b) => b.createdAt - a.createdAt).map(entry => {
      const publicEntry = { ...entry };
      delete publicEntry.recoveryHash;
      return publicEntry;
    });
  }

  async issuePass(pass: RoomPass): Promise<void> {
    await this.ctx.storage.put(PASS_PREFIX + pass.id, pass);
  }

  async issuePaidPass(pass: RoomPass): Promise<boolean> {
    return this.ctx.storage.transaction(async tx => {
      const key = PASS_PREFIX + pass.id;
      const old = await tx.get<RoomPass>(key);
      if (old) return old.source === "toss" && old.codeHash === pass.codeHash && old.issuedAt === pass.issuedAt &&
        old.expiresAt > Date.now() && old.redeemedAt === null && old.revokedAt === null;
      if (pass.expiresAt <= Date.now()) return false;
      await tx.put(key,pass);
      return true;
    });
  }

  async listPasses(): Promise<PublicRoomPass[]> {
    const stored = await this.ctx.storage.list<RoomPass>({ prefix: PASS_PREFIX });
    return [...stored.values()]
      .sort((a, b) => b.issuedAt - a.issuedAt)
      .slice(0, 100)
      .map(pass => ({ id: pass.id, issuedAt: pass.issuedAt, expiresAt: pass.expiresAt, redeemedAt: pass.redeemedAt, roomCode: pass.roomCode, revokedAt: pass.revokedAt }));
  }

  /** Registry 한 곳에서 조회·소진을 직렬 처리해 같은 이용권으로 두 방을 만들지 못하게 합니다. */
  async redeemPass(codeHash: string, now: number, roomCode: string) {
    return this.ctx.storage.transaction(async storage => {
      const stored = await storage.list<RoomPass>({ prefix: PASS_PREFIX });
      const match = [...stored.entries()].find(([, pass]) => pass.codeHash === codeHash);
      if (!match) return false;
      const [key, pass] = match;
      if (pass.expiresAt <= now || pass.redeemedAt !== null || pass.revokedAt !== null) return false;
      await storage.put(key, { ...pass, redeemedAt: now, roomCode });
      return { id:pass.id, issuedAt:pass.issuedAt, expiresAt:pass.expiresAt, source:pass.source };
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
