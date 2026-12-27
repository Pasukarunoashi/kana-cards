// 课文：单词、语法、听、背、写、习题。内容全部来自导入的内容包，这里只有页面和流程。
import { screen, $, $$, esc, toast, SPK, say, bar, wait } from './ui.js';
import * as store from './store.js';
import * as audio from './audio.js';
import { toneGuide } from './tone.js';
import { words as W, learn, grade, due, shuffle } from './srs.js';
import { drill, finish, ruby, plain, speakText, pitchHtml, setWords, sent, pieces, SP } from './drill.js';

export async function lessons() {
  return (await store.listPacks()).flatMap(p => (p.lessons || []).map((L, i) => ({ ...L, pack: p.id, at: p.imported, cast: p.cast, story: p.story, first: !i }))).sort((a, b) => a.no - b.no);
}
// 内容包里的图：先放占位，再从手机里读出来
const urls = new Map();
const pic = (L, f, cls, alt = '') => `<img class="${cls}" data-pic="${esc(`${L.pack}/${f}`)}" data-at="${L.at}" alt="${esc(alt)}">`;
function show(html, on, opt) {
  screen(html, on, opt);
  $$('img[data-pic]').forEach(async im => {
    const k = im.dataset.at + im.dataset.pic;
    if (!urls.has(k)) urls.set(k, store.getFile(im.dataset.pic).then(b => (b ? URL.createObjectURL(new Blob([b], { type: 'image/webp' })) : '')));
    const u = await urls.get(k);
    if (u) im.src = u; else im.remove();
  });
}
const people = L => (L.cast || []).flatMap(g => g.people);
const who = (L, x) => { const c = people(L).find(p => p.short === x.who); return `<span class="who ja" lang="ja">${c ? pic(L, c.face, 'av') : ''}${ruby(x.who)}</span>`; };
// 每课的记录：done 做完的步骤，note 自己写的话，wrong 错题，marks 会背的句子
const rec = (app, id) => { const r = (app.p.lesson[id] ||= {}); r.done ||= {}; r.note ||= {}; r.wrong ||= {}; r.marks ||= {}; return r; };
const finishStep = (app, L, key) => { rec(app, L.id).done[key] ||= app.today(); return app.save(); };
const wordMap = Ls => new Map(Ls.flatMap(L => L.words.map(w => [w.id, w])));

export async function dueWords(app) {
  const ids = due(W(app.p), app.today());
  if (!ids.length) return ids;
  const m = wordMap(await lessons());
  return ids.filter(id => m.has(id));
}
// 常忘的单词：答错过，之后还没有连续答对三次
const missed = (app, L) => L.words.filter(w => { const s = app.p.words[w.id]; return s && s.lapses > 0 && s.step < 3; });

const learnedGroups = (app, L) => L.groups.filter(g => g.words.every(id => app.p.words[id])).length;
function steps(app, L) {
  const r = rec(app, L.id), d = r.done, g = learnedGroups(app, L), items = L.quiz.flatMap(q => q.items), n = items.filter(x => d['q:' + x.id]).length;
  return [
    { id: 'cast', name: '出场人物', sub: '先认识一下课文里的人', ok: d.cast, hide: !L.cast || !L.first },
    { id: 'sounds', name: '促音和长音', sub: '先分清拍子，单词里到处都是', ok: d.sounds, hide: !L.sounds },
    { id: 'words', name: '单词', sub: g < L.groups.length ? `${L.groups.length} 组，学完 ${g} 组` : `${L.words.length} 个都学过了`, ok: g === L.groups.length },
    { id: 'grammar', name: '语法', sub: `${L.grammar.length} 点，看懂后用自己的话写一遍`, ok: d.grammar },
    { id: 'listen', name: '听和说', sub: '先只听，再一句一句跟着说', ok: d.listen },
    { id: 'recite', name: '读和背', sub: '一点点遮住，直到能背出来', ok: d.recite },
    { id: 'write', name: '写', sub: `看中文写日语，再${L.compose.name}`, ok: d.write },
    { id: 'quiz', name: '习题', sub: n ? `${items.length} 题，做了 ${n} 题` : `${L.quiz.map(q => q.name).join('、')}，共 ${items.length} 题`, ok: n === items.length },
  ].filter(s => !s.hide);
}
export async function nextStep(app) {
  // 开始学过某一课后，首页才提醒继续
  for (const L of await lessons()) {
    const began = Object.keys(app.p.lesson[L.id]?.done || {}).length || L.words.some(w => app.p.words[w.id]);
    const s = began && steps(app, L).find(x => !x.ok);
    if (s) return { id: L.id, no: L.no, name: s.name };
  }
  return null;
}

