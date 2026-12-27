// 内容包就是一个 zip，里面有 pack.json 和录音
import { putPack } from './store.js';

const CRC = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
const crc32 = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };

export async function unzip(buf) {
  const v = new DataView(buf), n = buf.byteLength;
  let e = n - 22;
  while (e >= 0 && e > n - 66000 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0 || v.getUint32(e, true) !== 0x06054b50) throw new Error('这个文件不是内容包，或者没有传完整。请重新发一次再导入。');
  const count = v.getUint16(e + 10, true);
  let p = v.getUint32(e + 16, true);
  const out = new Map(), td = new TextDecoder();
  for (let i = 0; i < count; i++) {
    const method = v.getUint16(p + 10, true), crc = v.getUint32(p + 16, true), size = v.getUint32(p + 20, true);
    const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), at = v.getUint32(p + 42, true);
    const name = td.decode(new Uint8Array(buf, p + 46, nl));
    const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    let data = buf.slice(start, start + size);
    if (method === 8) data = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
    else if (method !== 0) throw new Error('这个内容包的压缩方式不支持。');
    if (crc32(new Uint8Array(data)) !== crc) throw new Error('内容包里有损坏的文件，请重新发一次再导入。');
    if (!name.endsWith('/')) out.set(name, data);
    p += 46 + nl + xl + cl;
  }
  return out;
}

export async function importPack(file) {
  let files;
  try { files = await unzip(await file.arrayBuffer()); }
  catch (e) { throw e instanceof RangeError ? new Error('这个文件不是内容包，或者没有传完整。请重新发一次再导入。') : e; }
  const j = files.get('pack.json');
  if (!j) throw new Error('这个压缩文件里没有学习内容，请确认选的是内容包。');
  const meta = JSON.parse(new TextDecoder().decode(j));
  if (![1, 2].includes(meta.format)) throw new Error('这个内容包需要更新版本的软件。请先联网打开一次软件，再导入。');
  if (!/^[\w-]+$/.test(meta.id || '')) throw new Error('这个内容包缺少编号，不能导入。');
  files.delete('pack.json');
  meta.size = file.size;
  meta.imported = Date.now();
  await putPack(meta, files);
  return meta;
}
