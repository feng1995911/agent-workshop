// 彩蛋层的规矩：洗牌、冷却、最多一个气泡、闭嘴、?egg=off、连点三下、每句都用得到。node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEggs, eggBag, eggRand, eggQuiet, EGG_T } from '../src/eggs.mjs';

const content = JSON.parse(readFileSync(new URL('../src/content.zh.json', import.meta.url), 'utf8'));
const EG = content.eggs, D = EG.deepseek;
const mk = (seed = 1, t = 0) => createEggs(EG, { rand: eggRand(seed), t, faceOf: () => 1 });
const LOUD = { tour: false, card: false, speed: 1, paused: false, hidden: false };

test('E1 洗牌：一轮里每句出一次才重复，新一轮的第一句不和上一轮最后一句相同', () => {
  for (const seed of [1, 2, 3, 7, 42]) {
    const bag = eggBag(13, eggRand(seed)); let last = -1;
    for (let round = 0; round < 20; round++) {
      const got = Array.from({ length: 13 }, () => bag.next());
      assert.deepEqual([...got].sort((a, b) => a - b), Array.from({ length: 13 }, (_, i) => i), `第 ${round} 轮有重复`);
      assert.notEqual(got[0], last, '跨轮连着两句一样'); last = got[12];
    }
  }
});

test('E2 点她：13 句一轮抽完才重复；3 秒内连点 3 下出「服务器繁忙」，这一下不算抽句', () => {
  const e = mk(5); let t = 100; const seen = [];
  for (let i = 0; i < 13; i++) { t += 5; const b = e.click(t); seen.push(b.text); }
  assert.equal(new Set(seen).size, 13, '一轮里有重复');
  const left = e.E.clickBag.left();
  t += 10; e.click(t); e.click(t + 1); const b = e.click(t + 2);
  assert.equal(b.text, D.busy); assert.equal(b.kind, 'busy');
  assert.equal(e.E.clickBag.left(), (left + 13 - 2) % 13, '服务器繁忙那一下抽了句');
  const c = e.click(t + 2.5); assert.notEqual(c.text, D.busy, '连点三下之后从头数');
  // 隔得开的三下不算连点
  const f = mk(6); assert.ok([f.click(0), f.click(2), f.click(4)].every(x => x.text !== D.busy));
});

test('E3 冷却：吃瓜的每种事件 60 秒内只收一次（巡检狗 150 秒），各种事件互不影响', () => {
  const e = mk();
  assert.ok(e.event('off', 10, { face: 1 }));
  assert.ok(!e.event('off', 69, { face: 1 }), '60 秒内又收了');
  assert.ok(e.event('quota', 20, { face: 1, channel: 'x' }), '别的事件被冷却挡住了');
  assert.ok(e.event('off', 70.01, { face: 1 }), '过了 60 秒还不收');
  assert.ok(e.event('dog', 0, { face: 1 })); assert.ok(!e.event('dog', 149, { face: 1 })); assert.ok(e.event('dog', 150.01, { face: 1 }));
  assert.ok(e.event('claude', 0, { actor: 'a' })); assert.ok(!e.event('claude', 0 + EGG_T.gagCool - 0.1, { actor: 'a' }));
});

test('E4 全楼同时最多一个彩蛋气泡：几件事一起来，一个说完下一个才说；正式气泡出来立刻收起，在的时候不开口', () => {
  const e = mk(); let t = 1000;
  e.event('v50', t, { actors: ['col01'] }); e.event('thu', t, { face: 1 }); e.event('dog', t, { face: -1 });
  const shown = [];
  for (let k = 0; k < 400; k++, t += 0.05) { const b = e.update(t, LOUD); if (b && shown.at(-1) !== b) shown.push(b); if (b) assert.equal(e.E.bubble, b); }
  assert.deepEqual(shown.slice(0, 2).map(b => b.kind), ['v50', 'event'], '几件事按来的先后说');
  for (let i = 1; i < shown.length; i++) assert.ok(shown[i].t0 >= shown[i - 1].until, '两个彩蛋气泡叠在一起了');
  // 正式气泡来了：立刻收起
  const f = mk(); f.event('dog', 0, { face: 1 }); const b = f.update(1, LOUD); assert.ok(b);
  assert.equal(f.update(1.1, { ...LOUD, formal: true }), null, '正式气泡出来了彩蛋还在');
  // 用户点出来的照常回应：正式气泡在场也出句，下一帧正式气泡还在也不收；连点三下的「服务器繁忙」也一样
  const c1 = f.click(1.2); assert.ok(c1 && c1.text, '正式气泡在的时候点她没出句');
  assert.equal(f.update(1.3, { ...LOUD, formal: true }), c1, '点出来的句子被正式气泡收掉了');
  f.click(10); f.click(10.5); const c3 = f.click(11); assert.equal(c3.text, D.busy);
  assert.equal(f.update(11.1, { ...LOUD, formal: true }), c3, '服务器繁忙被正式气泡收掉了');
  assert.equal(f.update(15.2, { ...LOUD, formal: true }), null, '4 秒到了还不收');
  // 正式气泡在的时候事件先等着，正式的走了再说（最多等几秒）
  const g = mk(); g.event('off', 0, { face: 1 });
  for (let t2 = 0; t2 < 3; t2 += 0.1) assert.equal(g.update(t2, { ...LOUD, formal: true }), null);
  assert.equal(g.update(3.1, LOUD).text, D.events.off);
  const h = mk(); h.event('off', 0, { face: 1 }); for (let t2 = 0; t2 < 20; t2 += 0.1) h.update(t2, { ...LOUD, formal: true });
  assert.equal(h.update(20.1, LOUD), null, '等太久的事件还在说');
});

