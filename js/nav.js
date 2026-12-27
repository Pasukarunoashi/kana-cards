// 从左边往右滑返回上一页；左侧的小块可以跳到各个小标题
const $ = (s, r = document) => r.querySelector(s);
const view = $('#view');

// ---------- 左滑返回 ----------
const backButton = () => $('.sheet [data-t=x]') || $('#view > .bar [data-act=quit], #view > .bar [data-act=back]');
const EDGE = 48, GO = 84; // 从左边多少像素内开始算；滑过多少松手就返回
const hint = document.createElement('div');
hint.id = 'swipe'; hint.setAttribute('aria-hidden', 'true');
hint.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 5l-7 7 7 7"/></svg>';
document.body.append(hint);
let sw = null;
const drawSwipe = dx => {
  const on = dx >= GO, k = Math.min(1, dx / GO);
  hint.style.transform = `translate(${Math.min(dx, 110) * .55 - 46}px, -50%)`;
  hint.style.opacity = k; hint.classList.toggle('on', on);
};
const endSwipe = () => { sw = null; hint.classList.remove('drag', 'on'); hint.style.transform = ''; hint.style.opacity = 0; };
document.addEventListener('touchstart', e => {
  if (e.touches.length > 1) return endSwipe();
  const t = e.touches[0];
  if (t.clientX > EDGE || e.target.closest('canvas, .pad, #idx') || !backButton()) return;
  sw = { x: t.clientX, y: t.clientY, at: e.timeStamp, lock: false, dx: 0 };
}, { passive: true });
document.addEventListener('touchmove', e => {
  if (!sw) return;
  const t = e.touches[0], dx = t.clientX - sw.x, dy = Math.abs(t.clientY - sw.y);
  if (!sw.lock) {
    if (dy > 10 && dy > dx) return endSwipe(); // 是在上下滚动
    if (dx < 10 || dx < dy * 1.3) return;
    sw.lock = true; closeIndex(); hint.style.top = `${t.clientY}px`; hint.classList.add('drag');
  }
  if (e.cancelable) e.preventDefault();
  sw.dx = dx; drawSwipe(dx);
}, { passive: false });
document.addEventListener('touchend', e => {
  if (!sw) return;
  const { lock, dx, at } = sw;
  endSwipe();
  if (!lock) return;
  if (e.cancelable) e.preventDefault(); // 不要再当成一次点击
  if (dx >= GO || (dx > 45 && e.timeStamp - at < 260)) backButton()?.click();
}, { passive: false });
document.addEventListener('touchcancel', endSwipe);

// ---------- 小标题定位 ----------
const knob = document.createElement('button'), idx = document.createElement('div');
knob.id = 'knob'; knob.setAttribute('aria-label', '跳到小标题'); knob.setAttribute('aria-expanded', 'false'); knob.innerHTML = '<i></i>'; knob.hidden = true;
idx.id = 'idx'; idx.hidden = true;
document.body.append(knob, idx);
const max = () => view.scrollHeight - view.clientHeight;
const label = h => { const c = h.cloneNode(true); c.querySelectorAll('rt, .pn, svg').forEach(x => x.remove()); return c.textContent.trim().replace(/\s+/g, ' '); };
// 每一项：名字和滚动到哪里
function marks() {
  const top = view.getBoundingClientRect().top, pad = parseFloat(getComputedStyle(view).paddingTop) || 0, m = max();
  const hs = [...view.querySelectorAll('h2, h3')].filter(h => h.offsetParent).map(h => {
    const box = h.tagName === 'H3' ? h.closest('.panel') || h : h;
    return { t: label(h), y: Math.max(0, Math.min(m, box.getBoundingClientRect().top - top + view.scrollTop - pad)), el: box };
  });
  return [{ t: '最上面', y: 0, end: true }, ...hs, { t: '最下面', y: m, end: true }];
}
function place() {
  if (knob.hidden) return;
  const r = view.getBoundingClientRect(), a = r.top + r.height * .34, b = r.top + r.height * .84; // 放在拇指够得着的高度
  const col = view.firstElementChild?.getBoundingClientRect();
  knob.style.left = `${Math.max(0, (col ? col.left : 18) - (innerWidth > 640 ? 44 : 18))}px`;
  knob.style.top = `${a + Math.max(0, b - a - 52) * Math.min(1, view.scrollTop / Math.max(1, max()))}px`;
}
let tm;
export function refresh() {
  closeIndex();
  const check = () => {
    const h = view.clientHeight;
    knob.hidden = !(h && max() > h * .6 && (view.querySelectorAll('h2, h3').length > 1 || max() > h * 1.5));
    place();
  };
  knob.hidden = true;
  requestAnimationFrame(check); clearTimeout(tm); tm = setTimeout(check, 350); // 图片出来后高度会变
}
view.addEventListener('scroll', place, { passive: true });
view.addEventListener('load', place, true);
addEventListener('resize', () => { closeIndex(); if ($('#view').firstElementChild) refresh(); });

