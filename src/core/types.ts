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
  /** injury>0 时的原因：闭关不是受伤 */
  busyKind?: 'seclusion';
  /** 突破保底符：下次大境界突破必成 */
  guaranteed?: boolean;
  /** 续命丹加的寿元（年） */
  bonusLifespanYears?: number;
  /** 内门 / 外门：掌门血脉与掌门亲传在内门，招来的在外门 */
  rank: Rank;
  /** 已离开宗门（远嫁）：alive 记为 false，但不是去世 */
  departed?: 'married';
  /** 单独托管：不论内外门，都由托管安排差事和功法 */
  auto?: boolean;
}

export type Rank = 'inner' | 'outer';

/** 托管设置 */
export interface AutoSettings {
  /** 外门弟子的差事和功法 */
  outer: boolean;
  /** 内门弟子的差事和功法 */
  inner: boolean;
  /** 事件自动选第一个付得起的选项 */
  events: boolean;
  /** 掌门继任自动选人 */
  succession: boolean;
  /** 兽潮将至时自动派战力高的人守山 */
  calamity: boolean;
  /** 气运商城自动兑换 */
  shop: boolean;
  /** 自动升级建筑 */
  buildings: boolean;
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
    | 'marriage' | 'birth' | 'feud' | 'divorce' | 'succession' | 'event' | 'calamity' | 'luck' | 'shop';
  text: string;
  personId?: number;
}

export interface LeaderTerm {
  personId: number;
  name: string;
  fromMonth: number;
  toMonth?: number;
}

export interface PendingEvent {
  id: string;
  /** 角色名 → 人物 id */
  roles: Record<string, number>;
  month: number;
}

export interface Calamity {
  kind: 'beastTide';
  /** 来袭的月份 */
  dueMonth: number;
  /** 威胁值，与宗门战力比较 */
  threat: number;
}

export interface GameState {
  version: 4;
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
  stats: {
    breakthroughs: number; deaths: number; recruits: number; births: number; marriages: number;
    events: number; calamitiesWon: number; calamitiesLost: number;
  };
  /** 等玩家选择的事件；此时时间不推进 */
  pendingEvent: PendingEvent | null;
  /** 事件 id → 冷却到哪个月 */
  eventCooldowns: Record<string, number>;
  /** 已预警、尚未来袭的灾劫 */
  calamity: Calamity | null;
  /** 下一次灾劫预警的月份 */
  nextCalamityMonth: number;
  /** 气运点：家族商城的货币 */
  luck: number;
  /** 道具 id → 已买次数（越买越贵） */
  shopBought: Record<string, number>;
  /** 上一次复活老祖时是第几代掌门（每代限一次） */
  reviveGen: number;
  /** 灵根祝福：下一个出生的孩子必定上等灵根 */
  blessNextBirth: boolean;
  /** 天劫替身：灾劫中可抵挡的死亡次数 */
  wards: number;
  /** 已领取过气运的声望里程碑 */
  repMilestones: number[];
  /** 托管设置 */
  autoSettings: AutoSettings;
}

export interface MonthReport {
  month: number;
  entries: LogEntry[];
  delta: Resources;
}
