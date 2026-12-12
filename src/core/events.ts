import eventsJson from '../data/events.json';
import { realm } from './data';
import { kill } from './death';
import { combatPower, createPerson, discipleCap, living, uniqueName } from './person';
import { addAffinity, affinity, canMarry, isChild, marry, pickMaster, relKey } from './relations';
import { Rng } from './rng';
import { cloneState } from './state';
import { marryOut } from './sect';
import type { GameState, LogEntry, Person } from './types';

type Log = (e: Omit<LogEntry, 'month'>) => void;

// ---------- 事件数据的类型 ----------
export type Effect =
  | { type: 'res'; stones?: number; herbs?: number; rep?: number; herbsPct?: number }
  | { type: 'exp'; who: string; amount: number }
  | { type: 'expAll'; amount: number }
  | { type: 'busy'; who: string; months: number }
  | { type: 'injury'; who: string; months: [number, number] }
  | { type: 'affinity'; a: string; b: string; amount: number }
  | { type: 'marry'; a: string; b: string }
  | { type: 'aptitude'; who: string; amount: number }
  | { type: 'trait'; who: string; add: string }
  | { type: 'luck'; amount: number }
  | { type: 'recruit'; count: number; aptitude: [number, number]; age: [number, number]; realm?: number }
  | { type: 'leave'; who: string; cause: string }
  | { type: 'marryOut'; who: string }
  | { type: 'chance'; p: number; stat?: string; then: Outcome; else: Outcome };

export interface Outcome {
  effects: Effect[];
  result: string;
}
export interface EventOption extends Outcome {
  label: string;
  requires?: { stones?: number; herbs?: number };
}
export interface EventDef {
  id: string;
  title: string;
  /** 角色名 → 选人规则，如 "stage2"、"pairLove.0" */
  roles: Record<string, string>;
  when?: { minRep?: number; building?: Record<string, number> };
  weight: number;
  text: string;
  options: EventOption[];
}

export const EVENTS: readonly EventDef[] = eventsJson as EventDef[];
export function eventDef(id: string): EventDef {
  const e = EVENTS.find((x) => x.id === id);
  if (!e) throw new Error(`unknown event ${id}`);
  return e;
}

/** 平均每月触发概率：约一年一件 */
const EVENT_CHANCE = 0.085;
/** 事件给的修为打折，避免事件把人堆上高境界 */
const EXP_SCALE = 0.5;
const COOLDOWN_MONTHS = 48;

// ---------- 选人 ----------
const adults = (s: GameState) => living(s).filter((p) => !isChild(p));
const free = (s: GameState) => adults(s).filter((p) => p.injury === 0);

function single(s: GameState, rule: string): Person[] {
  switch (rule) {
    case 'any': return free(s);
    case 'young': return free(s).filter((p) => p.ageMonths < 40 * 12);
    case 'stage2': return free(s).filter((p) => p.stage === 2);
    case 'highApt': return free(s).filter((p) => p.aptitude >= 72);
    case 'lowApt': return free(s).filter((p) => p.aptitude <= 35 && p.ageMonths < 60 * 12);
    case 'child': return living(s).filter((p) => isChild(p));
    case 'leader': return free(s).filter((p) => p.id === s.leaderId);
    case 'singleWoman':
      return free(s).filter((p) => p.gender === 'F' && p.spouseId === undefined && p.id !== s.leaderId && p.ageMonths >= 18 * 12);
    case 'strongest': {
      const sorted = free(s).sort((a, b) => combatPower(b) - combatPower(a));
      return sorted.slice(0, 1);
    }
    default: throw new Error(`unknown role rule ${rule}`);
  }
}

function pairs(s: GameState, rule: string): [Person, Person][] {
  const out: [Person, Person][] = [];
  const pool = free(s);
  if (rule === 'masterPair') {
    for (const a of pool) {
      const m = pool.find((x) => x.id === a.masterId);
      if (m) out.push([a, m]);
    }
    return out;
  }
  if (rule === 'couple') {
    for (const a of pool) {
      const b = pool.find((x) => x.id === a.spouseId);
      if (b && a.id < b.id) out.push([a, b]);
    }
    return out;
  }
  for (let i = 0; i < pool.length; i++) {
    for (let j = i + 1; j < pool.length; j++) {
      const a = pool[i]!, b = pool[j]!;
      const v = affinity(s, a.id, b.id);
      if (rule === 'pairLove' && v >= 35 && canMarry(a, b)) out.push([a, b]);
      else if (rule === 'pairFeud' && v <= -35) out.push([a, b]);
      else if (rule === 'pairFriend' && v >= 40 && a.gender === b.gender && a.spouseId !== b.id) out.push([a, b]);
    }
  }
  if (rule !== 'pairLove' && rule !== 'pairFeud' && rule !== 'pairFriend') throw new Error(`unknown pair rule ${rule}`);
  return out;
}

