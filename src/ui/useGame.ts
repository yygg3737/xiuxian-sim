import { useEffect, useRef, useState } from 'react';
import {
  advanceMonth, arrangeMarriage, assignTask, autoManage, buyItem, chooseSuccessor, eventDef, resolveEvent, deserialize, newGame, serialize, setTechnique, upgradeBuilding,
} from '../core';
import type { BuildingId, GameState, LogEntry, MonthReport, Task } from '../core';

const SAVE_KEY = 'xiuxian-sim/save';
/** 快进时遇到这些事就停下来 */
const STOP_KINDS: LogEntry['kind'][] = [
  'breakthrough', 'fail', 'death', 'leader', 'gameover', 'shortage', 'marriage', 'birth', 'feud', 'divorce', 'succession',
  'calamity',
];
const FAST_FORWARD_LIMIT = 120;

function load(): GameState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return deserialize(raw);
  } catch {
    // 存档坏了就开新局
  }
  return newGame();
}

export interface Game {
  state: GameState;
  /** 最近一次推进的月报（快进时合并多个月） */
  lastReport: MonthReport | null;
  /** 刚处理完的事件结果，界面弹一下 */
  eventResult: { title: string; text: string } | null;
  dismissResult(): void;
  resolve(option: number): void;
  buy(itemId: string, target?: number): void;
  auto: boolean;
  error: string | null;
  setAuto(v: boolean): void;
  advance(months: number): void;
  fastForward(): void;
  assign(id: number, task: Task): void;
  technique(id: number, techId: string): void;
  upgrade(id: BuildingId): void;
  succeed(id: number): void;
  marry(a: number, b: number): void;
  restart(seed?: number): void;
}

export function useGame(): Game {
  const [state, setState] = useState<GameState>(load);
  const [lastReport, setLastReport] = useState<MonthReport | null>(null);
  const [auto, setAuto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [eventResult, setEventResult] = useState<{ title: string; text: string } | null>(null);
  const autoRef = useRef(auto);
  autoRef.current = auto;

  // 每次状态变化自动存档
  useEffect(() => {
    try {
      localStorage.setItem(SAVE_KEY, serialize(state));
    } catch {
      // 存储满了或被禁用，忽略
    }
  }, [state]);

  const stateRef = useRef(state);
  stateRef.current = state;

  const commit = (s: GameState) => {
    stateRef.current = s;
    setState(s);
  };

  const run = (months: number, stopOnEvent: boolean) => {
    let s = stateRef.current;
    const merged: MonthReport = { month: s.month, entries: [], delta: { spiritStones: 0, herbs: 0, reputation: 0 } };
    for (let i = 0; i < months && !s.gameOver; i++) {
      if (autoRef.current) s = autoManage(s);
      if (s.pendingSuccession || s.pendingEvent) break; // 等玩家选掌门或处理事件
      const { state: next, report } = advanceMonth(s);
      s = next;
      merged.month = report.month;
      merged.entries.push(...report.entries);
      merged.delta.spiritStones += report.delta.spiritStones;
      merged.delta.herbs += report.delta.herbs;
      merged.delta.reputation += report.delta.reputation;
      if (stopOnEvent && report.entries.some((e) => STOP_KINDS.includes(e.kind))) break;
    }
    commit(s);
    setLastReport(merged);
    setError(null);
  };

  const act = (fn: (s: GameState) => GameState) => {
    try {
      commit(fn(stateRef.current));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return {
    state,
    lastReport,
    eventResult,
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
    auto,
    error,
    setAuto,
    advance: (n) => run(n, false),
    fastForward: () => run(FAST_FORWARD_LIMIT, true),
    assign: (id, task) => act((s) => assignTask(s, id, task)),
    technique: (id, techId) => act((s) => setTechnique(s, id, techId)),
    upgrade: (id) => act((s) => upgradeBuilding(s, id)),
    succeed: (id) => act((s) => chooseSuccessor(s, id)),
    marry: (a, b) => act((s) => arrangeMarriage(s, a, b)),
    restart: (seed) => {
      commit(newGame({ seed }));
      setEventResult(null);
      setLastReport(null);
      setError(null);
    },
  };
}

export function dateLabel(month: number): string {
  return `第 ${Math.floor(month / 12) + 1} 年 ${(month % 12) + 1} 月`;
}
