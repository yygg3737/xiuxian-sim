import { Rng } from './rng';
import { createPerson } from './person';
import type { GameState } from './types';

export interface NewGameOptions {
  seed?: number;
  sectName?: string;
  startingDisciples?: number;
}

export function newGame(opts: NewGameOptions = {}): GameState {
  const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
  const rng = new Rng(seed);
  const s: GameState = {
    version: 1,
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
    stats: { breakthroughs: 0, deaths: 0, recruits: 0 },
  };

  // 开山掌门：已经是筑基，年纪偏大，制造第一次传代压力
  const founder = createPerson(rng, s.nextId++, 0, {
    realm: 1,
    stage: rng.int(0, 1),
    aptitude: rng.bell(65, 20, 40, 95),
  });
  founder.ageMonths = rng.int(140, 175) * 12;
  s.people.push(founder);
  s.leaderId = founder.id;
  s.leaders.push({ personId: founder.id, name: founder.name, fromMonth: 0 });

  const n = opts.startingDisciples ?? rng.int(6, 8);
  const disciples = Array.from({ length: n }, () => createPerson(rng, s.nextId++, 0));
  // 起始分工：资质最低的两人炼丹、一人采药，其余修炼，开局不至于很快断粮
  const byApt = [...disciples].sort((a, b) => a.aptitude - b.aptitude);
  byApt[0]!.task = 'alchemy';
  byApt[1]!.task = 'alchemy';
  byApt[2]!.task = 'gather';
  s.people.push(...disciples);

  s.rngState = rng.state;
  return s;
}

export function cloneState(s: GameState): GameState {
  return structuredClone(s);
}

export function serialize(s: GameState): string {
  return JSON.stringify(s);
}

export function deserialize(json: string): GameState {
  const s = JSON.parse(json) as GameState;
  if (s.version !== 1) throw new Error(`unsupported save version ${String(s.version)}`);
  return s;
}
