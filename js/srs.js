// 复习安排。只有计算，不碰界面和存储，方便用 node 测试。
import { ORDER, UNITS, SETS } from './data.js';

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

export const emptyProgress = () => ({ v: 1, kana: {}, log: {}, lines: {}, best: {}, perDay: 5, words: {}, lesson: {} });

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
// 单词和假名用同一套复习安排，只是存在另一格里
export const words = p => ({ kana: p.words });
export const due = (p, today) => Object.keys(p.kana).filter(k => p.kana[k].due && p.kana[k].due <= today);
export const learned = p => Object.keys(p.kana);

// 每天学几个，用户自己设
export const MAX_PER_DAY = 30;
export const perDay = p => Math.min(MAX_PER_DAY, Math.max(1, Math.round(p.perDay) || 5));

// 接下来要学的 n 个。每天 5 个以上时，如果一行只差最后 1 个，就一起学完
export function nextBatch(p, n) {
  const rest = ORDER.filter(k => !p.kana[k]);
  if (!rest.length || n < 1) return null;
  const k = rest.slice(0, n);
  const left = UNITS.find(u => u.k.includes(k.at(-1))).k.filter(x => !p.kana[x] && !k.includes(x));
  if (n >= 5 && left.length === 1) k.push(left[0]);
  const names = UNITS.filter(u => u.k.some(x => k.includes(x))).sort((a, b) => ORDER.indexOf(a.k[0]) - ORDER.indexOf(b.k[0]))
    .map(u => (!u.k.includes('ん') ? u.name : !k.includes('ん') ? u.name : k.some(x => x !== 'ん' && u.k.includes(x)) ? u.name + '・ん' : 'ん'));
  return { k, title: names.length > 2 ? `${names[0]}到${names.at(-1)}` : names.join('・') };
}
// 今天还差几个没学
export const leftToday = (p, today) => perDay(p) - Object.values(p.kana).filter(s => s.learned === today).length;

// 按现在的速度、每次都答对来推算：还要学几天、哪天学完、复习最多的一天几个、哪天全部复习完
export function forecast(p, today, n = perDay(p)) {
  const q = structuredClone({ kana: p.kana });
  let days = 0, end = null, peak = 0, clear = null;
  for (let i = 0, t = today; i < 1000; i++, t = addDays(t, 1)) {
    const d = due(q, t);
    if (d.length) clear = t;
    peak = Math.max(peak, d.length);
    d.forEach(k => grade(q, k, true, t));
    const b = nextBatch(q, i ? n : n - Object.values(q.kana).filter(s => s.learned === t).length);
    if (b) { b.k.forEach(k => learn(q, k, t)); days++; end = t; }
    if (ORDER.every(k => q.kana[k] && !q.kana[k].due)) break;
  }
  return { days, end, peak, clear };
}
// 整套复习的范围：已经整张学完的表
export const doneSets = p => SETS.filter(s => s.all.every(k => p.kana[k]));

// 整套复习时一轮考哪些：最久没见过的先来，同一天的里面常错的先来
export function pickRound(p, kanas, n, rnd = Math.random) {
  const v = k => p.kana[k].seen || p.kana[k].learned;
  return shuffle(kanas, rnd).sort((a, b) => (v(a) < v(b) ? -1 : v(a) > v(b) ? 1 : p.kana[b].lapses - p.kana[a].lapses)).slice(0, n);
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
