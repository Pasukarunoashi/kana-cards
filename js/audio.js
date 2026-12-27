// 发音：有真人录音就放录音，没有就用手机自带的日语语音
import { listPacks, getFile } from './store.js';

const el = new Audio();
el.preload = 'auto';
const index = new Map(), lines = new Map(), urls = new Map();
let token = 0, cut = null; // cut：把正在放的那一段收尾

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
// 提前把录音准备好，点下去就能马上放。prefix 例：'k:' 'bj1-01:'
let warming = 0;
export async function warm(...prefix) {
  const my = ++warming;
  for (const [k, f] of index) {
    if (my !== warming) return;
    if (prefix.some(p => k.startsWith(p)) && !urls.has(f)) await url(f).catch(() => {});
  }
}
// iPhone 要求第一次播放发生在点击里，先放一小段静音解锁
let ctx;
let recording = false;
// 录音时要换成能收音的模式，录完换回来
export function setRecording(on) {
  recording = on;
  if (navigator.audioSession) try { navigator.audioSession.type = on ? 'play-and-record' : 'playback'; } catch {}
}
export function unlock() {
  if (navigator.audioSession && !recording) try { navigator.audioSession.type = 'playback'; } catch {}
  const AC = window.AudioContext || window.webkitAudioContext;
  if (AC) { ctx ||= new AC(); if (ctx.state !== 'running') ctx.resume().catch(() => {}); }
  if (el.src) return;
  el.src = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==';
  el.play().catch(() => {});
}
// 答对时的“叮咚”，用程序合成，不用下载文件
let ding_on = true;
export const setDing = on => { ding_on = on; };
export function ding() {
  if (!ding_on || !ctx) return;
  const t = ctx.currentTime + .01;
  for (const [f, at, len] of [[1318.5, 0, .3], [1046.5, .13, .42]]) for (const [n, v] of [[1, .16], [2, .035], [3, .012]]) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = f * n;
    g.gain.setValueAtTime(0, t + at);
    g.gain.linearRampToValueAtTime(v, t + at + .008);
    g.gain.exponentialRampToValueAtTime(.0004, t + at + len);
    o.connect(g).connect(ctx.destination);
    o.start(t + at); o.stop(t + at + len + .02);
  }
}
let node;
export function stop() {
  token++;
  cut?.();
  el.pause();
  if (node) { node.onended = null; try { node.stop(); } catch {} node = null; }
  const S = window.speechSynthesis;
  // 没在说话时不要 cancel：苹果的浏览器会把紧接着的下一句一起取消掉
  if (S && (S.speaking || S.pending)) S.cancel();
}

// 返回 true 播完，false 被打断，'fail' 放不出来
async function playFile(file, my, onTime, rate = 1) {
  const u = urls.get(file) || await url(file); // 准备好的不用等，播放还在点击的那一刻里
  if (my !== token) return false;
  if (!u) return 'fail';
  el.src = u;
  el.defaultPlaybackRate = el.playbackRate = rate;
  const err = await new Promise(done => {
    let raf;
    const end = e => { cancelAnimationFrame(raf); el.onended = el.onerror = el.onpause = null; cut = null; done(e); };
    cut = () => end();
    const tick = () => { if (my !== token) return end(); onTime?.(el.currentTime); raf = requestAnimationFrame(tick); };
    el.onended = () => end();
    el.onerror = () => end('error');
    el.onpause = () => my !== token && end();
    el.play().then(() => onTime && tick(), e => end(e.name));
  });
  if (my !== token) return false;
  return err ? playBuffer(file, my, onTime, rate) : true;
}
// 上面的方式放不出来时，换一条路再试
async function playBuffer(file, my, onTime, rate) {
  if (!ctx) return 'fail';
  try {
    if (ctx.state !== 'running') await Promise.race([ctx.resume(), new Promise(r => setTimeout(r, 500))]);
    if (ctx.state !== 'running') return 'fail';
    const b = await ctx.decodeAudioData((await getFile(file)).slice(0));
    if (my !== token) return false;
    node = ctx.createBufferSource(); node.buffer = b; node.playbackRate.value = rate; node.connect(ctx.destination);
    const t0 = ctx.currentTime;
    await new Promise(done => {
      const n = node;
      n.onended = done; n.start();
      const tick = () => { if (my !== token || (ctx.currentTime - t0) * rate > b.duration) return done(); onTime?.(ctx.currentTime - t0); requestAnimationFrame(tick); };
      tick();
    });
    return my === token;
  } catch { return 'fail'; }
}

