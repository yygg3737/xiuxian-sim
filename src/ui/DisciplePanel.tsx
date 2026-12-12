import { useState } from 'react';
import {
  TASKS, TASK_NAMES, ageYears, breakthroughChance, isChild, lifespanYears, realm, realmLabel, technique, unlockedTechniques, REALMS,
} from '../core';
import { byId } from './people';
import type { Person, Task } from '../core';
import type { Game } from './useGame';

export function DisciplePanel({ game, onSelect }: { game: Game; onSelect(id: number): void }) {
  const { state } = game;
  const [showDead, setShowDead] = useState(false);
  const techs = unlockedTechniques(state);
  const alive = state.people
    .filter((p) => p.alive)
    .sort(
      (a, b) =>
        Number(b.id === state.leaderId) - Number(a.id === state.leaderId) ||
        Number(isChild(a)) - Number(isChild(b)) ||
        b.realm - a.realm || b.stage - a.stage || b.exp - a.exp,
    );
  const dead = state.people.filter((p) => !p.alive).sort((a, b) => (b.deathMonth ?? 0) - (a.deathMonth ?? 0));

  return (
    <>
      <h2>弟子（{alive.length}）</h2>
      <ul className="disciples">
        {alive.map((p) => (
          <DiscipleCard
            key={p.id}
            p={p}
            isLeader={p.id === state.leaderId}
            spouse={byId(state, p.spouseId)?.name}
            master={byId(state, p.masterId)?.name}
            onSelect={() => onSelect(p.id)}
            techs={techs}
            onTask={(t) => game.assign(p.id, t)}
            onTech={(t) => game.technique(p.id, t)}
          />
        ))}
      </ul>
      {dead.length > 0 && (
        <div className="dead">
          <button className="link" onClick={() => setShowDead(!showDead)}>
            {showDead ? "收起" : "查看"}已故 / 离宗弟子（{dead.length}）
          </button>
          {showDead && (
            <ul>
              {dead.map((p) => (
                <li key={p.id}>
                  <button className="link" onClick={() => onSelect(p.id)}>{p.name}</button> {realmLabel(p)}，{ageYears(p)} 岁，{p.departed ? "远嫁他宗" : p.deathCause}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}

function DiscipleCard(props: {
  p: Person;
  isLeader: boolean;
  spouse?: string;
  master?: string;
  techs: string[];
  onSelect(): void;
  onTask(t: Task): void;
  onTech(id: string): void;
}) {
  const { p, isLeader, techs } = props;
  const need = realm(p.realm).expPerStage;
  const pct = Math.min(100, (p.exp / need) * 100);
  const life = lifespanYears(p);
  const age = ageYears(p);
  const old = age / life > 0.8;
  const canBreak = p.stage === 2 && p.realm < REALMS.length - 1;
  const young = isChild(p);

  return (
    <li className={`card ${p.injury > 0 ? 'injured' : ''}`}>
      <div className="card-head">
        <button className="link name" onClick={props.onSelect}>{p.name}</button>
        {young && <span className="badge">年幼</span>}
        {isLeader && <span className="badge leader">掌门</span>}
        {p.injury > 0 && (
          <span className={`badge ${p.busyKind ? '' : 'hurt'}`}>{p.busyKind ? '闭关' : '伤'} {p.injury} 月</span>
        )}
        {p.guaranteed && <span className="badge leader">保底</span>}
        <span className="realm">{realmLabel(p)}</span>
      </div>
      <div className="card-meta">
        <span className={old ? 'warn' : ''}>
          {age}/{life} 岁
        </span>
        <span>资质 {p.aptitude}</span>
        <span>悟性 {p.comprehension}</span>
        <span className="traits">{p.traits.join(' · ')}</span>
      </div>
      {(props.spouse || props.master) && (
        <div className="card-meta rel-line">
          {props.spouse && <span>道侣 {props.spouse}</span>}
          {props.master && <span>师父 {props.master}</span>}
        </div>
      )}
      <div className="bar" title={`${Math.floor(p.exp)} / ${need}`}>
        <div className="bar-fill" style={{ width: `${pct}%` }} />
        <span className="bar-text">
          {canBreak
            ? `后期 ${Math.floor(pct)}%，突破${realm(p.realm + 1).name}成功率 ${Math.round(breakthroughChance(p) * 100)}%`
            : `修为 ${Math.floor(pct)}%`}
        </span>
      </div>
      {young ? (
        <p className="hint">年满十二岁后拜师，开始修炼和派工。</p>
      ) : (
      <div className="card-actions">
        <select value={p.task} onChange={(e) => props.onTask(e.target.value as Task)} disabled={p.injury > 0}>
          {TASKS.map((t) => (
            <option key={t} value={t}>
              {TASK_NAMES[t]}
            </option>
          ))}
        </select>
        <select value={p.techniqueId} onChange={(e) => props.onTech(e.target.value)}>
          {techs.map((id) => (
            <option key={id} value={id}>
              {technique(id).name}（{technique(id).focus}）
            </option>
          ))}
        </select>
      </div>
      )}
    </li>
  );
}
