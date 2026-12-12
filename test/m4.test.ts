import { describe, expect, it } from 'vitest';
import {
  EVENTS, ActionError, advanceMonth, autoManage, buyItem, canAfford, castRoles, checkInvariants, chooseSuccessor,
  defensePower, findPerson, itemCost, lifespanYears, living, newGame, relKey, resolveEvent, Rng, successorCandidates,
  isChild, arrangeMarriage,
} from '../src/core';
import type { GameState } from '../src/core';

function grown(seed = 42, years = 80): GameState {
  let s = newGame({ seed });
  for (let m = 0; m < years * 12; m++) s = advanceMonth(autoManage(s)).state;
  if (s.pendingEvent) s = autoManage(s);
  return s;
}

/** 造一个各种角色都凑得齐的宗门 */
function richSect(): GameState {
  let s = grown();
  s.shopBought = {};
  s.resources.spiritStones = 5000;
  s.resources.herbs = 200;
  s.resources.reputation = 120;
  const adults = living(s).filter((p) => !isChild(p));
  for (const p of adults) p.injury = 0;
  const singles = adults.filter((p) => p.spouseId === undefined && p.id !== s.leaderId);
  const m = singles.filter((p) => p.gender === 'M');
  const f = singles.filter((p) => p.gender === 'F');
  s.relations[relKey(m[0]!.id, f[0]!.id)] = 50; // 倾慕
  s.relations[relKey(m[1]!.id, f[1]!.id)] = -50; // 争执
  s.relations[relKey(m[2]!.id, m[3]!.id)] = 50; // 结拜
  if (!adults.some((p) => p.spouseId !== undefined)) s = arrangeMarriage(s, m[4]!.id, f[2]!.id);
  adults[0]!.stage = 2;
  adults[1]!.aptitude = 90;
  adults[2]!.aptitude = 20;
  adults[2]!.ageMonths = 30 * 12;
  if (!living(s).some(isChild)) {
    const kid = { ...findPerson(s, adults[3]!.id), id: s.nextId++, name: '小童', ageMonths: 5 * 12, spouseId: undefined, masterId: undefined };
    s.people.push(kid);
  }
  const apprentice = adults.find((p) => p.masterId !== undefined && living(s).some((q) => q.id === p.masterId));
  if (!apprentice) adults[5]!.masterId = adults[0]!.id;
  return s;
}

describe('事件', () => {
  it('31 条事件每条都能凑齐角色，每个选项都能结算且数值正常', () => {
    const base = richSect();
    expect(EVENTS.length).toBe(31);
    for (const def of EVENTS) {
      const roles = castRoles(base, def, new Rng(7));
      expect(roles, `事件 ${def.id} 凑不齐角色`).not.toBeNull();
      def.options.forEach((opt, i) => {
        const s: GameState = { ...base, pendingEvent: { id: def.id, roles: { ...roles!, L: base.leaderId! }, month: base.month } };
        expect(canAfford(s, opt)).toBe(true);
        const { state, result } = resolveEvent(s, i);
        expect(state.pendingEvent).toBeNull();
        expect(result.length, `${def.id} 选项 ${i} 没有结果文字`).toBeGreaterThan(0);
        expect(result).not.toMatch(/\{\w+\}/); // 占位符都替换了
        expect(checkInvariants(state), `${def.id} 选项 ${i}`).toEqual([]);
      });
    }
  });

  it('事件挂起时时间不走，选完才继续', () => {
    let s = newGame({ seed: 3 });
    for (let i = 0; i < 600 && !s.pendingEvent; i++) {
      s = advanceMonth(s).state;
      if (s.pendingSuccession) s = chooseSuccessor(s, successorCandidates(s)[0]!.id);
    }
    expect(s.pendingEvent).not.toBeNull();
    expect(advanceMonth(s).state.month).toBe(s.month);
    const s2 = resolveEvent(s, 0).state;
    expect(advanceMonth(s2).state.month).toBe(s.month + 1);
  });

  it('付不起的选项不能选', () => {
    const s = richSect();
    s.resources.spiritStones = 0;
    s.pendingEvent = { id: 'pill_merchant', roles: { A: living(s)[1]!.id, L: s.leaderId! }, month: s.month };
    expect(() => resolveEvent(s, 0)).toThrow();
  });

  it('M4 验收：一代（前 50 年）里能遇到 10 条以上不同事件', () => {
    for (const seed of [1, 2, 3]) {
      let s = newGame({ seed });
      const seen = new Set<string>();
      for (let m = 0; m < 50 * 12; m++) {
        if (s.pendingEvent) seen.add(s.pendingEvent.id);
        s = advanceMonth(autoManage(s)).state;
        if (s.pendingEvent) seen.add(s.pendingEvent.id);
      }
      expect(seen.size, `种子 ${seed}`).toBeGreaterThanOrEqual(10);
    }
  });
});

