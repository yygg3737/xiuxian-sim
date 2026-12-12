import traitsJson from '../data/traits.json';
import { createPerson, living, realmLabel, uniqueName } from './person';
import { NAMES } from './data';
import type { Rng } from './rng';
import type { GameState, LogEntry, Person } from './types';

type Log = (e: Omit<LogEntry, 'month'>) => void;

export const ADULT_MONTHS = 18 * 12;
export const CHILD_MONTHS = 12 * 12;
/** 好感到这个值会自然结为道侣 */
export const LOVE_THRESHOLD = 60;
/** 好感跌到这个值结下仇怨 */
export const FEUD_THRESHOLD = -60;
const MAX_CHILDREN = 3;
const MAX_LIVING = 50;

export function relKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

export function affinity(s: GameState, a: number, b: number): number {
  return s.relations[relKey(a, b)] ?? 0;
}

export function addAffinity(s: GameState, a: number, b: number, d: number): number {
  const k = relKey(a, b);
  const v = Math.max(-100, Math.min(100, (s.relations[k] ?? 0) + d));
  if (Math.abs(v) < 0.5) delete s.relations[k];
  else s.relations[k] = v;
  return v;
}

const pairIn = (list: string[][], a: string, b: string) =>
  list.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

/** 性格相合相冲：每次相处的好感修正 */
export function traitAffinity(a: Person, b: Person): number {
  let d = 0;
  for (const ta of a.traits) {
    for (const tb of b.traits) {
      if (pairIn(traitsJson.clash, ta, tb)) d -= 1.5;
      else if (pairIn(traitsJson.like, ta, tb)) d += 1;
    }
  }
  if (a.traits.includes('温和') || b.traits.includes('温和')) d += 0.5;
  if (a.traits.includes('孤僻') || b.traits.includes('孤僻')) d *= 0.5;
  return d;
}

export function isChild(p: Person): boolean {
  return p.ageMonths < CHILD_MONTHS;
}

export function childrenOf(s: GameState, id: number): Person[] {
  return s.people.filter((p) => p.parentIds?.includes(id));
}

/** 此人是不是历任掌门本人或其后代 */
export function isLeaderBlood(s: GameState, p: Person): boolean {
  const leaders = new Set(s.leaders.map((l) => l.personId));
  const seen = new Set<number>();
  const walk = (q: Person | undefined): boolean => {
    if (!q || seen.has(q.id)) return false;
    seen.add(q.id);
    if (leaders.has(q.id)) return true;
    return (q.parentIds ?? []).some((id) => walk(s.people.find((x) => x.id === id)));
  };
  return walk(p);
}

export function apprenticesOf(s: GameState, id: number): Person[] {
  return s.people.filter((p) => p.alive && p.masterId === id);
}

/** 每月：每人和一个人相处，好感变化；三成时候找自己最亲近的人 */
export function monthlyInteractions(s: GameState, rng: Rng, log: Log): void {
  const pool = living(s).filter((p) => !isChild(p));
  if (pool.length < 2) return;
  for (const a of pool) {
    let b: Person | undefined;
    if (rng.chance(0.3)) b = closest(s, a, pool);
    if (!b || b.id === a.id) {
      b = rng.pick(pool);
      if (b.id === a.id) continue;
    }
    let d = rng.range(-2.5, 3) + traitAffinity(a, b);
    if (a.task === b.task) d += 1.5;
    if (a.masterId === b.id || b.masterId === a.id) d += 1;
    if (a.spouseId === b.id) d += 1.5;
    const before = affinity(s, a.id, b.id);
    const after = addAffinity(s, a.id, b.id, d);
    if (before > FEUD_THRESHOLD && after <= FEUD_THRESHOLD) onFeud(s, a, b, log);
    if (a.spouseId === b.id && before > -30 && after <= -30) divorce(s, a, b, log);
  }
  // 好感缓慢回归平淡
  for (const k of Object.keys(s.relations)) {
    const v = s.relations[k]! * 0.998;
    if (Math.abs(v) < 0.5) delete s.relations[k];
    else s.relations[k] = v;
  }
}

