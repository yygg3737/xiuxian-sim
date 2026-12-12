import { affinity, ageYears, isChild, living, realmLabel } from '../core';
import type { GameState, Person } from '../core';

export function byId(s: GameState, id: number | undefined): Person | undefined {
  return id === undefined ? undefined : s.people.find((p) => p.id === id);
}

/** 不在宗门时的状态：已故 / 已嫁出 */
export function goneLabel(p: Person): string {
  return p.departed === 'married' ? '已嫁出' : '已故';
}

export function short(p: Person): string {
  return `${p.name}（${p.alive ? realmLabel(p) : goneLabel(p)}）`;
}

/** 众望：其他成年人对此人的平均好感 */
export function support(s: GameState, p: Person): number {
  const others = living(s).filter((q) => q.id !== p.id && !isChild(q));
  if (others.length === 0) return 0;
  return others.reduce((sum, q) => sum + affinity(s, p.id, q.id), 0) / others.length;
}

export function ageLabel(p: Person): string {
  return isChild(p) ? `${ageYears(p)} 岁（年幼）` : `${ageYears(p)} 岁`;
}