/** 给事件挑演员；挑不齐返回 null */
export function castRoles(s: GameState, def: EventDef, rng: Rng): Record<string, number> | null {
  const roles: Record<string, number> = {};
  const used = new Set<number>();
  const pairCache: Record<string, [Person, Person]> = {};
  for (const [name, rule] of Object.entries(def.roles)) {
    const [base, idx] = rule.split('.');
    if (idx !== undefined) {
      if (!pairCache[base!]) {
        const ps = pairs(s, base!).filter(([a, b]) => !used.has(a.id) && !used.has(b.id));
        if (ps.length === 0) return null;
        pairCache[base!] = rng.pick(ps);
      }
      const p = pairCache[base!]![Number(idx)]!;
      roles[name] = p.id;
      used.add(p.id);
    } else {
      const cands = single(s, base!).filter((p) => !used.has(p.id));
      if (cands.length === 0) return null;
      const p = rng.pick(cands);
      roles[name] = p.id;
      used.add(p.id);
    }
  }
  return roles;
}

function eligible(s: GameState, def: EventDef): boolean {
  if ((s.eventCooldowns[def.id] ?? 0) > s.month) return false;
  if (def.when?.minRep !== undefined && s.resources.reputation < def.when.minRep) return false;
  for (const [b, lvl] of Object.entries(def.when?.building ?? {})) {
    if ((s.buildings as Record<string, number>)[b]! < lvl) return false;
  }
  return true;
}

/** 每月调用：可能抽一件事件挂起，等玩家选择 */
export function maybeTriggerEvent(s: GameState, rng: Rng): void {
  if (s.pendingEvent || s.pendingSuccession || s.month < 6) return;
  if (!rng.chance(EVENT_CHANCE)) return;
  const pool = EVENTS.filter((e) => eligible(s, e));
  // 按权重抽，抽到演员凑不齐的就换一件，最多试 6 次
  for (let tries = 0; tries < 6 && pool.length > 0; tries++) {
    const total = pool.reduce((a, e) => a + e.weight, 0);
    let r = rng.next() * total;
    const idx = pool.findIndex((e) => (r -= e.weight) < 0);
    const def = pool[idx === -1 ? pool.length - 1 : idx]!;
    const roles = castRoles(s, def, rng);
    if (roles) {
      if (s.leaderId !== null) roles.L = s.leaderId;
      s.pendingEvent = { id: def.id, roles, month: s.month };
      s.eventCooldowns[def.id] = s.month + COOLDOWN_MONTHS;
      return;
    }
    pool.splice(pool.indexOf(def), 1);
  }
}

// ---------- 文本 ----------
export function renderText(s: GameState, text: string, roles: Record<string, number>): string {
  return text
    .replace(/\{sect\}/g, s.sectName)
    .replace(/\{(\w+)\}/g, (m, k: string) => {
      const id = roles[k];
      return id === undefined ? m : s.people.find((p) => p.id === id)?.name ?? m;
    });
}

export function canAfford(s: GameState, opt: EventOption): boolean {
  return (opt.requires?.stones ?? 0) <= s.resources.spiritStones && (opt.requires?.herbs ?? 0) <= s.resources.herbs;
}

// ---------- 结算 ----------
function statChance(s: GameState, base: number, stat: string | undefined, roles: Record<string, number>): number {
  if (!stat) return base;
  const [role, field] = stat.split('.');
  const p = s.people.find((x) => x.id === roles[role!]);
  if (!p) return base;
  let adj = 0;
  if (field === 'aptitude') adj = (p.aptitude - 50) / 200;
  else if (field === 'comprehension') adj = (p.comprehension - 50) / 200;
  else if (field === 'power') {
    const all = adults(s).map(combatPower);
    const avg = all.reduce((a, b) => a + b, 0) / Math.max(1, all.length);
    adj = Math.max(-0.25, Math.min(0.3, ((combatPower(p) - avg) / Math.max(1, avg)) * 0.15));
  }
  return Math.max(0.05, Math.min(0.95, base + adj));
}