function closest(s: GameState, a: Person, pool: Person[]): Person | undefined {
  let best: Person | undefined;
  let bestV = 10;
  for (const p of pool) {
    if (p.id === a.id) continue;
    const v = affinity(s, a.id, p.id);
    if (v > bestV) {
      bestV = v;
      best = p;
    }
  }
  return best;
}

function onFeud(s: GameState, a: Person, b: Person, log: Log): void {
  const k = relKey(a.id, b.id);
  if (s.feuds.includes(k)) return;
  s.feuds.push(k);
  if (a.masterId === b.id || b.masterId === a.id) {
    const [master, apprentice] = a.masterId === b.id ? [b, a] : [a, b];
    apprentice.masterId = undefined;
    log({ kind: 'feud', text: `${apprentice.name}与师父${master.name}反目，断绝师徒名分。`, personId: apprentice.id });
  } else {
    log({ kind: 'feud', text: `${a.name}与${b.name}积怨已深，结下仇怨。`, personId: a.id });
  }
}

function divorce(s: GameState, a: Person, b: Person, log: Log): void {
  a.spouseId = undefined;
  b.spouseId = undefined;
  log({ kind: 'divorce', text: `${a.name}与${b.name}感情破裂，解除道侣之约。`, personId: a.id });
}

export function canMarry(a: Person, b: Person): boolean {
  return (
    a.alive && b.alive && a.id !== b.id && a.gender !== b.gender &&
    a.spouseId === undefined && b.spouseId === undefined &&
    a.ageMonths >= ADULT_MONTHS && b.ageMonths >= ADULT_MONTHS &&
    !isKin(a, b)
  );
}

/** 父母子女、同父母兄弟姐妹不能结为道侣 */
export function isKin(a: Person, b: Person): boolean {
  if (a.parentIds?.includes(b.id) || b.parentIds?.includes(a.id)) return true;
  if (a.parentIds && b.parentIds && a.parentIds.some((x) => b.parentIds!.includes(x))) return true;
  return false;
}

export function marry(s: GameState, a: Person, b: Person, log: Log, arranged: boolean): void {
  a.spouseId = b.id;
  b.spouseId = a.id;
  s.stats.marriages += 1;
  s.resources.reputation += 2;
  if (arranged) {
    addAffinity(s, a.id, b.id, -20);
    log({ kind: 'marriage', text: `掌门指婚，${a.name}与${b.name}结为道侣，两人心中各有芥蒂。`, personId: a.id });
  } else {
    log({ kind: 'marriage', text: `${a.name}与${b.name}情投意合，结为道侣。`, personId: a.id });
  }
}

/** 每月：好感够高的单身男女可能结为道侣 */
export function monthlyMarriages(s: GameState, rng: Rng, log: Log): void {
  for (const [k, v] of Object.entries(s.relations)) {
    if (v < LOVE_THRESHOLD) continue;
    const [x, y] = k.split('-').map(Number) as [number, number];
    const a = s.people.find((p) => p.id === x);
    const b = s.people.find((p) => p.id === y);
    if (a && b && canMarry(a, b) && rng.chance(0.04)) marry(s, a, b, log, false);
  }
}

/** 子女资质 = 父母平均 + 随机浮动，偶尔出天才或废柴 */
export function inheritAptitude(rng: Rng, father: Person, mother: Person): { aptitude: number; note: string } {
  const avg = (father.aptitude + mother.aptitude) / 2;
  const roll = rng.next();
  if (roll < 0.04) return { aptitude: Math.min(100, Math.round(avg + rng.range(25, 40))), note: '天生灵根出众，是个天才' };
  if (roll < 0.08) return { aptitude: Math.max(1, Math.round(avg - rng.range(25, 40))), note: '灵根驳杂，资质平庸' };
  return { aptitude: rng.bell(avg, 18, 1, 100), note: '' };
}

