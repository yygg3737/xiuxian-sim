import { describe, expect, it } from 'vitest';
import {
  ActionError, advanceMonth, advanceMonths, affinity, arrangeMarriage, assignTask, autoManage, canMarry, checkInvariants,
  chooseSuccessor, resolveEvent, deserialize, findPerson, living, newGame, serialize, setTechnique, successorCandidates, upgradeBuilding,
} from '../src/core';
import type { GameState } from '../src/core';

function runAuto(seed: number, months: number): GameState {
  let s = newGame({ seed });
  for (let m = 0; m < months && !s.gameOver; m++) {
    s = advanceMonth(autoManage(s)).state;
    const errs = checkInvariants(s);
    if (errs.length) throw new Error(`seed ${seed} month ${s.month}: ${errs.join('; ')}`);
  }
  return s;
}

describe('开局', () => {
  it('有一位在世掌门和 6–8 名弟子', () => {
    const s = newGame({ seed: 1 });
    expect(s.people.length).toBeGreaterThanOrEqual(7);
    expect(s.people.length).toBeLessThanOrEqual(9);
    expect(s.people.find((p) => p.id === s.leaderId)?.alive).toBe(true);
    expect(checkInvariants(s)).toEqual([]);
  });
});

describe('推进', () => {
  it('同一种子结果完全相同（可复现）', () => {
    expect(serialize(runAuto(7, 600))).toBe(serialize(runAuto(7, 600)));
  });

  it('不修改输入状态（纯函数）', () => {
    const s = newGame({ seed: 3 });
    const before = serialize(s);
    advanceMonths(s, 24);
    expect(serialize(s)).toBe(before);
  });

  it('存档读档后接着跑，结果和不中断一致', () => {
    const a = advanceMonths(newGame({ seed: 9 }), 120).state;
    const b = deserialize(serialize(a));
    expect(serialize(advanceMonths(a, 120).state)).toBe(serialize(advanceMonths(b, 120).state));
  });

  it('掌门寿尽后进入选掌门状态，时间停住，选完继续', () => {
    let s = newGame({ seed: 5 });
    const leader = s.people.find((p) => p.id === s.leaderId)!;
    leader.ageMonths = 220 * 12 - 1; // 筑基寿元 220 年
    leader.realm = 1;
    s = advanceMonth(s).state;
    expect(s.people.find((p) => p.id === leader.id)!.alive).toBe(false);
    expect(s.pendingSuccession).toBe(true);
    expect(s.leaderId).toBeNull();
    expect(checkInvariants(s)).toEqual([]);

    const month = s.month;
    expect(advanceMonth(s).state.month).toBe(month); // 不选就不走

    const pick = successorCandidates(s).at(-1)!; // 故意选排最后的人
    s = chooseSuccessor(s, pick.id);
    expect(s.leaderId).toBe(pick.id);
    expect(s.pendingSuccession).toBe(false);
    expect(s.leaders.length).toBe(2);
    expect(advanceMonth(s).state.month).toBe(month + 1);
  });

  it('所有人死光则游戏结束', () => {
    let s = newGame({ seed: 5 });
    for (const p of s.people) p.ageMonths = 120 * 12 + 5;
    for (const p of s.people) p.realm = 0;
    s = advanceMonth(s).state;
    expect(s.gameOver).toBe(true);
    expect(living(s)).toEqual([]);
  });

  it('v1 存档能读进来', () => {
    const s = newGame({ seed: 4 }) as unknown as Record<string, unknown>;
    const v1: Record<string, unknown> = { ...s, version: 1 };
    delete v1.relations; delete v1.feuds; delete v1.pendingSuccession;
    const loaded = deserialize(JSON.stringify(v1));
    expect(loaded.version).toBe(4);
    expect(loaded.autoSettings.outer).toBe(true);
    expect(loaded.people.find((p) => p.id === loaded.leaderId)!.rank).toBe('inner');
    expect(loaded.pendingEvent).toBeNull();
    expect(loaded.relations).toEqual({});
    expect(advanceMonths(loaded, 5).state.month).toBe(5); // 前 6 个月不出事件
  });
});