test('E5 闭嘴：导览、说明卡、4 倍速及以上、暂停、后台时不自己说话，事件也不收；用户点出来的照常回应', () => {
  for (const env of [{ tour: true }, { card: true }, { speed: 4 }, { speed: 8 }, { paused: true }, { hidden: true }]) {
    assert.ok(eggQuiet({ ...LOUD, ...env }), JSON.stringify(env));
    const e = mk(3); let said = 0;
    assert.ok(!e.event('dog', 5, { face: 1 }, true), '闭嘴时收了事件');
    assert.ok(!e.bounced(5, { actor: 'x', claude: true, machine: true, quiet: true }));
    for (let t = 0; t < 600; t += 0.25) if (e.update(t, { ...LOUD, ...env, seats: [{ actor: 'a', slot: 0, seat: 0 }] })) said++;
    assert.equal(said, 0, `${JSON.stringify(env)} 时自己说话了`);
    assert.ok(e.click(601, {}), `${JSON.stringify(env)} 时点她不回应`);
  }
  assert.ok(!eggQuiet({ ...LOUD, speed: 2 }), '2 倍速不该闭嘴');
  assert.ok(!eggQuiet(LOUD));
});

test('E6 没事时隔 EGG_T.idle 说一句（真实时间），开发区有人坐时隔 EGG_T.compile 冒一次编译，彩蛋气泡之间至少空 6 秒', () => {
  const e = mk(9); const idle = [], comp = []; let last = null;
  for (let t = 0; t < 3600; t += 0.1) {
    const b = e.update(t, { ...LOUD, seats: [{ actor: 'fe1', slot: 1, seat: 0 }] });
    if (b && b !== last) { (b.kind === 'idle' ? idle : comp).push(b.t0); if (last) assert.ok(b.t0 - last.until >= EGG_T.gap - 1e-9, '两句挨得太近'); last = b; }
  }
  const gaps = a => a.slice(1).map((x, i) => x - a[i]);
  const [i0, i1] = EGG_T.idle, [c0, c1] = EGG_T.compile;
  assert.ok(gaps(idle).every(g => g >= i0 - 1e-9 && g <= i1 + EGG_T.gap + EGG_T.show + 0.2), '自言自语的间隔：' + gaps(idle).map(g => g.toFixed(1)));
  assert.ok(gaps(comp).every(g => g >= c0 - 1e-9), '编译的间隔太短');
  assert.ok(comp.length >= 3600 / (c1 + 15) && idle.length >= 3600 / (i1 + 15), `一小时里只说了 ${idle.length} 句、编译 ${comp.length} 次`);
  const c = e.E.said.find(b => b.kind === 'compile'); assert.deepEqual(c.seat, { actor: 'fe1', slot: 1, seat: 0 }); assert.deepEqual(c.who, { actor: 'fe1' });
  // 开发区没人坐：不冒编译
  const f = mk(9); for (let t = 0; t < 600; t += 0.1) f.update(t, { ...LOUD, seats: [] });
  assert.ok(!f.E.said.some(b => b.kind === 'compile'));
});

