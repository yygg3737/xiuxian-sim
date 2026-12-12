import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { loadSave } from './storage';
import type { GameState } from '../core';
import { DisciplePanel } from './DisciplePanel';
import { SectPanel } from './SectPanel';
import { LogPanel } from './LogPanel';
import { RelationGraph } from './RelationGraph';
import { PersonSheet } from './PersonSheet';
import { AutoSheet } from './AutoSheet';
import { ShopPanel } from './ShopPanel';
import { PersonDetail } from './PersonDetail';
import { SuccessionDialog } from './SuccessionDialog';
import { EventDialog, ResultDialog } from './EventDialog';
import { MS_PER_MONTH_AT_1X, SPEEDS, dateLabel, useGame } from './useGame';
import type { Game, Speed, Toast } from './useGame';
import { defensePower, living, newGame, realmLabel } from '../core';

type Tab = 'graph' | 'sect' | 'shop' | 'log';
const TABS: { id: Tab; label: string }[] = [
  { id: 'graph', label: '关系图' },
  { id: 'sect', label: '宗门' },
  { id: 'shop', label: '商城' },
  { id: 'log', label: '纪事' },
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
  const [tab, setTab] = useState<Tab>('graph');
  const [view, setView] = useState<'graph' | 'list'>('graph');
  const [detail, setDetail] = useState<number | null>(null);
  const [sheet, setSheet] = useState<number | null>(null);
  const [autoOpen, setAutoOpen] = useState(false);
  const pick = (id: number) => {
    setAutoOpen(false);
    setDetail(null);
    setSheet(id);
  };
  const leader = state.people.find((p) => p.id === state.leaderId);
  const r = state.resources;
  const d = game.yearDelta;
  const cal = state.calamity;

  // 看人物详情时时间暂停
  const holding = detail !== null || sheet !== null || autoOpen;
  useEffect(() => game.setHold(holding), [holding]); // eslint-disable-line react-hooks/exhaustive-deps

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
          <DateClock game={game} />
        </div>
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
          <button className="autobtn" onClick={() => setAutoOpen(true)}>
            托管
            <small>{autoSummary(state.autoSettings)}</small>
          </button>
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
        <section className={`panel ${tab === 'graph' ? 'show' : ''}`}>
          <div className="panel-head">
            <h2>{view === 'graph' ? '关系图' : `名册（${living(state).length}）`}</h2>
            <div className="seg">
              <button className={view === 'graph' ? 'active' : ''} onClick={() => setView('graph')}>关系图</button>
              <button className={view === 'list' ? 'active' : ''} onClick={() => setView('list')}>名册</button>
            </div>
          </div>
          {view === 'graph' ? (
            <RelationGraph s={state} selected={sheet} onSelect={pick} />
          ) : (
            <DisciplePanel game={game} onSelect={pick} />
          )}
        </section>
        <section className={`panel ${tab === 'sect' ? 'show' : ''}`}>
          <SectPanel game={game} onSelect={pick} />
        </section>
        <section className={`panel ${tab === 'shop' ? 'show' : ''}`}>
          <ShopPanel game={game} />
        </section>
        <section className={`panel ${tab === 'log' ? 'show' : ''}`}>
          <LogPanel game={game} />
        </section>
      </main>

      <Toasts toasts={game.toasts} onDismiss={game.dismissToast} />
      <SuccessionDialog game={game} />
      <EventDialog game={game} onSelect={setDetail} />
      <ResultDialog game={game} />
      {sheet !== null && detail === null && !state.pendingSuccession && (
        <PersonSheet
          game={game}
          id={sheet}
          onClose={() => setSheet(null)}
          onSelect={pick}
          onDetail={(id) => setDetail(id)}
        />
      )}
      {autoOpen && <AutoSheet game={game} onClose={() => setAutoOpen(false)} onSelect={pick} />}
      {detail !== null && !state.pendingSuccession && (
        <PersonDetail game={game} id={detail} onClose={() => setDetail(null)} onSelect={setDetail} />
      )}
    </div>
  );
}

function autoSummary(a: GameState['autoSettings']): string {
  if (a.outer && a.inner) return '全部';
  if (a.outer) return '外门';
  if (a.inner) return '内门';
  return '关';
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

/** 日期：第几年几月几日，日子单独订阅，免得整页每天重绘 */
function DateClock({ game }: { game: Game }) {
  const day = useSyncExternalStore(game.subscribeDay, game.getDay);
  return <span className="date">{dateLabel(game.state.month)} {day} 日</span>;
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
