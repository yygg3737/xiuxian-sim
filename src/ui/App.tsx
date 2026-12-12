import { useState } from 'react';
import { DisciplePanel } from './DisciplePanel';
import { SectPanel } from './SectPanel';
import { LogPanel } from './LogPanel';
import { FamilyPanel } from './FamilyPanel';
import { PersonDetail } from './PersonDetail';
import { SuccessionDialog } from './SuccessionDialog';
import { dateLabel, useGame } from './useGame';
import { living, realmLabel } from '../core';

type Tab = 'disciples' | 'sect' | 'family' | 'log';
const TABS: { id: Tab; label: string }[] = [
  { id: 'disciples', label: '弟子' },
  { id: 'sect', label: '宗门' },
  { id: 'family', label: '族谱' },
  { id: 'log', label: '月报' },
];

export function App() {
  const game = useGame();
  const { state } = game;
  const [tab, setTab] = useState<Tab>('disciples');
  const [detail, setDetail] = useState<number | null>(null);
  const leader = state.people.find((p) => p.id === state.leaderId);
  const r = state.resources;
  const d = game.lastReport?.delta;
  const stopped = state.gameOver || state.pendingSuccession;

  return (
    <div className="app">
      <header className="topbar">
        <div className="title-row">
          <h1>{state.sectName}</h1>
          <span className="date">{dateLabel(state.month)}</span>
        </div>
        <div className="sub-row">
          <span>
            掌门 {leader ? `${leader.name} · ${realmLabel(leader)}` : state.pendingSuccession ? '待定' : '—'}（第 {state.leaders.length} 代）
          </span>
          <span>弟子 {living(state).length} 人</span>
        </div>
        <div className="resources">
          <Res label="灵石" value={r.spiritStones} delta={d?.spiritStones} />
          <Res label="灵药" value={r.herbs} delta={d?.herbs} />
          <Res label="声望" value={r.reputation} delta={d?.reputation} />
        </div>
        <div className="controls">
          <button onClick={() => game.advance(1)} disabled={stopped}>过一个月</button>
          <button onClick={() => game.advance(12)} disabled={stopped}>过一年</button>
          <button className="primary" onClick={game.fastForward} disabled={stopped}>
            快进到大事
          </button>
          <label className="auto">
            <input type="checkbox" checked={game.auto} onChange={(e) => game.setAuto(e.target.checked)} />
            托管
          </label>
        </div>
        {game.error && <div className="error">{game.error}</div>}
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

      <SuccessionDialog game={game} />
      {detail !== null && !state.pendingSuccession && (
        <PersonDetail game={game} id={detail} onClose={() => setDetail(null)} onSelect={setDetail} />
      )}
    </div>
  );
}

function Res({ label, value, delta }: { label: string; value: number; delta?: number }) {
  const dv = delta ?? 0;
  return (
    <div className={`res ${value < 1 ? 'empty' : ''}`}>
      <span className="res-label">{label}</span>
      <span className="res-value">{Math.floor(value)}</span>
      {Math.abs(dv) >= 0.5 && (
        <span className={`res-delta ${dv > 0 ? 'up' : 'down'}`}>
          {dv > 0 ? '+' : ''}
          {Math.round(dv)}
        </span>
      )}
    </div>
  );
}