test('E7 被打回那一下：40% 冒梗；Claude 家冒「您说得完全正确！」，被实测打回的施工专员冒「在我机器上是好的。」，两条都满足各一半', () => {
  const N = 4000, cnt = { claude: 0, machine: 0 }, both = { claude: 0, machine: 0 };
  for (let i = 0; i < N; i++) {
    const e = mk(i + 11);
    if (e.bounced(0, { actor: 'a', claude: true })) cnt.claude++;
    if (e.bounced(100, { actor: 'b', machine: true })) cnt.machine++;
    const f = mk(i + 9000); if (f.bounced(0, { actor: 'c', claude: true, machine: true })) both[f.E.queue[0].b.text === EG.gags.claude ? 'claude' : 'machine']++;
  }
  for (const k of ['claude', 'machine']) assert.ok(Math.abs(cnt[k] / N - 0.4) < 0.03, `${k} 冒梗的比例 ${cnt[k] / N}`);
  const nb = both.claude + both.machine; assert.ok(Math.abs(nb / N - 0.4) < 0.03); assert.ok(Math.abs(both.claude / nb - 0.5) < 0.05, '两条都满足时不是各一半');
  const e = mk(1); assert.ok(!e.bounced(0, { actor: 'a', claude: false, machine: false }), '不是 Claude 家、也不是被实测打回的，不该冒');
  // 冒出来的梗挂在那个人头上
  const g = mk(2); g.event('machine', 0, { actor: 'logic_astra' }); const b = g.update(0.1, LOUD);
  assert.deepEqual(b.who, { actor: 'logic_astra' }); assert.equal(b.text, EG.gags.machine);
});

test('E8 鲸娘的样子：说饭的句子换 act，吃瓜换 melon 带「！」、面朝出事的方向、6 秒后换回来；平时站着，隔十几秒翻一下身', () => {
  const e = mk(4);
  e.event('dog', 0, { face: 1 }); e.update(0.1, LOUD);
  let lk = e.look(0.2); assert.deepEqual(lk, { pose: 'melon', flip: true, bang: true });
  assert.equal(e.look(3).pose, 'melon'); e.update(5, LOUD); assert.equal(e.look(5.5).pose, 'melon', '气泡收了，吃瓜还没到 6 秒');
  e.update(6.2, LOUD); assert.equal(e.look(6.2).pose, 'stand', '6 秒后没换回来');
  const f = mk(4); f.event('off', 0, { face: -1 }); f.update(0, LOUD); assert.equal(f.look(0.1).flip, false, '事在左边，不该翻');
  // 点出 act 的句子：气泡收起就换回来
  const g = mk(8); let b; for (let t = 100; ; t += 10) { b = g.click(t); if (b.pose === 'act') { assert.equal(g.look(t + 0.1).pose, 'act'); g.update(t + 4.1, LOUD); assert.equal(g.look(t + 4.2).pose, 'stand'); break; } g.update(t + 5, LOUD); }
  // 面朝方案室的那句：faceOf 说往哪边
  const plan = D.click.findIndex(x => x.face === 'plan'); assert.ok(plan >= 0);
  const h = createEggs(EG, { rand: eggRand(3), faceOf: k => (k === 'plan' ? 1 : -1) }); let hit = false;
  for (let t = 0; t < 13 * 10; t += 10) { const c = h.click(t); if (c.text === D.click[plan].text) { assert.equal(h.look(t + 0.1).flip, true); hit = true; } h.update(t + 5, LOUD); }
  assert.ok(hit);
  // 翻身：一小时里隔 12–18 秒一次
  const k = mk(12); let flips = 0, was = false; for (let t = 0; t < 600; t += 0.1) { k.update(t, { ...LOUD, paused: true }); const f2 = k.look(t).flip; if (f2 && !was) flips++; was = f2; }
  assert.ok(flips >= 600 / 18 - 2 && flips <= 600 / 12 + 1, `10 分钟翻了 ${flips} 次`);
});

test('E9 eggs 段每句都用得到：说出来的句子都在、说明卡、告示、标签页、控制台的字都被页面用上', () => {
  const e = mk(21), said = new Set(); let t = 0;
  for (let i = 0; i < 13; i++) { said.add(e.click(t += 10).text); e.update(t + 5, LOUD); }
  e.click(t += 10); e.click(t + 0.5); said.add(e.click(t + 1).text); e.update(t + 6, LOUD);
  for (const [k, d] of [['quota', { channel: '某渠道' }], ['off', {}], ['thu', {}], ['dog', {}]]) { e.event(k, t += 100, { face: 1, ...d }); said.add(e.update(t + 0.01, LOUD).text); e.update(t + 5, LOUD); }
  for (const k of ['claude', 'machine']) { e.event(k, t += 100, { actor: 'a' }); said.add(e.update(t + 0.01, LOUD).text); e.update(t + 5, LOUD); }
  e.event('v50', t += 100, { actors: ['c'] }); said.add(e.update(t + 0.01, LOUD).text);
  for (let k = 0; k < 4000; k++) { const b = e.update(t += 0.5, { ...LOUD, seats: [{ actor: 'a', slot: 0, seat: 0 }] }); if (b) said.add(b.text); }
  const speech = [...D.click.map(x => x.text), ...D.idle.map(x => x.text), D.busy, ...Object.values(D.events).map(s => s.replace('{channel}', '某渠道')), EG.gags.claude, EG.gags.machine, EG.gags.v50, EG.gags.compile];
  for (const s of speech) assert.ok(said.has(s), `「${s}」一次都没说出来`);
  assert.ok(D.click.some(x => x.think), '少了「已深度思考」那句');
  // 页面上用到的其余几段：eggs.js 里都读到了
  const src = readFileSync(new URL('../src/eggs.js', import.meta.url), 'utf8') + readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
  for (const ref of ['gags.reloading', 'C.eggs.board', 'B.title', 'B.sub', 'B.rows', 'Bd.title', 'Bd.sub', 'Bd.rows', 'D.name', 'D.tag', 'D.card', 'D.credit', 'D.license', 'D.licenseUrl', 'C.eggs.tab', 'K.whale', 'K.hire', 'K.off', 'C.eggs.firstCharge', 'C.eggs.deepseek.name'])
    assert.ok(src.includes(ref), `页面没用到 eggs 的 ${ref}`);
  assert.ok(D.credit.includes('{license}') && D.licenseUrl.startsWith('https://creativecommons.org/licenses/by-nc-sa/4.0/'));
});

