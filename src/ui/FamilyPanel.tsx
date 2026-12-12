import { childrenOf, realmLabel } from '../core';
import type { GameState, Person } from '../core';
import type { Game } from './useGame';
import { byId } from './people';

/** 族谱：历代掌门 + 宗门内的血脉树 */
export function FamilyPanel({ game, onSelect }: { game: Game; onSelect(id: number): void }) {
  const { state } = game;
  // 血脉按父系展开：始祖是非宗门所生、有子女的男性；女性节点只标出道侣，子女列在丈夫名下，避免重复
  const roots = state.people.filter((p) => !p.parentIds && p.gender === 'M' && childrenOf(state, p.id).length > 0);

  return (
    <>
      <h2>历代掌门</h2>
      <ol className="leaders">
        {state.leaders.map((l, i) => {
          const p = byId(state, l.personId);
          return (
            <li key={i}>
              <button className="link" onClick={() => onSelect(l.personId)}>{l.name}</button>
              {p?.parentIds && <span className="badge">宗门所出</span>}
              ，第 {Math.floor(l.fromMonth / 12) + 1} 年至{l.toMonth != null ? `第 ${Math.floor(l.toMonth / 12) + 1} 年` : '今'}
            </li>
          );
        })}
      </ol>

      <h2>血脉</h2>
      {roots.length === 0 ? (
        <p className="hint">还没有弟子在宗门内开枝散叶。好感够高的弟子会自然结为道侣，也可以在弟子详情里指婚。</p>
      ) : (
        <ul className="tree">
          {roots.map((r) => <Node key={r.id} s={state} p={r} onSelect={onSelect} depth={0} />)}
        </ul>
      )}
    </>
  );
}

function Node({ s, p, onSelect, depth }: { s: GameState; p: Person; onSelect(id: number): void; depth: number }) {
  // 按配偶分组列出子女
  const kids = childrenOf(s, p.id);
  const partners = [...new Set(kids.map((k) => (k.parentIds![0] === p.id ? k.parentIds![1] : k.parentIds![0])))];
  return (
    <li>
      <Name p={p} onSelect={onSelect} />
      {partners.map((pid) => {
        const partner = byId(s, pid);
        const group = kids.filter((k) => k.parentIds!.includes(pid));
        return (
          <div key={pid} className="couple">
            <span className="amp">道侣</span> {partner ? <Name p={partner} onSelect={onSelect} /> : '?'}
            {p.gender === 'M' && depth < 8 && (
              <ul>
                {group.map((k) => <Node key={k.id} s={s} p={k} onSelect={onSelect} depth={depth + 1} />)}
              </ul>
            )}
          </div>
        );
      })}
    </li>
  );
}

function Name({ p, onSelect }: { p: Person; onSelect(id: number): void }) {
  return (
    <button className={`link person ${p.alive ? '' : 'dead'}`} onClick={() => onSelect(p.id)}>
      {p.name}
      <small>{p.alive ? realmLabel(p) : '已故'} · 资质 {p.aptitude}</small>
    </button>
  );
}