let list = [], cur = -1, rowH = 44, lastFlash;
const nearest = () => { let n = 0; list.forEach((x, i) => { if (i < list.length - 1 && x.y <= view.scrollTop + 8) n = i; }); return view.scrollTop >= max() - 2 && max() > 0 ? list.length - 1 : n; };
function pick(i, go = true) {
  if (i === cur) return;
  cur = i;
  [...idx.children].forEach((b, n) => b.classList.toggle('on', n === i));
  idx.children[i]?.scrollIntoView({ block: 'nearest' });
  if (go) view.scrollTop = list[i].y;
}
function openIndex(y) {
  list = marks(); cur = -1;
  const r = view.getBoundingClientRect(), safe = parseFloat(getComputedStyle(view).paddingTop) || 14, a = r.top + safe, room = innerHeight - 16 - a;
  rowH = Math.max(30, Math.min(44, Math.floor((room - 12) / list.length)));
  idx.replaceChildren(...list.map((x, i) => {
    const b = document.createElement('button');
    b.textContent = x.t; b.style.height = `${rowH}px`; if (x.end) b.className = 'end';
    b.onclick = () => { cur = -1; pick(i); done(); };
    return b;
  }));
  idx.hidden = false; knob.setAttribute('aria-expanded', 'true'); document.body.classList.add('indexing');
  const n = nearest(), h = Math.min(room, rowH * list.length + 12);
  idx.style.maxHeight = `${room}px`;
  idx.style.left = `${knob.getBoundingClientRect().right + 8}px`;
  idx.style.top = `${Math.max(a, Math.min(a + room - h, y - 6 - (n + .5) * rowH))}px`; // 现在的位置正好在手指旁边
  pick(n, false);
}
export function closeIndex() {
  if (idx.hidden) return;
  idx.hidden = true; knob.setAttribute('aria-expanded', 'false'); document.body.classList.remove('indexing');
}
function done() {
  const el = list[cur]?.el; closeIndex();
  if (!el) return;
  lastFlash?.classList.remove('here'); lastFlash = el; el.classList.remove('here'); void el.offsetWidth; el.classList.add('here');
}
let drag = null;
knob.addEventListener('pointerdown', e => {
  if (e.button) return;
  const was = !idx.hidden;
  if (!was) openIndex(e.clientY);
  drag = { x: e.clientX, y: e.clientY, moved: false, was };
  try { knob.setPointerCapture(e.pointerId); } catch {}
});
knob.addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = Math.abs(e.clientY - drag.y);
  if (!drag.moved) {
    if (dx > 10 && dx > dy) { drag = null; return; } // 横着滑是返回
    if (dy < 7) return;
    drag.moved = true;
  }
  const r = idx.getBoundingClientRect(), y = e.clientY - r.top - 6 + idx.scrollTop;
  if (e.clientY > r.bottom - 14) idx.scrollTop += 10; else if (e.clientY < r.top + 14) idx.scrollTop -= 10;
  pick(Math.max(0, Math.min(list.length - 1, Math.floor(y / rowH))));
});
const up = () => { if (!drag) return; const d = drag; drag = null; if (d.moved) done(); else if (d.was) closeIndex(); }; // 只点一下：目录留着，再点一项
knob.addEventListener('pointerup', up);
knob.addEventListener('pointercancel', () => { drag = null; closeIndex(); });
knob.addEventListener('click', e => { if (e.detail === 0) idx.hidden ? (openIndex(knob.getBoundingClientRect().top + 26), idx.children[cur]?.focus()) : closeIndex(); }); // 键盘
document.addEventListener('pointerdown', e => { if (!idx.hidden && !e.target.closest('#idx, #knob')) closeIndex(); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeIndex(); });
