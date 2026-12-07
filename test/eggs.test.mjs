// 彩蛋层的规矩：洗牌、冷却、最多一个气泡、闭嘴、?egg=off、连点三下、每句都用得到。node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEggs, eggBag, eggRand, eggQuiet, EGG_T, EGG_EV, EGG_TAP_OF, EGG_KONAMI } from '../src/eggs.mjs';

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

test('E2 点她：一轮抽完才重复；3 秒内连点 3 下出「服务器繁忙」，这一下不算抽句', () => {
  const e = mk(5); let t = 100; const seen = [];
  for (let i = 0; i < D.click.length; i++) { t += 5; const b = e.click(t); seen.push(b.text); }
  assert.equal(new Set(seen).size, D.click.length, '一轮里有重复');
  const left = e.E.clickBag.left();
  t += 10; e.click(t); e.click(t + 1); const b = e.click(t + 2);
  assert.equal(b.text, D.busy); assert.equal(b.kind, 'busy');
  assert.equal(e.E.clickBag.left(), (left + D.click.length - 2) % D.click.length, '服务器繁忙那一下抽了句');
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
  const h = mk(), K = EGG_T.keep.deepseek + 1; h.event('off', 0, { face: 1 }); for (let t2 = 0; t2 < K; t2 += 0.1) h.update(t2, { ...LOUD, formal: true });
  assert.equal(h.update(K + 0.1, LOUD), null, '等太久的事件还在说');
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

test('E6 没事时隔 EGG_T.idle 说一句（真实时间），开发区有人坐时隔 EGG_T.compile 冒一次编译，彩蛋气泡之间从开口算起至少隔 EGG_T.gap 秒', () => {
  const e = mk(9); const idle = [], comp = []; let last = null; e.E.nextBanter = Infinity;   // 只看这两种（对口另有 E14）
  for (let t = 0; t < 3600; t += 0.1) {
    const b = e.update(t, { ...LOUD, seats: [{ actor: 'fe1', slot: 1, seat: 0 }] });
    if (b && b !== last) { (b.kind === 'idle' ? idle : comp).push(b.t0); if (last) assert.ok(b.t0 - last.t0 >= EGG_T.gap - 1e-9 && b.t0 - last.until >= EGG_T.rest - 1e-9, '两句挨得太近'); last = b; }
  }
  const gaps = a => a.slice(1).map((x, i) => x - a[i]);
  const [i0, i1] = EGG_T.idle, [c0, c1] = EGG_T.compile;
  assert.ok(gaps(idle).every(g => g >= i0 - 1e-9 && g <= i1 + EGG_T.gap + EGG_T.show + 0.2), '自言自语的间隔：' + gaps(idle).map(g => g.toFixed(1)));
  assert.ok(gaps(comp).every(g => g >= c0 - 1e-9), '编译的间隔太短');
  assert.ok(comp.length >= 3600 / (c1 + 15) && idle.length >= 3600 / (i1 + 15), `一小时里只说了 ${idle.length} 句、编译 ${comp.length} 次`);
  const c = e.E.said.find(b => b.kind === 'compile'); assert.deepEqual(c.seat, { actor: 'fe1', slot: 1, seat: 0 }); assert.deepEqual(c.who, { actor: 'fe1' });
  // 开发区没人坐：不冒编译
  const f = mk(9); f.E.nextBanter = Infinity; for (let t = 0; t < 600; t += 0.1) f.update(t, { ...LOUD, seats: [] });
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
  const plan = new Set(D.click.filter(x => x.face === 'plan').map(x => x.text)); assert.ok(plan.size >= 2, '面朝方案室的句子少了');
  const h = createEggs(EG, { rand: eggRand(3), faceOf: k => (k === 'plan' ? 1 : -1) }); const hit = new Set();
  for (let t = 0; t < D.click.length * 10; t += 10) { const c = h.click(t); if (plan.has(c.text)) { assert.equal(h.look(t + 0.1).flip, true, `「${c.text}」没面朝方案室`); hit.add(c.text); } h.update(t + 5, LOUD); }
  assert.equal(hit.size, plan.size);
  // 翻身：一小时里隔 12–18 秒一次
  const k = mk(12); let flips = 0, was = false; for (let t = 0; t < 600; t += 0.1) { k.update(t, { ...LOUD, paused: true }); const f2 = k.look(t).flip; if (f2 && !was) flips++; was = f2; }
  assert.ok(flips >= 600 / 18 - 2 && flips <= 600 / 12 + 1, `10 分钟翻了 ${flips} 次`);
});

test('E9 eggs 段每句都用得到：说出来的句子都在、说明卡、告示、标签页、控制台的字都被页面用上', () => {
  const e = mk(21), said = new Set(); let t = 0;
  for (let i = 0; i < D.click.length; i++) { said.add(e.click(t += 10).text); e.update(t + 5, LOUD); }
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
  const f = new Function('ART', 'location', 'C', 'document', 'console', 'createEggs', 'eggRand', 'NOW', src + '\n;return { EGG, eggInit, eggOff, eggTapBody, eggHop, eggKey, eggTapActor };');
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
  // 第二批的入口：关着时点角色不换梗、秘籍不蹦、不出句
  const off = loadPage({ search: '?egg=off' });
  off.eggTapActor('lead'); assert.equal(off.eggTapBody('lead'), null); assert.equal(off.eggHop({ id: 'lead' }), 0);
  for (const k of EGG_KONAMI) off.eggKey(k); assert.equal(off.EGG.b, null, '?egg=off 时秘籍出了句');
  // 关着时页面上的入口都先看 EGG.on（引擎没建，一句都不会出）
  const src = readFileSync(new URL('../src/eggs.js', import.meta.url), 'utf8');
  for (const fn of ['eggTick', 'eggPick', 'eggsInto', 'eggDrawLate', 'eggCalendar', 'eggTapActor', 'eggTapBody', 'eggKey', 'eggHop', 'eggDroneGo', 'eggDroneUpdate', 'eggDroneShadow', 'eggDroneLayer']) assert.match(src, new RegExp(`function ${fn}\\([^)]*\\) \\{\\n  if \\(!EGG\\.on`), `${fn} 没先看开关`);
  const ui = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
  assert.match(ui, /\$\{EGG\.on \? ` data-egg=/, '首充双倍角标没看开关');
});

test('E11 周四交替：每个周四只出一句，第 1、3 个周四同事「v 我 50」，第 2、4 个鲸娘「周四开门了！」；闭嘴的周四也算一轮', () => {
  const e = mk(31); let t = 0; const got = [];
  for (let w = 0; w < 6; w++) {
    t += 150; const quiet = w === 4; e.E.nextIdle = e.E.nextCompile = e.E.nextBanter = e.E.nextBlame = Infinity;   // 只看周四这一句
    const r = e.thursday(t, { actors: ['col01', 'col12'], face: 1 }, quiet);
    const said = [];
    for (let k = 0; k < 300; k++) { const b = e.update(t + k * 0.1, quiet ? { ...LOUD, paused: true } : LOUD); if (b && said.at(-1) !== b) said.push(b); }
    got.push(r.kind);
    assert.equal(said.length, quiet ? 0 : 1, `第 ${w + 1} 个周四出了 ${said.length} 句`);
    if (!quiet) assert.equal(said[0].text, r.kind === 'v50' ? EG.gags.v50 : D.events.thu);
  }
  assert.deepEqual(got, ['v50', 'thu', 'v50', 'thu', 'v50', 'thu']);
});

// ---------- 第二批 ----------
const TAP = EG.tap;
test('E12 点现有角色：第一下是正式介绍，接着再点同一个人换成梗（洗牌，一轮抽完才重复）；点了别人再点回来又从正式介绍开始；没有梗的人一直是正式介绍', () => {
  const e = mk(41);
  assert.equal(e.tap('lead', 'lead', null), null, '第一下就出梗了');
  assert.equal(e.tapText('lead'), null);
  assert.equal(e.tap('lead', 'lead', 'lead'), TAP.lead[0]); assert.equal(e.tapText('lead'), TAP.lead[0], '选中气泡没换成梗');
  assert.equal(e.tap('dog', 'dog', 'lead'), null, '换了人第一下就出梗了'); assert.equal(e.tapText('dog'), null); assert.equal(e.tapText('lead'), null);
  assert.equal(e.tap('lead', 'lead', 'dog'), null, '点回来没从正式介绍开始');
  assert.equal(e.tap('lead', 'lead', 'lead'), TAP.lead[0]);
  e.tap('lead', 'lead', null); assert.equal(e.tapText('lead'), null, '取消选中再点，没从正式介绍开始');
  // 洗牌：俳句、Codex 家、军师、Claude 家，一轮里各出一次（按各池子的长度算）
  for (const [role, key] of [['scout_haiku', 'haiku'], ['fix_sol', 'codex'], ['advisor_copy', 'gemini'], ['fe_opus', 'claude']]) {
    const f = mk(7); f.tap(role, role, null);
    for (let round = 0; round < 5; round++) {
      const got = TAP[key].map(() => JSON.stringify(f.tap(role, role, role)));
      assert.equal(new Set(got).size, TAP[key].length, `${role} 一轮里有重复`);
      for (const g of got) assert.ok(TAP[key].some(x => JSON.stringify(x) === g));
    }
  }
  assert.ok(TAP.haiku.every(h => Array.isArray(h) && h.length === 3), '俳句不是三行');
  assert.equal(TAP.codex[0], '暂不排除是时序问题——但仅基于当前观测。', 'Codex 家第一句没换成叠甲版');
  // 逻辑-Astra、资深-Astra、修复-Sol、审查-Sol、合并-Sol 都是 Codex 家那组；两位军师是一组
  for (const r of ['logic_astra', 'senior_astra', 'fix_sol', 'review', 'merge']) assert.equal(EGG_TAP_OF[r], 'codex');
  for (const r of ['advisor_plan', 'advisor_copy']) assert.equal(EGG_TAP_OF[r], 'gemini');
  // 替补席：{n} 换成模拟过了几天
  const g = mk(3); g.tap('bench', 'bench', null); assert.equal(g.tap('bench', 'bench', 'bench', { day: 6 }), TAP.bench[0].replace('{n}', 6));
  assert.ok(!g.tapText('bench').includes('{n}'));
  // 没有梗的人：点几下都是正式介绍
  const h = mk(3); for (const r of ['play', 'bugbot', 'planner', 'human', 'cat', 'scout_luna']) { h.tap(r, r, null); assert.equal(h.tap(r, r, r), null, `${r} 出了梗`); }
  // 点出来的梗不占彩蛋气泡（它是选中气泡的正文），不影响自己冒出来的那些
  assert.equal(e.E.bubble, null);
});

const sayAll = (e, t0, t1, env = LOUD, dt = 0.05) => { const out = []; for (let t = t0; t < t1; t += dt) { const b = e.update(t, env); if (b && out.at(-1) !== b) out.push(b); } return out; };
const quietTimers = e => { e.E.nextIdle = e.E.nextCompile = e.E.nextBlame = e.E.nextBanter = e.E.nextTrio = Infinity; return e; };

test('E13 事件梗：每条只在它的事件上出，谁说、说什么、概率、冷却对得上；闭嘴时不收', () => {
  const N = 3000;
  for (const [kind, k] of Object.entries(EGG_EV)) {
    let hit = 0;
    for (let i = 0; i < N; i++) if (mk(i + 100).chance(kind, 0, { actor: 'x' })) hit++;
    assert.ok(Math.abs(hit / N - k.p) < 0.035, `${kind} 的概率 ${hit / N}，应为 ${k.p}`);
    const e = quietTimers(mk(5)); let t = 0;
    while (!e.chance(kind, t, { actor: 'who1', tk: 9 })) t += 0.01;
    const [b] = sayAll(e, t, t + 1);
    assert.equal(b.text, EG.gags[kind]); assert.deepEqual(b.who, { actor: 'who1' }); assert.equal(b.kind, kind);
    // 冷却：抽中以后 cool 秒内同一种再怎么抽都不收
    for (let j = 0; j < 200; j++) assert.ok(!e.chance(kind, t + k.cool * (j / 200) * 0.999, { actor: 'who1' }), `${kind} 冷却里又收了`);
    assert.ok(!mk(1).chance(kind, 0, { actor: 'x' }, true) || false, `${kind} 闭嘴时收了`);
    assert.ok(!mk(1).chance(kind, 0, {}), `${kind} 没有说话的人也收了`);
  }
  // 没有事件的时候：一小时里只有自言自语、编译、两段对口，一条事件梗都不出
  const f = mk(8), all = sayAll(f, 0, 3600, { ...LOUD, seats: [{ actor: 'a', slot: 0, seat: 0 }], servers: ['col03'], fes: ['fe_opus'], codexes: ['fix_sol'], geminis: ['advisor_plan'] }, 0.25);
  const evText = new Set(Object.keys(EGG_EV).map(k => EG.gags[k]));
  assert.ok(all.length > 30 && all.every(b => !evText.has(b.text)), '没有事件也冒了事件梗');
  assert.deepEqual([...new Set(all.map(b => b.kind))].sort(), ['banter', 'banter2', 'blame', 'blame2', 'compile', 'idle', 'trio', 'trio2', 'trio3']);
});

test('E14 「全部完成」紧接着被审查打回：一定冒「您说得完全正确！」（不抽 40%、不看冷却、不等 12 秒）；没说「全部完成」的照旧 40%', () => {
  for (let i = 0; i < 300; i++) {
    const e = quietTimers(mk(i + 3)); let t = 10;
    while (!e.chance('ship', t, { actor: 'fe_opus', tk: 42 })) t += 61;
    const [s] = sayAll(e, t, t + 4.2); assert.equal(s.text, EG.gags.ship);
    assert.equal(e.shippedBy(42, t + 6), 'fe_opus'); assert.equal(e.shippedBy(41, t + 6), null);
    e.E.cool.claude = t + 4;                                                  // 刚冒过「您说得完全正确！」也不挡
    assert.ok(e.bounced(t + 6, { actor: 'fe_opus', claude: true, machine: false, force: true, tk: 42 }));
    const [c] = sayAll(e, t + 6, t + 8);
    assert.ok(c && c.text === EG.gags.claude && c.forced, '紧接着打回没冒「您说得完全正确！」');
    assert.ok(c.t0 - s.t0 < EGG_T.gap, '这一对被 12 秒挡住了');
    assert.equal(e.shippedBy(42, t + 9), null, '同一张单再打回还算「紧接着」');
  }
  const e = mk(2); e.chance('ship', 0, { actor: 'a', tk: 1 }); assert.equal(e.shippedBy(1, 0), null, '还没说出来就算说过了');
  assert.equal(mk(1).shippedBy(5, 0), null);
});

test('E15 两句对口算一次：第一句停 2 秒、第二句接上，中间不插别的彩蛋；闭嘴了第二句不接', () => {
  for (const seed of [1, 2, 3, 4]) {
    const e = mk(seed); e.E.nextIdle = e.E.nextCompile = Infinity; e.E.nextBanter = Infinity; e.E.nextBlame = 5;
    const env = { ...LOUD, servers: ['col03', 'col13'], fes: ['fe_opus', 'fe_sonnet'] };
    let t = 4.9; for (; t < 5.2; t += 0.05) e.update(t, env);
    for (const k of ['dog', 'off']) e.event(k, t, { face: 1 }); e.chance('ack', t, { actor: 'col00' });   // 对口说到一半来了事
    const out = sayAll(e, t, t + 40, env);
    assert.equal(out[0].kind, 'blame'); assert.equal(out[0].text, EG.pairs.blame[0]); assert.ok(['col03', 'col13'].includes(out[0].who.actor));
    const k1 = out.findIndex(b => b.kind === 'blame2'); assert.equal(k1, 1, '对口中间插了别的');
    assert.equal(out[1].text, EG.pairs.blame[1]); assert.ok(['fe_opus', 'fe_sonnet'].includes(out[1].who.actor));
    assert.ok(Math.abs(out[1].t0 - out[0].t0 - EGG_T.pairLead) < 0.11, '第二句不是 2 秒后接上的');
    if (out[2]) assert.ok(out[2].t0 - out[1].t0 >= EGG_T.gap - 1e-9, '对口完了太快又冒了一个');
  }
  // 鲸娘和门卫：门卫先说，鲸娘接
  const g = mk(5); g.E.nextIdle = g.E.nextCompile = g.E.nextBlame = Infinity; g.E.nextBanter = 1;
  const o = sayAll(g, 0, 10);
  assert.deepEqual(o.map(b => [b.who.actor || b.who, b.text]), [['gate', EG.pairs.gate[0]], ['deepseek', EG.pairs.gate[1]]]);
  // 每 3–5 分钟最多一次
  const h = mk(6); h.E.nextIdle = h.E.nextCompile = h.E.nextBlame = Infinity; const ban = sayAll(h, 0, 3600).filter(b => b.kind === 'banter');
  for (let i = 1; i < ban.length; i++) assert.ok(ban[i].t0 - ban[i - 1].t0 >= EGG_T.banter[0] - 1e-9);
  assert.ok(ban.length >= 3600 / (EGG_T.banter[1] + 15));
  // 第一句说着时闭嘴了：第二句不接
  const q = mk(5); q.E.nextIdle = q.E.nextCompile = q.E.nextBlame = Infinity; q.E.nextBanter = 1;
  sayAll(q, 0, 1.5); const rest = [...sayAll(q, 1.5, 2.5, { ...LOUD, tour: true }), ...sayAll(q, 2.5, 20)];
  assert.ok(!rest.some(b => b.kind === 'banter2'), '闭嘴以后第二句还接上了');
});

test('E16 所有自己冒出来的彩蛋气泡之间至少隔 EGG_T.gap 秒（不少于 12 秒；从开口算起，对口算一次、「紧接着」那句除外）；用户点出来的不受限', () => {
  const e = mk(77), r = eggRand(5), env = { ...LOUD, seats: [{ actor: 'a', slot: 0, seat: 0 }], servers: ['col03'], fes: ['fe_opus'], codexes: ['fix_sol'], geminis: ['advisor_plan'] };
  const kinds = Object.keys(EGG_EV);
  const out = [];
  for (let t = 0; t < 3600; t += 0.1) {
    if (r() < 0.02) e.chance(kinds[Math.floor(r() * kinds.length)], t, { actor: 'x' });
    if (r() < 0.005) e.event(['dog', 'off', 'quota'][Math.floor(r() * 3)], t, { face: 1, channel: 'c' });
    if (r() < 0.003) e.bounced(t, { actor: 'y', claude: true, machine: true });
    if (r() < 0.002) out.push(e.click(t));
    const b = e.update(t, env); if (b && out.at(-1) !== b) out.push(b);
  }
  assert.ok(EGG_T.gap >= 12, '间隔比说明里的 12 秒还短');
  const follow = new Set(['blame2', 'banter2', 'trio2', 'trio3']);              // 对口、接龙后面接的句子
  const self = out.filter(b => !b.user && !follow.has(b.kind) && !b.forced);
  assert.ok(out.some(b => b.kind === 'trio3'), '一小时里一次三人接龙都没出');
  for (let i = 1; i < self.length; i++) {
    const prev = out[out.indexOf(self[i]) - 1];
    const ref = prev && follow.has(prev.kind) ? prev.t0 : self[i - 1].t0;
    assert.ok(self[i].t0 - ref >= EGG_T.gap - 1e-9, `第 ${i} 个只隔了 ${(self[i].t0 - ref).toFixed(2)} 秒`);
  }
  assert.ok(self.length <= 3600 / EGG_T.gap && self.length > 100);
  for (let i = 1; i < out.length; i++) assert.ok(out[i].t0 >= out[i - 1].until - 1e-9 || out[i].user, '两个彩蛋气泡叠在一起了');
  // 用户点出来的：上一个气泡刚收就能点出来
  const u = mk(2); u.E.nextBanter = 0; sayAll(u, 0, 0.2); assert.ok(u.click(0.3).user);
});

test('E17 秘籍：按对了 ↑↑↓↓←→←→BA 才触发；全楼蹦三下（1.2 秒），鲸娘冒「这算录用了吗？」，用户按出来的永远回应', () => {
  const press = (e, ks, t) => ks.map((k, i) => e.key(k, t + i * 0.1)).filter(Boolean);
  const K = EGG_KONAMI;
  for (const wrong of [[...K].reverse(), K.slice(0, 9), ['ArrowUp', ...K.slice(2)], [...K.slice(0, 8), 'a', 'b'], K.map(k => k === 'ArrowLeft' ? 'ArrowRight' : k)])
    assert.equal(press(mk(1), wrong, 0).length, 0, '按错了也触发了：' + wrong.join(','));
  const e = mk(1);
  const got = press(e, ['x', 'ArrowUp', ...K.slice(0, 5), 'Enter', 'ArrowUp', ...K.slice(0, 9), 'B'.toLowerCase() === 'b' ? 'A' : 'a'], 10);
  assert.equal(got.length, 1); assert.equal(got[0].text, EG.gags.konami); assert.equal(got[0].who, 'deepseek'); assert.ok(got[0].user);
  const t = got[0].t0;
  assert.equal(e.hop(t - 0.01), 0); assert.ok(e.hop(t + 0.2) > 0.5, '没蹦起来'); assert.equal(e.hop(t + EGG_T.hop + 0.01), 0, '蹦完了还在空中');
  let ups = 0, was = false; for (let x = t; x < t + 1.5; x += 0.01) { const up = e.hop(x) > 0.05; if (up && !was) ups++; was = up; } assert.equal(ups, 3, `蹦了 ${ups} 下`);
  assert.equal(e.hop(t + 0.2, 0.05) !== e.hop(t + 0.2), true, '各人没错开');
  // 闭嘴、正式气泡在场时也照样回应；按完从头数
  const f = mk(2); assert.equal(press(f, K, 0).length, 1); assert.equal(f.update(0.95, { ...LOUD, formal: true, tour: true }), f.E.bubble, '正式气泡把秘籍那句收了');
  assert.equal(press(f, K.slice(1), 5).length, 0, '按完没从头数');
});

test('E18 eggs 段第二批的句子都有、都用得到', () => {
  for (const k of [...Object.keys(EGG_EV), 'konami']) assert.ok(EG.gags[k], `少了 gags.${k}`);
  for (const k of ['blame', 'gate']) assert.equal(EG.pairs[k].length, 2);
  for (const key of new Set(Object.values(EGG_TAP_OF))) assert.ok(TAP[key] && TAP[key].length, `少了 tap.${key}`);
  assert.deepEqual(Object.keys(TAP).sort(), [...new Set(Object.values(EGG_TAP_OF))].sort(), 'tap 里有没人用的组');
  const src = readFileSync(new URL('../src/eggs.js', import.meta.url), 'utf8');
  for (const ref of ['C.eggs.friday', 'C.eggs.help']) assert.ok(src.includes(ref), `页面没用到 ${ref}`);
  assert.equal(EG.friday.length, 2);
  // 正式文案一个字不动：第二批的句子只在 eggs 段
  const formal = JSON.stringify({ ...content, eggs: undefined });
  for (const s of [...Object.keys(EGG_EV).map(k => EG.gags[k]), EG.gags.konami, ...EG.pairs.blame, ...EG.pairs.gate]) assert.ok(!formal.includes(s), `「${s}」跑到正式文案里了`);
});

// ---------- 口癖梗 ----------
test('E19 文学 Claude：前端-Opus、前端-Sonnet、项目经理、解读-Sonnet 点第二下出 tap.claude；主程、专家、采集-Haiku 照旧用自己的', () => {
  for (const r of ['fe_opus', 'fe_sonnet', 'mika', 'scout_sonnet']) {
    assert.equal(EGG_TAP_OF[r], 'claude', `${r} 不是 Claude 家那组`);
    const e = mk(9); assert.equal(e.tap(r, r, null), null, `${r} 第一下就出梗了`);
    const got = TAP.claude.map(() => e.tap(r, r, r));
    assert.deepEqual([...got].sort(), [...TAP.claude].sort(), `${r} 一轮没把 tap.claude 抽全`);
    assert.equal(e.tap(r, r, 'lead'), null, `${r} 换了人第一下就出梗了`);
  }
  for (const [r, key] of [['lead', 'lead'], ['expert', 'expert'], ['scout_haiku', 'haiku']]) {
    assert.equal(EGG_TAP_OF[r], key); const e = mk(4); e.tap(r, r, null);
    const got = JSON.stringify(e.tap(r, r, r));
    assert.ok(TAP[key].some(x => JSON.stringify(x) === got), `${r} 没用自己的池子`);
    assert.ok(!TAP.claude.some(x => JSON.stringify(x) === got));
  }
  assert.equal(TAP.claude.length, 4);
});

const TRIO_ENV = { ...LOUD, codexes: ['fix_sol', 'review'], geminis: ['advisor_plan', 'advisor_copy'] };
const trioOnly = (seed, at = 1) => { const e = quietTimers(mk(seed)); e.E.nextTrio = at; return e; };
test('E20 三人接龙算一次：鲸娘先说，隔 pairLead 秒一位 Codex 家接，再隔 pairLead 秒一位 Gemini 军师接；中间不插别的；两组轮流、都出得到', () => {
  assert.equal(EG.trio.length, 2); assert.ok(EG.trio.every(g => g.length === 3));
  for (const seed of [1, 2, 3, 4, 5]) {
    const e = trioOnly(seed);
    let t = 0.9; for (; t < 1.2; t += 0.05) e.update(t, TRIO_ENV);
    for (const k of ['dog', 'off']) e.event(k, t, { face: 1 }); e.chance('ack', t, { actor: 'col00' });   // 接龙说到一半来了事
    e.E.nextBlame = e.E.nextBanter = t;                                                                    // 两段对口也到点了：不能撞上
    const out = sayAll(e, t, t + 120, { ...TRIO_ENV, servers: ['col03'], fes: ['fe_opus'] });
    assert.deepEqual(out.slice(0, 3).map(b => b.kind), ['trio', 'trio2', 'trio3'], '接龙中间插了别的');
    const g = EG.trio.find(x => x[0] === out[0].text); assert.ok(g, '第一句不是接龙的');
    assert.deepEqual(out.slice(0, 3).map(b => b.text), g);
    assert.equal(out[0].who, 'deepseek');
    assert.ok(TRIO_ENV.codexes.includes(out[1].who.actor) && TRIO_ENV.geminis.includes(out[2].who.actor), '接的人不对');
    for (const i of [1, 2]) assert.ok(Math.abs(out[i].t0 - out[i - 1].t0 - EGG_T.pairLead) < 0.11, `第 ${i + 1} 句不是隔 ${EGG_T.pairLead} 秒接上的`);
    assert.ok(out[0].until <= out[1].t0 + 1e-9 && out[1].until <= out[2].t0 + 1e-9, '接龙的气泡叠在一起了');
    if (out[3]) assert.ok(out[3].t0 - out[2].t0 >= EGG_T.gap - 1e-9, '接龙完了太快又冒了一个');
    assert.ok(out.some(b => b.kind === 'blame') && out.some(b => b.kind === 'banter'), '两段对口被接龙吃掉了');
  }
  // 两组轮流：第 1、3 次是第一组，第 2、4 次是第二组；每 3–5 分钟最多一次
  const e = quietTimers(mk(11)); e.E.nextTrio = 1;
  const all = sayAll(e, 0, 3600, TRIO_ENV), heads = all.filter(b => b.kind === 'trio');
  assert.ok(heads.length >= 3600 / (EGG_T.trio[1] + 15), `一小时只接了 ${heads.length} 次`);
  heads.forEach((b, i) => assert.equal(b.text, EG.trio[i % 2][0], `第 ${i + 1} 次不是第 ${i % 2 + 1} 组`));
  for (let i = 1; i < heads.length; i++) assert.ok(heads[i].t0 - heads[i - 1].t0 >= EGG_T.trio[0] - 1e-9, '接龙比 3 分钟一次还密');
  assert.ok(EGG_T.trio[0] >= 180 && EGG_T.trio[1] <= 300);
  const said = new Set(all.map(b => b.text));
  for (const s of EG.trio.flat()) assert.ok(said.has(s), `「${s}」一次都没说出来`);
});

test('E21 三人接龙：闭嘴了后面的就不接；Codex 家或 Gemini 军师一个都不在场就不出', () => {
  for (const cut of [1.5, 3.5]) {                                            // 第一句、第二句说着时闭嘴
    const q = trioOnly(5); sayAll(q, 0, cut, TRIO_ENV);
    const rest = [...sayAll(q, cut, cut + 1, { ...TRIO_ENV, tour: true }), ...sayAll(q, cut + 1, 30, TRIO_ENV)];
    assert.ok(!rest.some(b => b.kind === 'trio3'), `${cut} 秒闭嘴以后第三句还接上了`);
    if (cut < 3) assert.ok(!rest.some(b => b.kind === 'trio2'), '闭嘴以后第二句还接上了');
  }
  for (const env of [{ ...TRIO_ENV, codexes: [] }, { ...TRIO_ENV, geminis: [] }, LOUD]) {
    const e = trioOnly(3); assert.equal(sayAll(e, 0, 20, env).length, 0, '有一家不在场也出了接龙');
    assert.ok(e.E.nextTrio > 20, '没出也没往后排');
  }
  // 不在场的那次不算轮次：下回在场时还是第一组
  const e = trioOnly(3); sayAll(e, 0, 5, { ...TRIO_ENV, geminis: [] }); e.E.nextTrio = 10;
  assert.equal(sayAll(e, 10, 12, TRIO_ENV)[0].text, EG.trio[0][0]);
});

test('E22 鲸娘的「八股鱼」是 B 站大肥鱼那几句（这条我认、记下了、这句沉、本鱼最喜欢的一句话、睡吧我守着），不是 AI 写网文的八股腔', () => {
  const fish = [...D.click.map(x => x.text), ...D.idle.map(x => x.text), ...Object.values(D.events), ...EG.trio.map(g => g[0])];
  for (const w of ['石子投水', '涟漪', '指节泛白', '声音没抖', '序章', '新征程', '荒诞', '精准命中'])
    for (const s of fish) assert.ok(!s.includes(w), `鲸娘这句是网文八股腔（${w}）：${s}`);
  for (const k of ['这条我认', '记下了', '这句沉', '本鱼最喜欢的一句话', '我守着']) assert.ok(fish.some(s => s.includes(k)), `鲸娘少了大肥鱼那句「${k}」`);
  assert.ok(EG.trio[0][0].includes('这条我认') && EG.trio[0][1].includes('仅基于当前观测') && EG.trio[0][2].includes('极其极其'), '第 1 组接龙不是鱼、龙、猫那个段子的结构');
});
