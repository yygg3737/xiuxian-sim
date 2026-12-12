import { describe, expect, it } from 'vitest';
import { advanceMonth, autoManage, decodeSave, encodeSave, newGame, serialize, SaveCodeError } from '../src/core';

describe('存档码', () => {
  it('导出再导入，状态完全一致；压缩后比 JSON 小', async () => {
    let s = newGame({ seed: 5 });
    for (let m = 0; m < 100 * 12; m++) s = advanceMonth(autoManage(s)).state;
    const code = await encodeSave(s);
    expect(code.startsWith('XXZ1.')).toBe(true);
    expect(code.length).toBeLessThan(serialize(s).length / 2);
    expect(serialize(await decodeSave(code))).toBe(serialize(s));
  });

  it('复制时混进空格换行也能导入', async () => {
    const s = newGame({ seed: 6 });
    const code = await encodeSave(s);
    const messy = `  ${code.slice(0, 20)}\n${code.slice(20)}  `;
    expect(serialize(await decodeSave(messy))).toBe(serialize(s));
  });

  it('坏码给出能看懂的错误', async () => {
    const code = await encodeSave(newGame({ seed: 7 }));
    await expect(decodeSave('随便写的')).rejects.toThrow(SaveCodeError);
    await expect(decodeSave(code.slice(0, code.length / 2))).rejects.toThrow('不完整');
  });
});
