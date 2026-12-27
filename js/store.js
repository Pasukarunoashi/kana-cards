// 学习记录和内容包分开存：重新导入内容包不会动到记录
import { emptyProgress } from './srs.js';

let db;
export function open() {
  return new Promise((ok, no) => {
    const r = indexedDB.open('gojuon', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('kv');
      r.result.createObjectStore('packs', { keyPath: 'id' });
      r.result.createObjectStore('files');
    };
    r.onsuccess = () => { db = r.result; ok(); };
    r.onerror = () => no(r.error);
  });
}
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const os = (name, mode) => db.transaction(name, mode).objectStore(name);

export async function loadProgress() {
  return Object.assign(emptyProgress(), await req(os('kv').get('progress')));
}
export const saveProgress = p => req(os('kv', 'readwrite').put(p, 'progress'));

export const listPacks = () => req(os('packs').getAll());
export const getFile = key => req(os('files').get(key));

// 一次事务里换掉整个包，中途出错会全部退回
export function putPack(meta, files) {
  return new Promise((ok, no) => {
    const t = db.transaction(['packs', 'files'], 'readwrite');
    const f = t.objectStore('files');
    f.delete(IDBKeyRange.bound(meta.id + '/', meta.id + '/\uffff'));
    for (const [name, buf] of files) f.put(buf, `${meta.id}/${name}`);
    t.objectStore('packs').put(meta);
    t.oncomplete = () => ok();
    t.onerror = t.onabort = () => no(t.error || new Error('没有存进去'));
  });
}
