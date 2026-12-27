// 横竖练习：横着是“行”，竖着是“段”
import { SETS, shape } from './data.js';
import { glyph } from './glyph.js';
import { screen, $, $$, SPK, say, bar, HANAMARU, wait, toast } from './ui.js';
import { shuffle } from './srs.js';
import * as audio from './audio.js';

const S = { set: 0, dir: 'row', face: 'h', all: false, line: 0 };
const T = () => SETS[S.set];
const key = (dir, i) => `${T().pre}${dir}:${i}`; // 横竖记录和整行录音的编号
const two = () => (T().id === 'yoon' ? 'two' : '');

const lineItems = (dir, i) => (dir === 'row' ? T().rows[i].k.map((k, x) => [k, T().rows[i].ghost?.includes(x)]) : T().rows.map(r => [r.k[i], r.ghost?.includes(i)]));
const realItems = (dir, i, scope) => lineItems(dir, i).filter(([k, g]) => !g && scope.includes(k)).map(([k]) => k);
const lineName = (dir, i) => (dir === 'row' ? T().rows[i].name + '行' : T().cols[i] + (two() ? '列' : '段'));

export function table(app) {
  const mine = () => T().all.filter(k => app.p.kana[k]);
  const scope = () => (S.all ? T().all : mine());
  const has = k => scope().includes(k);

  function draw() {
    const got = scope();
    const hd = (dir, i, label) => {
      const on = S.dir === dir, good = app.p.lines[`${key(dir, i)}:${S.face}`];
      return on ? `<button class="hd ${S.line === i ? 'sel' : ''} ${good ? 'good' : ''}" data-act="line" data-i="${i}" aria-label="${lineName(dir, i)}">${label}</button>` : `<div class="hd">${label}</div>`;
    };
    const cell = (k, y, x, ghost) => {
      const inLine = S.dir === 'row' ? y === S.line : x === S.line;
      return `<button class="cell ${ghost ? 'ghost' : ''} ${inLine ? 'in' : ''} ${!ghost && !has(k) ? 'dim' : ''}" data-act="cell" data-k="${k}" data-y="${y}" data-x="${x}">${glyph(shape(k, S.face))}</button>`;
    };
    screen(`<h1>五十音，横着和竖着</h1>
      <div class="seg" style="margin-top:10px">${SETS.map((s, i) => `<button data-act="set" data-v="${i}" aria-pressed="${S.set === i}">${s.name}</button>`).join('')}</div>
      <div class="row" style="margin-top:10px"><div class="seg"><button data-act="dir" data-v="row" aria-pressed="${S.dir === 'row'}">横着 · 行</button><button data-act="dir" data-v="col" aria-pressed="${S.dir === 'col'}">竖着 · ${two() ? '列' : '段'}</button></div>
      <div class="seg" style="flex:.8"><button data-act="face" data-v="h" aria-pressed="${S.face === 'h'}">平假名</button><button data-act="face" data-v="k" aria-pressed="${S.face === 'k'}">片假名</button></div></div>
      <div class="tbl ${two()} f-${S.face}"><div></div>${T().cols.map((c, i) => hd('col', i, c + (two() ? '' : '段'))).join('')}
        ${T().rows.map((r, y) => hd('row', y, r.name) + r.k.map((k, x) => cell(k, y, x, r.ghost?.includes(x))).join('')).join('')}
        ${T().tail ? `<div class="hd"></div><button class="cell ${has(T().tail) ? '' : 'dim'}" data-act="cell" data-k="${T().tail}" data-y="-1" data-x="-1">${glyph(shape(T().tail, S.face))}</button>` : ''}</div>
      <h2>整张表的练习</h2>
      <div class="row" style="margin-bottom:10px"><div class="seg"><button data-act="scope" data-v="" aria-pressed="${!S.all}">只练学过的（${mine().length}）</button><button data-act="scope" data-v="1" aria-pressed="${S.all}">整张表</button></div></div>
      <div class="row"><button class="btn quiet" data-act="chain">接下去是哪个</button><button class="btn quiet" data-act="fill">挖空填表</button></div>
      <div class="dock"><div><b class="ja" lang="ja">${lineName(S.dir, S.line)}</b> <span class="soft small">${S.dir === 'row' ? '点左边的字换行' : '点上面的字换段'}，点格子听发音</span>
        <div class="row"><button class="btn" data-act="follow">跟读</button><button class="btn quiet" data-act="recite" data-rev="">顺着背</button><button class="btn quiet" data-act="recite" data-rev="1">倒着背</button></div></div></div>`, on);
  }
  // 换选项时留在原来的滚动位置
  const redraw = () => { const y = $('#view').scrollTop; draw(); $('#view').scrollTop = y; };
  const on = {
    set: d => { S.set = +d.v; S.line = 0; redraw(); },
    dir: d => { S.dir = d.v; S.line = 0; redraw(); },
    face: d => { S.face = d.v; redraw(); },
    scope: d => { S.all = !!d.v; redraw(); },
    line: d => { S.line = +d.i; redraw(); },
    cell: d => say('k:' + d.k),
    follow: async () => {
      const cells = $$('.cell').filter(c => +c.dataset[S.dir === 'row' ? 'y' : 'x'] === S.line);
      const mark = i => cells.forEach((c, n) => c.classList.toggle('now', n === i));
      const info = audio.lineInfo(key(S.dir, S.line));
      if (info) await audio.playLine(key(S.dir, S.line), t => mark(info.marks.findLastIndex(m => t >= m - .05)));
      else for (let i = 0; i < cells.length; i++) { if (!cells[i].isConnected) return; mark(i); if (await say('k:' + cells[i].dataset.k) !== true) break; await wait(250); }
      mark(-1);
    },
    recite: d => {
      const ks = realItems(S.dir, S.line, scope());
      if (ks.length < 2) return toast(`${lineName(S.dir, S.line)}学过的还不到两个，可以切到“整张表”`);
      recite(ks, !!d.rev);
    },
    chain: () => {
      const l = []; // 至少两个才能接
      for (const dir of ['row', 'col']) for (let i = 0; i < (dir === 'row' ? T().rows : T().cols).length; i++) { const ks = realItems(dir, i, scope()); if (ks.length > 1) l.push([dir, i, ks]); }
      if (scope().length < 5) return toast(`${T().name}学过的还不到 5 个，可以切到“整张表”`);
      chain(l);
    },
    fill: () => { if (scope().length < 5) return toast(`${T().name}学过的还不到 5 个，可以切到“整张表”`); fill(); },
  };

  function recite(ks, rev) {
    const list = rev ? [...ks].reverse() : ks;
    let i = 0;
    const name = lineName(S.dir, S.line), dir = S.dir, line = S.line;
    const show = () => {
      screen(`${bar(i, list.length)}<h1 lang="ja">${name}，${rev ? '倒着背' : '顺着背'}</h1><p class="soft">先念出红框里的假名，再点开核对。</p>
        <div class="line ${two()} f-${S.face}">${list.map((k, n) => `<span class="${n < i ? 'open' : ''} ${n === i ? 'cur' : ''}">${n < i ? glyph(shape(k, S.face)) : `<b>${n + 1}</b>`}</span>`).join('')}</div>
        <div class="act">${i < list.length ? `<button class="btn ${S.face === 'k' ? 'k' : ''}" data-act="open">点开第 ${i + 1} 个</button>` : '<div class="row"><button class="btn bad" data-act="again">有卡住的，再来</button><button class="btn" data-act="good">都背对了</button></div>'}</div>`,
      { quit: draw, open: () => { const k = list[i++]; show(); say('k:' + k); }, again: () => { i = 0; show(); },
        good: async () => { app.p.lines[`${key(dir, line)}:${S.face}`] = app.today(); await app.save(); draw(); toast(`${name}背下来了`); } }, { focus: true });
    };
    show();
  }

  function chain(lines) {
    // 每题：给出一个假名和方向，选下一个或前一个
    const qs = shuffle(lines.flatMap(([dir, i, ks]) => ks.slice(1).flatMap((b, n) => [{ dir, i, from: ks[n], to: b, back: false }, { dir, i, from: b, to: ks[n], back: true }]))).slice(0, 10);
    let n = 0, right = 0;
    const show = () => {
      if (n >= qs.length) return finish(`${qs.length} 题对了 ${right} 题`, right === qs.length ? '横着竖着都接得上。' : '不熟的那几行，可以回去顺着背一遍。', () => chain(lines));
      const q = qs[n], pool = scope().filter(k => k !== q.from && k !== q.to);
      const near = shuffle([...realItems(q.dir, q.i, scope()).filter(k => pool.includes(k))]).slice(0, 2);
      const opts = shuffle([q.to, ...near, ...shuffle(pool.filter(k => !near.includes(k)))].slice(0, 4));
      screen(`${bar(n, qs.length)}<div class="ask f-${S.face}"><p><b lang="ja">${lineName(q.dir, q.i)}</b>，${q.dir === 'row' ? '横着' : '竖着'}念</p><div class="big ${two()}">${glyph(shape(q.from, S.face))}</div><p style="font-size:19px;font-weight:650;margin-top:10px">${q.back ? '它的前一个是哪个？' : '它的后一个是哪个？'}</p></div>
        <div class="opts ${two()} f-${S.face}">${opts.map(k => `<button class="opt" data-act="pick" data-k="${k}">${glyph(shape(k, S.face))}</button>`).join('')}</div><div class="verdict"></div>`, {
        quit: draw,
        pick: async (d, b) => {
          $$('.opt').forEach(o => { o.disabled = true; if (o.dataset.k === q.to) o.classList.add('ok'); });
          say('k:' + q.to); n++;
          if (d.k === q.to) { right++; await wait(750); if (b.isConnected) show(); }
          else { b.classList.add('no'); $('.verdict').innerHTML = '<button class="btn quiet" data-act="go">看清楚了，继续</button>'; }
        },
        go: show,
      }, { focus: true });
    };
    show();
  }

  function fill() {
    // 按当前的横竖方向一个一个填
    const order = (S.dir === 'row' ? T().rows.flatMap((_, y) => realItems('row', y, scope())) : T().cols.flatMap((_, x) => realItems('col', x, scope()))).concat(scope().includes(T().tail) ? [T().tail] : []);
    const best = `${T().pre}${S.dir}:${S.face}:${order.length}`;
    let i = 0, miss = 0;
    const t0 = Date.now();
    const rows = T().rows.map((r, y) => [r, y]).filter(([r]) => r.k.some((k, x) => !r.ghost?.includes(x) && order.includes(k)));
    const opts = () => shuffle([order[i], ...shuffle(order.filter(k => k !== order[i])).slice(0, 7)]);
    screen(`${bar(0, order.length)}<p class="soft">${S.dir === 'row' ? '横着一行一行填' : `竖着一${two() ? '列' : '段'}一${two() ? '列' : '段'}填`}，红框是现在要填的。</p>
      <div class="tbl ${two()} f-${S.face}">
      ${rows.map(([r]) => '<div class="hd"></div>' + r.k.map((k, x) => (r.ghost?.includes(x) || !order.includes(k) ? '<div></div>' : `<div class="cell blank" data-k="${k}"></div>`)).join('')).join('')}
      ${order.includes(T().tail) ? `<div></div><div class="cell blank" data-k="ん"></div>` : ''}</div>
      <div class="dock"><div><div class="opts eight f-${S.face}" id="tray"></div></div></div>`, {
      quit: draw,
      put: (d, b) => {
        if (d.k !== order[i]) { miss++; b.classList.add('no'); b.disabled = true; return; }
        const c = $(`.cell[data-k="${d.k}"]`);
        c.className = 'cell'; c.innerHTML = glyph(shape(d.k, S.face));
        say('k:' + d.k); i++;
        $('.prog i').style.width = i / order.length * 100 + '%';
        $('.cnt').textContent = `${Math.min(i + 1, order.length)}/${order.length}`;
        i < order.length ? step() : end();
      },
    }, { focus: true });
    const step = () => {
      $('#tray').innerHTML = opts().map(k => `<button class="opt" data-act="put" data-k="${k}">${glyph(shape(k, S.face))}</button>`).join('');
      const c = $(`.cell[data-k="${order[i]}"]`);
      c.classList.add('cur');
      c.scrollIntoView({ block: 'center', behavior: 'smooth' });
    };
    const end = async () => {
      const sec = Math.round((Date.now() - t0) / 1000), old = app.p.best[best];
      let text = miss ? `用了 ${sec} 秒，填错 ${miss} 次。` : `用了 ${sec} 秒，一个都没填错。`;
      if (!miss && (!old || sec < old)) { app.p.best[best] = sec; await app.save(); text += old ? `比上次的 ${old} 秒快。` : ''; }
      else if (old) text += `最好成绩是 ${old} 秒。`;
      finish('填满了', text, fill);
    };
    step();
  }
  const finish = (title, text, again) => screen(`<div class="done">${HANAMARU}<h1>${title}</h1><p class="soft">${text}</p></div><div class="act" style="margin-top:auto"><button class="btn" data-act="again">再来一次</button><button class="btn quiet" data-act="back">回到五十音表</button></div>`, { again, back: draw }, { focus: true });
  draw();
}
