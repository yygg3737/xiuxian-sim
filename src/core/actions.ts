import { building, technique } from './data';
import { cloneState } from './state';
import { findPerson } from './person';
import type { BuildingId, GameState, Task } from './types';

export class ActionError extends Error {}

export function assignTask(prev: GameState, personId: number, task: Task): GameState {
  const s = cloneState(prev);
  const p = findPerson(s, personId);
  if (!p.alive) throw new ActionError(`${p.name}已经不在了`);
  p.task = task;
  return s;
}

export function unlockedTechniques(s: GameState): string[] {
  return ['jifeng', 'xuangui', 'lieyang'].filter((id) => technique(id).libraryLevel <= s.buildings.library);
}

export function setTechnique(prev: GameState, personId: number, techniqueId: string): GameState {
  if (!unlockedTechniques(prev).includes(techniqueId)) throw new ActionError(`功法 ${techniqueId} 尚未解锁`);
  const s = cloneState(prev);
  const p = findPerson(s, personId);
  if (p.techniqueId !== techniqueId) {
    p.techniqueId = techniqueId;
    p.exp *= 0.8; // 转修功法损失两成当前修为
  }
  return s;
}

export function upgradeCost(s: GameState, id: BuildingId): number | null {
  const def = building(id);
  const lvl = s.buildings[id];
  if (lvl >= def.maxLevel) return null;
  return Math.round(def.baseCost * 2 ** lvl);
}

export function upgradeBuilding(prev: GameState, id: BuildingId): GameState {
  const cost = upgradeCost(prev, id);
  if (cost == null) throw new ActionError(`${building(id).name}已满级`);
  if (prev.resources.spiritStones < cost) throw new ActionError(`灵石不足，需要 ${cost}`);
  const s = cloneState(prev);
  s.resources.spiritStones -= cost;
  s.buildings[id] += 1;
  s.log.push({ month: s.month, kind: 'build', text: `${building(id).name}升到 ${s.buildings[id]} 级。` });
  return s;
}
