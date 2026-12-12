import { useState } from 'react';
import {
  lifespanYears, affinity, apprenticesOf, canMarry, childrenOf, isChild, living, realm, realmLabel, technique, TASK_NAMES,
} from '../core';
import type { Person } from '../core';
import type { Game } from './useGame';
import { ageLabel, byId, goneLabel, short } from './people';
import { Avatar } from './Avatar';

export function PersonDetail({ game, id, onClose, onSelect }: {
  game: Game;
  id: number;
  onClose(): void;
  onSelect(id: number): void;
}) {
  const { state } = game;
  const p = byId(state, id);
  const [match, setMatch] = useState<string>('');
  if (!p) return null;

  const others = living(state).filter((q) => q.id !== p.id && !isChild(q));
  const ranked = others.map((q) => ({ q, v: affinity(state, p.id, q.id) })).sort((a, b) => b.v - a.v);
  const friends = ranked.filter((x) => x.v >= 20).slice(0, 4);
  const foes = ranked.filter((x) => x.v <= -20).reverse().slice(0, 4);
  const spouse = byId(state, p.spouseId);
  const master = byId(state, p.masterId);
  const parents = p.parentIds?.map((x) => byId(state, x)).filter((x): x is Person => !!x) ?? [];
  const kids = childrenOf(state, p.id);
  const apprentices = apprenticesOf(state, p.id);
  const matches = others.filter((q) => canMarry(p, q)).sort((a, b) => affinity(state, p.id, b.id) - affinity(state, p.id, a.id));

  const Link = ({ q }: { q: Person }) => (
    <button className="link" onClick={() => onSelect(q.id)}>
      {short(q)}
    </button>
  );

  return (
    <div className="overlay" onClick={onClose}>
      <div className="dialog" role="dialog" onClick={(e) => e.stopPropagation()}>
        <div className="card-head">
          <Avatar p={p} size={44} ring={p.id === state.leaderId ? 'leader' : undefined} />
          <h2 className="dialog-title">{p.name}</h2>
          {p.id === state.leaderId && <span className="badge leader">掌门</span>}
          <span className="realm">{p.alive ? realmLabel(p) : `${goneLabel(p)} · ${realmLabel(p)}`}</span>
          <button className="close" onClick={onClose} aria-label="关闭">×</button>
        </div>
        <div className="card-meta">
          <span>{p.gender === 'M' ? '男' : '女'}</span>
          <span>{ageLabel(p)} / 寿元 {lifespanYears(p)}</span>
          <span>资质 {p.aptitude}</span>
          <span>悟性 {p.comprehension}</span>
          <span>第 {p.generation} 代</span>
        </div>
        <div className="card-meta">
          <span>{p.traits.join(' · ')}</span>
          {p.alive && !isChild(p) && <span>{TASK_NAMES[p.task]} · {technique(p.techniqueId).name}</span>}
          {!p.alive && <span>{p.deathCause}</span>}
        </div>

        <dl className="rel">
          {parents.length > 0 && (<><dt>父母</dt><dd>{parents.map((q) => <Link key={q.id} q={q} />)}</dd></>)}
          <dt>道侣</dt>
          <dd>{spouse ? <Link q={spouse} /> : '无'}</dd>
          {kids.length > 0 && (<><dt>子女</dt><dd>{kids.map((q) => <Link key={q.id} q={q} />)}</dd></>)}
          <dt>师父</dt>
          <dd>{master ? <Link q={master} /> : '无'}</dd>
          {apprentices.length > 0 && (<><dt>徒弟</dt><dd>{apprentices.map((q) => <Link key={q.id} q={q} />)}</dd></>)}
          {friends.length > 0 && (
            <><dt>亲近</dt><dd>{friends.map(({ q, v }) => <span key={q.id}><Link q={q} /> <small className="up">+{v.toFixed(0)}</small></span>)}</dd></>
          )}
          {foes.length > 0 && (
            <><dt>不和</dt><dd>{foes.map(({ q, v }) => <span key={q.id}><Link q={q} /> <small className="down">{v.toFixed(0)}</small></span>)}</dd></>
          )}
        </dl>

        {p.alive && !spouse && !isChild(p) && matches.length > 0 && (
          <div className="arrange">
            <h3>指婚</h3>
            <p className="hint">掌门可以指定道侣，但两人好感会下降 20。</p>
            <div className="row">
              <select value={match} onChange={(e) => setMatch(e.target.value)}>
                <option value="">选择对象…</option>
                {matches.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.name}（{realmLabel(q)}，资质 {q.aptitude}，好感 {affinity(state, p.id, q.id).toFixed(0)}）
                  </option>
                ))}
              </select>
              <button disabled={!match} onClick={() => { game.marry(p.id, Number(match)); setMatch(''); }}>
                指婚
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
