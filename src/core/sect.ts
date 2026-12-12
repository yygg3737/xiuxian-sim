// 内门 / 外门、收徒、远嫁、单独托管
import { cloneState } from './state';
import { findPerson, realmLabel } from './person';
import { addAffinity, isChild } from './relations';
import { ActionError } from './actions';
import type { AutoSettings, GameState, LogEntry, Person, Rank } from './types';

/** 手动收徒的上限（开山掌门开局就有 6–8 个徒弟） */
const MAX_APPRENTICES = 8;

/** 还在宗门里、能操作的人 */
export function inSect(p: Person): boolean {
  return p.alive && !p.departed;
}

/** 这人的差事和功法是否由托管安排 */
export function isManaged(s: GameState, p: Person): boolean {
  if (!inSect(p)) return false;
  return !!p.auto || (p.rank === 'inner' ? s.autoSettings.inner : s.autoSettings.outer);
}

export function setRank(prev: GameState, id: number, rank: Rank): GameState {
  const s = cloneState(prev);
  const p = findPerson(s, id);
  if (!inSect(p)) throw new ActionError(`${p.name}已不在宗门`);
  if (rank === 'outer' && p.id === s.leaderId) throw new ActionError('掌门不能贬为外门');
  if (p.rank === rank) return prev;
  p.rank = rank;
  s.log.push({
    month: s.month, kind: 'succession', personId: p.id,
    text: rank === 'inner' ? `${p.name}被提拔为内门弟子。` : `${p.name}被贬为外门弟子。`,
  });
  return s;
}

export function setPersonAuto(prev: GameState, id: number, auto: boolean): GameState {
  const s = cloneState(prev);
  const p = findPerson(s, id);
  if (auto) p.auto = true;
  else delete p.auto;
  return s;
}

export function setAutoSettings(prev: GameState, patch: Partial<AutoSettings>): GameState {
  const s = cloneState(prev);
  s.autoSettings = { ...s.autoSettings, ...patch };
  return s;
}

/** 收徒不成的原因；可以收返回 null */
export function apprenticeBlocker(s: GameState, master: Person, d: Person): string | null {
  if (!inSect(master) || !inSect(d)) return '已不在宗门';
  if (master.id === d.id) return '不能拜自己为师';
  if (isChild(master)) return `${master.name}年纪尚幼`;
  if (isChild(d)) return `${d.name}还不满十二岁`;
  if (d.masterId === master.id) return `已是${master.name}的徒弟`;
  if (master.realm <= d.realm) return `${master.name}境界不高于${d.name}`;
  if (master.spouseId === d.id) return '道侣不能拜师';
  // 不能收自己的师父、师祖为徒
  let q: Person | undefined = master;
  const seen = new Set<number>();
  while (q?.masterId !== undefined && !seen.has(q.id)) {
    seen.add(q.id);
    if (q.masterId === d.id) return `${d.name}是${master.name}的师长`;
    q = s.people.find((x) => x.id === q!.masterId);
  }
  const n = s.people.filter((x) => inSect(x) && x.masterId === master.id).length;
  if (n >= MAX_APPRENTICES) return `${master.name}已有 ${n} 个徒弟，收不下了`;
  return null;
}

export function takeApprentice(prev: GameState, masterId: number, discipleId: number): GameState {
  const s = cloneState(prev);
  const m = findPerson(s, masterId);
  const d = findPerson(s, discipleId);
  const why = apprenticeBlocker(s, m, d);
  if (why) throw new ActionError(why);
  d.masterId = m.id;
  addAffinity(s, m.id, d.id, 15);
  let text = `${d.name}拜${m.name}（${realmLabel(m)}）为师。`;
  if (m.id === s.leaderId && d.rank !== 'inner') {
    d.rank = 'inner';
    text += `身为掌门亲传，入内门。`;
  }
  s.log.push({ month: s.month, kind: 'recruit', text, personId: d.id });
  return s;
}

/** 远嫁他宗：从此不是宗门弟子，不能操作，也不算去世 */
export function marryOut(s: GameState, p: Person, log: (e: Omit<LogEntry, 'month'>) => void): void {
  if (!inSect(p)) return;
  p.alive = false;
  p.departed = 'married';
  p.deathMonth = s.month;
  p.injury = 0;
  if (p.spouseId !== undefined) {
    const sp = s.people.find((x) => x.id === p.spouseId);
    if (sp?.spouseId === p.id) sp.spouseId = undefined;
  }
  log({ kind: 'marriage', text: `${p.name}远嫁他宗，从此不再是本门弟子。`, personId: p.id });
}