export async function lessonList(app) {
  const Ls = await lessons();
  const C = Ls.find(L => L.cast);
  show(`<h1>课文</h1>${C ? `<button class="panel castb" data-act="cast"><span><b>出场人物</b><span class="soft small">${people(C).length} 个人，点开看介绍</span></span><span class="avs">${people(C).slice(0, 4).map(p => pic(C, p.face, 'av')).join('')}</span></button>` : ''}${Ls.map(L => {
    const st = steps(app, L), n = st.filter(s => s.ok).length;
    return `<button class="panel lesson" data-act="open" data-id="${L.id}">${L.img ? pic(L, L.img, 'cover') : ''}<span class="soft small">${esc(L.book)}　第 ${L.no} 课</span><span class="ja t" lang="ja">${ruby(L.title)}</span><span class="soft">${esc(L.cn)}</span><span class="track"><i style="width:${n / st.length * 100}%"></i></span><span class="soft small">${n ? `${st.length} 步，做完 ${n} 步` : `${st.length} 步，还没开始`}</span></button>`;
  }).join('') || '<div class="panel"><b>还没有课文</b><p class="soft">课文在单独的内容包里。收到文件后存到手机的“文件”，再到“我的”里导入。</p><button class="btn" data-act="me">去导入</button></div>'}`, {
    open: d => openLesson(app, d.id), me: () => app.go('me'), cast: () => cast(app, C, () => lessonList(app)),
  });
}

export async function openLesson(app, id) {
  const all = await lessons(), L = all.find(x => x.id === id);
  if (!L) return lessonList(app);
  audio.warm(L.id + ':', 'cast:'); // 这一课的录音先准备好
  setWords(all.filter(x => x.no <= L.no).flatMap(x => x.words)); // 句子里学过的生词都标音调
  const home = () => openLesson(app, id), r = rec(app, id), miss = missed(app, L), items = L.quiz.flatMap(q => q.items), bad = items.filter(x => r.wrong[x.id]);
  const known = L.words.filter(w => app.p.words[w.id]);
  const st = steps(app, L), now = st.find(s => !s.ok);
  screen(`<div class="bar"><button data-act="back">全部课文</button></div><p class="soft small" style="margin:0">第 ${L.no} 课</p><h1 class="ja lt" lang="ja">${ruby(L.title)}</h1><p class="soft">${esc(L.cn)}</p>
    <div class="panel steps">${st.map((s, i) => `<button data-act="step" data-s="${s.id}" class="${s.ok ? 'ok' : ''} ${s === now ? 'now' : ''}"><i>${s.ok ? '✓' : i + 1}</i><span><b>${s.name}</b><span class="soft small">${s.sub}</span></span></button>`).join('')}</div>
    <h2>本课总结</h2><div class="panel">
      <div class="kv"><span><b>常忘的单词 ${miss.length} 个</b><br><span class="soft small">${miss.length ? miss.slice(0, 6).map(w => esc(w.r)).join('、') + (miss.length > 6 ? '……' : '') : '答错的单词会自动收进来，复习时连续答对 3 次后移走'}</span></span>${miss.length ? '<button class="chip" data-act="miss">练习</button>' : ''}</div>
      <div class="kv"><span><b>错题 ${bad.length} 道</b><br><span class="soft small">${bad.length ? '重做答对后移走' : '习题答错会收进来'}</span></span>${bad.length ? '<button class="chip" data-act="bad">重做</button>' : ''}</div></div>
    ${known.length ? `<h2>整课检验</h2><p class="soft small">考学过的 ${known.length} 个单词。答错的明天会再复习。</p><div class="row"><button class="btn quiet" data-act="t-write">看中文写日语</button><button class="btn quiet" data-act="t-hear">听日语说中文</button></div>` : ''}`, {
    back: () => lessonList(app),
    step: d => STEP[d.s](app, L, home),
    miss: () => testWords(app, miss, ['write', 'hear'], home, '练完了'),
    bad: () => runQuiz(app, L, bad, '错题重做完了', home),
    't-write': () => testWords(app, known, ['write'], home, '看中文写日语，考完了'),
    't-hear': () => testWords(app, known, ['hear'], home, '听日语说中文，考完了'),
  });
}