// eggs.js 是页面脚本：把它连同几个替身放进一个函数里跑，只看开关
function loadPage({ search = '', art = true } = {}) {
  const src = readFileSync(new URL('../src/eggs.js', import.meta.url), 'utf8');
  const logs = [], cls = new Set(), doc = { title: 'T', hidden: false, body: { classList: { add: c => cls.add(c) } }, addEventListener() {} };
  const f = new Function('ART', 'location', 'C', 'document', 'console', 'createEggs', 'eggRand', 'NOW', src + '\n;return { EGG, eggInit, eggOff };');
  const P = f({ on: art, chars: {} }, { search }, content, doc, { log: (...a) => logs.push(a) }, createEggs, eggRand, 0);
  P.eggInit();
  return { ...P, logs, cls };
}
test('E10 开关：?egg=off 整体关掉，第一版（没有贴图清单）和 ?art=off 默认关；开着时控制台只 log 一次', () => {
  const on = loadPage();
  assert.ok(on.EGG.on && on.EGG.eng && on.cls.has('eggs')); assert.equal(on.logs.length, 1);
  assert.ok(on.logs[0][0].includes(EG.console.hire) && on.logs[0][0].includes(EG.console.off));
  for (const o of [{ search: '?egg=off' }, { search: '?debug=1&egg=off' }, { art: false }]) {
    const p = loadPage(o);
    assert.ok(!p.EGG.on && !p.EGG.eng, JSON.stringify(o) + ' 时彩蛋还开着');
    assert.equal(p.logs.length, 0); assert.ok(!p.cls.has('eggs'));
  }
  assert.ok(loadPage({ search: '?egg=offx' }).EGG.on, '别的参数名带 egg=off 的前缀不算关');
  // 关着时页面上的入口都先看 EGG.on（引擎没建，一句都不会出）
  const src = readFileSync(new URL('../src/eggs.js', import.meta.url), 'utf8');
  for (const fn of ['eggTick', 'eggPick', 'eggsInto', 'eggDrawLate', 'eggCalendar']) assert.match(src, new RegExp(`function ${fn}\\([^)]*\\) \\{\\n  if \\(!EGG\\.on`), `${fn} 没先看开关`);
  const ui = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
  assert.match(ui, /\$\{EGG\.on \? ` data-egg=/, '首充双倍角标没看开关');
});

test('E11 周四交替：每个周四只出一句，第 1、3 个周四同事「v 我 50」，第 2、4 个鲸娘「周四开门了！」；闭嘴的周四也算一轮', () => {
  const e = mk(31); let t = 0; const got = [];
  for (let w = 0; w < 6; w++) {
    t += 150; const quiet = w === 4; e.E.nextIdle = e.E.nextCompile = Infinity;   // 只看周四这一句
    const r = e.thursday(t, { actors: ['col01', 'col12'], face: 1 }, quiet);
    const said = [];
    for (let k = 0; k < 300; k++) { const b = e.update(t + k * 0.1, quiet ? { ...LOUD, paused: true } : LOUD); if (b && said.at(-1) !== b) said.push(b); }
    got.push(r.kind);
    assert.equal(said.length, quiet ? 0 : 1, `第 ${w + 1} 个周四出了 ${said.length} 句`);
    if (!quiet) assert.equal(said[0].text, r.kind === 'v50' ? EG.gags.v50 : D.events.thu);
  }
  assert.deepEqual(got, ['v50', 'thu', 'v50', 'thu', 'v50', 'thu']);
});
