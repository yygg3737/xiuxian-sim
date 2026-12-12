import { useEffect, useRef, useState } from 'react';
import {
  advanceMonth, arrangeMarriage, setAutoSettings, setPersonAuto, setRank, takeApprentice, assignTask, autoManage, buyItem, chooseSuccessor, decodeSave, encodeSave, eventDef,
  newGame, resolveEvent, setTechnique, upgradeBuilding,
} from '../core';
import type { AutoSettings, BuildingId, GameState, LogEntry, MonthReport, Rank, Task } from '../core';
import { writeSave } from './storage';

/** 可选速度；0 是暂停。1 倍速每 2 秒过一个月，一代人约 20 分钟 */
export const SPEEDS = [0, 0.5, 1, 2, 3] as const;
export type Speed = (typeof SPEEDS)[number];
export const DAYS_PER_MONTH = 30;
export const MS_PER_MONTH_AT_1X = 2000;
const SPEED_KEY = 'xiuxian-sim/speed';

/** 这些事发生时弹出提示 */
const TOAST_KINDS: LogEntry['kind'][] = [
  'breakthrough', 'death', 'leader', 'marriage', 'birth', 'feud', 'divorce', 'calamity', 'shortage', 'gameover', 'luck',
];
/** 这些事发生时自动暂停，免得玩家错过 */
const PAUSE_KINDS: LogEntry['kind'][] = ['calamity', 'gameover'];

export interface Toast {
  id: number;
  entry: LogEntry;
}

function loadSpeed(): Speed {
  try {
    const raw = localStorage.getItem(SPEED_KEY);
    if (raw === null) return 1;
    const v = Number(raw);
    return (SPEEDS as readonly number[]).includes(v) ? (v as Speed) : 1;
  } catch {
    return 1;
  }
}

export interface Game {
  state: GameState;
  /** 最近一个月的月报 */
  lastReport: MonthReport | null;
  /** 刚处理完的事件结果，界面弹一下 */
  eventResult: { title: string; text: string } | null;
  dismissResult(): void;
  resolve(option: number): void;
  buy(itemId: string, target?: number): void;
  error: string | null;
  /** 当前速度；0 为暂停 */
  speed: Speed;
  setSpeed(v: Speed): void;
  /** 当月第几日（1–30），给日期显示订阅用 */
  subscribeDay(f: () => void): () => void;
  getDay(): number;
  /** 时间此刻是否在走（速度 > 0 且没有被事件、弹窗、后台挂起） */
  running: boolean;
  /** 界面上有弹窗（如人物详情）时设为 true，时间暂停 */
  setHold(v: boolean): void;
  /** 最近 12 个月的资源变化 */
  yearDelta: { spiritStones: number; herbs: number; reputation: number };
  toasts: Toast[];
  dismissToast(id: number): void;
  /** 读档失败的原因；此时不自动存档，免得覆盖旧存档 */
  loadError: string | null;
  setAutoSettings(patch: Partial<AutoSettings>): void;
  setPersonAuto(id: number, v: boolean): void;
  setRank(id: number, rank: Rank): void;
  takeApprentice(masterId: number, discipleId: number): void;
  assign(id: number, task: Task): void;
  technique(id: number, techId: string): void;
  upgrade(id: BuildingId): void;
  succeed(id: number): void;
  marry(a: number, b: number): void;
  restart(seed?: number): void;
  exportCode(): Promise<string>;
  importCode(code: string): Promise<void>;
}

