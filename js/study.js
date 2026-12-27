// 学新卡、小测、复习
import { CARDS, ROMAJI, SAME_SOUND, SETS, lookalikes, origin, setOf, shape, pitch, pitchNum, morae, toHira } from './data.js';
import { glyph, animate, strokeCount } from './glyph.js';
import { screen, $, $$, SPK, say, bar, HANAMARU, wait } from './ui.js';
import { buildQueue, shuffle, learn, grade, learned, nextBatch, perDay, doneSets } from './srs.js';
import { toneGuide } from './tone.js';
import * as audio from './audio.js';

const two = k => (k.length > 1 ? 'two' : '');
const faceName = f => (f === 'h' ? '平假名' : '片假名');

const wordRow = w => `<button class="word" data-act="word" data-w="${w.w}">
  <span><span class="ja pt" lang="ja">${pitch(w.w, w.a).map(m => `<i class="${m.hi ? 'hi' : ''} ${m.drop ? 'drop' : ''}">${m.m}</i>`).join('')}${pitchNum(w.a)}</span>${w.kj ? `<span class="ja kj" lang="ja">${w.kj}</span>` : ''}</span>
  <span class="zh">${w.zh} ${SPK}</span></button>`;

// 每天学得少时，同一行后面的假名可能还没学到，用到它们的单词先不显示；一个都不剩就照常显示
function pickWords(words, known) {
  const ok = words.filter(w => !known || morae(toHira(w.w)).every(m => known.has(m) || 'ーっ'.includes(m)));
  return ok.length ? ok : words;
}
function face(k, f, known) {
  const c = CARDS[k], ch = shape(k, f), words = pickWords(c[f], known);
  return `<div class="face f-${f} ${f === 'k' ? 'back' : ''}" ${f === 'k' ? 'inert' : ''}>
    <header>${faceName(f)}<span lang="ja">${origin(k, f)}</span></header>
    <div class="big ${two(k)}">${glyph(ch, { grid: true, nums: true })}</div>
    <div class="roma">${ROMAJI[k]}</div>
    <div class="tools"><button data-act="kana" aria-label="听发音">${SPK} 发音</button><button data-act="order">看笔顺</button><button data-act="trace">描一描</button></div>
    ${f === 'h' ? `<p class="tip">${c.tip}</p>` : ''}
    <div class="words">${words.length ? '<button class="tq" data-act="tone">红线和数字怎么读？</button>' : ''}${words.map(wordRow).join('') || (f === 'h' ? '' : `<div class="word none">${c.none || '现在学过的假名还拼不出常用的片假名单词，先认字形。'}</div>`)}</div>
  </div>`;
}

// 一组卡片。onDone 在翻完最后一张后调用
export function cards(app, ks, { onQuit, onDone, doneText, start = 0, known }) {
  let i = start, back = false;
  const cur = () => shape(ks[i], back ? 'k' : 'h');
  const svg = () => $(back ? '.face.back .glyph' : '.face:not(.back) .glyph');
  function draw() {
    back = false;
    screen(`${bar(i, ks.length)}
      <div class="flip"><div class="flip-in">${face(ks[i], 'h', known)}${face(ks[i], 'k', known)}</div></div>
      <div class="act row">${i ? '<button class="btn quiet" data-act="prev" style="flex:.5">上一张</button>' : ''}<button class="btn" data-act="main">翻面看片假名</button></div>`, on, { focus: true });
    $('.flip').addEventListener('click', e => { if (!e.target.closest('button')) flip(); });
    say('k:' + ks[i]);
  }
  function flip() {
    back = !back;
    $('.flip').classList.toggle('on', back);
    $('.face.back').inert = !back;
    $('.face:not(.back)').inert = back;
    const b = $('[data-act=main]');
    b.classList.toggle('k', back);
    b.textContent = !back ? '翻面看片假名' : i < ks.length - 1 ? '下一张' : doneText;
    say('k:' + ks[i]);
  }
  const on = {
    quit: onQuit,
    prev: () => { i--; draw(); },
    main: () => { if (!back) return flip(); if (i < ks.length - 1) { i++; draw(); } else onDone(); },
    kana: () => say('k:' + ks[i]),
    word: d => say('w:' + d.w),
    tone: () => { const b = back; toneGuide(app, () => { draw(); if (b) flip(); }); },
    order: () => animate(svg()),
    trace: () => trace(cur(), back ? 'k' : 'h', 'k:' + ks[i]),
  };
  draw();
}