const STEP = { cast, sounds, words, grammar, listen, recite, write, quiz };
const listen1 = (x, rate) => say(x.a, speakText(x.ja), rate);
const top = (label = '返回') => `<div class="bar"><button data-act="quit">${label}</button></div>`;

// ---------- 出场人物 ----------
function cast(app, L, home) {
  const all = people(L);
  audio.warm('cast:');
  show(`${top()}<h1>出场人物</h1><p>${esc(L.story || '')}</p>${L.cast.map(g => `<h2>${esc(g.name)}</h2>${g.people.map(p => `<button class="panel person" data-act="say" data-i="${all.indexOf(p)}">${pic(L, p.img, 'pp', p.cn)}<span><span class="ja nm" lang="ja">${ruby(p.ja)}</span><b>${esc(p.cn)} ${SPK}</b><span class="soft small">${esc(p.role)}</span><span class="small">${esc(p.text)}</span></span></button>`).join('')}`).join('')}
    <div class="act"><button class="btn" data-act="ok">都认识了</button></div>`, {
    quit: home,
    say: d => say(all[d.i].a || '-', all[d.i].say),
    ok: async () => { await finishStep(app, L, 'cast'); home(); },
  }, { focus: true });
}

// ---------- 促音和长音 ----------
function sounds(app, L, home) {
  const all = L.sounds.flatMap(s => s.pairs);
  screen(`${top()}<h1>促音和长音</h1>${L.sounds.map((s, i) => `<h2>${s.name}</h2><p>${esc(s.text)}</p><div class="panel pairs">${s.pairs.map((p, j) => `<div>${p.map((x, k) => `<button data-act="say" data-i="${i}" data-j="${j}" data-k="${k}">${pitchHtml(x.r, x.p)}<span class="soft small">${esc(x.cn)} ${SPK}</span></button>`).join('')}</div>`).join('')}</div>`).join('')}
    <div class="act"><button class="btn" data-act="test">听音分辨</button></div>`, {
    quit: home,
    say: d => { const x = L.sounds[d.i].pairs[d.j][d.k]; say(x.a, x.r); },
    test: () => drill(shuffle(all.map(p => { const i = Math.random() < .5 ? 0 : 1; return { id: p[i].a, type: 'pick', q: '听到的是哪一个？', o: p.map(x => `${x.r}（${x.cn}）`), ans: i, a: p[i].a, say: p[i].r }; })), {
      onQuit: home,
      onDone: async wrong => { await finishStep(app, L, 'sounds'); finish('分清了', wrong.length ? `第一次答错了 ${wrong.length} 组，可以回来再听几遍。` : '全部一次听对。', '', home); },
    }),
  }, { focus: true });
}

