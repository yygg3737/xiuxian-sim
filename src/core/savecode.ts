// 存档码：JSON → 压缩 → base64url，方便复制到另一台设备。
// 浏览器和 Node 18+ 都有 CompressionStream；没有时退回不压缩。
import { deserialize, serialize } from './state';
import { checkInvariants } from './invariants';
import type { GameState } from './types';

const PREFIX_DEFLATE = 'XXZ1.';
const PREFIX_PLAIN = 'XXP1.';

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export async function encodeSave(s: GameState): Promise<string> {
  const bytes = new TextEncoder().encode(serialize(s));
  if (typeof CompressionStream === 'undefined') return PREFIX_PLAIN + toBase64Url(bytes);
  return PREFIX_DEFLATE + toBase64Url(await pipe(bytes, new CompressionStream('deflate-raw')));
}

export class SaveCodeError extends Error {}

export async function decodeSave(code: string): Promise<GameState> {
  const text = code.replace(/\s+/g, '');
  let json: string;
  try {
    if (text.startsWith(PREFIX_DEFLATE)) {
      if (typeof DecompressionStream === 'undefined') throw new SaveCodeError('这个浏览器不支持解压存档码，请换个新一点的浏览器');
      json = new TextDecoder().decode(await pipe(fromBase64Url(text.slice(PREFIX_DEFLATE.length)), new DecompressionStream('deflate-raw')));
    } else if (text.startsWith(PREFIX_PLAIN)) {
      json = new TextDecoder().decode(fromBase64Url(text.slice(PREFIX_PLAIN.length)));
    } else {
      throw new SaveCodeError('这不是本游戏的存档码');
    }
  } catch (e) {
    if (e instanceof SaveCodeError) throw e;
    throw new SaveCodeError('存档码不完整或已损坏，请检查是否复制全了');
  }
  let s: GameState;
  try {
    s = deserialize(json);
  } catch (e) {
    throw new SaveCodeError(`存档读不出来：${e instanceof Error ? e.message : String(e)}`);
  }
  const errs = checkInvariants(s);
  if (errs.length) throw new SaveCodeError(`存档数据有问题：${errs[0]}`);
  return s;
}
