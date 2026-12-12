import type { LogEntry } from '../core';
import { dateLabel, type Game } from './useGame';

const KIND_CLASS: Partial<Record<LogEntry['kind'], string>> = {
  breakthrough: 'good',
  recruit: 'good',
  leader: 'big',
  death: 'bad',
  fail: 'bad',
  gameover: 'bad',
  shortage: 'bad',
};

export function LogPanel({ game }: { game: Game }) {
  const { state, lastReport } = game;
  const recent = [...state.log].reverse().slice(0, 150);

  return (
    <>
      <h2>最近一次推进</h2>
      {!lastReport ? (
        <p className="hint">点上面的按钮推进时间。</p>
      ) : lastReport.entries.length === 0 ? (
        <p className="hint">到了{dateLabel(lastReport.month - 1)}，一切如常。</p>
      ) : (
        <ul className="log">
          {[...lastReport.entries].reverse().map((e, i) => (
            <Entry key={i} e={e} />
          ))}
        </ul>
      )}

      <h2>宗门纪事</h2>
      <ul className="log">
        {recent.map((e, i) => (
          <Entry key={i} e={e} />
        ))}
      </ul>
    </>
  );
}

function Entry({ e }: { e: LogEntry }) {
  return (
    <li className={KIND_CLASS[e.kind] ?? ''}>
      <span className="log-date">{dateLabel(e.month - 1)}</span>
      {e.text}
    </li>
  );
}