function jaVoice() {
  const v = speechSynthesis.getVoices().filter(x => /^ja/i.test(x.lang));
  return v.find(x => /kyoko|o-ren|nanami|haruka/i.test(x.name)) || v[0];
}
function speak(text, my, wasBusy, rate = 1) {
  const S = window.speechSynthesis;
  if (!S) return Promise.resolve('fail');
  return new Promise(done => {
    const u = new SpeechSynthesisUtterance(text);
    const voice = jaVoice();
    u.lang = 'ja-JP'; u.rate = .85 * rate;
    if (voice) u.voice = voice;
    let started = false;
    const timer = setTimeout(() => { if (!started) done(my === token ? 'fail' : false); }, 2500);
    const end = r => { clearTimeout(timer); done(r); };
    u.onstart = () => { started = true; };
    u.onend = () => end(my === token);
    u.onerror = e => end(my !== token || e.error === 'canceled' || e.error === 'interrupted' ? false : 'fail');
    const go = () => { if (my !== token) return end(false); S.resume(); S.speak(u); };
    // 刚取消过上一句时要隔一下再说；平时直接说，保证还在点击的那一刻里
    wasBusy ? setTimeout(go, 80) : go();
    speak.keep = u; // 防止说到一半被系统回收
  });
}
// key 例：'k:あ' 'w:あい'；返回 true 播完，false 被打断，'fail' 放不出来
export async function play(key, text, rate) {
  const S = window.speechSynthesis, busy = !!S && (S.speaking || S.pending);
  stop();
  const my = token;
  if (index.has(key)) return playFile(index.get(key), my, null, rate);
  return speak(text ?? key.slice(2), my, busy, rate);
}
// 只有高低没有字音的哼唱：hi 是每一拍高不高，onBeat 在每一拍开始时调用
export async function hum(hi, onBeat) {
  stop();
  const my = token, B = .3;
  if (!ctx) return 'fail';
  if (ctx.state !== 'running') await Promise.race([ctx.resume().catch(() => {}), wait(500)]);
  if (my !== token) return false;
  if (ctx.state !== 'running') return 'fail';
  const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t0 = ctx.currentTime + .06;
  o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 620;
  g.gain.setValueAtTime(0, ctx.currentTime);
  hi.forEach((h, i) => {
    const t = t0 + i * B, hz = h ? 247 : 175;
    if (i) { o.frequency.setValueAtTime(hi[i - 1] ? 247 : 175, t - .02); o.frequency.linearRampToValueAtTime(hz, t + .02); } else o.frequency.setValueAtTime(hz, 0);
    g.gain.setValueAtTime(i ? .12 : 0, t); g.gain.linearRampToValueAtTime(.32, t + .05); // 每拍之间轻一下，听得出拍数
    g.gain.setValueAtTime(.32, t + B - .06); g.gain.linearRampToValueAtTime(i === hi.length - 1 ? 0 : .12, t + B);
  });
  o.connect(f).connect(g).connect(ctx.destination);
  node = o;
  o.start(); o.stop(t0 + hi.length * B + .05);
  for (let i = 0; i <= hi.length; i++) {
    await wait(Math.max(0, (t0 + i * B - ctx.currentTime) * 1000));
    if (my !== token) return false;
    if (i < hi.length) onBeat?.(i);
  }
  return true;
}
const wait = ms => new Promise(r => setTimeout(r, ms));
// 放自己刚录的声音
export async function playBlob(blob) {
  stop();
  const my = token, u = URL.createObjectURL(blob);
  el.src = u; el.defaultPlaybackRate = el.playbackRate = 1;
  const r = await new Promise(done => {
    el.onended = () => done(true); el.onerror = () => done('fail'); el.onpause = () => my !== token && done(false);
    el.play().catch(() => done('fail'));
  });
  el.onended = el.onerror = el.onpause = null;
  URL.revokeObjectURL(u);
  return r;
}
export async function playLine(key, onTime) {
  stop();
  const my = token, l = lines.get(key);
  return l ? playFile(l.file, my, onTime) : false;
}
