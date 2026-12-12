import { useState } from 'react';
import {
  TASKS, TASK_NAMES, ageYears, apprenticeBlocker, childrenOf, inSect, isChild, isManaged, lifespanYears, realm, realmLabel,
  technique, unlockedTechniques,
} from '../core';
import type { Person } from '../core';
import type { Game } from './useGame';
import { Face } from './RelationGraph';
import { byId, goneLabel } from './people';

/** 点关系图上的人弹出的操作面板 */
export function PersonSheet({ game, id, onClose, onSelect, onDetail }: {
  game: Game;
  id: number;
  onClose(): void;
  onSelect(id: number): void;
  onDetail(id: number): void;
}) {
  const s = game.state;
  const p = byId(s, id);
  const [picking, setPicking] = useState(false);
  if (!p) return null;
  const here = inSect(p);
  const young = isChild(p);
  const managed = isManaged(s, p);
  const byGroup = here && !p.auto && managed;
  const need = realm(p.realm).expPerStage;
  const pct = Math.min(100, (p.exp / need) * 100);
  const techs = unlockedTechniques(s);
  const parents = (p.parentIds ?? []).map((x) => byId(s, x)).filter((x): x is Person => !!x);
  const spouse = byId(s, p.spouseId);
  const master = byId(s, p.masterId);
  const apprentices = s.people.filter((q) => q.masterId === p.id);
  const kids = childrenOf(s, p.id);
  const candidates = here
    ? s.people.filter((q) => apprenticeBlocker(s, p, q) === null).sort((a, b) => b.aptitude - a.aptitude)
    : [];
  const locked = !here || young || p.injury > 0 || managed;

  const Link = ({ q }: { q: Person }) => (
    <button className="link" onClick={() => onSelect(q.id)}>{q.name}</button>
  );
  const links = (qs: Person[]) => qs.map((q, i) => <span key={q.id}>{i > 0 && '、'}<Link q={q} /></span>);

  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet" role="dialog" onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        <div className="sh-head">
          <Face s={s} p={p} size={50} />
          <div className="sh-title">
            <b>{p.name}</b>
            {here ? (
              <span className={`pill ${p.rank}`}>{p.rank === 'inner' ? '内门' : '外门'}</span>
            ) : (
              <span className={`pill ${p.departed ? 'married' : 'dead'}`}>{goneLabel(p)}</span>
            )}
            <span className="pill jade">{realmLabel(p)}</span>
            {p.id === s.leaderId && <span className="pill gold">掌门</span>}
            <div className="meta">
              {p.gender === 'M' ? '男' : '女'} · {ageYears(p)} / {lifespanYears(p)} 岁 · 资质 {p.aptitude} · 悟性 {p.comprehension}
            </div>
            <div className="meta">{p.traits.join(' · ')}</div>
          </div>
          <button className="close" onClick={onClose} aria-label="关闭">×</button>
        </div>

        {here && (
          <div className="bar" title={`${Math.floor(p.exp)} / ${need}`}>
            <div className="bar-fill" style={{ width: `${pct}%` }} />
            <span className="bar-text">修为 {Math.floor(pct)}%</span>
          </div>
        )}

        {!here && (
          <p className="hint">
            {p.departed ? `${p.name}已远嫁他宗，不再是本门弟子，不能操作。` : `${p.name}已经过世${p.deathCause ? `：${p.deathCause}` : ''}。`}
          </p>
        )}

        {here && (
          <>
            <div className="sh-label">
              差事
              {young && <small>年满十二岁后才能派工</small>}
              {!young && p.injury > 0 && <small>{p.busyKind ? '闭关' : '养伤'}中，还剩 {p.injury} 个月</small>}
              {!young && managed && <small>托管中：关掉托管才能手动派工</small>}
            </div>
            <div className="sh-tasks">
              {TASKS.map((t) => (
                <button
                  key={t}
                  className={p.task === t ? 'on' : ''}
                  disabled={locked}
                  onClick={() => game.assign(p.id, t)}
                >
                  {TASK_NAMES[t]}
                </button>
              ))}
            </div>
            <div className="sh-label">功法</div>
            <select value={p.techniqueId} disabled={!here || young || managed} onChange={(e) => game.technique(p.id, e.target.value)}>
              {techs.map((tid) => (
                <option key={tid} value={tid}>{technique(tid).name}（{technique(tid).focus}）</option>
              ))}
            </select>

            <div className="sh-toggle">
              <div>
                <b>单独托管</b>
                <small>
                  {byGroup
                    ? `${p.rank === 'inner' ? '内门' : '外门'}弟子已一键托管；可在「托管」里关掉`
                    : `打开后由托管替${p.gender === 'M' ? '他' : '她'}安排差事和功法`}
                </small>
              </div>
              <Switch on={managed} disabled={byGroup} onChange={(v) => game.setPersonAuto(p.id, v)} />
            </div>
          </>
        )}

        <div className="sh-rel">
          {parents.length > 0 && <span>父母 {links(parents)}</span>}
          <span>道侣 {spouse ? <Link q={spouse} /> : '无'}</span>
          <span>师父 {master ? <Link q={master} /> : '无'}</span>
          {apprentices.length > 0 && <span>徒弟 {links(apprentices)}</span>}
          {kids.length > 0 && <span>子女 {links(kids)}</span>}
        </div>

        {here && (
          <div className="sh-acts">
            <button onClick={() => onDetail(p.id)}>指婚</button>
            <button onClick={() => setPicking((v) => !v)} disabled={young}>收徒{picking ? ' ▴' : ''}</button>
            {p.rank === 'outer' ? (
              <button onClick={() => game.setRank(p.id, 'inner')}>提拔为内门</button>
            ) : (
              <button onClick={() => game.setRank(p.id, 'outer')} disabled={p.id === s.leaderId}>贬为外门</button>
            )}
            <button onClick={() => onDetail(p.id)}>更多详情</button>
          </div>
        )}
        {!here && (
          <div className="sh-acts">
            <button onClick={() => onDetail(p.id)}>更多详情</button>
          </div>
        )}

        {picking && here && (
          <div className="pick">
            <div className="sh-label">
              收谁为徒？<small>境界须低于{p.name}{p.id === s.leaderId ? '；掌门亲传自动入内门' : ''}</small>
            </div>
            {candidates.length === 0 ? (
              <p className="hint">眼下没有能拜{p.name}为师的人。</p>
            ) : (
              <ul>
                {candidates.slice(0, 12).map((q) => (
                  <li key={q.id}>
                    <span>
                      {q.name} <small>{realmLabel(q)} · 资质 {q.aptitude}{q.masterId !== undefined ? ` · 现师从${byId(s, q.masterId)?.name ?? ''}` : ''}</small>
                    </span>
                    <button onClick={() => { game.takeApprentice(p.id, q.id); setPicking(false); }}>收为徒弟</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function Switch({ on, disabled, onChange }: { on: boolean; disabled?: boolean; onChange(v: boolean): void }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      className={`switch ${on ? 'on' : ''}`}
      disabled={disabled}
      onClick={() => onChange(!on)}
    >
      <i />
    </button>
  );
}
