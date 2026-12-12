import { inSect } from '../core';
import type { AutoSettings } from '../core';
import type { Game } from './useGame';
import { Switch } from './PersonSheet';

const BIG: { key: keyof AutoSettings; label: string }[] = [
  { key: 'events', label: '宗门事件自动抉择' },
  { key: 'succession', label: '掌门继任自动选人' },
  { key: 'calamity', label: '兽潮来时自动派人守山' },
  { key: 'shop', label: '气运商城自动兑换' },
  { key: 'buildings', label: '自动升级建筑' },
];

/** 托管设置 */
export function AutoSheet({ game, onClose, onSelect }: { game: Game; onClose(): void; onSelect(id: number): void }) {
  const s = game.state;
  const a = s.autoSettings;
  const members = s.people.filter(inSect);
  const outer = members.filter((p) => p.rank === 'outer').length;
  const inner = members.length - outer;
  const solo = members.filter((p) => p.auto);
  const set = (patch: Partial<AutoSettings>) => game.setAutoSettings(patch);

  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet" role="dialog" onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        <div className="sh-head plain">
          <b className="big">托管设置</b>
          <button className="close" onClick={onClose} aria-label="关闭">×</button>
        </div>
        <div className="sh-group">
          <div className="sh-toggle">
            <div>
              <b>外门弟子 · 一键托管</b>
              <small>{outer} 人 · 差事和功法自动安排，灵石不够时多派人炼丹采药</small>
            </div>
            <Switch on={a.outer} onChange={(v) => set({ outer: v })} />
          </div>
          <div className="sh-toggle">
            <div>
              <b>内门弟子 · 托管</b>
              <small>{inner} 人 · 关闭时手动：在关系图上点人操作</small>
            </div>
            <Switch on={a.inner} onChange={(v) => set({ inner: v })} />
          </div>
          <div className="sh-chips">
            <small>单独托管的：</small>
            {solo.length === 0 && <small>无（在人物面板里打开「单独托管」）</small>}
            {solo.map((p) => (
              <span key={p.id} className="chip">
                <button className="link" onClick={() => onSelect(p.id)}>{p.name}</button>
                <button className="chip-x" onClick={() => game.setPersonAuto(p.id, false)} aria-label={`取消${p.name}的托管`}>×</button>
              </span>
            ))}
          </div>
        </div>
        <div className="sh-label">大事也交给托管？</div>
        <div className="sh-group">
          {BIG.map((b) => (
            <div key={b.key} className="sh-toggle">
              <b>{b.label}</b>
              <Switch on={a[b.key]} onChange={(v) => set({ [b.key]: v })} />
            </div>
          ))}
        </div>
        <p className="hint">已嫁出、已过世的人不算宗门弟子，不能操作，也不参与托管。</p>
      </div>
    </div>
  );
}
