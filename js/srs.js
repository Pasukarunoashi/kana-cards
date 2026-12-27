// 复习安排。只有计算，不碰界面和存储，方便用 node 测试。
import { GROUPS } from './data.js';

// 学完后第 1、2、4、7、14 天复习，下面是相邻两次之间隔的天数
export const GAPS = [1, 1, 2, 3, 7];

export function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n));
}
export function daysBetween(a, b) {
  const f = k => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((f(b) - f(a)) / 864e5);
}

export const emptyProgress = () => ({ v: 1, kana: {}, log: {}, lines: {}, best: {} });

export function learn(p, k, today) {
  if (p.kana[k]) return;
  p.kana[k] = { learned: today, step: 0, due: addDays(today, GAPS[0]), lapses: 0 };
}
export function grade(p, k, ok, today) {
  const s = p.kana[k];
  if (!s) return;
  s.seen = today;
  if (!ok) {
    s.step = 0; s.lapses++; s.due = addDays(today, GAPS[0]);
  } else if (s.due && s.due <= today) {
    s.step++;
    s.due = s.step < GAPS.length ? addDays(today, GAPS[s.step]) : null;
  }
  // 没到期时答对（整套复习）不提前推进，免得一天之内连跳几级
}
export const due = (p, today) => Object.keys(p.kana).filter(k => p.kana[k].due && p.kana[k].due <= today);
export const learned = p => Object.keys(p.kana);

export function nextGroup(p) {
  return GROUPS.find(g => g.k.some(k => !p.kana[k])) || null;
}
export const learnedToday = (p, today) => Object.values(p.kana).some(s => s.learned === today);
export function fullSetReady(p) {
  return GROUPS.filter(g => g.ready).every(g => g.k.every(k => p.kana[k]));
}

// 整套复习时一轮考哪些：最久没见过的先来，同一天的里面常错的先来
export function pickRound(p, n, rnd = Math.random) {
  const v = k => p.kana[k].seen || p.kana[k].learned;
  return shuffle(learned(p), rnd).sort((a, b) => (v(a) < v(b) ? -1 : v(a) > v(b) ? 1 : p.kana[b].lapses - p.kana[a].lapses)).slice(0, n);
}

export function shuffle(a, rnd = Math.random) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// 每个假名考两次：平假名一次、片假名一次，一次看字、一次听音，下次对调
export function buildQueue(p, kanas, { weight = false } = {}, rnd = Math.random) {
  const items = [];
  for (const k of kanas) {
    const s = p.kana[k] || { step: 0, lapses: 0 };
    const odd = (s.step + s.lapses) % 2;
    items.push({ k, face: 'h', type: odd ? 'hear' : 'see' }, { k, face: 'k', type: odd ? 'see' : 'hear' });
    if (weight && s.lapses >= 2) items.push({ k, face: rnd() < .5 ? 'h' : 'k', type: 'see', extra: true });
  }
  const q = shuffle(items, rnd);
  for (let i = 1; i < q.length; i++) if (q[i].k === q[i - 1].k) {
    const j = q.findIndex((x, n) => n > i && x.k !== q[i].k);
    if (j > 0) [q[i], q[j]] = [q[j], q[i]];
  }
  return q;
}
