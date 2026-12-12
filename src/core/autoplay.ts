import { assignTask, chooseSuccessor, setTechnique, unlockedTechniques, upgradeBuilding, upgradeCost } from './actions';
import { combatPower, living } from './person';
import { canAfford, eventDef, resolveEvent } from './events';
import { buyItem, cannotBuy } from './shop';
import { isChild } from './relations';
import { defaultSuccessor } from './sim';
import type { BuildingId, GameState, Task } from './types';

/**
 * 简单的自动掌门：用于命令行压力测试和以后的「托管」功能。
 * 每月调用一次，返回调整过派工、功法、建筑的新状态。
 */
export function autoManage(prev: GameState): GameState {
  let s = prev;
  if (s.pendingSuccession) {
    const next = defaultSuccessor(s);
    if (next) s = chooseSuccessor(s, next.id);
  }
  // 事件：选第一个付得起的选项
  if (s.pendingEvent) {
    const def = eventDef(s.pendingEvent.id);
    const idx = def.options.findIndex((o) => canAfford(s, o));
    s = resolveEvent(s, Math.max(0, idx)).state;
  }
  const alive = living(s).filter((p) => p.injury === 0 && !isChild(p));
  const r = s.resources;

  // 派工：保证灵石和灵药不断，其余修炼，资质最低的人干杂活
  const byApt = [...alive].sort((a, b) => a.aptitude - b.aptitude);
  const n = byApt.length;
  const wantAlchemy = r.spiritStones < 150 ? Math.ceil(n * 0.3) : r.spiritStones < 600 ? Math.ceil(n * 0.15) : 0;
  const wantGather = r.herbs < 30 ? Math.ceil(n * 0.15) : 0;
  const wantTravel = Math.floor(n * 0.1);
  const wantGuard = r.reputation < 30 ? 1 : 0;
  const plan: Task[] = [];
  for (let i = 0; i < wantAlchemy; i++) plan.push('alchemy');
  for (let i = 0; i < wantGather; i++) plan.push('gather');
  for (let i = 0; i < wantGuard; i++) plan.push('guard');
  for (let i = 0; i < wantTravel; i++) plan.push('travel');
  byApt.forEach((p, i) => {
    const task = plan[i] ?? 'cultivate';
    if (p.task !== task) s = assignTask(s, p.id, task);
  });

  // 兽潮将至：战力最高的三成去守山
  if (s.calamity && s.calamity.dueMonth - s.month <= 12) {
    const strong = [...living(s)].filter((p) => p.injury === 0 && !isChild(p)).sort((a, b) => combatPower(b) - combatPower(a));
    for (const p of strong.slice(0, Math.ceil(strong.length * 0.35))) {
      if (p.task !== 'guard') s = assignTask(s, p.id, 'guard');
    }
  }

  // 商城：兽潮将至先备替身，平时给卡瓶颈的掌门买保底符
  if (s.calamity && s.wards === 0 && !cannotBuy(s, 'ward')) s = buyItem(s, 'ward');
  const leader = living(s).find((p) => p.id === s.leaderId);
  if (leader && leader.stage === 2 && !leader.guaranteed && s.luck >= 20 && !cannotBuy(s, 'guarantee')) {
    s = buyItem(s, 'guarantee', leader.id);
  }

  // 功法：快要冲击大境界的人换稳的，其余用最快的
  const techs = unlockedTechniques(s);
  for (const p of alive) {
    const want = p.stage === 2 && techs.includes('xuangui') ? 'xuangui' : 'jifeng';
    if (p.techniqueId !== want) s = setTechnique(s, p.id, want);
  }

  // 建筑：留 100 灵石底子，按优先级升级
  const order: BuildingId[] = ['herbGarden', 'practiceRoom', 'library', 'practiceRoom', 'herbGarden'];
  for (const id of order) {
    const cost = upgradeCost(s, id);
    if (cost != null && s.resources.spiritStones - cost >= 100) {
      s = upgradeBuilding(s, id);
      break;
    }
  }
  return s;
}
