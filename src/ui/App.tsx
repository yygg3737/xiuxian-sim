import { useEffect, useRef, useState } from 'react';
import { loadSave } from './storage';
import type { GameState } from '../core';
import { DisciplePanel } from './DisciplePanel';
import { SectPanel } from './SectPanel';
import { LogPanel } from './LogPanel';
import { FamilyPanel } from './FamilyPanel';
import { PersonDetail } from './PersonDetail';
import { SuccessionDialog } from './SuccessionDialog';
import { EventDialog, ResultDialog } from './EventDialog';
import { MS_PER_MONTH_AT_1X, SPEEDS, dateLabel, useGame } from './useGame';
import type { Game, Speed, Toast } from './useGame';
import { defensePower, living, newGame, realmLabel } from '../core';

type Tab = 'disciples' | 'sect' | 'family' | 'log';
const TABS: { id: Tab; label: string }[] = [
  { id: 'disciples', label: '弟子' },
  { id: 'sect', label: '宗门' },
  { id: 'family', label: '族谱' },
  { id: 'log', label: '月报' },
];

export function App() {
  const [loaded, setLoaded] = useState<{ state: GameState; error: string | null } | null>(null);
  useEffect(() => {
    loadSave().then((r) => setLoaded({ state: r.state ?? newGame(), error: r.error ?? null }));
  }, []);
  if (!loaded) return <div className="loading">读取存档…</div>;
  return <Main initial={loaded.state} loadError={loaded.error} />;
}

function Main({ initial, loadError }: { initial: GameState; loadError: string | null }) {
  const game = useGame(initial, loadError);
  const { state } = game;
  const [tab, setTab] = useState<Tab>('disciples');
  const [detail, setDetail] = useState<number | null>(null);
  const leader = state.people.find((p) => p.id === state.leaderId);
  const r = state.resources;
  const d = game.yearDelta;
  const cal = state.calamity;

  // 看人物详情时时间暂停
  useEffect(() => game.setHold(detail !== null), [detail]); // eslint-disable-line react-hooks/exhaustive-deps

  // 电脑上按空格暂停 / 继续
  const lastSpeed = useRef<Speed>(game.speed || 1);
  if (game.speed > 0) lastSpeed.current = game.speed;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || (e.target as HTMLElement).closest('input, textarea, select, button')) return;
      e.preventDefault();
      game.setSpeed(game.speed > 0 ? 0 : lastSpeed.current);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="app">
      <header className="topbar">
        <div className="title-row">
          <h1>{state.sectName}</h1>
          <span className="date">{dateLabel(state.month)}</span>
        </div>
        <MonthBar month={state.month} speed={game.speed} running={game.running} />
        <div className="sub-row">
          <span>
            掌门 {leader ? `${leader.name} · ${realmLabel(leader)}` : state.pendingSuccession ? '待定' : '—'}（第 {state.leaders.length} 代）
          </span>
          <span>弟子 {living(state).length} 人</span>
        </div>
        <div className="resources">
          <Res label="灵石" value={r.spiritStones} delta={d.spiritStones} />
          <Res label="灵药" value={r.herbs} delta={d.herbs} />
          <Res label="声望" value={r.reputation} delta={d.reputation} />
          <Res label="气运" value={state.luck} />
        </div>
        {cal && (
          <CalamityBanner months={cal.dueMonth - state.month} power={defensePower(state)} threat={cal.threat} />
        )}
        <div className="controls">
          <div className="speeds" role="group" aria-label="时间流速">
            {SPEEDS.map((v) => (
              <button
                key={v}
                className={game.speed === v ? 'active' : ''}
                aria-pressed={game.speed === v}
                onClick={() => game.setSpeed(v)}
                disabled={state.gameOver}
              >
                {v === 0 ? '暂停' : `${v}×`}
              </button>
            ))}
          </div>
          <label className="auto">
            <input type="checkbox" checked={game.auto} onChange={(e) => game.setAuto(e.target.checked)} />
            托管
          </label>
        </div>
        <div className="clock-status">{statusText(game)}</div>
        {game.error && <div className="error">{game.error}</div>}
        {game.loadError && (
          <div className="error">
            存档读取失败（{game.loadError}），旧存档没有被覆盖，眼下这局不会自动存档。可以在「宗门 → 存档」导入存档码，或重开一局。
          </div>
        )}
        {state.gameOver && (
          <div className="gameover">
            宗门断代，传承 {state.leaders.length} 代，历时 {Math.floor(state.month / 12)} 年。
            <button onClick={() => game.restart()}>重开一局</button>
          </div>
        )}
      </header>

      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>

      <main className="panels">
        <section className={`panel ${tab === 'disciples' ? 'show' : ''}`}>
          <DisciplePanel game={game} onSelect={setDetail} />
        </section>
        <section className={`panel ${tab === 'sect' ? 'show' : ''}`}>
          <SectPanel game={game} />
        </section>
        <section className={`panel ${tab === 'family' ? 'show' : ''}`}>
          <FamilyPanel game={game} onSelect={setDetail} />
        </section>
        <section className={`panel ${tab === 'log' ? 'show' : ''}`}>
          <LogPanel game={game} />
        </section>
      </main>

      <Toasts toasts={game.toasts} onDismiss={game.dismissToast} />
      <SuccessionDialog game={game} />
      <EventDialog game={game} onSelect={setDetail} />
      <ResultDialog game={game} />
      {detail !== null && !state.pendingSuccession && (
        <PersonDetail game={game} id={detail} onClose={() => setDetail(null)} onSelect={setDetail} />
      )}
    </div>
  );
}

