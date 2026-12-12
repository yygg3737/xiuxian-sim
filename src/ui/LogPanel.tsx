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
  const { state } = game;
  const recent = [...state.log].reverse().slice(0, 150);

  return (
    <>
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
