// 音调怎么读：给没学过日语的人看的讲解，加一组听力小练习
import { ROMAJI, morae, pitch, pitchNum, toHira } from './data.js';
import { screen, $, $$, SPK, say, toast } from './ui.js';
import { drill, finish, pitchHtml } from './drill.js';
import { shuffle } from './srs.js';
import * as audio from './audio.js';

const NUM = '⓪①②③④⑤';
const HUM = '<svg class="spk" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 17h4l3-10h5l2 10h4"/></svg>';
// [假名, 音调, 中文, 汉字, 录音编号]
const W = {
  さくら: [0, '樱花', '桜'], さかな: [0, '鱼', '魚'], くるま: [0, '车', '車'], でんわ: [0, '电话', '電話'], かばん: [0, '包', ''], こども: [0, '小孩', '子供'],
  かぞく: [1, '家人', '家族'], きれい: [1, '漂亮', ''], カメラ: [1, '相机', ''], テニス: [1, '网球', ''], ラジオ: [1, '收音机', ''], アニメ: [1, '动画', ''],
  あおい: [2, '蓝色的', '青い'], しろい: [2, '白色的', '白い'], さむい: [2, '冷', '寒い'], つよい: [2, '强', '強い'],
  うみ: [1, '海', '海'], あめ: [1, '雨', '雨'], はる: [1, '春天', '春'], よる: [1, '晚上', '夜'], ほん: [1, '书', '本'],
  いぬ: [2, '狗', '犬'], うた: [2, '歌', '歌'], やま: [2, '山', '山'], みぎ: [0, '右边', '右'], みず: [0, '水', '水'], みち: [0, '路', '道'],
  コーヒー: [3, '咖啡', ''], クリスマス: [3, '圣诞节', ''], きょう: [1, '今天', '今日'], しんぶん: [0, '报纸', '新聞'],
};
const word = k => { const [p, zh, kj] = W[k]; return { r: k, p, zh, kj, key: 'w:' + k }; };
const HASHI = [{ r: 'はし', p: 1, zh: '筷子', kj: '箸', ga: true, key: 'w:箸が' }, { r: 'はし', p: 2, zh: '桥', kj: '橋', ga: true, key: 'w:橋が' }];
const HANA = [{ r: 'はな', p: 0, zh: '鼻子', kj: '鼻', ga: true, key: 'w:鼻が' }, { r: 'はな', p: 2, zh: '花', kj: '花', ga: true, key: 'w:花が' }];

const levels = (r, p, ga) => [...pitch(r, p).map(m => m.hi), ...(ga ? [p === 0] : [])];
const roma = m => (m === 'ー' ? '拖长' : ROMAJI[toHira(m)] || '');
// 高低图：圆点在上面是高，在下面是低；虚线圈是跟在后面的 が
function fig(ms, hi, ga) {
  const X = i => 26 + i * 46, Y = h => (h ? 13 : 43), n = hi.length;
  return `<svg class="tf" viewBox="0 0 ${n * 46 + 6} 92" style="--w:${n * 46 + 6}" aria-hidden="true"><polyline points="${hi.map((h, i) => `${X(i)},${Y(h)}`).join(' ')}"/>
    ${hi.map((h, i) => { const g = ga && i === n - 1; return `<g class="${h ? 'hi' : ''} ${g ? 'ga' : ''}"><circle cx="${X(i)}" cy="${Y(h)}" r="8"/><text class="fk" lang="ja" x="${X(i)}" y="73">${g ? 'が' : ms[i]}</text><text class="fr" x="${X(i)}" y="89">${g ? 'ga' : roma(ms[i])}</text></g>`; }).join('')}</svg>`;
}
const say2 = hi => hi.map(h => (h ? '高' : '低')).join('');

const clear = () => $$('.tf .now').forEach(g => g.classList.remove('now'));
async function hum(hi, b) {
  clear();
  const gs = $$('.tf g', b.closest('.tc'));
  const r = await audio.hum(hi, i => { clear(); gs[i]?.classList.add('now'); });
  if (r !== false) clear();
  if (r === 'fail') toast('声音没放出来，请再点一次');
}

