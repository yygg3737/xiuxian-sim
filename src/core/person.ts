import { NAMES, realm, technique, STAGE_NAMES } from './data';
import type { GameState, Person } from './types';
import { Rng } from './rng';

export function createPerson(rng: Rng, id: number, month: number, opts: Partial<Person> = {}): Person {
  const gender: 'M' | 'F' = rng.chance(0.5) ? 'M' : 'F';
  const g = opts.gender ?? gender;
  const name = rng.pick(NAMES.surnames) + rng.pick(g === 'M' ? NAMES.givenM : NAMES.givenF);
  const traits: string[] = [];
  const nTraits = rng.int(2, 3);
  while (traits.length < nTraits) {
    const t = rng.pick(NAMES.traits);
    if (!traits.includes(t)) traits.push(t);
  }
  return {
    id,
    name,
    gender: g,
    ageMonths: rng.int(12, 25) * 12 + rng.int(0, 11),
    aptitude: rng.bell(50, 40, 5, 100),
    comprehension: rng.bell(50, 40, 5, 100),
    traits,
    realm: 0,
    stage: 0,
    exp: 0,
    injury: 0,
    techniqueId: 'jifeng',
    task: 'cultivate',
    alive: true,
    joinedMonth: month,
    generation: 1,
    rank: 'outer',
    ...opts,
  };
}

/** 取一个不重名的名字：先避开所有人（含已故），实在不行只避开在世者 */
export function uniqueName(s: GameState, rng: Rng, gender: 'M' | 'F', surname?: string): string {
  const given = gender === 'M' ? NAMES.givenM : NAMES.givenF;
  const make = () => (surname ?? rng.pick(NAMES.surnames)) + rng.pick(given);
  const all = new Set(s.people.map((p) => p.name));
  const alive = new Set(s.people.filter((p) => p.alive).map((p) => p.name));
  for (let i = 0; i < 40; i++) {
    const n = make();
    if (!all.has(n)) return n;
  }
  for (let i = 0; i < 40; i++) {
    const n = make();
    if (!alive.has(n)) return n;
  }
  return make();
}

export function ageYears(p: Person): number {
  return Math.floor(p.ageMonths / 12);
}

export function lifespanYears(p: Person): number {
  return realm(p.realm).lifespanYears + (p.bonusLifespanYears ?? 0);
}

export function lifespanMonths(p: Person): number {
  return lifespanYears(p) * 12;
}

export function realmLabel(p: Person): string {
  return realm(p.realm).name + STAGE_NAMES[p.stage];
}

/** 战力：给 M4 的灾劫和敌宗结算用 */
export function combatPower(p: Person): number {
  if (!p.alive) return 0;
  const tier = p.realm * 3 + p.stage + 1;
  const injured = p.injury > 0 ? 0.5 : 1;
  return tier * tier * technique(p.techniqueId).power * injured;
}

export function living(s: GameState): Person[] {
  return s.people.filter((p) => p.alive);
}

export function findPerson(s: GameState, id: number): Person {
  const p = s.people.find((x) => x.id === id);
  if (!p) throw new Error(`no person ${id}`);
  return p;
}

/** 弟子上限：20 人，随声望增加，最多 50 */
export function discipleCap(s: GameState): number {
  return Math.min(50, 20 + Math.floor(s.resources.reputation / 50));
}
