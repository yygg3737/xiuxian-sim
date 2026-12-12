import { REALMS, realm, technique } from './data';
import { Rng } from './rng';
import { cloneState } from './state';
import { createPerson, discipleCap, lifespanMonths, living, realmLabel } from './person';
import type { GameState, LogEntry, MonthReport, Person, Resources } from './types';

const LOG_KEEP = 300;

/** 推进一个月。纯函数：输入旧状态，返回新状态和月报，不修改输入。 */
export function advanceMonth(prev: GameState): { state: GameState; report: MonthReport } {
  const s = cloneState(prev);
  const entries: LogEntry[] = [];
  if (s.gameOver) return { state: s, report: { month: s.month, entries, delta: zeroRes() } };

  const rng = new Rng(s.rngState);
  const before = { ...s.resources };
  const log = (e: Omit<LogEntry, 'month'>) => entries.push({ month: s.month, ...e });

  s.month += 1;

  // 1. 建筑产出
  s.resources.herbs += 2 * s.buildings.herbGarden;

  // 2. 每位弟子：年龄、伤势、派工、修炼
  for (const p of living(s)) {
    p.ageMonths += 1;
    if (p.injury > 0) {
      p.injury -= 1;
      continue;
    }
    doTask(s, p, rng, log);
  }

  // 3. 维持开销：每人每月 0.5 灵石（不够时记一次短缺）
  const upkeep = living(s).length * 0.5;
  s.resources.spiritStones -= upkeep;
  if (s.resources.spiritStones < 0) s.resources.spiritStones = 0;
  // 只在刚耗尽的那个月记一次，不然日志会被刷屏
  if (s.resources.spiritStones < 1 && before.spiritStones >= 1) {
    log({ kind: 'shortage', text: '灵石耗尽！修炼效果减半，派人去炼丹吧。' });
  }

  // 4. 声望缓慢回落（防止无限增长），灵药会腐坏（上限随药园等级）
  s.resources.reputation *= 0.995;
  const herbCap = 100 + 50 * s.buildings.herbGarden;
  if (s.resources.herbs > herbCap) s.resources.herbs = herbCap;

  // 5. 寿元
  for (const p of living(s)) {
    const life = lifespanMonths(p);
    const ratio = p.ageMonths / life;
    // 过了寿元八成开始有概率老死，到寿元必死
    const dies = ratio >= 1 || (ratio > 0.8 && rng.chance(((ratio - 0.8) / 0.2) ** 3 / 24));
    if (dies) kill(s, p, '寿元耗尽，坐化', log);
  }

  // 6. 每年一次招收弟子
  if (s.month % 12 === 0) recruit(s, rng, log);

  // 7. 掌门继任
  ensureLeader(s, log);

  s.rngState = rng.state;
  s.log.push(...entries);
  if (s.log.length > LOG_KEEP) s.log.splice(0, s.log.length - LOG_KEEP);

  const delta: Resources = {
    spiritStones: s.resources.spiritStones - before.spiritStones,
    herbs: s.resources.herbs - before.herbs,
    reputation: s.resources.reputation - before.reputation,
  };
  return { state: s, report: { month: s.month, entries, delta } };
}

export function advanceMonths(s: GameState, n: number): { state: GameState; reports: MonthReport[] } {
  const reports: MonthReport[] = [];
  let cur = s;
  for (let i = 0; i < n && !cur.gameOver; i++) {
    const r = advanceMonth(cur);
    cur = r.state;
    reports.push(r.report);
  }
  return { state: cur, reports };
}

type Log = (e: Omit<LogEntry, 'month'>) => void;

function zeroRes(): Resources {
  return { spiritStones: 0, herbs: 0, reputation: 0 };
}

/** 每月修为：资质 50 约 1 点/月，资质 100 约 2 点/月 */
export function monthlyExp(s: GameState, p: Person): number {
  const apt = 0.4 + p.aptitude / 50 * 0.6; // 资质 50 → 1.0，100 → 1.6，5 → 0.46
  const tech = technique(p.techniqueId).speed;
  const room = 1 + 0.1 * s.buildings.practiceRoom;
  return apt * tech * room;
}

function doTask(s: GameState, p: Person, rng: Rng, log: Log): void {
  const r = s.resources;
  switch (p.task) {
    case 'cultivate': {
      // 修炼要吃灵石；吃不上只有一半效果
      const cost = realm(p.realm).upkeep;
      let mult = 1;
      if (r.spiritStones >= cost) r.spiritStones -= cost;
      else mult = 0.5;
      gainExp(s, p, monthlyExp(s, p) * mult, rng, log);
      break;
    }
    case 'gather':
      r.herbs += rng.range(1, 3) * (1 + p.realm * 0.5);
      gainExp(s, p, monthlyExp(s, p) * 0.2, rng, log);
      break;
    case 'alchemy': {
      const use = Math.min(3, r.herbs);
      r.herbs -= use;
      r.spiritStones += use * 3 * (0.6 + p.comprehension / 100) * (1 + p.realm * 0.3);
      gainExp(s, p, monthlyExp(s, p) * 0.2, rng, log);
      break;
    }
    case 'guard':
      r.reputation += 0.15 + p.realm * 0.1;
      gainExp(s, p, monthlyExp(s, p) * 0.3, rng, log);
      break;
    case 'travel': {
      gainExp(s, p, monthlyExp(s, p) * rng.range(0.4, 1.2), rng, log);
      r.reputation += 0.2 + p.realm * 0.1;
      const roll = rng.next();
      if (roll < 0.06) {
        const found = rng.int(10, 40) * (1 + p.realm);
        r.spiritStones += found;
        log({ kind: 'travel', text: `${p.name}外出历练，带回 ${found} 块灵石。`, personId: p.id });
      } else if (roll < 0.1) {
        p.injury = rng.int(2, 8);
        log({ kind: 'travel', text: `${p.name}历练中遭遇妖兽，负伤而归（${p.injury} 个月）。`, personId: p.id });
      } else if (roll < 0.1 + (p.realm === 0 ? 0.004 : 0.001)) {
        kill(s, p, '外出历练时陨落', log);
      }
      break;
    }
  }
}

