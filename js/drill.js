// 课文用的题型：选择、拼假名、排句子、自己说。这里只有出题的程序，题目在内容包里。
import { screen, $, $$, esc, SPK, say, bar, HANAMARU, wait } from './ui.js';
import { morae, toHira, pitch, pitchNum } from './data.js';
import { ding } from './audio.js';
import { shuffle } from './srs.js';

// {漢字|かな} → 注音；空格是文节分界，显示成小空隙
export const ruby = s => esc(s).replace(/\{([^|{}]+)\|([^{}]+)\}/g, '<ruby>$1<rt>$2</rt></ruby>').replace(/ /g, '<span class="sp"></span>').replace(/\n/g, '<br>');
// ---------- 句子里的生词标音调 ----------
// 写法和生词表完全相同（含注音）才算同一个词；没注音的汉字不标，免得在考读音的题里漏答案
const HARD = '[Ａ-ＺA-Z]+';
const atoms = s => [...s.matchAll(new RegExp(`\\{([^|{}]+)\\|([^{}]+)\\}|(${HARD})|(.)`, 'gs'))].map(m => (m[1] ? { b: m[1], r: m[2] } : m[3] ? { b: m[3], abc: true } : { b: m[4] }));
let dict = [];
export function setWords(ws) {
  dict = ws.map(w => {
    const at = atoms(w.w.replace('～', ''));
    if (typeof w.p !== 'number') return null;
    const known = at.filter(a => !a.abc).reduce((n, a) => n + (a.r || a.b).length, 0);
    let pos = 0;
    const seq = at.map(a => { const r = a.abc ? w.r.slice(pos, pos + w.r.length - known) : a.r || a.b; pos += r.length; return r; });
    if (seq.join('') !== w.r) return null;
    const mixed = at.some(a => a.r || a.abc), ps = pitch(w.r, w.p), cls = m => `${m.hi ? 'hi' : ''} ${m.drop ? 'drop' : ''}`, units = [];
    let k = 0;
    for (let i = 0; i < at.length;) {
      if (at[i].r || at[i].abc) {
        const n = morae(seq[i]).length;
        units.push({ end: ++i, h: `<ruby class="pw">${esc(at[i - 1].b)}<rt><span>${ps.slice(k, k += n).map(m => `<i class="pm ${cls(m)}">${m.m}</i>`).join('')}</span></rt></ruby>` });
      } else { // 一拍可能是两个字，如 ちょ
        const m = ps[k++]; i += m.m.length;
        // 有汉字的词里，假名上方放两份看不见的小字撑出等宽的位置，线就和注音一样高
        units.push({ end: i, h: mixed ? `<ruby class="pw">${m.m}<rt aria-hidden="true"><span><i class="pm gx ${cls(m)}">${m.m + m.m}</i></span></rt></ruby>` : `<i class="pm ${cls(m)}">${m.m}</i>` });
      }
    }
    units.at(-1).h += pitchNum(w.p);
    return { at, units, mixed, no: w.no };
  }).filter(Boolean).sort((a, b) => b.at.length - a.at.length);
}
const EDGE = /[\s「」『』（）。、，,？?！!―…／：:]/;
function find(at, i) {
  const prev = at[i - 1];
  for (const w of dict) {
    let j = i, k = 0; const gaps = [];
    for (; k < w.at.length; k++, j++) {
      if (k && at[j]?.b === ' ') { gaps.push(k); j++; }
      if (at[j]?.b !== w.at[k].b || at[j].r !== w.at[k].r) break;
    }
    if (k < w.at.length) continue;
    const next = at[j], after = at.slice(j, j + 3).map(a => a.b).join('');
    if (w.no && after.startsWith(w.no)) continue; // だれも……ません 的音调和 だれ 不同
    if (w.mixed ? (w.at[0].r && prev?.r) || (w.at.at(-1).r && next?.r) // 和别的汉字连成了更长的词
      : (prev && !EDGE.test(prev.b)) || (next && !EDGE.test(next.b) && !/^([はがをにへとでものやかよねだじ]|さん|ちゃん|くん)/.test(after))) continue;
    return { w, end: j, gaps };
  }
  return null;
}
// 返回一节一节的小块，背诵时按它遮
export function pieces(s) {
  const at = atoms(s), out = [[]];
  for (let i = 0; i < at.length;) {
    const hit = find(at, i);
    if (hit) { hit.w.units.forEach((u, n) => { out.at(-1).push(u.h); if (hit.gaps.includes(u.end) && n < hit.w.units.length - 1) out.push([]); }); i = hit.end; continue; }
    const a = at[i++];
    if (a.b === ' ') out.push([]);
    else out.at(-1).push(a.r ? `<ruby>${esc(a.b)}<rt>${esc(a.r)}</rt></ruby>` : a.b === '\n' ? '<br>' : esc(a.b));
  }
  return out;
}
export const SP = '<span class="sp"></span>';
export const sent = s => pieces(s).map(c => c.join('')).join(SP);

