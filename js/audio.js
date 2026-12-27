// 发音：有真人录音就放录音，没有就用手机自带的日语语音
import { listPacks, getFile } from './store.js';

const el = new Audio();
el.preload = 'auto';
const index = new Map(), lines = new Map(), urls = new Map();
let token = 0;

export async function reload() {
  index.clear(); lines.clear();
  urls.forEach(u => URL.revokeObjectURL(u)); urls.clear();
  for (const p of await listPacks()) {
    for (const [k, f] of Object.entries(p.audio || {})) index.set(k, `${p.id}/${f}`);
    for (const [k, l] of Object.entries(p.lines || {})) lines.set(k, { ...l, file: `${p.id}/${l.file}` });
  }
}
export const isRecorded = key => index.has(key);
export const lineInfo = key => lines.get(key);

async function url(file) {
  if (!urls.has(file)) {
    const buf = await getFile(file);
    if (!buf) return null;
    urls.set(file, URL.createObjectURL(new Blob([buf], { type: 'audio/mp4' })));
  }
  return urls.get(file);
}
// iPhone 要求第一次播放发生在点击里，先放一小段静音解锁
export function unlock() {
  if (navigator.audioSession) try { navigator.audioSession.type = 'playback'; } catch {}
  if (el.src) return;
  el.src = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==';
  el.play().catch(() => {});
}
export function stop() {
  token++;
  el.pause();
  window.speechSynthesis?.cancel();
}
async function playFile(file, my, onTime) {
  const u = await url(file);
  if (!u || my !== token) return false;
  el.src = u;
  await new Promise(done => {
    let raf;
    const tick = () => { if (my !== token) return end(); onTime?.(el.currentTime); raf = requestAnimationFrame(tick); };
    const end = () => { cancelAnimationFrame(raf); el.onended = el.onerror = el.onpause = null; done(); };
    el.onended = el.onerror = end;
    el.onpause = () => my !== token && end();
    el.play().then(() => onTime && tick(), end);
  });
  return my === token;
}
let voice;
function jaVoice() {
  const v = speechSynthesis.getVoices().filter(x => /^ja/i.test(x.lang));
  return v.find(x => /kyoko|o-ren|nanami|haruka/i.test(x.name)) || v[0];
}
function speak(text, my) {
  const S = window.speechSynthesis;
  if (!S) return Promise.resolve('none');
  voice ||= jaVoice();
  return new Promise(done => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ja-JP'; u.rate = .85;
    if (voice) u.voice = voice;
    const timer = setTimeout(() => done(S.speaking ? true : 'none'), 5000);
    u.onend = () => { clearTimeout(timer); done(my === token); };
    u.onerror = e => { clearTimeout(timer); done(e.error === 'canceled' || e.error === 'interrupted' ? false : 'none'); };
    S.speak(u);
  });
}
// key 例：'k:あ' 'w:あい'；返回 false 表示被打断，'none' 表示手机上没有日语语音
export async function play(key, text) {
  stop();
  const my = token;
  if (index.has(key)) return playFile(index.get(key), my);
  return speak(text ?? key.slice(2), my);
}
export async function playLine(key, onTime) {
  stop();
  const my = token, l = lines.get(key);
  return l ? playFile(l.file, my, onTime) : false;
}