function gainExp(s: GameState, p: Person, amount: number, rng: Rng, log: Log): void {
  if (!p.alive) return;
  p.exp += amount;
  const need = realm(p.realm).expPerStage;
  if (p.exp < need) return;

  if (p.stage < 2) {
    p.exp -= need;
    p.stage += 1;
    log({ kind: 'stage', text: `${p.name}修为精进，到了${realmLabel(p)}。`, personId: p.id });
    return;
  }
  if (p.realm >= REALMS.length - 1) {
    p.exp = need; // 第一版元婴后期封顶
    return;
  }
  attemptBreakthrough(s, p, rng, log);
}

export function breakthroughChance(p: Person): number {
  const next = realm(p.realm + 1);
  const c =
    next.breakthroughBase +
    (p.aptitude - 50) / 250 +
    (p.comprehension - 50) / 400 +
    technique(p.techniqueId).stability;
  return Math.min(0.95, Math.max(0.05, c));
}

function attemptBreakthrough(s: GameState, p: Person, rng: Rng, log: Log): void {
  const from = realm(p.realm).name;
  if (rng.chance(breakthroughChance(p))) {
    p.realm += 1;
    p.stage = 0;
    p.exp = 0;
    s.stats.breakthroughs += 1;
    s.resources.reputation += 5 * p.realm;
    log({ kind: 'breakthrough', text: `${p.name}突破成功，由${from}踏入${realm(p.realm).name}！`, personId: p.id });
    return;
  }
  const need = realm(p.realm).expPerStage;
  if (rng.chance(0.06)) {
    // 走火入魔：大部分人跌落一个小阶段并重伤，少数当场身死
    if (rng.chance(0.3)) {
      kill(s, p, `冲击${realm(p.realm + 1).name}时走火入魔`, log);
      return;
    }
    p.stage = 1;
    p.exp = 0;
    p.injury = rng.int(24, 60);
    log({ kind: 'fail', text: `${p.name}冲击${realm(p.realm + 1).name}时走火入魔，修为跌落，重伤 ${p.injury} 个月。`, personId: p.id });
    return;
  }
  // 普通失败：后期修为散尽，需重新积累一整个小阶段
  p.exp = need * 0.1;
  p.injury = rng.int(3, 12);
  log({ kind: 'fail', text: `${p.name}冲击${realm(p.realm + 1).name}失败，受伤 ${p.injury} 个月。`, personId: p.id });
}

function kill(s: GameState, p: Person, cause: string, log: Log): void {
  if (!p.alive) return;
  p.alive = false;
  p.deathMonth = s.month;
  p.deathCause = cause;
  s.stats.deaths += 1;
  log({ kind: 'death', text: `${p.name}（${realmLabel(p)}，${Math.floor(p.ageMonths / 12)} 岁）${cause}。`, personId: p.id });
}

function recruit(s: GameState, rng: Rng, log: Log): void {
  const cap = discipleCap(s);
  const alive = living(s).length;
  if (alive >= cap) return;
  const p = Math.min(0.9, 0.35 + s.resources.reputation / 200);
  const n = rng.chance(p) ? rng.int(1, s.resources.reputation > 100 ? 3 : 2) : 0;
  for (let i = 0; i < n && living(s).length < cap; i++) {
    const np = createPerson(rng, s.nextId++, s.month);
    np.ageMonths = rng.int(10, 18) * 12;
    np.generation = currentGeneration(s);
    s.people.push(np);
    s.stats.recruits += 1;
    log({ kind: 'recruit', text: `${np.name}（资质 ${np.aptitude}）拜入山门。`, personId: np.id });
  }
}

function currentGeneration(s: GameState): number {
  return Math.max(1, s.leaders.length);
}

/** 默认继任规则：境界最高者，同境界看修为、再看资质。界面版会让玩家自己选。 */
export function defaultSuccessor(s: GameState): Person | undefined {
  return living(s).sort(
    (a, b) => b.realm - a.realm || b.stage - a.stage || b.exp - a.exp || b.aptitude - a.aptitude,
  )[0];
}

function ensureLeader(s: GameState, log: Log): void {
  const cur = s.leaderId == null ? undefined : s.people.find((p) => p.id === s.leaderId);
  if (cur?.alive) return;
  const term = s.leaders[s.leaders.length - 1];
  if (term && term.toMonth === undefined) term.toMonth = s.month;

  const next = defaultSuccessor(s);
  if (!next) {
    s.leaderId = null;
    s.gameOver = true;
    log({ kind: 'gameover', text: `${s.sectName}最后一名弟子离世，宗门断代。` });
    return;
  }
  s.leaderId = next.id;
  s.leaders.push({ personId: next.id, name: next.name, fromMonth: s.month });
  log({ kind: 'leader', text: `${next.name}（${realmLabel(next)}）继任第 ${s.leaders.length} 代掌门。`, personId: next.id });
}