// ---------- 单词 ----------
const diffHtml = w => (w.diff ? `<div class="diff">${w.diff.map(([j, c]) => `<span>日语 <b class="ja" lang="ja">${j}</b>　简体 <b>${c}</b></span>`).join('')}</div>` : '');
function words(app, L, home) {
  const back = () => words(app, L, home), m = wordMap([L]);
  screen(`${top()}<h1>单词</h1><p class="soft">每组先看卡片，再考两遍：看中文写日语，听日语说中文。</p><button class="btn quiet" data-act="list" style="margin:0 0 14px">生词表</button>
    ${L.groups.map((g, i) => { const ok = g.words.every(id => app.p.words[id]); return `<button class="panel grp" data-act="g" data-i="${i}"><span><b>${esc(g.name)}</b><span class="soft small ja" lang="ja">${g.words.map(id => ruby(m.get(id).w)).join('、')}</span></span><span class="${ok ? 'okt' : 'soft'} small">${ok ? '学过了' : `${g.words.length} 个`}</span></button>`; }).join('')}`, {
    quit: home,
    list: () => wordList(app, L, m, back),
    g: d => { const g = L.groups[d.i], ws = g.words.map(id => m.get(id)); wordCards(ws, { onQuit: back, onDone: () => learnTest(app, L, ws, g.name, back) }); },
  }, { focus: true });
}
// 整课单词排在一起，点一下听发音
function wordList(app, L, m, back) {
  screen(`${top()}<h1>生词表</h1><p class="soft">红线在上面的地方念高。数字是第几拍后降下来，⓪ 是一直不降。点单词听发音。</p><button class="link" data-act="tone" style="text-align:left">音调怎么读？</button>
    ${L.groups.map(g => `<h2>${esc(g.name)}</h2><div class="panel wlist">${g.words.map(id => m.get(id)).map(w => `<button class="exl" data-act="say" data-id="${w.id}"><span class="wl1">${pitchHtml(w.r, w.p)}${plain(w.w).replace('～', '') === w.r ? '' : `<span class="ja" lang="ja">${esc(plain(w.w))}</span>`}</span><span class="soft small">${esc(w.cn)}</span>${SPK}</button>`).join('')}</div>`).join('')}`, {
    quit: back, say: d => { const w = m.get(d.id); say(w.a, w.r); },
    tone: () => toneGuide(app, () => wordList(app, L, m, back)),
  }, { focus: true });
}
function wordCards(ws, { onQuit, onDone }) {
  let i = 0;
  const draw = () => {
    const w = ws[i];
    screen(`${bar(i, ws.length)}<div class="wcard f-h"><div class="ja wk" lang="ja">${esc(plain(w.w))}</div>${pitchHtml(w.r, w.p)}<div class="cn">${esc(w.cn)}</div>
      <div class="tools"><button data-act="say">${SPK} 发音</button><button data-act="slow">慢一点</button></div>${diffHtml(w)}${w.note ? `<p class="tip">${esc(w.note)}</p>` : ''}</div>
      <div class="act row">${i ? '<button class="btn quiet" data-act="prev" style="flex:.5">上一个</button>' : ''}<button class="btn" data-act="next">${i < ws.length - 1 ? '下一个' : '开始检验'}</button></div>`, {
      quit: onQuit, say: () => say(w.a, w.r), slow: () => say(w.a, w.r, .7), prev: () => { i--; draw(); }, next: () => { if (++i < ws.length) draw(); else onDone(); },
    }, { focus: true });
    say(w.a, w.r);
  };
  draw();
}
const wordItem = (w, type) => (type === 'write'
  ? { id: w.id, type: 'kana', cn: w.cn, w: w.w, r: w.r, p: w.p, a: w.a, say: w.r }
  : { id: w.id, type: 'self', q: '听一听，说出中文意思', a: w.a, say: w.r, refHtml: `<div class="ja wk" lang="ja">${esc(plain(w.w))}</div>${pitchHtml(w.r, w.p)}<div class="cn">${esc(w.cn)}</div>` });
