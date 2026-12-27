import { SETS, ALL } from './data.js';
import { glyph } from './glyph.js';
import { screen, $, esc, toast, SPK, say } from './ui.js';
import * as store from './store.js';
import * as audio from './audio.js';
import { importPack } from './pack.js';
import { dayKey, daysBetween, due, learned, nextBatch, perDay, leftToday, forecast, MAX_PER_DAY, doneSets, pickRound, emptyProgress } from './srs.js';
import { startLearn, startReview, browse, allCards } from './study.js';
import { table } from './table.js';
import { toneGuide } from './tone.js';
import { lessonList, startWordReview, dueWords, nextStep, openLesson } from './lesson.js';

const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const fake = local && new URLSearchParams(location.search).get('today'); // 测试时可以改日期
const app = {
  p: null,
  today: () => fake || dayKey(),
  save: () => store.saveProgress(app.p).catch(() => toast('学习记录没有存上，请检查手机空间')),
  home: () => go('today'),
};
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

const TABS = { today: ['今天', today], lesson: ['课文', () => lessonList(app)], table: ['横竖练习', () => table(app)], me: ['我的', me] };
let updated = false; // 新版程序已经下载好，等不在做题时再换
function go(id) {
  if (updated) return location.reload();
  $('#tabs').innerHTML = Object.entries(TABS).map(([k, [n]]) => `<button data-tab="${k}" ${k === id ? 'aria-current="page"' : ''}>${n}</button>`).join('');
  TABS[id][1]();
}
$('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) go(b.dataset.tab); });

const installNote = () => (isIOS && !standalone() ? `<div class="note"><b>先添加到主屏幕再学</b>点 Safari 的“分享”，选“添加到主屏幕”，以后从图标打开。在这里学的进度，图标打开的软件里看不到。</div>` : '');

function map(p, t) {
  const cell = k => { const s = p.kana[k]; return `<i lang="ja" class="${s ? `s${s.step} ${s.due && s.due <= t ? 'due' : ''}` : ''}">${k}</i>`; };
  // 前一张表学完了，才显示下一张
  const show = SETS.filter((s, i) => !i || SETS[i - 1].all.every(k => p.kana[k]));
  return show.map(s => {
    let out = '';
    for (let x = 0; x < s.cols.length; x++) for (const r of s.rows) out += r.ghost?.includes(x) ? '<i class="gap"></i>' : cell(r.k[x]);
    return `${show.length > 1 ? `<h3>${s.name}</h3>` : ''}<div class="map ${s.id}">${out}${s.tail ? cell(s.tail) : ''}</div>`;
  }).join('');
}

const md = key => { const [, m, d] = key.split('-').map(Number); return `${m} 月 ${d} 日`; };
function planPanel(p, t) {
  const f = forecast(p, t), n = learned(p).length;
  if (n === ALL.length) return `<div class="panel plan"><div><b>新假名都学完了</b><p class="soft small">${f.clear ? `按时复习，到 ${md(f.clear)}就全部记牢了。` : `${n} 个全部记牢了。`}</p></div></div>`;
  return `<div class="panel plan"><div><b>还要学 ${f.days} 天</b><p class="soft small">每天 ${perDay(p)} 个，${md(f.end)}学完<br>已经学了 ${n} 个，一共 ${ALL.length} 个</p></div><button class="btn quiet" data-act="plan">改数量</button>
    <div class="track" role="img" aria-label="学了 ${n} 个，一共 ${ALL.length} 个"><i style="width:${n / ALL.length * 100}%"></i></div></div>`;
}

async function today() {
  const p = app.p, t = app.today(), d = due(p, t), n = learned(p).length;
  const left = leftToday(p, t), fresh = left > 0, g = nextBatch(p, fresh ? left : perDay(p)), sets = doneSets(p), full = sets.flatMap(s => s.all);
  const noPack = !(await store.listPacks()).some(x => x.id === 'kana-voice');
  let head = '', main = '';
  if (d.length) {
    head = `先复习 ${d.length} 个`;
    main = `<p class="soft">每个假名考两次，平假名和片假名各一次。</p><button class="btn" data-act="review">开始复习</button>${g && fresh ? `<p class="soft small" style="margin:12px 0 0">复习完再学 ${g.k.length} 个新的：${g.title}</p>` : ''}`;
  } else if (g && fresh) {
    head = `今天学${g.title}`;
    main = `<div class="today-k ${g.k.some(k => k.length > 1) ? 'two' : ''}" style="--n:${g.k.length > 6 ? 5 : g.k.length}">${g.k.map(k => `<span>${glyph(k)}</span>`).join('')}</div><button class="btn" data-act="learn">开始学</button>`;
  } else if (g) {
    head = '今天的学完了';
    main = `<p class="soft">明天先复习，再学${g.title}。</p><button class="btn" data-act="go-table">练一练横竖</button><button class="btn quiet" data-act="learn">今天就学${g.title}</button>`;
  } else {
    const nd = Object.values(p.kana).map(s => s.due).filter(Boolean).sort()[0];
    const wait = nd && daysBetween(t, nd);
    head = '今天没有要复习的';
    main = `<p class="soft">${wait ? `下次复习在${wait === 1 ? '明天' : ` ${wait} 天后`}。` : ''}${g ? '' : `${n} 个假名都学完了，可以整套复习，或者练横竖。`}</p><button class="btn" data-act="go-table">练一练横竖</button>`;
  }
  const dw = await dueWords(app), step = await nextStep(app);
  const wordsFirst = dw.length && !d.length && !(g && fresh); // 假名没有要做的，就把单词放到最上面
  if (wordsFirst) head = '今天复习单词';
  const lessonPanel = dw.length || step ? `<div class="panel"><b>${dw.length ? `复习单词 ${dw.length} 个` : `第 ${step.no} 课`}</b><p class="soft">${dw.length ? '看中文写日语，听日语说中文。' : `接着做：${step.name}`}</p><button class="btn ${d.length || (g && fresh) ? 'quiet' : ''}" data-act="${dw.length ? 'words' : 'lesson'}">${dw.length ? '开始复习单词' : '继续'}</button></div>` : '';
  screen(`${installNote()}${noPack && !(isIOS && !standalone()) ? '<div class="note"><b>还没有导入发音包</b>没有它，听音选字可能没有声音。<br><button class="link" data-act="go-me">去导入</button></div>' : ''}<h1>${head}</h1>${wordsFirst ? lessonPanel : ''}<div class="panel" style="margin-top:12px">${main}</div>${p.tone ? '' : '<div class="panel"><b>音调怎么读</b><p class="soft">单词上的红线和数字是什么意思，怎么照着念。大约 5 分钟。</p><button class="btn quiet" data-act="tone">看讲解</button></div>'}${wordsFirst ? '' : lessonPanel}${planPanel(p, t)}
    ${full.length ? `<div class="panel"><b>整套复习</b><p class="soft">${sets.length > 1 ? sets.map(s => s.name).join('、') + '一起考，' : ''}平假名和片假名混着出，常错的多出现。</p><div class="row"><button class="btn quiet" data-act="round">来 15 个</button><button class="btn quiet" data-act="full">全部 ${full.length} 个</button></div></div>` : ''}
    <h2>记住了多少</h2>${map(p, t)}
    <div class="legend"><span><b style="background:color-mix(in srgb,var(--h) 22%,var(--card))"></b>刚学</span><span><b style="background:var(--h)"></b>记牢了</span><span><b style="box-shadow:0 0 0 2px var(--red)"></b>该复习</span></div>
    <div class="row" style="margin-top:14px">${n ? `<button class="btn quiet" data-act="browse">学过的 ${n} 张</button>` : ''}<button class="btn quiet" data-act="all">全部卡片</button></div>${p.tone ? '<button class="btn quiet" data-act="tone" style="margin-top:10px">音调怎么读</button>' : ''}`, {
    tone: () => toneGuide(app, app.home),
    review: () => startReview(app, d),
    learn: () => startLearn(app, g),
    round: () => startReview(app, pickRound(p, full, 15), true),
    full: () => startReview(app, full, true),
    browse: () => browse(app, ALL.filter(k => p.kana[k])),
    all: () => allCards(app),
    plan: () => go('me'),
    words: () => startWordReview(app, dw),
    lesson: () => { go('lesson'); openLesson(app, step.id); },
    'go-table': () => go('table'),
    'go-me': () => go('me'),
  });
}

async function me() {
  const packs = await store.listPacks();
  const ver = window.caches ? (await caches.keys()).map(k => +k.split('-')[1] || 0).sort((a, b) => b - a)[0] : 0;
  const mb = n => (n < 1e5 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB');
  const blocked = isIOS && !standalone();
  screen(`<h1>我的</h1>${installNote()}
    <h2>每天学几个</h2><div class="panel"><div class="step"><button data-act="less" aria-label="少学一个">−</button><b aria-live="polite"></b><button data-act="more" aria-label="多学一个">＋</button></div><p class="soft small" id="plan"></p></div>
    <h2>内容包</h2><div class="panel">
      ${packs.map(p => `<div class="kv"><span><b>${esc(p.title)}</b><br><span class="soft small">第 ${esc(p.version)} 版，${mb(p.size)}</span></span><span class="soft small">已导入</span></div>`).join('') || '<p class="soft">还没有导入。现在的发音用的是手机自带的语音，导入发音包后换成真人录音。</p>'}
      <button class="btn" data-act="import" style="margin-top:14px" ${blocked ? 'disabled' : ''}>导入内容包</button>
      ${blocked ? '<p class="small soft" style="margin:10px 0 0">请从主屏幕图标打开软件后再导入。</p>' : '<p class="small soft" style="margin:10px 0 0">先把收到的文件存到手机的“文件”里，再点这里选它。重新导入不会影响学习记录。</p>'}
      <div class="err" role="alert"></div><button class="link" data-act="test">${SPK} 试听 あ</button></div>
    <h2>音效</h2><div class="panel"><div class="kv"><span><b>答对音效</b><br><span class="soft small">答对时响一声“叮咚”</span></span><button class="chip" data-act="ding" role="switch"></button></div></div>
    <h2>学习记录</h2><div class="panel"><p class="soft">记录只存在这台手机上。建议偶尔备份，换手机时也能用。</p>
      <div class="row"><button class="btn quiet" data-act="backup">备份</button><button class="btn quiet" data-act="restore">恢复</button></div></div>
    <h2>说明</h2><p class="small soft">笔顺数据来自 KanjiVG（kanjivg.tagaini.net），作者 Ulrich Apel，按 CC BY-SA 3.0 使用。单词上的红线表示音调，线在上面的地方念高，折下来的地方开始念低。后面的数字是第几拍后降下来，⓪ 是一直不降。首页的“音调怎么读”里有讲解。没有真人录音的词句是用 VOICEVOX 合成的（VOICEVOX:No.7、VOICEVOX:青山龍星）。从屏幕左边往右滑可以返回；内容长的页面，左侧的小块可以跳到各个小标题。${ver ? `<br>程序第 ${ver} 版。` : ''}</p>
    <input type="file" id="f-pack" hidden><input type="file" id="f-back" accept=".json,application/json" hidden>`, {
    test: () => say('k:あ'),
    less: () => setDay(-1), more: () => setDay(1),
    import: () => $('#f-pack').click(),
    ding: () => { app.p.ding = app.p.ding === false; app.save(); audio.setDing(app.p.ding); if (app.p.ding) audio.ding(); showDing(); },
    backup,
    restore: () => $('#f-back').click(),
  });
  function setDay(d) {
    app.p.perDay = Math.min(MAX_PER_DAY, Math.max(1, perDay(app.p) + d));
    if (d) app.save();
    const n = perDay(app.p), f = forecast(app.p, app.today());
    $('.step b').textContent = `${n} 个`;
    $('[data-act=less]').disabled = n <= 1; $('[data-act=more]').disabled = n >= MAX_PER_DAY;
    $('#plan').textContent = f.days ? `照这样还要学 ${f.days} 天，${md(f.end)}学完。复习最多的一天大约 ${f.peak} 个，每个考两次。${n >= 5 ? '一行只差最后 1 个时，会多学 1 个凑齐。' : ''}` : '新假名都学完了，这个设置现在用不上。';
  }
  const showDing = () => { const b = $('[data-act=ding]'), on = app.p.ding !== false; b.textContent = on ? '已打开' : '已关闭'; b.setAttribute('aria-checked', on); };
  setDay(0); showDing();
  $('#f-pack').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    e.target.value = '';
    const b = $('[data-act=import]'); b.disabled = true; b.textContent = '正在导入…';
    try { const m = await importPack(f); await audio.reload(); await me(); toast(`“${m.title}”导入好了`); }
    catch (x) { b.disabled = false; b.textContent = '导入内容包'; $('.err').textContent = x.name === 'QuotaExceededError' ? '手机空间不够，清理一些空间后再导入。' : x.message; }
  };
  $('#f-back').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    e.target.value = '';
    try {
      const d = JSON.parse(await f.text());
      if (d.app !== 'gojuon' || typeof d.progress?.kana !== 'object') throw 0;
      const a = Object.keys(d.progress.kana).length, now = learned(app.p).length;
      if (!confirm(`备份里学过 ${a} 个假名、${Object.keys(d.progress.words || {}).length} 个单词，现在的记录有 ${now} 个假名、${Object.keys(app.p.words).length} 个单词。用备份替换现在的记录吗？`)) return;
      app.p = Object.assign(emptyProgress(), d.progress);
      audio.setDing(app.p.ding !== false);
      await app.save(); setDay(0); showDing(); toast('记录恢复好了');
    } catch { toast('这个文件不是学习记录的备份'); }
  };
}
async function backup() {
  const name = `五十音学习记录-${app.today()}.json`;
  const file = new File([JSON.stringify({ app: 'gojuon', saved: new Date().toISOString(), progress: app.p })], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

(async () => {
  try {
    await store.open();
    app.p = await store.loadProgress();
    audio.setDing(app.p.ding !== false);
    await audio.reload();
  } catch {
    $('#view').innerHTML = '<h1>打不开学习记录</h1><p>请完全关掉软件再打开。如果用的是无痕模式，请换成普通模式。</p>';
    return;
  }
  navigator.storage?.persist?.();
  app.go = go;
  go('today');
  setTimeout(() => audio.warm('k:', 'w:'), 800);
  // 隔天再打开时，回到首页并刷新要复习的内容
  let day = app.today();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) navigator.serviceWorker?.getRegistration().then(r => r?.update()).catch(() => {});
    if (!document.hidden && app.today() !== day && !document.body.classList.contains('focus')) { day = app.today(); go('today'); }
  });
  if ('serviceWorker' in navigator && !(local && !new URLSearchParams(location.search).has('sw'))) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (navigator.serviceWorker?.controller) navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (document.body.classList.contains('focus')) updated = true; else location.reload();
  });
})();
