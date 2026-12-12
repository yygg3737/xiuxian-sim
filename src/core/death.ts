import { realmLabel } from './person';
import { onDeath } from './relations';
import type { Rng } from './rng';
import type { GameState, LogEntry, Person } from './types';

type Log = (e: Omit<LogEntry, 'month'>) => void;

export function kill(s: GameState, p: Person, cause: string, log: Log, rng: Rng): void {
  if (!p.alive) return;
  p.alive = false;
  p.deathMonth = s.month;
  p.deathCause = cause;
  p.injury = 0;
  s.stats.deaths += 1;
  log({ kind: 'death', text: `${p.name}（${realmLabel(p)}，${Math.floor(p.ageMonths / 12)} 岁）${cause}。`, personId: p.id });
  onDeath(s, p, rng, log, (q, c) => kill(s, q, c, log, rng));
}
