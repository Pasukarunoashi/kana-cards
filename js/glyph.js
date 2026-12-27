// 用笔画数据画假名，全软件的大字都用它，字形保持手写体的样子
import { STROKES } from './strokes.js';

// 拗音是两个字：后面的小字缩小、靠右下，拼成一个宽的字形
const W2 = 154, DX = 84, DY = 20, K = .78;
const parts = ch => [...ch].map((c, i) => ({ s: STROKES[c], at: i ? ([x, y]) => [DX + x * K, DY + y * K] : v => v, t: i ? ` transform="translate(${DX} ${DY}) scale(${K})"` : '' }));

export function glyph(ch, { grid = false, nums = false, cls = '' } = {}) {
  if (ch.length > 1) {
    const ps = parts(ch);
    return `<svg class="glyph wide ${cls}" viewBox="4 0 ${W2} 109" role="img" aria-label="${ch}">${grid ? `<path class="g-grid" d="M54.5 2V107M6 54.5H${W2 + 2}M99 2V107"/>` : ''}${ps.map(({ s, t }) => s.p.map(d => `<path class="g-s"${t} d="${d}"/>`).join('')).join('')}${nums ? ps.flatMap(({ s, at }) => s.n.map(at)).map(([x, y], i) => `<text class="g-num" x="${x}" y="${y}">${i + 1}</text>`).join('') : ''}</svg>`;
  }
  const s = STROKES[ch];
  if (!s) return `<span class="glyph-text" lang="ja">${ch}</span>`;
  const g = grid ? '<path class="g-grid" d="M54.5 2V107M2 54.5H107"/>' : '';
  const n = nums ? s.n.map(([x, y], i) => `<text class="g-num" x="${x}" y="${y}">${i + 1}</text>`).join('') : '';
  return `<svg class="glyph ${cls}" viewBox="0 0 109 109" role="img" aria-label="${ch}">${g}${s.p.map(d => `<path class="g-s" d="${d}"/>`).join('')}${n}</svg>`;
}
export const strokeCount = ch => parts(ch).reduce((n, { s }) => n + (s?.p.length || 0), 0);

// 一笔一笔写出来；再次调用会打断上一次
export function animate(svg) {
  if (!svg) return;
  const paths = [...svg.querySelectorAll('.g-s')];
  svg._anims?.forEach(a => a.cancel());
  svg.querySelectorAll('.g-ghost').forEach(e => e.remove());
  const first = paths[0];
  for (const p of paths) {
    const c = p.cloneNode();
    c.setAttribute('class', 'g-ghost');
    first.before(c);
  }
  let t = 150;
  svg._anims = paths.map(p => {
    const len = p.getTotalLength();
    const dur = Math.max(260, len * 8);
    const a = p.animate(
      [{ strokeDasharray: `${len} ${len + 10}`, strokeDashoffset: len + 6 }, { strokeDasharray: `${len} ${len + 10}`, strokeDashoffset: 0 }],
      { duration: dur, delay: t, fill: 'backwards', easing: 'ease-in-out' });
    t += dur + 180;
    return a;
  });
  Promise.allSettled(svg._anims.map(a => a.finished)).then(r => {
    if (r.every(x => x.status === 'fulfilled')) svg.querySelectorAll('.g-ghost').forEach(e => e.remove());
  });
}
