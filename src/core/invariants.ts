import { REALMS } from './data';
import type { GameState } from './types';
import { lifespanMonths } from './person';

/** 数值健康检查：返回问题列表，空数组表示正常 */
export function checkInvariants(s: GameState): string[] {
  const errs: string[] = [];
  const num = (label: string, v: number, max = 1e7) => {
    if (!Number.isFinite(v)) errs.push(`${label} 不是有限数：${v}`);
    else if (v < 0) errs.push(`${label} 为负：${v}`);
    else if (v > max) errs.push(`${label} 数值爆炸：${v}`);
  };
  num('灵石', s.resources.spiritStones, 1e6);
  num('灵药', s.resources.herbs, 1e4);
  num('声望', s.resources.reputation, 1e4);
  num('气运点', s.luck, 1e4);
  if (s.pendingEvent && s.pendingSuccession) errs.push('同时在等事件和选掌门');

  const ids = new Set<number>();
  for (const p of s.people) {
    if (ids.has(p.id)) errs.push(`重复 id ${p.id}`);
    ids.add(p.id);
    num(`${p.name}.exp`, p.exp, 1e6);
    num(`${p.name}.injury`, p.injury, 1000);
    if (p.realm < 0 || p.realm >= REALMS.length) errs.push(`${p.name} 境界越界 ${p.realm}`);
    if (p.stage < 0 || p.stage > 2) errs.push(`${p.name} 小阶段越界 ${p.stage}`);
    if (p.aptitude < 1 || p.aptitude > 100) errs.push(`${p.name} 资质越界 ${p.aptitude}`);
    if (p.alive && p.ageMonths > lifespanMonths(p)) errs.push(`${p.name} 超过寿元仍活着`);
  }
  if (s.people.filter((p) => p.alive).length > 50) errs.push('弟子数超过上限');
  for (const p of s.people) {
    if (!p.alive || p.spouseId === undefined) continue;
    const sp = s.people.find((q) => q.id === p.spouseId);
    if (!sp) errs.push(`${p.name} 的道侣不存在`);
    else if (sp.alive && sp.spouseId !== p.id) errs.push(`${p.name} 与 ${sp.name} 道侣关系不对称`);
  }
  for (const [k, v] of Object.entries(s.relations)) {
    if (!Number.isFinite(v) || v < -100 || v > 100) errs.push(`好感 ${k} 越界：${v}`);
  }
  if (!s.gameOver && !s.pendingSuccession) {
    const leader = s.people.find((p) => p.id === s.leaderId);
    if (!leader?.alive) errs.push('没有在世的掌门');
  }
  return errs;
}