// 用手指描
function trace(ch, f, key) {
  const n = strokeCount(ch);
  const d = document.createElement('div');
  d.className = `sheet f-${f}`;
  d.innerHTML = `<div class="bar"><button data-t="x">返回</button><span style="flex:1"></span><button data-t="play" aria-label="听发音" style="color:var(--c);text-align:right">${SPK}</button></div>
    <div class="pad ${two(ch)}"><div style="position:absolute;inset:0;padding:0">${glyph(ch, { grid: true, nums: true })}</div><canvas></canvas></div>
    <p class="msg">一共 ${n} 画，照着数字的顺序写。</p>
    <div class="row"><button class="btn quiet" data-t="order">看笔顺</button><button class="btn quiet" data-t="clear">重写</button></div>`;
  document.body.append(d);
  const cv = $('canvas', d), ctx = cv.getContext('2d'), msg = $('.msg', d);
  const dpr = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
  cv.width = w * dpr; cv.height = h * dpr;
  ctx.scale(dpr, dpr);
  ctx.lineWidth = h * .06; ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = getComputedStyle(d).getPropertyValue('--c');
  let count = 0, last = null;
  const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.onpointerdown = e => {
    e.preventDefault();
    cv.setPointerCapture(e.pointerId);
    last = at(e);
    ctx.beginPath(); ctx.moveTo(...last); ctx.lineTo(last[0] + .1, last[1]); ctx.stroke();
  };
  cv.onpointermove = e => {
    if (!last) return;
    for (const ev of e.getCoalescedEvents?.() || [e]) { const p = at(ev); ctx.beginPath(); ctx.moveTo(...last); ctx.lineTo(...p); ctx.stroke(); last = p; }
  };
  cv.onpointerup = cv.onpointercancel = () => {
    if (!last) return;
    last = null; count++;
    msg.textContent = count < n ? `第 ${count} 画，还有 ${n - count} 画。` : count === n ? `${n} 画写完了。对照一下形状，可以重写几遍。` : `多写了 ${count - n} 画，这个字只有 ${n} 画。`;
  };
  const clear = () => { ctx.clearRect(0, 0, w, h); count = 0; msg.textContent = `一共 ${n} 画，照着数字的顺序写。`; };
  d.addEventListener('click', e => {
    const t = e.target.closest('[data-t]')?.dataset.t;
    if (t === 'x') d.remove();
    if (t === 'play') say(key);
    if (t === 'clear') clear();
    if (t === 'order') { clear(); d.style.setProperty('--ghost', 'transparent'); const g = $('.glyph', d); g.style.color = 'var(--c)'; animate(g); Promise.allSettled(g._anims.map(a => a.finished)).then(() => { g.style.color = ''; d.style.removeProperty('--ghost'); }); }
  });
}

// 四个选项：先放容易看混的，再从学过的里补
export function choices(k, f, pool, n = 4) {
  const bad = new Set([k, ...(SAME_SOUND[k] || [])]);
  pool = pool.filter(x => x.length === k.length); // 拗音只和拗音放在一起，不然一眼就能排除
  // 学过的还不够凑选项时，从同一张表里接着往后借几个
  const all = setOf(k).all, at = all.indexOf(k);
  for (let i = 1; pool.length < n + 2 && i < all.length; i++) { const x = all[(at + i) % all.length]; if (!pool.includes(x)) pool.push(x); }
  const like = lookalikes(k, f).filter(x => pool.includes(x) && !bad.has(x));
  const rest = shuffle(pool.filter(x => !bad.has(x) && !like.includes(x)));
  return shuffle([k, ...[...like, ...rest].slice(0, n - 1)]);
}

// 出题。onFirst(k, face, ok) 在每题第一次作答时调用；答错的题隔几题再出
export function quiz(queue, pool, { onQuit, onFirst, onDone }) {
  const q = queue.map(x => ({ ...x }));
  const total = q.length;
  let done = 0, locked = false;
  const wrong = new Map();

  function next() {
    if (!q.length) return onDone([...wrong.values()]);
    const it = q[0], ch = shape(it.k, it.face);
    locked = false;
    if (it.type === 'hear') {
      screen(`${bar(done, total)}<div class="ask f-${it.face}"><p class="soft">听一听，选出${faceName(it.face)}</p><button class="hear" data-act="hear" aria-label="再听一遍">${SPK}</button><div class="roma"></div></div>
        <div class="opts ${two(it.k)} f-${it.face}">${choices(it.k, it.face, pool).map(k => `<button class="opt" data-act="pick" data-k="${k}" aria-label="${shape(k, it.face)}">${glyph(shape(k, it.face))}</button>`).join('')}</div><div class="verdict" aria-live="polite"></div>`, on, { focus: true });
      say('k:' + it.k);
    } else {
      screen(`${bar(done, total)}<div class="ask f-${it.face}"><p class="soft">念出来，再看答案</p><div class="big ${two(it.k)}">${glyph(ch)}</div><div class="roma"></div></div><div class="act"><button class="btn ${it.face === 'k' ? 'k' : ''}" data-act="show">看答案</button></div>`, on, { focus: true });
    }
  }
  function settle(ok) {
    const it = q.shift();
    if (!it.again) onFirst?.(it.k, it.face, ok);
    if (ok) done++;
    else {
      wrong.set(it.k + it.face, { k: it.k, face: it.face });
      q.splice(Math.min(3, q.length), 0, { ...it, again: true });
    }
  }
  const on = {
    quit: onQuit,
    hear: () => say('k:' + q[0].k),
    show: () => {
      const it = q[0];
      $('.roma').textContent = ROMAJI[it.k];
      $('.act').innerHTML = '<div class="row"><button class="btn bad" data-act="miss">没想起来</button><button class="btn" data-act="got">记得</button></div>';
      say('k:' + it.k);
    },
    miss: () => { settle(false); next(); },
    got: async (d, b) => { $$('.act button').forEach(x => { x.disabled = true; }); settle(true); audio.ding(); await wait(420); if (b.isConnected) next(); },
    pick: async (d, b) => {
      if (locked) return;
      locked = true;
      const it = q[0], ok = d.k === it.k;
      $$('.opt').forEach(o => { o.disabled = true; if (o.dataset.k === it.k) o.classList.add('ok'); });
      $('.roma').textContent = ROMAJI[it.k];
      settle(ok);
      if (ok) { audio.ding(); await wait(700); if (b.isConnected) next(); return; }
      b.classList.add('no');
      $('.verdict').innerHTML = `<button class="btn quiet" data-act="go">你选的是 ${ROMAJI[d.k]}，继续</button>`;
      q.unshift({ ...it }); // 停在这题上，方便再听一遍
      on.go = () => { q.shift(); next(); };
    },
  };
  next();
}

