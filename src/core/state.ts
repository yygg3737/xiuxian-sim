import { Rng } from './rng';
import { createPerson, uniqueName } from './person';
import type { GameState } from './types';
import { isLeaderBlood, relKey } from './relations';
import type { AutoSettings } from './types';

export interface NewGameOptions {
  seed?: number;
  sectName?: string;
  startingDisciples?: number;
}

export function newGame(opts: NewGameOptions = {}): GameState {
  const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
  const rng = new Rng(seed);
  const s: GameState = {
    version: 4,
    seed,
    rngState: 0,
    month: 0,
    sectName: opts.sectName ?? '青云宗',
    resources: { spiritStones: 200, herbs: 20, reputation: 10 },
    buildings: { practiceRoom: 0, herbGarden: 1, library: 0 },
    people: [],
    nextId: 1,
    leaderId: null,
    leaders: [],
    log: [],
    gameOver: false,
    pendingSuccession: false,
    relations: {},
    feuds: [],
    stats: { breakthroughs: 0, deaths: 0, recruits: 0, births: 0, marriages: 0, events: 0, calamitiesWon: 0, calamitiesLost: 0 },
    pendingEvent: null,
    eventCooldowns: {},
    calamity: null,
    nextCalamityMonth: 0,
    luck: 0,
    shopBought: {},
    reviveGen: 0,
    blessNextBirth: false,
    wards: 0,
    repMilestones: [],
    autoSettings: defaultAutoSettings(),
  };

  // 开山掌门：已经是筑基，年纪偏大，制造第一次传代压力
  const founder = createPerson(rng, s.nextId++, 0, {
    realm: 1,
    stage: rng.int(0, 1),
    aptitude: rng.bell(65, 20, 40, 95),
  });
  founder.ageMonths = rng.int(140, 175) * 12;
  founder.rank = 'inner';
  s.people.push(founder);
  s.leaderId = founder.id;
  s.leaders.push({ personId: founder.id, name: founder.name, fromMonth: 0 });

  const n = opts.startingDisciples ?? rng.int(6, 8);
  const disciples: ReturnType<typeof createPerson>[] = [];
  for (let i = 0; i < n; i++) {
    const d = createPerson(rng, s.nextId++, 0);
    d.name = uniqueName({ ...s, people: [...s.people, ...disciples] }, rng, d.gender);
    disciples.push(d);
  }
  // 起始分工：资质最低的两人炼丹、一人采药，其余修炼，开局不至于很快断粮
  const byApt = [...disciples].sort((a, b) => a.aptitude - b.aptitude);
  byApt[0]!.task = 'alchemy';
  byApt[1]!.task = 'alchemy';
  byApt[2]!.task = 'gather';
  // 开局弟子都拜在开山掌门门下
  for (const d of disciples) {
    d.masterId = founder.id;
    s.relations[relKey(founder.id, d.id)] = 30;
  }
  s.people.push(...disciples);

  // 第一次兽潮预警在第 15–25 年之间
  s.nextCalamityMonth = rng.int(15, 25) * 12;
  s.rngState = rng.state;
  return s;
}

export function defaultAutoSettings(): AutoSettings {
  return { outer: true, inner: false, events: false, succession: false, calamity: true, shop: false, buildings: false };
}

export function cloneState(s: GameState): GameState {
  return structuredClone(s);
}

export function serialize(s: GameState): string {
  return JSON.stringify(s);
}

export function deserialize(json: string): GameState {
  const raw = JSON.parse(json) as Record<string, unknown>;
  // v1 → v2：补上关系与传代字段
  if (raw.version === 1) {
    raw.version = 2;
    raw.pendingSuccession = false;
    raw.relations = {};
    raw.feuds = [];
    const st = raw.stats as Record<string, number>;
    st.births = 0;
    st.marriages = 0;
  }
  // v2 → v3：补上事件、灾劫、商城字段
  if (raw.version === 2) {
    raw.version = 3;
    Object.assign(raw, {
      pendingEvent: null, eventCooldowns: {}, calamity: null, nextCalamityMonth: (raw.month as number) + 15 * 12,
      luck: 0, shopBought: {}, reviveGen: 0, blessNextBirth: false, wards: 0, repMilestones: [],
    });
    Object.assign(raw.stats as object, { events: 0, calamitiesWon: 0, calamitiesLost: 0 });
  }
  // v3 → v4：内门 / 外门、托管设置；掌门本人和血脉算内门，其余外门
  if (raw.version === 3) {
    raw.version = 4;
    const st = raw as unknown as GameState;
    st.autoSettings = defaultAutoSettings();
    for (const p of st.people) p.rank = 'outer';
    for (const p of st.people) if (isLeaderBlood(st, p)) p.rank = 'inner';
  }
  if (raw.version !== 4) throw new Error(`unsupported save version ${String(raw.version)}`);
  return raw as unknown as GameState;
}
