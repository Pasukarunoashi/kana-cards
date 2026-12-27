import * as audio from './audio.js';
import { refresh } from './nav.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const SPK = '<svg class="spk" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.3a8 8 0 0 1 0 11.4"/></svg>';

let handlers = {};
// 返回上一页时回到原来的位置
const spots = new Map();
let leaving = false;
const pageKey = () => ['.bar', 'h1'].map(q => $('#view > ' + q)?.textContent || '').join('|');
// 换一屏：html 是内容，on 是 data-act 对应的处理函数
export function screen(html, on, { focus = false } = {}) {
  audio.stop();
  handlers = on;
  $('#toast').classList.remove('on');
  document.body.classList.toggle('focus', focus);
  const v = $('#view');
  if (v.firstElementChild) spots.set(pageKey(), v.scrollTop);
  v.innerHTML = html;
  v.scrollTop = leaving ? spots.get(pageKey()) || 0 : 0;
  leaving = false;
  refresh();
}
export function update(sel, html) { const e = $(sel); if (e) e.innerHTML = html; }

document.addEventListener('click', e => {
  audio.unlock();
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  leaving = b.matches('.bar [data-act=quit], .bar [data-act=back]');
  handlers[b.dataset.act]?.(b.dataset, b);
});

let tt;
export function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(tt);
  tt = setTimeout(() => t.classList.remove('on'), 3200);
}
export async function say(key, text, rate) {
  const r = await audio.play(key, text, rate);
  if (r === 'fail') toast(audio.isRecorded(key) ? '录音没放出来，请再点一次发音' : '这里没有录音，手机语音也没有响应。请到“我的”里导入新的内容包');
  return r;
}
export const bar = (i, n, label = '退出') =>
  `<div class="bar"><button data-act="quit">${label}</button><div class="prog"><i style="width:${n ? i / n * 100 : 0}%"></i></div><span class="cnt">${Math.min(i + 1, n)}/${n}</span></div>`;

// 花丸：日本老师批作业时画的那朵花
export const HANAMARU = `<svg class="maru" viewBox="0 0 120 120" role="img" aria-label="花丸"><path pathLength="1" d="M62.5 58.3L63.3 58.9 63.9 59.8 64.2 60.9 64.2 62.3 63.8 63.6 62.9 64.9 61.6 65.9 60.0 66.6 58.1 66.8 56.1 66.4 54.2 65.4 52.5 63.8 51.3 61.8 50.7 59.3 50.8 56.7 51.7 54.1 53.3 51.7 55.6 49.8 58.4 48.6 61.6 48.1 64.9 48.6 68.1 49.9 70.9 52.2 73.0 55.3 74.2 58.9 74.4 62.9 73.5 66.8 71.5 70.5 68.5 73.6 64.7 75.8 60.2 76.9 55.5 76.8 51.0 75.4 46.8 72.7 43.5 68.9 41.3 64.2 40.4 59.0 40.9 53.6 43.0 48.5 46.4 44.0 51.0 40.5 56.5 38.4 62.5 37.8 68.5 38.9 74.2 41.6 79.0 45.8 82.5 51.3 84.5 57.6 84.7 64.4 83.0 71.0 79.5 77.1 74.4 82.1 68.1 85.6 60.9 87.3 53.5 87.0 46.2 84.6 39.8 80.3 34.7 74.4 31.3 67.1 30.0 59.2"/><path pathLength="1" d="M27.0 59.1C7.3 54.1 20.5 24.6 37.3 36.0C26.9 18.6 57.1 7.1 60.9 27.0C65.9 7.3 95.4 20.5 85.1 36.3C101.4 26.9 112.9 57.1 93.0 60.9C112.7 65.9 99.5 95.4 82.7 84.0C93.1 101.4 62.9 112.9 59.0 94.5C54.1 112.7 24.6 99.5 36.0 82.7C18.6 93.1 7.1 62.9 27.0 59.1"/></svg>`;
export const wait = ms => new Promise(r => setTimeout(r, ms));