describe('兽潮', () => {
  function atWarning(): GameState {
    let s = grown(42, 10);
    s.nextCalamityMonth = s.month + 1;
    for (let i = 0; i < 3 && !s.calamity; i++) s = advanceMonth(autoManage(s)).state;
    expect(s.calamity).not.toBeNull();
    return s;
  }

  function runTo(s: GameState, prepare: boolean): GameState {
    const due = s.calamity!.dueMonth;
    while (s.month < due) {
      if (s.pendingEvent) {
        const opts = EVENTS.find((e) => e.id === s.pendingEvent!.id)!.options;
        s = resolveEvent(s, Math.max(0, opts.findIndex((o) => canAfford(s, o)))).state;
      }
      if (s.pendingSuccession) s = chooseSuccessor(s, successorCandidates(s)[0]!.id);
      for (const p of living(s)) if (!isChild(p)) p.task = prepare ? 'guard' : 'cultivate';
      s = advanceMonth(s).state;
    }
    return s;
  }

  it('不做准备一定守不住；全员守山能守住', () => {
    const s = atWarning();
    const lost = runTo(structuredClone(s), false);
    expect(lost.stats.calamitiesLost).toBe(1);
    const won = runTo(structuredClone(s), true);
    expect(won.stats.calamitiesWon).toBe(1);
    expect(checkInvariants(won)).toEqual([]);
  });

  it('守山弟子战力算两倍', () => {
    const s = grown(42, 30);
    const before = defensePower(s);
    for (const p of living(s)) if (!isChild(p) && p.injury === 0) p.task = 'guard';
    expect(defensePower(s)).toBeGreaterThan(before * 1.5);
  });

  it('天劫替身挡死劫', () => {
    const s = atWarning();
    s.wards = 10;
    const lost = runTo(s, false);
    expect(lost.stats.calamitiesLost).toBe(1);
    expect(lost.wards).toBeLessThan(10);
    expect(lost.people.filter((p) => p.deathCause === '在兽潮中战死')).toEqual([]);
  });
});

describe('家族商城', () => {
  it('越买越贵（×1.5），气运不够不能买', () => {
    const s = richSect();
    s.luck = 100;
    expect(itemCost(s, 'ward')).toBe(8);
    const s2 = buyItem(s, 'ward');
    expect(s2.luck).toBe(92);
    expect(itemCost(s2, 'ward')).toBe(12);
    s2.luck = 0;
    expect(() => buyItem(s2, 'ward')).toThrow(ActionError);
  });

  it('复活老祖：回到生前境界，每代限一次', () => {
    const s = richSect();
    s.luck = 200;
    const dead = s.people.find((p) => !p.alive)!;
    const s2 = buyItem(s, 'revive', dead.id);
    const p = findPerson(s2, dead.id);
    expect(p.alive).toBe(true);
    expect(p.realm).toBe(dead.realm);
    expect(p.ageMonths).toBeLessThan(lifespanYears(p) * 12);
    const another = s2.people.find((q) => !q.alive)!;
    expect(() => buyItem(s2, 'revive', another.id)).toThrow(ActionError);
    expect(checkInvariants(s2)).toEqual([]);
  });

  it('突破保底符：下次大境界突破必成', () => {
    let s = richSect();
    s.luck = 100;
    const p = living(s).find((q) => !isChild(q) && q.realm === 1)!;
    s = buyItem(s, 'guarantee', p.id);
    const q = findPerson(s, p.id);
    q.stage = 2;
    q.exp = 1e5 - 1;
    q.injury = 0;
    q.task = 'cultivate';
    s.pendingEvent = null;
    s = advanceMonth(s).state;
    expect(findPerson(s, p.id).realm).toBe(2);
    expect(findPerson(s, p.id).guaranteed).toBeUndefined();
  });

  it('续命丹 +30 年；灵根祝福让下一个孩子资质 ≥85', () => {
    let s = richSect();
    s.luck = 100;
    const p = living(s).find((q) => !isChild(q))!;
    const before = lifespanYears(p);
    s = buyItem(s, 'longevity', p.id);
    expect(lifespanYears(findPerson(s, p.id))).toBe(before + 30);

    s = buyItem(s, 'blessing');
    const births = s.stats.births;
    for (let i = 0; i < 600 && s.stats.births === births; i++) {
      s = autoManage(s);
      s = advanceMonth(s).state;
    }
    const child = s.people.filter((q) => q.bornMonth !== undefined).sort((a, b) => b.bornMonth! - a.bornMonth!)[0]!;
    expect(child.aptitude).toBeGreaterThanOrEqual(85);
    expect(s.blessNextBirth).toBe(false);
  });
});
