import { describe, expect, it } from 'vitest';
import {
  ActionError, advanceMonth, advanceMonths, assignTask, autoManage, checkInvariants, deserialize,
  living, newGame, serialize, setTechnique, upgradeBuilding,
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

  it('寿元到了一定会死，并触发掌门继任', () => {
    let s = newGame({ seed: 5 });
    const leader = s.people.find((p) => p.id === s.leaderId)!;
    leader.ageMonths = 220 * 12 - 1; // 筑基寿元 220 年
    leader.realm = 1;
    s = advanceMonth(s).state;
    expect(s.people.find((p) => p.id === leader.id)!.alive).toBe(false);
    expect(s.leaderId).not.toBe(leader.id);
    expect(s.leaders.length).toBe(2);
  });

  it('所有人死光则游戏结束', () => {
    let s = newGame({ seed: 5 });
    for (const p of s.people) p.ageMonths = 120 * 12 + 5;
    for (const p of s.people) p.realm = 0;
    s = advanceMonth(s).state;
    expect(s.gameOver).toBe(true);
    expect(living(s)).toEqual([]);
  });
});

describe('玩家操作', () => {
  it('派工生效且不改原状态', () => {
    const s = newGame({ seed: 2 });
    const id = s.people[1]!.id;
    const s2 = assignTask(s, id, 'alchemy');
    expect(s2.people[1]!.task).toBe('alchemy');
    expect(s.people[1]!.task).toBe('cultivate');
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