const doneScreen = (title, text, wrong, home) => {
  screen(`<div class="done">${HANAMARU}<h1>${title}</h1><p class="soft">${text}</p>
    ${wrong.length ? `<p class="small soft">这几个答错过：</p><div class="retry">${wrong.map(x => `<span class="f-${x.face} ${two(x.k)}">${glyph(shape(x.k, x.face))}</span>`).join('')}</div>` : ''}</div>
    <div class="act" style="margin-top:auto"><button class="btn" data-act="ok">好</button></div>`, { ok: home }, { focus: true });
};

function afterText(p, ks) {
  const next = nextBatch(p, perDay(p)), done = doneSets(p).filter(s => s.all.some(k => ks.includes(k)));
  if (!next) return '清音、浊音、拗音全部学完了。接下来按时复习，也可以整套复习。';
  return done.length ? `${done.map(s => s.name).join('、')}全部学完了，可以整套复习。明天复习完，接着学${next.title}。` : '明天会先复习这些，再学新的。';
}

export function startLearn(app, group) {
  const ks = group.k.filter(k => !app.p.kana[k]);
  cards(app, ks, {
    known: new Set([...ks, ...learned(app.p)]),
    onQuit: app.home, doneText: '开始小测',
    onDone: () => {
      const pool = [...new Set([...ks, ...learned(app.p)])];
      const items = shuffle(ks.flatMap(k => [{ k, face: 'h', type: 'hear' }, { k, face: 'k', type: 'hear' }]));
      quiz(items, pool, {
        onQuit: app.home,
        onDone: async wrong => {
          const t = app.today();
          ks.forEach(k => learn(app.p, k, t));
          await app.save();
          doneScreen(`${ks.length} 个新假名学完了`, afterText(app.p, ks), wrong, app.home);
        },
      });
    },
  });
}

export function startReview(app, kanas, full = false) {
  // 一个假名的两面都答完才算数，中途退出时已经答完的会保留
  const queue = buildQueue(app.p, kanas, { weight: full });
  const left = {}, ok = {};
  queue.forEach(x => { left[x.k] = (left[x.k] || 0) + 1; ok[x.k] = true; });
  quiz(queue, learned(app.p), {
    onQuit: app.home,
    onFirst: (k, f, good) => {
      ok[k] &&= good;
      if (--left[k] === 0) { grade(app.p, k, ok[k], app.today()); app.save(); }
    },
    onDone: wrong => doneScreen(full ? '整套复习完了' : '今天的复习完了', wrong.length ? '答错的明天会再出现。' : '全部一次答对。', wrong, app.home),
  });
}
// 全部卡片：没学到的也能看，只看不记进度
export function allCards(app, top = 0) {
  const back = () => allCards(app, y);
  let y = top;
  screen(`<div class="bar"><button data-act="quit">返回</button></div><h1>全部卡片</h1><p class="soft">点一个假名看它的卡片。这里只是翻看，不会记成学过。</p>
    ${SETS.map((s, n) => `<h2>${s.name} ${s.all.length}</h2><div class="all ${s.id} f-h">${s.rows.map(r => r.k.map((k, x) => (r.ghost?.includes(x) ? '<i></i>' : pickCell(k, n))).join('')).join('')}${s.tail ? pickCell(s.tail, n) : ''}</div>`).join('')}`, {
    quit: app.home,
    open: d => {
      y = $('#view').scrollTop;
      const ks = SETS[d.s].all;
      cards(app, ks, { onQuit: back, onDone: back, doneText: '看完了', start: ks.indexOf(d.k) });
    },
  }, { focus: true });
  $('#view').scrollTop = top;
}
const pickCell = (k, s) => `<button class="cell" data-act="open" data-k="${k}" data-s="${s}" aria-label="${k}">${glyph(k)}</button>`;

export const browse = (app, ks) => cards(app, ks, { onQuit: app.home, onDone: app.home, doneText: '看完了' });
