import { useEffect, useRef, useState } from 'react';
import {
  advanceMonth, arrangeMarriage, assignTask, autoManage, buyItem, chooseSuccessor, decodeSave, encodeSave, eventDef,
  newGame, resolveEvent, setTechnique, upgradeBuilding,
} from '../core';
import type { BuildingId, GameState, LogEntry, MonthReport, Task } from '../core';
import { writeSave } from './storage';

/** 快进时遇到这些事就停下来 */
const STOP_KINDS: LogEntry['kind'][] = [
  'breakthrough', 'fail', 'death', 'leader', 'gameover', 'shortage', 'marriage', 'birth', 'feud', 'divorce', 'succession',
  'calamity',
];
const FAST_FORWARD_LIMIT = 120;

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
  /** 读档失败的原因；此时不自动存档，免得覆盖旧存档 */
  loadError: string | null;
  setAuto(v: boolean): void;
  advance(months: number): void;
  fastForward(): void;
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
  const [auto, setAuto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(initialLoadError);
  const [eventResult, setEventResult] = useState<{ title: string; text: string } | null>(null);
  const autoRef = useRef(auto);
  autoRef.current = auto;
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

  const reset = () => {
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
