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
  /** 第几代弟子（M3 传代时使用） */
  generation: number;
}

export interface Resources {
  spiritStones: number;
  herbs: number;
  reputation: number;
}

export interface LogEntry {
  month: number;
  kind: 'breakthrough' | 'stage' | 'fail' | 'death' | 'recruit' | 'leader' | 'build' | 'travel' | 'shortage' | 'gameover';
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
  version: 1;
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
  stats: { breakthroughs: number; deaths: number; recruits: number };
}

export interface MonthReport {
  month: number;
  entries: LogEntry[];
  delta: Resources;
}