export function toneGuide(app, back) {
  if (!app.p.tone) { app.p.tone = true; app.save(); }
  const items = [];
  const card = (w, note = '') => {
    const i = items.push(w) - 1, hi = levels(w.r, w.p, w.ga);
    return `<div class="tc" data-n="${i}"><div class="tl">${fig(morae(w.r), hi, w.ga)}<div class="tw">${pitchHtml(w.r, w.p)}<span class="soft small">${w.kj ? `<span class="ja" lang="ja">${w.kj}</span>　` : ''}${w.zh}</span><b>${say2(hi.slice(0, morae(w.r).length))}${w.ga ? `，<span>が${hi.at(-1) ? '高' : '低'}</span>` : ''}</b></div></div>
      ${note ? `<p class="small soft">${note}</p>` : ''}<div class="row">${w.key && (!w.ga || audio.isRecorded(w.key)) ? `<button class="chip" data-act="hear" data-i="${i}">${SPK} ${w.ga ? '听接 が' : '听单词'}</button>` : ''}<button class="chip" data-act="hum" data-i="${i}">${HUM} 哼一遍</button></div></div>`;
  };
  const beats = k => `<button class="bt" data-act="word" data-w="${k}"><span>${morae(k).map(m => `<i class="ja" lang="ja">${m}</i>`).join('')}</span><span class="soft small">${morae(k).length} 拍，${W[k][1]} ${SPK}</span></button>`;
  let num = 0;
  screen(`<div class="bar"><button data-act="quit">返回</button></div><h1>音调怎么读</h1><p class="soft">单词上面的红线和后面的数字，告诉你哪里念高、哪里念低。看完这一页就会读了。</p>
    <h2>1　先会数拍子</h2><div class="panel tn"><p>一个假名念一拍，每拍一样长。</p><p>小字 ゃ ゅ ょ 和前面的假名合起来算一拍。ん、小字 っ、拖长的 ー 都要单独占一拍。</p><div class="bts">${['さくら', 'きょう', 'しんぶん', 'コーヒー'].map(beats).join('')}</div></div>
    <h2>2　每一拍只有高和低</h2><div class="panel tn"><p>中文一个字里面声音会拐弯，比如“马”。日语一拍里面不拐弯，这一拍要么高、要么低，变化在拍和拍之间。</p><p>高的那拍只是声音高一点，不用念重，也不用拖长。</p>${card(word('うみ'))}${card(word('いぬ'))}
      <p class="small soft" style="margin:12px 0 0">“哼一遍”去掉了字音，只留下高低。听不出来时先听它，再听单词。</p></div>
    <h2>3　红线和数字怎么看</h2><div class="panel tn"><p>红线盖着的假名念高，没有红线的念低。红线折下来的地方，从下一拍开始念低。</p><p>数字是说念完第几拍就降下来，⓪ 是一直不降。</p>
      ${card(word('かぞく'), '①：第 1 拍高，后面都低。')}${card(word('あおい'), '②：念完第 2 拍降下来。')}${card(word('さくら'), '⓪：第 1 拍低，后面都高，不降。')}</div>
    <h2>4　只看数字也能读</h2><div class="panel tn"><p>第 1 拍和第 2 拍总是一高一低。降下来以后，在这个词里就不再升上去。所以知道数字，就知道整个词怎么念。</p><p>下面是一个 4 拍的词，点数字试试。</p>
      <div class="seg">${[0, 1, 2, 3, 4].map(n => `<button data-act="num" data-v="${n}">${NUM[n]}</button>`).join('')}</div><div class="try tc"></div></div>
    <h2>5　⓪ 和最后一拍降，差在后面</h2><div class="panel tn"><p>“鼻子”和“花”都念 はな，单独念几乎一样。后面接上 が、は 这样的小词，才听得出来：⓪ 后面继续高，② 后面降下来。</p>${HANA.map(w => card(w)).join('')}<p class="small soft" style="margin:12px 0 0">“哼一遍”的最后一声就是 が，注意听它是高还是低。</p></div>
    <h2>6　音调不同，意思不同</h2><div class="panel tn"><p>“筷子”和“桥”假名一样，靠音调分开。</p>${HASHI.map(w => card(w)).join('')}</div>
    <h2>7　每个词这样练</h2><div class="panel tn"><ol class="steps"><li>先听两遍录音，手跟着高低上下动。</li><li>用“嗯”把高低哼出来。</li><li>换成假名念，保持刚才的高低。</li><li>再听一遍录音，和自己的比一比。</li></ol>
      <p class="small soft">真人说话时，越往后声音会自然变低一点，这不算降调。这里标的是东京音，课本用的也是它。音调念错了，别人多半也能听懂，放心开口。</p></div>
    <div class="act"><button class="btn" data-act="quiz">听一听，练 8 题</button></div>`, {
    quit: back,
    word: d => { clear(); say('w:' + d.w, W[d.w][2] || d.w); },
    hear: d => { clear(); const w = items[d.i]; say(w.key, w.kj || w.r); },
    hum: (d, b) => { const w = items[d.i]; hum(levels(w.r, w.p, w.ga), b); },
    num: d => { num = +d.v; tryIt(); hum(levels('たたたた', num, true), $('.try')); },
    again: (d, b) => hum(levels('たたたた', num, true), b),
    quiz: () => toneQuiz(app, () => toneGuide(app, back)),
  }, { focus: true });

  function tryIt() {
    $$('[data-act=num]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === num));
    const hi = levels('たたたた', num, true);
    $('.try').innerHTML = `<div class="tl">${fig(['た', 'た', 'た', 'た'], hi, true)}<div class="tw">${pitchHtml('たたたた', num)}<b>${say2(hi.slice(0, 4))}，<span>が${hi[4] ? '高' : '低'}</span></b></div></div><div class="row"><button class="chip" data-act="again">${HUM} 哼一遍</button></div>`;
  }
  tryIt();
}

const POOL = [['うみ', 'あめ', 'はる', 'よる', 'ほん'], ['いぬ', 'うた', 'やま', 'みぎ', 'みず', 'みち'], ['さくら', 'さかな', 'くるま', 'でんわ', 'かばん', 'こども'], ['かぞく', 'きれい', 'カメラ', 'テニス', 'ラジオ', 'アニメ'], ['あおい', 'しろい', 'さむい', 'つよい'], ['コーヒー', 'クリスマス']];
// 单独念时 ⓪ 和最后一拍降听不出差别，两个不会同时出现在选项里
export function toneItems() {
  const take = [1, 1, 2, 2, 1, 1];
  return shuffle(POOL.flatMap((ws, i) => shuffle(ws).slice(0, take[i]))).map(k => {
    const w = word(k), n = morae(k).length, o = n === 2 ? [w.p === 1 ? 0 : w.p, 1].sort() : n === 3 ? [0, 1, 2] : [0, 1, 3];
    return { type: 'pick', keep: true, a: w.key, say: w.kj || w.r, w, ans: o.indexOf(w.p), o, oh: o.map(p => pitchHtml(k, p)),
      qh: `<span class="ja" lang="ja">${k}</span><br><span class="soft small">${morae(k).map(roma).join(' ')}　${w.zh}</span>`, note: '听一听，是哪一种？可以多听几遍。',
      fig: `<div class="tc"><div class="tl">${fig(morae(k), levels(k, w.p))}<button class="chip" data-act="hum" data-w="${k}">${HUM} 哼一遍</button></div></div>`,
      why: `${NUM[w.p]}：${say2(levels(k, w.p))}${w.p ? `，念完第 ${w.p} 拍降下来。` : '，不降。'}` };
  });
}
function toneQuiz(app, back) {
  let ok = 0;
  drill(toneItems(), {
    onQuit: back,
    on: { hum: (d, b) => hum(levels(d.w, W[d.w][0]), b) },
    onFirst: (it, good) => { ok += good; },
    onDone: () => finish('音调练完了', `8 题里一次听对 ${ok} 题。${ok >= 6 ? '以后看到红线和数字，就照着读。' : '刚开始听不出来很正常，多听几遍“哼一遍”再来。'}`, '', back),
  });
}
