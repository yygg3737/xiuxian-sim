import { describe, expect, it } from 'vitest';
import {
  ActionError, advanceMonth, apprenticeBlocker, autoManage, castRoles, checkInvariants, deserialize, eventDef, findPerson,
  isChild, isManaged, living, newGame, resolveEvent, Rng, serialize, setAutoSettings, setPersonAuto, setRank, takeApprentice,
  cannotBuy,
} from '../src/core';
import type { GameState } from '../src/core';

function adultSect(seed = 11): GameState {
  const s = newGame({ seed });
  for (const p of s.people) p.ageMonths = Math.max(p.ageMonths, 20 * 12);
  return s;
}

describe('内门 / 外门', () => {
  it('开局掌门在内门，其余外门；外门默认托管', () => {
    const s = newGame({ seed: 3 });
    const leader = findPerson(s, s.leaderId!);
    expect(leader.rank).toBe('inner');
    expect(s.people.filter((p) => p.id !== leader.id).every((p) => p.rank === 'outer')).toBe(true);
    expect(isManaged(s, leader)).toBe(false);
    expect(s.people.filter((p) => p.id !== leader.id).every((p) => isManaged(s, p))).toBe(true);
  });

  it('提拔、贬谪；掌门不能贬', () => {
    let s = newGame({ seed: 3 });
    const d = s.people.find((p) => p.id !== s.leaderId)!;
    s = setRank(s, d.id, 'inner');
    expect(findPerson(s, d.id).rank).toBe('inner');
    expect(() => setRank(s, s.leaderId!, 'outer')).toThrow(ActionError);
  });

  it('掌门血脉出生即内门', () => {
    let s = adultSect(5);
    const leader = findPerson(s, s.leaderId!);
    const wife = s.people.find((p) => p.gender !== leader.gender && p.id !== leader.id)!;
    leader.spouseId = wife.id;
    wife.spouseId = leader.id;
    for (let i = 0; i < 600 && !s.people.some((p) => p.parentIds); i++) {
      s = advanceMonth(autoManage(s)).state;
    }
    const kid = s.people.find((p) => p.parentIds?.includes(leader.id));
    if (kid) expect(kid.rank).toBe('inner');
  });

  it('托管只动归托管的人：内门手动时不改他们的差事', () => {
    let s = adultSect();
    const leader = findPerson(s, s.leaderId!);
    leader.task = 'travel';
    s = autoManage(s, s.autoSettings);
    expect(findPerson(s, leader.id).task).toBe('travel');
    s = setPersonAuto(s, leader.id, true);
    expect(isManaged(s, findPerson(s, leader.id))).toBe(true);
    s = setAutoSettings(s, { outer: false });
    expect(isManaged(s, s.people.find((p) => p.rank === 'outer')!)).toBe(false);
  });
});

describe('收徒', () => {
  it('境界高的能收徒；掌门亲传入内门', () => {
    let s = adultSect();
    const leader = findPerson(s, s.leaderId!);
    const d = s.people.find((p) => p.id !== leader.id && !isChild(p))!;
    d.masterId = undefined;
    s = takeApprentice(s, leader.id, d.id);
    expect(findPerson(s, d.id).masterId).toBe(leader.id);
    expect(findPerson(s, d.id).rank).toBe('inner');
  });

  it('不能收境界不低于自己的人，也不能收师长', () => {
    const s = adultSect();
    const leader = findPerson(s, s.leaderId!);
    const d = s.people.find((p) => p.id !== leader.id)!;
    expect(apprenticeBlocker(s, d, leader)).not.toBeNull();
    d.realm = 2;
    leader.masterId = undefined;
    d.masterId = leader.id;
    leader.realm = 0;
    expect(apprenticeBlocker(s, d, leader)).toMatch(/师长/);
  });
});

describe('提亲远嫁', () => {
  it('答应后女弟子离开宗门、不算去世、不能复活', () => {
    let s = adultSect(21);
    s.resources.reputation = 50;
    s.luck = 999;
    const def = eventDef('proposal');
    const roles = castRoles(s, def, new Rng(1));
    expect(roles).not.toBeNull();
    s.pendingEvent = { id: 'proposal', roles: { ...roles!, L: s.leaderId! }, month: s.month };
    const deaths = s.stats.deaths;
    const stones = s.resources.spiritStones;
    s = resolveEvent(s, 0).state;
    const her = findPerson(s, roles!.A!);
    expect(her.alive).toBe(false);
    expect(her.departed).toBe('married');
    expect(s.stats.deaths).toBe(deaths);
    expect(s.resources.spiritStones).toBe(stones + 150);
    expect(living(s).some((p) => p.id === her.id)).toBe(false);
    expect(cannotBuy(s, 'revive')).toBe('族谱里还没有先人');
    expect(checkInvariants(deserialize(serialize(s)))).toEqual([]);
  });
});
