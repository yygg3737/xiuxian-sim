import { canAfford, eventDef, realmLabel, renderText } from '../core';
import type { Game } from './useGame';
import { byId } from './people';

export function EventDialog({ game, onSelect }: { game: Game; onSelect(id: number): void }) {
  const { state } = game;
  const pe = state.pendingEvent;
  if (!pe || state.pendingSuccession) return null;
  const def = eventDef(pe.id);
  const cast = Object.entries(pe.roles)
    .filter(([k]) => k !== 'L')
    .map(([, id]) => byId(state, id))
    .filter((p) => !!p);

  return (
    <div className="overlay">
      <div className="dialog event" role="dialog" aria-labelledby="ev-title">
        <h2 id="ev-title">{def.title}</h2>
        <p className="event-text">{renderText(state, def.text, pe.roles)}</p>
        {cast.length > 0 && (
          <div className="cast">
            {cast.map((p) => (
              <button key={p!.id} className="chip" onClick={() => onSelect(p!.id)}>
                {p!.name} · {realmLabel(p!)} · 资质 {p!.aptitude}
              </button>
            ))}
          </div>
        )}
        <div className="options">
          {def.options.map((o, i) => {
            const ok = canAfford(state, o);
            return (
              <button key={i} className={i === 0 ? 'primary' : ''} disabled={!ok} onClick={() => game.resolve(i)}>
                {renderText(state, o.label, pe.roles)}
                {!ok && <small>（资源不足）</small>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ResultDialog({ game }: { game: Game }) {
  const r = game.eventResult;
  if (!r || game.state.pendingEvent || game.state.pendingSuccession) return null;
  return (
    <div className="overlay" onClick={game.dismissResult}>
      <div className="dialog event" role="dialog" onClick={(e) => e.stopPropagation()}>
        <h2>{r.title}</h2>
        <p className="event-text">{r.text}</p>
        <button className="primary wide" onClick={game.dismissResult} autoFocus>
          继续
        </button>
      </div>
    </div>
  );
}
