export type Task = 'cultivate' | 'gather' | 'alchemy' | 'guard' | 'travel';
export const TASKS: readonly Task[] = ['cultivate', 'gather', 'alchemy', 'guard', 'travel'];
export const TASK_NAMES: Record<Task, string> = {
  cultivate: '修炼',
  gather: '采药',
  alchemy: '炼丹',
  guard: '守山',
  travel: '外出历练',
};

export type BuildingId = 'practiceRoom' | 'herbGarden' | 'library';

export interface Person {
  id: number;
  name: string;
  gender: 'M' | 'F';
  ageMonths: number;
  /** 灵根资质 1–100：修炼速度、突破成功率 */
  aptitude: number;
  /** 悟性 1–100：突破成功率、炼丹产出 */
  comprehension: number;
  traits: string[];
  /** 0 炼气 1 筑基 2 金丹 3 元婴 */
  realm: number;
  /** 0 前期 1 中期 2 后期 */
  stage: number;
  /** 当前小阶段内的修为 */
  exp: number;
  /** 剩余受伤月数，>0 时不能修炼和派工 */
  injury: number;
  techniqueId: string;
  task: Task;
  alive: boolean;
  deathMonth?: number;
  deathCause?: string;
  joinedMonth: number;
  /** 第几代：开山一代为 1，子女为父母最大代数 + 1，招来的弟子算当时掌门的代数 */
  generation: number;
  /** 道侣 */
  spouseId?: number;
  /** [父, 母]，宗门内出生的才有 */
  parentIds?: [number, number];
  /** 师父 */
  masterId?: number;
  /** 出生在宗门内的月份 */
  bornMonth?: number;
}

export interface Resources {
  spiritStones: number;
  herbs: number;
  reputation: number;
}

export interface LogEntry {
  month: number;
  kind:
    | 'breakthrough' | 'stage' | 'fail' | 'death' | 'recruit' | 'leader' | 'build' | 'travel' | 'shortage' | 'gameover'
    | 'marriage' | 'birth' | 'feud' | 'divorce' | 'succession';
  text: string;
  personId?: number;
}

export interface LeaderTerm {
  personId: number;
  name: string;
  fromMonth: number;
  toMonth?: number;
}

export interface GameState {
  version: 2;
  seed: number;
  rngState: number;
  /** 从开局起经过的月数 */
  month: number;
  sectName: string;
  resources: Resources;
  buildings: Record<BuildingId, number>;
  people: Person[];
  nextId: number;
  leaderId: number | null;
  leaders: LeaderTerm[];
  /** 最近的日志（截断保存） */
  log: LogEntry[];
  gameOver: boolean;
  /** 掌门刚离世，等玩家选继任者；此时时间不推进 */
  pendingSuccession: boolean;
  /** 好感：键为 "小id-大id"，值 -100..100，没有的视为 0 */
  relations: Record<string, number>;
  /** 已经结下仇怨的两人（同样的键），避免重复记日志 */
  feuds: string[];
  stats: { breakthroughs: number; deaths: number; recruits: number; births: number; marriages: number };
}

export interface MonthReport {
  month: number;
  entries: LogEntry[];
  delta: Resources;
}
