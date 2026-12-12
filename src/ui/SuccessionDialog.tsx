import { lifespanYears, breakthroughChance, realm, successorCandidates, ageYears, realmLabel, REALMS } from '../core';
import type { Game } from './useGame';
import { byId, support } from './people';

export function SuccessionDialog({ game }: { game: Game }) {
  const { state } = game;
  if (!state.pendingSuccession) return null;
  const prev = byId(state, state.leaders[state.leaders.length - 1]?.personId);
  const candidates = successorCandidates(state).slice(0, 10);

  return (
    <div className="overlay">
      <div className="dialog" role="dialog" aria-labelledby="succ-title">
        <h2 id="succ-title">选立第 {state.leaders.length + 1} 代掌门</h2>
        <p className="hint">
          {prev ? `${prev.name}${prev.deathCause ? '，' + prev.deathCause : '离世'}。` : ''}
          宗门不可一日无主，请从弟子中选出继任者。众望是其他弟子对此人的平均好感。
        </p>
        <ul className="candidates">
          {candidates.map((p) => {
            const sup = support(state, p);
            const left = lifespanYears(p) - ageYears(p);
            return (
              <li key={p.id} className="card">
                <div className="card-head">
                  <span className="name">{p.name}</span>
                  {p.parentIds && <span className="badge">宗门所出</span>}
                  <span className="realm">{realmLabel(p)}</span>
                </div>
                <div className="card-meta">
                  <span>{ageYears(p)} 岁，余寿约 {left} 年</span>
                  <span>资质 {p.aptitude}</span>
                  <span className={sup < 0 ? 'warn' : ''}>众望 {sup >= 0 ? '+' : ''}{sup.toFixed(0)}</span>
                  <span>{p.traits.join(' · ')}</span>
                  {p.stage === 2 && p.realm < REALMS.length - 1 && (
                    <span>突破成功率 {Math.round(breakthroughChance(p) * 100)}%</span>
                  )}
                </div>
                <button className="primary" onClick={() => game.succeed(p.id)}>
                  立为掌门
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