function statusText(game: Game): string {
  const s = game.state;
  if (s.gameOver) return '宗门已断代';
  if (s.pendingSuccession) return '时间暂停：等你选立新掌门';
  if (s.pendingEvent) return '时间暂停：有事件待处理';
  if (game.speed === 0) return '已暂停，点速度按钮继续';
  if (!game.running) return '时间暂停：先关闭弹窗';
  return `时间流逝中 · ${game.speed} 倍速 · 每月约 ${(MS_PER_MONTH_AT_1X / game.speed / 1000).toFixed(1)} 秒`;
}

/** 本月进度条：每个月从头走一遍，暂停时停住 */
function MonthBar({ month, speed, running }: { month: number; speed: number; running: boolean }) {
  const ms = speed > 0 ? MS_PER_MONTH_AT_1X / speed : MS_PER_MONTH_AT_1X;
  return (
    <div className="month-bar" aria-hidden>
      <div
        key={`${month}-${speed}`}
        className="month-bar-fill"
        style={{ animationDuration: `${ms}ms`, animationPlayState: running ? 'running' : 'paused' }}
      />
    </div>
  );
}

const TOAST_CLASS: Record<string, string> = {
  breakthrough: 'good', birth: 'good', marriage: 'good', luck: 'good',
  death: 'bad', feud: 'bad', divorce: 'bad', shortage: 'bad', gameover: 'bad',
  calamity: 'big', leader: 'big',
};

function Toasts({ toasts, onDismiss }: { toasts: Toast[]; onDismiss(id: number): void }) {
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <ToastItem key={t.id} t={t} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

function ToastItem({ t, onDismiss }: { t: Toast; onDismiss(id: number): void }) {
  useEffect(() => {
    const id = setTimeout(() => onDismiss(t.id), t.entry.kind === 'calamity' ? 10000 : 5000);
    return () => clearTimeout(id);
  }, [t.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <button className={`toast ${TOAST_CLASS[t.entry.kind] ?? ''}`} onClick={() => onDismiss(t.id)}>
      {t.entry.text}
    </button>
  );
}

function Res({ label, value, delta }: { label: string; value: number; delta?: number }) {
  const dv = delta ?? 0;
  return (
    <div className={`res ${value < 1 ? 'empty' : ''}`}>
      <span className="res-label">{label}</span>
      <span className="res-value">{Math.floor(value)}</span>
      {Math.abs(dv) >= 0.5 && (
        <span className={`res-delta ${dv > 0 ? 'up' : 'down'}`} title="最近 12 个月的变化">
          {dv > 0 ? '+' : ''}
          {Math.round(dv)}/年
        </span>
      )}
    </div>
  );
}

function CalamityBanner({ months, power, threat }: { months: number; power: number; threat: number }) {
  const ok = power >= threat;
  return (
    <div className={`calamity ${ok ? 'ok' : 'danger'}`}>
      <b>兽潮将至</b> 还有 {months} 个月 · 守山战力 {Math.round(power)} / 威胁 {threat}
      <span>{ok ? '眼下守得住' : '守不住！多派强者守山、换烈阳诀'}</span>
    </div>
  );
}