export function useGame(initial: GameState, initialLoadError: string | null): Game {
  const [state, setState] = useState<GameState>(initial);
  const [lastReport, setLastReport] = useState<MonthReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(initialLoadError);
  const [eventResult, setEventResult] = useState<{ title: string; text: string } | null>(null);
  const [speed, setSpeedState] = useState<Speed>(loadSpeed);
  const [hold, setHold] = useState(false);
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const recentDeltas = useRef<MonthReport['delta'][]>([]);
  const toastId = useRef(0);
  const stateRef = useRef(state);
  stateRef.current = state;

  // 自动存档：状态变化后 300 毫秒写一次；切走或关闭页面时立刻写
  const dirty = useRef(false);
  const loadErrorRef = useRef(loadError);
  loadErrorRef.current = loadError;
  useEffect(() => {
    if (loadError) return;
    dirty.current = true;
    const t = setTimeout(() => {
      dirty.current = false;
      void writeSave(state);
    }, 300);
    return () => clearTimeout(t);
  }, [state, loadError]);
  useEffect(() => {
    const flush = () => {
      if (dirty.current && !loadErrorRef.current) {
        dirty.current = false;
        void writeSave(stateRef.current);
      }
    };
    const onVis = () => document.visibilityState === 'hidden' && flush();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', flush);
    };
  }, []);

  const commit = (s: GameState) => {
    stateRef.current = s;
    setState(s);
  };

  // 推进一个月
  const tick = () => {
    let s = stateRef.current;
    s = autoManage(s, s.autoSettings);
    if (s.gameOver || s.pendingSuccession || s.pendingEvent) {
      commit(s);
      return;
    }
    const { state: adv, report } = advanceMonth(s);
    // 托管时，这个月冒出的事件 / 继任当场替你处理，时间不停
    const next = autoManage(adv, adv.autoSettings);
    commit(next);
    setLastReport(report);
    recentDeltas.current = [...recentDeltas.current.slice(-11), report.delta];
    const notable = report.entries.filter((e) => TOAST_KINDS.includes(e.kind));
    // 继任掌门的日志在选完掌门时写入 state.log，不在月报里
    if (notable.length) {
      setToasts((t) => [...t, ...notable.map((entry) => ({ id: ++toastId.current, entry }))].slice(-4));
    }
    if (report.entries.some((e) => PAUSE_KINDS.includes(e.kind))) setSpeedState(0);
  };
  const tickRef = useRef(tick);
  tickRef.current = tick;

  // 时钟：速度 > 0、页面在前台、没有弹窗、没有待处理的事时才走
  const blocked = state.gameOver || state.pendingSuccession || !!state.pendingEvent || !!eventResult || hold;
  const running = speed > 0 && visible && !blocked;
  // 时钟按"日"走，满 30 日推进一个月。日子只给日期显示用，不进存档，
  // 也不触发整页重绘（DateClock 自己订阅）
  const day = useRef(1);
  const dayListeners = useRef(new Set<() => void>());
  const setDay = (d: number) => {
    day.current = d;
    dayListeners.current.forEach((f) => f());
  };
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      if (day.current >= DAYS_PER_MONTH) {
        setDay(1);
        tickRef.current();
      } else setDay(day.current + 1);
    }, MS_PER_MONTH_AT_1X / speed / DAYS_PER_MONTH);
    return () => clearInterval(id);
  }, [running, speed]);
  const subscribeDay = useRef((f: () => void) => {
    dayListeners.current.add(f);
    return () => {
      dayListeners.current.delete(f);
    };
  }).current;
  const getDay = useRef(() => day.current).current;
  useEffect(() => {
    const onVis = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const setSpeed = (v: Speed) => {
    setSpeedState(v);
    try {
      localStorage.setItem(SPEED_KEY, String(v));
    } catch {
      // ignore
    }
  };

  const yearDelta = recentDeltas.current.reduce(
    (a, d) => ({ spiritStones: a.spiritStones + d.spiritStones, herbs: a.herbs + d.herbs, reputation: a.reputation + d.reputation }),
    { spiritStones: 0, herbs: 0, reputation: 0 },
  );

  const act = (fn: (s: GameState) => GameState) => {
    try {
      commit(fn(stateRef.current));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const reset = () => {
    recentDeltas.current = [];
    setDay(1);
    setToasts([]);
    setEventResult(null);
    setLastReport(null);
    setError(null);
    setLoadError(null);
  };

  return {
    state,
    lastReport,
    eventResult,
    loadError,
    dismissResult: () => setEventResult(null),
    resolve: (option) => {
      const cur = stateRef.current;
      if (!cur.pendingEvent) return;
      try {
        const title = eventDef(cur.pendingEvent.id).title;
        const { state: next, result } = resolveEvent(cur, option);
        commit(next);
        setEventResult({ title, text: result });
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    },
    buy: (itemId, target) => act((s) => buyItem(s, itemId, target)),
    error,
    setAutoSettings: (patch) =>
      act((cur) => {
        // 打开事件 / 继任托管时，眼下待处理的也顺手交给托管
        const s2 = setAutoSettings(cur, patch);
        return (s2.pendingEvent || s2.pendingSuccession) && !s2.gameOver ? autoManage(s2, s2.autoSettings) : s2;
      }),
    setPersonAuto: (id, v) => act((cur) => setPersonAuto(cur, id, v)),
    setRank: (id, rank) => act((cur) => setRank(cur, id, rank)),
    takeApprentice: (m, d) => act((cur) => takeApprentice(cur, m, d)),
    speed,
    setSpeed,
    subscribeDay,
    getDay,
    running,
    setHold,
    yearDelta,
    toasts,
    dismissToast: (id) => setToasts((t) => t.filter((x) => x.id !== id)),
    assign: (id, task) => act((s) => assignTask(s, id, task)),
    technique: (id, techId) => act((s) => setTechnique(s, id, techId)),
    upgrade: (id) => act((s) => upgradeBuilding(s, id)),
    succeed: (id) => act((s) => chooseSuccessor(s, id)),
    marry: (a, b) => act((s) => arrangeMarriage(s, a, b)),
    restart: (seed) => {
      commit(newGame({ seed }));
      reset();
    },
    exportCode: () => encodeSave(stateRef.current),
    importCode: async (code) => {
      const s = await decodeSave(code); // 出错直接抛给界面
      commit(s);
      reset();
    },
  };
}

export function dateLabel(month: number): string {
  return `第 ${Math.floor(month / 12) + 1} 年 ${(month % 12) + 1} 月`;
}