/** 每月：道侣可能生子 */
export function monthlyBirths(s: GameState, rng: Rng, log: Log): void {
  for (const mother of living(s)) {
    if (mother.gender !== 'F' || mother.spouseId === undefined) continue;
    if (living(s).length >= MAX_LIVING) return;
    const father = s.people.find((p) => p.id === mother.spouseId);
    if (!father?.alive) continue;
    const kids = s.people.filter((p) => p.parentIds?.[1] === mother.id && p.parentIds[0] === father.id).length;
    if (kids >= MAX_CHILDREN) continue;
    // 修为越高越难有子嗣
    const p = 0.012 / (1 + (mother.realm + father.realm) * 0.6);
    if (!rng.chance(p)) continue;

    const gender: 'M' | 'F' = rng.chance(0.5) ? 'M' : 'F';
    const surname = [...NAMES.surnames].sort((a, b) => b.length - a.length).find((x) => father.name.startsWith(x)) ?? father.name[0]!;
    let { aptitude, note } = inheritAptitude(rng, father, mother);
    if (s.blessNextBirth) {
      aptitude = Math.max(aptitude, rng.int(85, 98));
      note = '得灵根祝福，天生上等灵根';
      s.blessNextBirth = false;
    }
    const child = createPerson(rng, s.nextId++, s.month, {
      gender,
      ageMonths: 0,
      aptitude,
      comprehension: rng.bell((father.comprehension + mother.comprehension) / 2, 30, 1, 100),
      parentIds: [father.id, mother.id],
      bornMonth: s.month,
      generation: Math.max(father.generation, mother.generation) + 1,
      rank: isLeaderBlood(s, father) || isLeaderBlood(s, mother) ? 'inner' : 'outer',
    });
    child.name = uniqueName(s, rng, gender, surname);
    s.people.push(child);
    s.stats.births += 1;
    // 新一代出生（第一次出现这一代的人）给气运
    const newGen = !s.people.some((q) => q.id !== child.id && q.generation >= child.generation);
    addAffinity(s, child.id, father.id, 50);
    addAffinity(s, child.id, mother.id, 50);
    if (newGen) s.luck += 3;
    log({
      kind: 'birth',
      text: `${father.name}与${mother.name}喜得一${gender === 'M' ? '子' : '女'}，取名${child.name}（资质 ${aptitude}）${note ? '，' + note : ''}。${newGen ? `宗门第 ${child.generation} 代降生，气运 +3。` : ''}`,
      personId: child.id,
    });
  }
}

/** 孩子满 12 岁拜师：父母中境界高的、否则宗门里境界最高的 */
export function assignMasters(s: GameState, log: Log): void {
  for (const p of living(s)) {
    if (p.masterId !== undefined || p.ageMonths !== CHILD_MONTHS) continue;
    const master = pickMaster(s, p);
    if (!master) continue;
    p.masterId = master.id;
    addAffinity(s, p.id, master.id, 20);
    log({ kind: 'recruit', text: `${p.name}年满十二，拜${master.name}（${realmLabel(master)}）为师。`, personId: p.id });
  }
}

export function pickMaster(s: GameState, p: Person): Person | undefined {
  return living(s)
    .filter((m) => m.id !== p.id && m.realm >= 1 && !isChild(m) && apprenticesOf(s, m.id).length < 4)
    .sort((a, b) => b.realm - a.realm || apprenticesOf(s, a.id).length - apprenticesOf(s, b.id).length)[0];
}

/** 有人离世：道侣悲痛，重情者可能殉情 */
export function onDeath(s: GameState, dead: Person, rng: Rng, log: Log, kill: (p: Person, cause: string) => void): void {
  const spouse = dead.spouseId !== undefined ? s.people.find((p) => p.id === dead.spouseId) : undefined;
  // 师父过世后徒弟的 masterId 保留，关系图上还要连这条线；算加成时只看在世的师父
  if (!spouse?.alive) return;
  // 死者保留道侣记录给族谱用；在世的一方恢复单身
  spouse.spouseId = undefined;
  if (spouse.traits.includes('重情') && affinity(s, spouse.id, dead.id) > 50 && rng.chance(0.15)) {
    kill(spouse, `道侣${dead.name}离世，悲痛殉情`);
    return;
  }
  spouse.injury = Math.max(spouse.injury, rng.int(3, 12));
  log({ kind: 'death', text: `${spouse.name}痛失道侣，闭关不出（${spouse.injury} 个月）。`, personId: spouse.id });
}