// 相邻两题尽量不是同一个词
function mix(ws, types) {
  const a = types.flatMap(t => shuffle(ws).map(w => wordItem(w, t)));
  for (let i = 1; i < a.length; i++) if (a[i].id === a[i - 1].id) { const j = a.findIndex((x, n) => n > i && x.id !== a[i].id); if (j > 0) [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const uniq = wrong => [...new Map(wrong.map(x => [x.id, x])).values()];
const wrongList = wrong => (wrong.length ? `<p class="small soft">这些答错过：</p><div class="wl">${wrong.map(x => `<span class="ja" lang="ja">${ruby(x.w || x.ja || '')}</span>`).join('')}</div>` : '');

function learnTest(app, L, ws, name, back) {
  const m = wordMap([L]), fresh = ws.filter(w => !app.p.words[w.id]);
  drill(mix(ws, ['hear', 'write']), {
    onQuit: back,
    onDone: async wrong => {
      const bad = uniq(wrong), t = app.today(), p = W(app.p);
      fresh.forEach(w => learn(p, w.id, t));
      bad.forEach(x => grade(p, x.id, false, t));
      await app.save();
      finish(`“${esc(name)}”学完了`, '明天会先复习这些。', wrongList(bad.map(x => m.get(x.id))), back);
    },
  });
}
// 不改复习日期的检验；答错的会记进“常忘的单词”
function testWords(app, ws, types, back, title) {
  const m = new Map(ws.map(w => [w.id, w])), ok = {};
  drill(mix(ws, types), {
    onQuit: back,
    onFirst: (it, good) => {
      if (!good) { grade(W(app.p), it.id, false, app.today()); app.save(); }
      ok[it.id] = (ok[it.id] ?? true) && good;
    },
    onDone: wrong => { const bad = uniq(wrong); finish(title, bad.length ? `${ws.length} 个里答错 ${bad.length} 个，明天再复习。` : `${ws.length} 个全部一次答对。`, wrongList(bad.map(x => m.get(x.id))), back); },
  });
}
export async function startWordReview(app, ids) {
  const m = wordMap(await lessons()), ws = ids.map(id => m.get(id)), left = {}, ok = {};
  ws.forEach(w => { left[w.id] = 2; ok[w.id] = true; });
  drill(mix(ws, ['hear', 'write']), {
    onQuit: app.home,
    onFirst: (it, good) => {
      ok[it.id] &&= good;
      if (--left[it.id] === 0) { grade(W(app.p), it.id, ok[it.id], app.today()); app.save(); }
    },
    onDone: wrong => { const bad = uniq(wrong); finish('单词复习完了', bad.length ? '答错的明天会再出现。' : '全部一次答对。', wrongList(bad.map(x => m.get(x.id))), app.home); },
  });
}

// ---------- 语法 ----------
function grammar(app, L, home) {
  const r = rec(app, L.id), n = L.grammar.length, tables = L.tables || (L.table ? [L.table] : []);
  screen(`${top()}<h1>语法</h1>${L.grammar.map((g, i) => `<section class="panel gr"><h3 class="ja" lang="ja">${i + 1}　${ruby(g.name)}</h3>${g.mean ? `<p class="mean">${esc(g.mean)}</p>` : ''}<p>${esc(g.text)}</p>
      ${g.ex.map((x, j) => `<button class="exl" data-act="say" data-i="${i}" data-j="${j}"><span class="ja" lang="ja">${sent(x.ja)}</span><span class="soft small">${esc(x.cn)}</span>${SPK}</button>`).join('')}
      ${g.ask ? `<label class="own"><span class="small">${esc(g.ask)}</span><textarea data-g="${g.id}" rows="2" placeholder="写给以后的自己看">${esc(r.note[g.id] || '')}</textarea></label>` : ''}</section>`).join('')}
    ${tables.map((t, k) => `<h2>${esc(t.name)}</h2><p class="soft">${ruby(t.text)}</p><div class="panel tb">${t.rows.map((x, i) => `<button data-act="tb" data-k="${k}" data-i="${i}"><span class="ja" lang="ja">${ruby(x[0])}</span><span class="soft small">${esc(x[1])}</span><span class="ja" lang="ja">${ruby(x[2])}</span><span class="soft small">${esc(x[3])}</span></button>`).join('')}</div>`).join('')}
    <div class="act"><button class="btn" data-act="ok">${n} 点都看懂了</button></div>`, {
    quit: home,
    say: d => listen1(L.grammar[d.i].ex[d.j]),
    tb: d => { const x = tables[d.k].rows[d.i]; say(tables[d.k].a?.[d.i] || '-', `${speakText(x[0])}。${speakText(x[2])}`); },
    ok: async () => { await finishStep(app, L, 'grammar'); home(); },
  }, { focus: true });
  keepNotes(app, r);
}
// 边写边存，中途退出也不丢
function keepNotes(app, r) {
  $$('textarea').forEach(t => { t.oninput = () => { r.note[t.dataset.g] = t.value; clearTimeout(keepNotes.t); keepNotes.t = setTimeout(app.save, 400); }; });
}

// ---------- 听和说 ----------
const lineHtml = (L, x, i) => `<div class="ln" data-n="${i}"><button data-act="line" data-n="${i}">${who(L, x)}<span class="tx"><span class="ja jl" lang="ja">${sent(x.ja)}</span><span class="cnl">${esc(x.cn)}</span></span></button><button class="eye" data-act="peek" data-n="${i}" aria-label="看这一句">看</button></div>`;
function listen(app, L, home, view = { ja: false, cn: false, rate: 1 }) {
  const lines = L.text.flatMap(t => t.lines);
  let run = 0;
  const mark = n => $$('.ln').forEach(e => e.classList.toggle('on', +e.dataset.n === n));
  const stop = () => { run++; audio.stop(); mark(-1); const b = $('[data-act=all]'); if (b) b.textContent = '从头连着听'; };
  const paint = () => {
    $('#lines').classList.toggle('no-ja', !view.ja); $('#lines').classList.toggle('no-cn', !view.cn);
    for (const k of ['ja', 'cn']) $(`[data-act=${k}]`).setAttribute('aria-pressed', view[k]);
    $('[data-act=slow]').setAttribute('aria-pressed', view.rate < 1);
  };
  let n = 0;
  show(`${top()}<h1>听和说</h1><p class="soft">先不看文字，听两三遍。听不出来的句子，点右边的“看”。句子里的生词标了音调。</p>
    <div class="tg"><button data-act="ja">日语</button><button data-act="cn">中文</button><button data-act="slow">慢速</button></div>
    <div id="lines">${L.text.map(t => `<h2 class="ja">${ruby(t.name)}</h2>${t.img ? pic(L, t.img, 'cover') : ''}${t.scene ? `<p class="soft">${esc(t.scene)}</p>` : ''}<div class="panel lns">${t.lines.map(x => lineHtml(L, x, n++)).join('')}</div>`).join('')}</div>
    <div class="dock"><div class="row"><button class="btn quiet" data-act="all">从头连着听</button><button class="btn" data-act="shadow">一句一句跟读</button></div></div>`, {
    quit: () => { stop(); home(); },
    ja: () => { view.ja = !view.ja; $$('.ln').forEach(e => e.classList.remove('open')); paint(); },
    cn: () => { view.cn = !view.cn; paint(); },
    slow: () => { view.rate = view.rate < 1 ? 1 : .75; paint(); },
    peek: d => $(`.ln[data-n="${d.n}"]`).classList.toggle('open'),
    line: async d => { stop(); const my = run; mark(+d.n); await listen1(lines[d.n], view.rate); if (my === run) mark(-1); },
    all: async (d, b) => {
      if (b.textContent === '停') return stop();
      stop(); b.textContent = '停';
      const my = run;
      for (let i = 0; i < lines.length; i++) {
        mark(i); $(`.ln[data-n="${i}"]`).scrollIntoView({ block: 'center', behavior: 'smooth' });
        const r = await listen1(lines[i], view.rate);
        if (my !== run) return;
        if (r !== true) break;
        await wait(500);
        if (my !== run) return;
      }
      stop();
    },
    shadow: () => { stop(); shadow(app, L, lines, () => listen(app, L, home, view), home); },
  }, { focus: true });
  paint();
}
// 一句一句：听，跟着说，录下来和原声比
function shadow(app, L, lines, back, home) {
  let i = 0, mine = null, mr = null, stream = null, my = 0;
  const canRec = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
  const release = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; mr = null; audio.setRecording(false); };
  const leave = f => () => { my++; if (mr?.state === 'recording') { mr.onstop = null; mr.stop(); } release(); f(); };
  const draw = () => {
    const x = lines[i]; mine = null;
    show(`${bar(i, lines.length)}<div class="qa">${who(L, x)}<button class="hear" data-act="hear" aria-label="再听一遍">${SPK}</button><div class="ja jbig hid" lang="ja">${sent(x.ja)}</div><p class="cbig hid">${esc(x.cn)}</p></div>
      <div class="tg"><button data-act="sj">看日语</button><button data-act="sc">看中文</button><button data-act="slow">慢速听</button></div>
      ${canRec ? '<div class="row rec"><button class="btn quiet" data-act="rec">录我的声音</button><button class="btn quiet" data-act="cmp" disabled>对比</button></div>' : ''}
      <div class="act row">${i ? '<button class="btn quiet" data-act="prev" style="flex:.5">上一句</button>' : ''}<button class="btn" data-act="next">${i < lines.length - 1 ? '下一句' : '说完了'}</button></div>`, {
      quit: leave(back),
      hear: () => listen1(x), slow: () => listen1(x, .7),
      sj: () => $('.jbig').classList.toggle('hid'), sc: () => $('.cbig').classList.toggle('hid'),
      prev: leave(() => { i--; draw(); }),
      next: leave(async () => { if (++i < lines.length) return draw(); await finishStep(app, L, 'listen'); finish('全部跟读了一遍', '以后可以每天再听一遍，不看文字也能听懂就过关了。', '', home); }),
      rec: record,
      cmp: async () => { const t = my; if (await listen1(x) !== true || t !== my) return; await wait(300); if (t === my && mine) await audio.playBlob(mine) === 'fail' && toast('录音放不出来，请再录一次'); },
    }, { focus: true });
    listen1(x);
  };
  async function record(d, b) {
    if (mr?.state === 'recording') return mr.stop();
    const t = my;
    audio.stop(); b.disabled = true;
    try {
      audio.setRecording(true);
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (t !== my) return release();
      const parts = [];
      mr = new MediaRecorder(stream);
      mr.ondataavailable = e => e.data.size && parts.push(e.data);
      mr.onstop = async () => {
        const type = mr.mimeType || 'audio/mp4';
        release();
        if (t !== my || !b.isConnected) return;
        b.classList.remove('bad'); b.textContent = '重录';
        mine = new Blob(parts, { type });
        $('[data-act=cmp]').disabled = false;
        if (await audio.playBlob(mine) === 'fail') toast('录音放不出来，请再录一次');
      };
      mr.start();
      b.classList.add('bad'); b.textContent = '说完点这里';
      const rec = mr; setTimeout(() => { if (rec.state === 'recording') rec.stop(); }, 20000);
    } catch (e) {
      release();
      toast(e.name === 'NotAllowedError' ? '没有允许使用麦克风。可以直接跟着说，不录音也行。' : '这台手机现在录不了音，直接跟着说就行。');
    } finally { b.disabled = false; }
  }
  draw();
}

// ---------- 读和背 ----------
const LEVELS = ['看着读', '遮一半', '留开头', '全遮住'];
// 按文节遮：每块包一层，深浅由级别决定
function maskHtml(ja, lv) {
  const cs = pieces(ja);
  return cs.map((c, i) => {
    if (!lv || (lv === 1 && i % 2 === 0 && cs.length > 1)) return c.join('');
    if (lv === 2) return c[0] + (c.length > 1 ? `<span class="mk">${c.slice(1).join('')}</span>` : '');
    return `<span class="mk">${c.join('')}</span>`;
  }).join(SP);
}
function recite(app, L, home, state = { t: 0, lv: 0 }) {
  const r = rec(app, L.id), t = L.text[state.t], again = s => recite(app, L, home, { ...state, ...s });
  const star = L.text.flatMap(x => x.lines).filter(x => x.star), left = star.filter(x => !r.marks[x.id]).length;
  show(`${top()}<h1>读和背</h1><p class="soft">先看着读顺，再一级一级遮。带 ★ 的句子要背下来，${left ? `还剩 ${left} 句` : '已经都会背了'}；其余的能读顺就行。</p>
    <div class="seg">${L.text.map((x, i) => `<button data-act="t" data-i="${i}" aria-pressed="${i === state.t}">${['句型', '对话', '应用'][i] || i + 1}</button>`).join('')}</div>
    <div class="seg" style="margin-top:8px">${LEVELS.map((x, i) => `<button data-act="lv" data-i="${i}" aria-pressed="${i === state.lv}">${x}</button>`).join('')}</div>
    ${t.img ? pic(L, t.img, 'cover rc') : ''}${t.scene ? `<p class="soft small" style="margin-top:12px">${esc(t.scene)}</p>` : ''}
    <div class="panel lns" style="margin-top:12px">${t.lines.map((x, i) => `<div class="ln"><button data-act="show" data-i="${i}">${who(L, x)}<span class="tx"><span class="ja jl" lang="ja">${maskHtml(x.ja, state.lv)}</span><span class="cnl">${esc(x.cn)}</span></span></button><span class="side"><button class="eye" data-act="say" data-i="${i}" aria-label="听">${SPK}</button>${x.star ? `<button class="eye st ${r.marks[x.id] ? 'yes' : ''}" data-act="mark" data-i="${i}" aria-pressed="${!!r.marks[x.id]}" aria-label="会背了">★</button>` : ''}</span></div>`).join('')}</div>
    <p class="soft small" style="margin-top:10px">点句子可以看一眼。会背了就点 ★。</p>`, {
    quit: home,
    t: d => again({ t: +d.i, lv: 0 }),
    lv: d => { const y = $('#view').scrollTop; again({ lv: +d.i }); $('#view').scrollTop = y; },
    show: (d, b) => { b.classList.toggle('open'); },
    say: d => listen1(t.lines[d.i]),
    mark: async (d, b) => {
      const x = t.lines[d.i], on = !r.marks[x.id];
      if (on) r.marks[x.id] = app.today(); else delete r.marks[x.id];
      b.classList.toggle('yes', on); b.setAttribute('aria-pressed', on);
      const all = star.every(s => r.marks[s.id]);
      if (all) r.done.recite ||= app.today(); else delete r.done.recite;
      await app.save();
      if (all && on) toast('要背的句子都会了');
    },
  }, { focus: true });
}

// ---------- 写 ----------
function write(app, L, home) {
  const r = rec(app, L.id), c = L.compose;
  screen(`${top()}<h1>写</h1><div class="panel"><b>看中文写日语</b><p class="soft">${L.write.length} 句，都是课文里的意思。点字块排成句子。</p><button class="btn" data-act="go">${r.done.tiles ? '再写一遍' : '开始'}</button></div>
    <div class="panel"><b>${esc(c.name)}</b><p class="soft">${esc(c.text)}</p><textarea data-g="compose" rows="5" lang="ja" placeholder="${esc(c.ph || 'はじめまして。')}">${esc(r.note.compose || '')}</textarea>
      <button class="btn quiet" data-act="sample">看参考写法</button><div class="sample" hidden>${c.sample.map((x, i) => `<button class="exl" data-act="say" data-i="${i}"><span class="ja" lang="ja">${sent(x.ja)}</span><span class="soft small">${esc(x.cn)}</span>${SPK}</button>`).join('')}</div>
      <button class="btn" data-act="ok">写好了</button></div>`, {
    quit: home,
    go: () => drill(L.write, { onQuit: () => write(app, L, home), onDone: async wrong => { await finishStep(app, L, 'tiles'); if (r.done.compose) await finishStep(app, L, 'write'); finish('句子写完了', wrong.length ? `第一次写错了 ${wrong.length} 句。` : '全部一次写对。', '', () => write(app, L, home)); } }),
    sample: () => { $('.sample').hidden = !$('.sample').hidden; },
    say: d => listen1(c.sample[d.i]),
    ok: async () => {
      await finishStep(app, L, 'compose');
      if (r.done.tiles) { await finishStep(app, L, 'write'); home(); } else toast('记下了。上面的句子也写一遍，这一步就完成了');
    },
  }, { focus: true });
  keepNotes(app, r);
}

// ---------- 习题 ----------
function quiz(app, L, home) {
  const back = () => quiz(app, L, home), r = rec(app, L.id);
  const todo = q => q.items.filter(x => !r.done['q:' + x.id]);
  screen(`${top()}<h1>习题</h1><p class="soft">可以分几次做，退出后下次从没做的题接着来。</p>${L.quiz.map((q, i) => {
    const n = q.items.length - todo(q).length, bad = q.items.filter(x => r.wrong[x.id]).length;
    return `<div class="panel"><b>${esc(q.name)}</b><p class="soft">${q.items.length} 题${n ? `，做了 ${n} 题` : ''}${bad ? `，${bad} 道在错题里` : ''}</p><button class="btn ${n === q.items.length ? 'quiet' : ''}" data-act="go" data-i="${i}">${!n ? '开始' : n < q.items.length ? '接着做' : '重新做一遍'}</button></div>`;
  }).join('')}`, {
    quit: home,
    go: d => { const q = L.quiz[d.i], l = todo(q); runQuiz(app, L, l.length ? l : q.items, `${esc(q.name)}做完了`, back); },
  }, { focus: true });
}
function runQuiz(app, L, items, title, back) {
  const r = rec(app, L.id); let good = 0;
  drill(items, {
    onQuit: back, again: false,
    onFirst: (it, ok) => { r.done['q:' + it.id] = app.today(); if (ok) { good++; delete r.wrong[it.id]; } else r.wrong[it.id] = (r.wrong[it.id] || 0) + 1; app.save(); },
    onDone: () => finish(title, `${items.length} 题里对了 ${good} 题。${good < items.length ? '答错的收进了错题。' : ''}`, '', back),
  });
}
export { missed, steps, maskHtml, mix };
