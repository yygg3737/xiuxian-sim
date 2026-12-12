import { useState } from 'react';
import { SHOP, cannotBuy, isChild, itemCost, living, realmLabel } from '../core';
import type { Game } from './useGame';

export function ShopPanel({ game }: { game: Game }) {
  const { state } = game;
  const [targets, setTargets] = useState<Record<string, string>>({});
  const alive = living(state).filter((p) => !isChild(p));
  const dead = state.people.filter((p) => !p.alive).sort((a, b) => b.realm - a.realm || b.aptitude - a.aptitude);

  return (
    <>
      <h2>家族商城 · 气运 {Math.floor(state.luck)}</h2>
      <p className="hint">
        气运靠突破大境界、熬过兽潮、新一代降生、掌门传位、声望里程碑攒来。同一件越买越贵。
        {state.wards > 0 && ` 现有天劫替身 ${state.wards} 尊。`}
        {state.blessNextBirth && ' 灵根祝福待生效。'}
      </p>
      <ul className="shop">
        {SHOP.map((item) => {
          const cost = itemCost(state, item.id);
          const reason = cannotBuy(state, item.id);
          const pool = item.target === 'dead' ? dead : item.target === 'living' ? alive : [];
          const t = targets[item.id] ?? '';
          const needTarget = item.target !== 'none';
          return (
            <li key={item.id} className="card">
              <div className="card-head">
                <span className="name">{item.name}</span>
                <span className="realm">{cost} 气运</span>
              </div>
              <div className="card-meta">{item.desc}</div>
              <div className={needTarget ? 'row' : ''}>
                {needTarget && (
                  <select value={t} onChange={(e) => setTargets({ ...targets, [item.id]: e.target.value })}>
                    <option value="">{item.target === 'dead' ? '选择先人…' : '选择弟子…'}</option>
                    {pool.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}（{realmLabel(p)}，资质 {p.aptitude}{p.guaranteed ? '，已有保底' : ''}）
                      </option>
                    ))}
                  </select>
                )}
                <button
                  disabled={!!reason || (needTarget && !t)}
                  onClick={() => {
                    game.buy(item.id, t ? Number(t) : undefined);
                    setTargets({ ...targets, [item.id]: '' });
                  }}
                >
                  {reason ?? '兑换'}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
