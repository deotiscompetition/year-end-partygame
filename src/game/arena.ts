import {newBlaster,syncBlaster,advanceBlaster,steerBlaster,blasterFrame,type BlasterState} from "./blaster";
import { advanceTag, newTag, steerTag, syncTagPlayers, tagFrame, type TagState } from "./tag";
import { advanceDrive, driveFrame, syncDrive, turn, type DriveState } from "./drive";
import { advanceWater, newWater, steerWater, syncWaterPlayers, waterFrame, type WaterState } from "./water";
import { advanceSurvival, newSurvival, steerSurvival, survivalFrame, syncSurvival, type SurvivalState } from "./survival";
import type { Run } from "./engine";
import { advanceField, fieldFrame, syncField, type FieldState } from "./fieldArena";
import { newTrail, syncTrail, advanceTrail, trailFrame, type TrailState } from "./trail";
import { newRelay, syncRelay, advanceRelay, relayFrame, type RelayState } from "./relay";

// 기존에 저장된 술래잡기 방은 그대로 읽는다.
export type Arena = { field: FieldState } | {blaster:BlasterState} | TagState | { water: WaterState } | { drive: DriveState } | { survival: SurvivalState } | { relay: RelayState } | { trail: TrailState };
export function newArena(kind: string, now: number, seed: number, count: number): Arena {
  if (kind === "blaster") return {blaster:newBlaster(now,count)};
  if (kind === "trail") return { trail: newTrail(now,seed) };
  if (kind === "relay") return { relay: newRelay(now) };
  if (kind === "water") return { water: newWater(now, seed, count) };
  if (kind === "drive" || kind === "flight") return { drive: { time: now, road: seed, weather:(["sun","rain","snow"] as const)[(seed>>>0)%3], drivers: {},flight:kind==="flight" } };
  if (kind === "wall" || kind === "lava" || kind === "zombie") return { survival: newSurvival(kind, now, seed, count) };
  return newTag(now);
}
export function syncArena(a: Arena, online: {id: string; nickname: string; side:number}[], seed: number) {
  if ("field" in a) return syncField(a.field, online);
  if ("blaster" in a) return syncBlaster(a.blaster,online);
  if ("trail" in a) return syncTrail(a.trail,online);
  if ("relay" in a) return syncRelay(a.relay, online);
  if ("water" in a) return syncWaterPlayers(a.water, online);
  if ("drive" in a) return syncDrive(a.drive, online);
  if ("survival" in a) return syncSurvival(a.survival, online);
  syncTagPlayers(a, online, seed);
}
export function advanceArena(a: Arena, until: number, runs: Record<string, Run>) {
  if ("field" in a) return advanceField(a.field, until, runs);
  if ("blaster" in a) return advanceBlaster(a.blaster,until,runs);
  if ("trail" in a) return advanceTrail(a.trail,until,runs);
  if ("relay" in a) return advanceRelay(a.relay, until, runs);
  if ("water" in a) return advanceWater(a.water, until, runs);
  if ("drive" in a) return advanceDrive(a.drive, until, runs);
  if ("survival" in a) return advanceSurvival(a.survival, until, runs);
  advanceTag(a, until, runs);
}
export function steerArena(a: Arena, id: string, x: number, y: number) {
  if ("field" in a) return;
  if ("blaster" in a) return steerBlaster(a.blaster,id,x,y);
  if ("relay" in a || "trail" in a) return;
  if ("water" in a) return steerWater(a.water, id, x, y);
  if ("drive" in a) return turn(a.drive, id, x);
  if ("survival" in a) return steerSurvival(a.survival, id, x, y);
  steerTag(a, id, x, y);
}
export function arenaFrame(a: Arena) {
  if ("field" in a) return fieldFrame(a.field);
  if ("blaster" in a) return blasterFrame(a.blaster);
  if ("trail" in a) return trailFrame(a.trail);
  if ("relay" in a) return relayFrame(a.relay);
  if ("water" in a) return waterFrame(a.water);
  if ("drive" in a) return driveFrame(a.drive);
  if ("survival" in a) return survivalFrame(a.survival);
  return tagFrame(a);
}
export type ArenaFrame = ReturnType<typeof arenaFrame>;