function applyEffects(s: GameState, effects: Effect[], roles: Record<string, number>, rng: Rng, log: Log): string[] {
  const texts: string[] = [];
  const who = (k: string) => s.people.find((p) => p.id === roles[k] && p.alive);
  for (const e of effects) {
    switch (e.type) {
      case 'res': {
        const r = s.resources;
        r.spiritStones = Math.max(0, r.spiritStones + (e.stones ?? 0));
        r.herbs = Math.max(0, r.herbs + (e.herbs ?? 0));
        if (e.herbsPct) r.herbs = Math.max(0, r.herbs * (1 + e.herbsPct));
        r.reputation = Math.max(0, r.reputation + (e.rep ?? 0));
        break;
      }
      case 'exp': {
        const p = who(e.who);
        if (p) p.exp += realm(p.realm).expPerStage * e.amount * EXP_SCALE;
        break;
      }
      case 'expAll':
        for (const p of adults(s)) p.exp += realm(p.realm).expPerStage * e.amount * EXP_SCALE;
        break;
      case 'busy': {
        const p = who(e.who);
        if (p) {
          p.injury = Math.max(p.injury, e.months);
          p.busyKind = 'seclusion';
        }
        break;
      }
      case 'injury': {
        const p = who(e.who);
        if (p) {
          p.injury = Math.max(p.injury, rng.int(e.months[0], e.months[1]));
          p.busyKind = undefined;
        }
        break;
      }
      case 'affinity': {
        const a = who(e.a), b = who(e.b);
        if (a && b && a.id !== b.id) addAffinity(s, a.id, b.id, e.amount);
        break;
      }
      case 'marry': {
        const a = who(e.a), b = who(e.b);
        if (a && b && canMarry(a, b)) marry(s, a, b, log, false);
        break;
      }
      case 'aptitude': {
        const p = who(e.who);
        if (p) p.aptitude = Math.max(1, Math.min(100, p.aptitude + e.amount));
        break;
      }
      case 'trait': {
        const p = who(e.who);
        if (p && !p.traits.includes(e.add)) {
          p.traits.push(e.add);
          if (p.traits.length > 4) p.traits.shift();
        }
        break;
      }
      case 'luck':
        s.luck += e.amount;
        break;
      case 'recruit':
        for (let i = 0; i < e.count && living(s).length < Math.min(50, discipleCap(s) + 2); i++) {
          const np = createPerson(rng, s.nextId++, s.month, {
            aptitude: rng.int(e.aptitude[0], e.aptitude[1]),
            realm: e.realm ?? 0,
            generation: Math.max(1, s.leaders.length),
          });
          np.ageMonths = rng.int(e.age[0], e.age[1]) * 12 + rng.int(0, 11);
          np.name = uniqueName(s, rng, np.gender);
          if (!isChild(np)) {
            const m = pickMaster(s, np);
            if (m && m.realm > np.realm) np.masterId = m.id;
          }
          s.people.push(np);
          s.stats.recruits += 1;
          texts.push(`${np.name}（资质 ${np.aptitude}）入门`);
        }
        break;
      case 'leave': {
        const p = who(e.who);
        if (p) kill(s, p, e.cause, log, rng);
        break;
      }
      case 'marryOut': {
        const p = who(e.who);
        if (p) marryOut(s, p, log);
        break;
      }
      case 'chance': {
        const p = statChance(s, e.p, e.stat, roles);
        const branch = rng.chance(p) ? e.then : e.else;
        texts.push(renderText(s, branch.result, roles));
        texts.push(...applyEffects(s, branch.effects, roles, rng, log));
        break;
      }
    }
  }
  return texts;
}

/** 玩家为挂起的事件选一项，返回新状态和结果文字 */
export function resolveEvent(prev: GameState, optionIndex: number): { state: GameState; result: string } {
  if (!prev.pendingEvent) throw new Error('没有待处理的事件');
  const s = cloneState(prev);
  const pe = s.pendingEvent!;
  const def = eventDef(pe.id);
  const opt = def.options[optionIndex];
  if (!opt) throw new Error(`选项 ${optionIndex} 不存在`);
  if (!canAfford(s, opt)) throw new Error('资源不足');

  const rng = new Rng(s.rngState);
  const entries: LogEntry[] = [];
  const log: Log = (e) => entries.push({ month: s.month, ...e });
  const extra = applyEffects(s, opt.effects, pe.roles, rng, log);
  const result = [renderText(s, opt.result, pe.roles), ...extra].filter(Boolean).join(' ');
  s.rngState = rng.state;
  s.pendingEvent = null;
  s.stats.events += 1;
  s.log.push({ month: s.month, kind: 'event', text: `【${def.title}】${result}` }, ...entries);
  return { state: s, result };
}

/** 事件里两人是否已经结仇（给界面显示用） */
export function isFeud(s: GameState, a: number, b: number): boolean {
  return s.feuds.includes(relKey(a, b));
}