describe('关系与传代', () => {
  function adults(seed: number) {
    const s = newGame({ seed });
    for (const p of s.people) p.ageMonths = Math.max(p.ageMonths, 20 * 12);
    const m = s.people.find((p) => p.gender === 'M' && p.id !== s.leaderId)!;
    const f = s.people.find((p) => p.gender === 'F' && p.id !== s.leaderId)!;
    return { s, m, f };
  }

  it('指婚：结为道侣，好感 -20；已有道侣不能再指', () => {
    const { s, m, f } = adults(8);
    const before = affinity(s, m.id, f.id);
    const s2 = arrangeMarriage(s, m.id, f.id);
    expect(findPerson(s2, m.id).spouseId).toBe(f.id);
    expect(findPerson(s2, f.id).spouseId).toBe(m.id);
    expect(affinity(s2, m.id, f.id)).toBeCloseTo(before - 20);
    expect(() => arrangeMarriage(s2, m.id, f.id)).toThrow(ActionError);
  });

  it('道侣生子：子女有父母、代数 +1，资质在父母附近', () => {
    const { s, m, f } = adults(8);
    m.aptitude = 90;
    f.aptitude = 80;
    let cur = arrangeMarriage(s, m.id, f.id);
    let child;
    for (let i = 0; i < 600 && !child; i++) {
      cur = advanceMonth(cur).state;
      if (cur.pendingSuccession) cur = chooseSuccessor(cur, successorCandidates(cur)[0]!.id);
      if (cur.pendingEvent) cur = resolveEvent(cur, cur.pendingEvent.id === 'pill_merchant' ? 1 : 0).state;
      child = cur.people.find((p) => p.parentIds?.[0] === m.id);
    }
    expect(child).toBeDefined();
    expect(child!.parentIds).toEqual([m.id, f.id]);
    expect(child!.generation).toBe(Math.max(m.generation, f.generation) + 1);
    expect(child!.aptitude).toBeGreaterThan(40);
    expect(() => assignTask(cur, child!.id, 'alchemy')).toThrow(ActionError); // 孩子不能派工
  });

  it('血亲不能结为道侣', () => {
    const { s, m, f } = adults(8);
    const kid = { ...f, id: 999, parentIds: [m.id, 0] as [number, number], spouseId: undefined };
    expect(canMarry(m, kid)).toBe(false);
  });

  it('道侣离世后在世一方恢复单身', () => {
    const { s, m, f } = adults(8);
    let cur = arrangeMarriage(s, m.id, f.id);
    findPerson(cur, m.id).ageMonths = 120 * 12 + 1;
    findPerson(cur, m.id).realm = 0;
    cur = advanceMonth(cur).state;
    expect(findPerson(cur, m.id).alive).toBe(false);
    const widow = findPerson(cur, f.id);
    if (widow.alive) expect(widow.spouseId).toBeUndefined();
    expect(checkInvariants(cur)).toEqual([]);
  });

  it('200 年里能自然结出道侣、生出第二代', () => {
    const s = runAuto(42, 200 * 12);
    expect(s.stats.marriages).toBeGreaterThan(3);
    expect(s.stats.births).toBeGreaterThan(3);
    expect(Math.max(...s.people.map((p) => p.generation))).toBeGreaterThanOrEqual(2);
  });
});

describe('玩家操作', () => {
  it('派工生效且不改原状态', () => {
    const s = newGame({ seed: 2 });
    const p = s.people.find((x) => x.task === 'cultivate')!;
    const s2 = assignTask(s, p.id, 'alchemy');
    expect(findPerson(s2, p.id).task).toBe('alchemy');
    expect(findPerson(s, p.id).task).toBe('cultivate');
  });

  it('未解锁功法、灵石不足会报错', () => {
    const s = newGame({ seed: 2 });
    expect(() => setTechnique(s, s.people[1]!.id, 'lieyang')).toThrow(ActionError);
    s.resources.spiritStones = 0;
    expect(() => upgradeBuilding(s, 'library')).toThrow(ActionError);
  });

  it('藏经阁升级后解锁玄龟诀', () => {
    const s = newGame({ seed: 2 });
    s.resources.spiritStones = 1000;
    const s2 = upgradeBuilding(s, 'library');
    expect(setTechnique(s2, s2.people[1]!.id, 'xuangui').people[1]!.techniqueId).toBe('xuangui');
  });
});

describe('M1 验收：自动跑 200 年不报错，数值不爆', () => {
  for (let seed = 100; seed < 120; seed++) {
    it(`种子 ${seed}`, () => {
      const s = runAuto(seed, 200 * 12);
      expect(s.resources.spiritStones).toBeLessThan(5000);
      expect(s.leaders.length).toBeGreaterThanOrEqual(2); // 200 年内至少传位一次
    });
  }
});

describe('不托管时的经济', () => {
  it('按开局分工放着不管，灵石耗尽只记一次而不是每月刷屏', () => {
    const { state, reports } = advanceMonths(newGame({ seed: 11 }), 50 * 12);
    const shortages = reports.flatMap((r) => r.entries).filter((e) => e.kind === 'shortage').length;
    expect(shortages).toBeLessThan(15);
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('名字', () => {
  it('200 年里在世的人不重名', () => {
    const s = runAuto(42, 200 * 12);
    const names = living(s).map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
  });
});