// 一段里中文提示和日语句子分开标语言，字形才对
const mixed = s => s.split('\n').map(l => (/[ぁ-ヶ{]/.test(l) ? `<span class="ja" lang="ja">${sent(l)}</span>` : esc(l))).join('<br>');
export const plain = s => s.replace(/\{([^|{}]+)\|[^{}]+\}/g, '$1');
// 没有录音时交给设备语音念的文字
export const speakText = s => plain(s).replace(/[ ～]/g, '');

export function pitchHtml(r, p) {
  const seg = Array.isArray(p) ? p : [[r, p]];
  return `<span class="ja pt" lang="ja">${seg.map(([w, a]) => (a == null ? [{ m: w }] : pitch(w, a)).map(m => `<i class="${m.hi ? 'hi' : ''} ${m.drop ? 'drop' : ''}">${m.m}</i>`).join('') + pitchNum(a)).join('')}</span>`;
}

// 拼假名用的字块：正确的拍，加上容易混的（长短音、促音、清浊音）
const PAIR = 'かがきぎくぐけげこごさざしじすずせぜそぞただちぢつづてでとどはばひびふぶへべほぼ';
const flip = c => { const i = PAIR.indexOf(c); return i < 0 ? '' : PAIR[i ^ 1]; };
export function kanaTiles(r, rnd = Math.random) {
  const ms = morae(r), kata = /[ァ-ヶ]/.test(r), out = [];
  const cand = shuffle([...new Set([kata ? 'ー' : 'う', kata ? 'ッ' : 'っ', ...ms.map(m => { const f = flip(toHira(m[0])); return f && f + m.slice(1); }), 'い', 'ん'])].filter(x => x && !ms.includes(x)), rnd);
  for (const x of cand) if (out.length < Math.max(2, Math.min(4, 9 - ms.length))) out.push(x);
  return shuffle([...ms, ...out], rnd);
}
export const norm = s => toHira(plain(s)).replace(/[\s。、，,.!！]/g, '');
export const isRight = (item, chosen) => [item.tiles, ...(item.alt || [])].some(t => norm(t.join('')) === norm(chosen.join('')));

const info = rows => (rows ? `<div class="info">${rows.map(r => `<div>${r.map((c, i) => `<span class="${i ? '' : 'nm'}">${ruby(c)}</span>`).join('')}</div>`).join('')}</div>` : '');
const verdict = (ok, html) => `<div class="fb ${ok ? 'ok' : 'no'}"><b>${ok ? '对了' : '不对'}</b>${html}</div>`;

// 依次出题。onFirst(item, ok) 只在每题第一次作答时调用；答错的隔几题再出
export function drill(items, { onQuit, onFirst, onDone, again = true, on = {} }) {
  const q = items.map(x => ({ ...x })), total = q.length, wrong = [];
  let done = 0, first = true, chosen = [], bank = [];
  const next = () => {
    if (!q.length) return onDone(wrong);
    first = !q[0].again; chosen = [];
    VIEW[q[0].type](q[0]);
  };
  const head = () => bar(done, total);
  const answer = ok => { // 记一次成绩，题目还留在屏幕上
    const it = q.shift();
    if (ok) ding();
    if (first) { onFirst?.(it, ok); if (!ok) wrong.push(it); }
    if (ok || !again) done++;
    else q.splice(Math.min(3, q.length), 0, { ...it, again: true });
  };
  const foot = (html, label = '继续') => { $('.act').innerHTML = `${html}<button class="btn" data-act="go">${label}</button>`; $('.act').scrollIntoView({ block: 'end' }); };
  const hear = (it, big) => (it.a ? `<button class="${big ? 'hear' : 'chip'}" data-act="hear" aria-label="听录音">${SPK}${big ? '' : ' 听录音'}</button>` : '');
  const play = it => say(it.a, it.say);
  const show = (html, it, extra = {}) => screen(html, { quit: onQuit, hear: () => play(it), go: next, ...on, ...extra }, { focus: true });

  const VIEW = {
    pick(it) {
      const order = it.o.length > 2 && !it.keep ? shuffle(it.o.map((_, i) => i)) : it.o.map((_, i) => i);
      show(`${head()}<div class="qa">${info(it.info)}<div class="qt">${it.qh || mixed(it.q)}</div>${hear(it, true)}${it.note ? `<p class="soft small">${ruby(it.note)}</p>` : ''}</div>
        <div class="olist">${order.map(i => `<button class="ob" data-act="pick" data-i="${i}">${it.oh ? it.oh[i] : /^[对错]$/.test(it.o[i]) ? it.o[i] : `<span class="ja" lang="ja">${ruby(it.o[i])}</span>`}</button>`).join('')}</div><div class="act"></div>`, it, {
        pick: (d, b) => {
          const ok = +d.i === it.ans;
          $$('.ob').forEach(o => { o.disabled = true; if (+o.dataset.i === it.ans) o.classList.add('ok'); });
          if (!ok) b.classList.add('no');
          answer(ok);
          foot(verdict(ok, (it.why ? `<span>${ruby(it.why)}</span>` : '') + (it.fig || '')));
        },
      });
      if (it.a) play(it);
    },
    order(it) {
      bank = shuffle([...it.tiles, ...it.extra]);
      build(it, `${it.lead ? `<p class="ja lead" lang="ja">${sent(it.lead)}</p><p class="soft small">写出问句：${esc(it.cn)}</p>` : `<div class="qt">${esc(it.cn)}</div><p class="soft small">点下面的词，排成日语。有多余的词。</p>`}`, c => isRight(it, c),
        `<span class="ja big-a" lang="ja">${sent(it.tiles.join(' '))}</span>${it.why ? `<span>${ruby(it.why)}</span>` : ''}`);
    },
    kana(it) {
      bank = kanaTiles(it.r);
      build(it, `<div class="qt">${it.cn ? esc(it.cn) : `<span class="ja" lang="ja">${esc(plain(it.w))}</span>`}</div><p class="soft small">${it.cn ? '用日语怎么说？点假名拼出来。' : '怎么读？点假名拼出来。'}</p>`, c => norm(c.join('')) === norm(it.r),
        `<span class="big-a">${pitchHtml(it.r, it.p)}${plain(it.w) === it.r ? '' : `　<span class="ja" lang="ja">${esc(plain(it.w))}</span>`}</span>`);
    },
    self(it) {
      show(`${head()}<div class="qa"><div class="qt">${mixed(it.q)}</div>${hear(it, true)}${it.note ? `<p class="soft small">${ruby(it.note)}</p>` : ''}<div class="ref"></div></div>
        <div class="act"><button class="btn" data-act="show">看答案</button></div>`, it, {
        show: () => {
          $('.ref').innerHTML = it.refHtml || `<div>${mixed(it.ref)}</div>`;
          $('.act').innerHTML = '<div class="row"><button class="btn bad" data-act="miss">没说对</button><button class="btn" data-act="got">说对了</button></div>';
        },
        miss: () => { answer(false); next(); },
        got: async (d, b) => { $$('.act button').forEach(x => { x.disabled = true; }); answer(true); await wait(420); if (b.isConnected) next(); },
      });
      if (it.a || it.say) play(it);
    },
  };
  // 点字块拼答案
  function build(it, title, right, ans) {
    const paint = () => {
      $('.slot').innerHTML = chosen.map((i, n) => `<button class="tile ja" lang="ja" data-act="back" data-n="${n}">${ruby(bank[i])}</button>`).join('') || '<span class="soft small">点字块放到这里，点错了再点一下拿回去</span>';
      $$('.bank .tile').forEach((b, i) => { b.disabled = chosen.includes(i); });
      $('[data-act=check]').disabled = !chosen.length;
    };
    show(`${head()}<div class="qa">${title}</div><div class="slot"></div><div class="bank">${bank.map((t, i) => `<button class="tile ja" lang="ja" data-act="put" data-i="${i}">${ruby(t)}</button>`).join('')}</div><div class="act"><button class="btn" data-act="check">对答案</button></div>`, it, {
      put: d => { chosen.push(+d.i); paint(); },
      back: d => { if ($('.slot').classList.contains('end')) return; chosen.splice(+d.n, 1); paint(); },
      check: () => {
        const ok = right(chosen.map(i => bank[i]));
        $('.slot').classList.add('end', ok ? 'ok' : 'no');
        $$('.bank .tile').forEach(b => { b.disabled = true; });
        answer(ok);
        foot(verdict(ok, ans));
        // 答对时先让音效响完，再念答案
        const el = $('.slot');
        if (it.a || it.say) ok ? setTimeout(() => el.isConnected && play(it), 480) : play(it);
      },
    });
    paint();
  }
  next();
}

export const finish = (title, text, extra, back) => screen(`<div class="done">${HANAMARU}<h1>${title}</h1><p class="soft">${text}</p>${extra}</div><div class="act" style="margin-top:auto"><button class="btn" data-act="ok">好</button></div>`, { ok: back }, { focus: true });
