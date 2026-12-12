import { useState } from 'react';
import type { Game } from './useGame';

/** 存档码导出 / 导入，换设备用 */
export function SavePanel({ game }: { game: Game }) {
  const [code, setCode] = useState('');
  const [input, setInput] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const doExport = async () => {
    const c = await game.exportCode();
    setCode(c);
    try {
      await navigator.clipboard.writeText(c);
      setMsg({ ok: true, text: `存档码已复制（${c.length} 个字符）。在另一台设备的这里粘贴导入即可。` });
    } catch {
      setMsg({ ok: true, text: '存档码已生成，请手动全选复制下面的文字。' });
    }
  };

  const doImport = async () => {
    if (!confirm('导入会覆盖当前这局，确定吗？')) return;
    try {
      await game.importCode(input);
      setInput('');
      setMsg({ ok: true, text: '导入成功。' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    }
  };

  return (
    <>
      <h2>存档</h2>
      <p className="hint">
        每次操作都会自动存在这台设备的浏览器里，关掉再打开能接着玩。换设备或清理浏览器前，先导出存档码备份。种子 {game.state.seed}。
      </p>
      <div className="save-actions">
        <button onClick={doExport}>导出存档码</button>
      </div>
      {code && <textarea className="code" readOnly value={code} onFocus={(e) => e.currentTarget.select()} rows={3} />}
      <textarea
        className="code"
        placeholder="在这里粘贴存档码"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        rows={3}
      />
      <div className="save-actions">
        <button disabled={!input.trim()} onClick={doImport}>导入存档码</button>
        <button
          className="danger"
          onClick={() => {
            if (confirm('重开一局会覆盖当前存档，确定吗？')) game.restart();
          }}
        >
          重开一局
        </button>
      </div>
      {msg && <p className={msg.ok ? 'hint' : 'error'}>{msg.text}</p>}
    </>
  );
}
