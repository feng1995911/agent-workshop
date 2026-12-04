import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSim } from '../src/sim.mjs';
import { fitView, projectWith, flowArrowStart, FLOW_GAP } from '../src/camera.mjs';
import { BOUNDS, ROOMS, L as LAYOUT, FLOW, roomAt, blocked } from '../src/layout.mjs';
import { tagItems, tagName, layoutTags, overlapRatio } from '../src/tags.mjs';
import { MAIN, AUX, MASTER, SLOTDOORS, rows as LAYOUT_ROWS } from '../tools/layout-check.mjs';
import { FAMILY_OF, MODEL_OF, PARAMS, DRONE } from '../src/params.mjs';
import { digest } from '../tools/golden.mjs';
import { SPEC_ROLES, COL_ROLES } from '../src/sim.mjs';

const content = JSON.parse(readFileSync(new URL('../src/content.zh.json', import.meta.url), 'utf8'));
const mk = (seed, o = {}) => createSim({ seed, content, ...o });
// 让人一定拦住隐患、隐患一定有：用来逼出「打回」
const FORCE = { effort: { normal: { time: 1, catch: 0.6, falseRej: 0.05 }, hard: { time: 1.3, catch: 0.8, falseRej: 0.08 }, grind: { time: 1, catch: 1, falseRej: 0 } } };
const BIGQ = { quotaCh: { claude: 1e12, codex: 1e12, gemini: 1e12 } };
const DT = 0.1;
const S_OK = [/^plan,in_progress,done$/, /^plan,queued,todo,in_progress,done$/];
// 第六轮 R6a 工作树：queued → in_progress（在小桌开工）、in_progress → queued（写完等工位实测）；写到一半轮到工位的一直是 in_progress
const ML_OK = /^plan,confirm(,plan,confirm)*,todo(,queued(,in_progress,queued)?,todo|,queued)?,in_progress,in_review(,iterate,in_review){0,2},merging,done$/;

// 每帧检查的通用不变量
function checker(sim) {
  const { S } = sim; const prog = new Map();
  return function check() {
    const occ = S.slots.filter(Boolean);
    assert.ok(occ.length <= 4, 'T3 占用不超过 4');
    assert.equal(new Set(occ.map(t => t.id)).size, occ.length, 'T3 一张单不占两个工位');
    S.slots.forEach((t, i) => { if (t) assert.equal(t.slot, i, 'T3 工位登记一致'); });
    const free = S.slots.includes(null), sIn = S.slots.filter(t => t && t.size === 'S');
    if (free) assert.equal(S.qML.length, 0, 'T4 有空工位时中单大单不该排队');
    if (free && S.qS.length) {
      assert.ok(sIn.length >= 1, 'T4 没有小单在做、又有空工位时，小单不该排队');
      assert.ok(S.t - S.qS[0].qAt < sim.P.overflowWait + 0.11, 'T23 队首等满 40 秒又有空工位时应溢出');
    }
    for (const q of [S.qS, S.qML]) for (let i = 1; i < q.length; i++) assert.ok(q[i].qAt >= q[i - 1].qAt, 'T4 同一条队先到先得');
    assert.ok(S.qS.every(t => t.size === 'S') && S.qML.every(t => t.size !== 'S'), 'T4 两条队不混');
    assert.ok(sIn.filter(t => !t.overflow).length <= 1, 'T23 专线上同时只有 1 个工位做小单');
    for (const t of S.tickets) {
      if (['in_review', 'merging', 'done', 'confirm', 'plan'].includes(t.status)) assert.equal(t.slot, -1, `T2/T5 #${t.id} ${t.status} 时不占工位`);
      if (t.size === 'S') for (const s of ['confirm', 'in_review', 'iterate', 'merging']) assert.ok(!t.hist.includes(s), 'T1 S 单不走 ' + s);
      if (t.size !== 'S' && t.slot >= 0) assert.ok(t.hist.includes('confirm') && t.hist.includes('todo'), 'T2 拍板前不占工位');
      assert.ok(t.reviews <= 2, 'T11 审查不超过 2 轮');
      assert.ok(t.revises <= 2, 'T11 再改不超过 2 次');
      assert.ok(t.planRejects <= 2, 'T30 方案打回不超过 2 次');
      assert.ok(t.bounces <= 2, 'T15 实测打回不超过 2 次');
    }
    const playing = S.actors.filter(a => a.role === 'play' && a.act === 'playing');
    assert.ok(playing.length <= 4, 'T10 同时实测不超过 4');
    const perSlot = new Set(playing.map(a => S.tickets.find(t => t.id === a.tk).slot));
    assert.equal(perSlot.size, playing.length, 'T10 一个工位同时最多 1 个试玩');
    assert.ok(S.bundles.filter(b => !b.inMaster).length <= 1, 'T14 同时在途包裹不超过 1 个');
    for (const a of S.actors) {
      if (a.stuck && prog.has(a.id) && prog.get(a.id).stuck) assert.equal(a.prog, prog.get(a.id).p, 'T12 卡住时进度不走');
      prog.set(a.id, { stuck: a.stuck, p: a.prog });
    }
  };
}
const SIM_CLONE = (vis, tag) => vis.find(a => a.id === tag.id).clone;
const legal = t => { const h = t.hist.join(','); return t.size === 'S' ? S_OK.some(r => r.test(h)) : ML_OK.test(h); };
function runFor(sim, sec, check, each) {
  const n = Math.round(sec / DT);
  for (let i = 0; i < n; i++) { sim.step(DT); if (check) check(); if (each) each(i); }
}
const allDone = S => S.tickets.every(t => t.status === 'done') && !S.bundle;
function drain(sim, ck, max = 6000) { for (let k = 0; k < max / 100 && !allDone(sim.S); k++) runFor(sim, 100, ck); }

test('T1/T13 S 单不进 confirm/in_review/iterate/merging，状态走法合法', () => {
  const sim = mk(11); const ck = checker(sim);
  for (let i = 0; i < 12; i++) sim.spawn('S', i % 3);
  runFor(sim, 400, ck);
  for (const t of sim.S.tickets) { assert.equal(t.status, 'done'); assert.ok(legal(t), t.hist.join(',')); }
});

test('T2 M、L 一定经过 confirm，拍板前不占工位', () => {
  const sim = mk(12); const ck = checker(sim);
  sim.setHuman(false);
  for (let i = 0; i < 6; i++) sim.spawn(i % 2 ? 'M' : 'L');
  runFor(sim, 150, ck);
  for (const t of sim.S.tickets) { assert.equal(t.status, 'confirm', `#${t.id} ${t.status}`); assert.equal(t.slot, -1); }   // 第六轮专家改成人点名，不再进待审批、不会卡在写方案前
  assert.equal(sim.S.slots.filter(Boolean).length, 0);
  sim.setHuman(true); drain(sim, ck);
  for (const t of sim.S.tickets) { if (t.size !== 'S') assert.ok(t.hist.includes('confirm')); assert.equal(t.status, 'done'); assert.ok(legal(t), t.hist.join(',')); } // 小单是后续单
});

test('T3/T4 工位满时进 queued，释放后进的是刚空出的工位', () => {
  const sim = mk(13); const ck = checker(sim); const { S } = sim;
  for (let i = 0; i < 14; i++) sim.spawn(i % 3 ? 'S' : 'M', i % 3);
  let sawQueued = 0;
  runFor(sim, 900, ck, () => { sawQueued = Math.max(sawQueued, S.queue.length); });
  assert.ok(sawQueued >= 1, '应出现排队');
  for (const t of S.tickets) { assert.equal(t.status, 'done'); assert.ok(legal(t), t.hist.join(',')); }
});

test('T4 排队按 R7：小单专线一次一个、先到先得；中单大单用其余工位；没有小单在做时小单先拿空工位', () => {
  const sim = mk(14, { params: { stuckP: 0, overflowWait: 1e9 } }); const ck = checker(sim); const { S } = sim;
  for (let i = 0; i < 6; i++) sim.spawn('S', i % 3);
  for (let i = 0; i < 3; i++) sim.spawn('M', i % 3);
  let maxS = 0, mlWhileSWait = false;
  runFor(sim, 900, ck, () => {
    maxS = Math.max(maxS, S.slots.filter(t => t && t.size === 'S').length);
    if (S.qS.length && S.slots.some(t => t && t.size !== 'S')) mlWhileSWait = true;
  });
  assert.equal(maxS, 1, '关掉溢出时，同一时间只有 1 个工位做小单');
  assert.ok(mlWhileSWait, '小单排队时，中单照样有工位');
  const claims = S.log.filter(e => e.k === 'claim');
  for (const c of claims) if (c.size !== 'S' && c.qs > 0) assert.ok(c.busy > 0, `#${c.id} 没有小单在做、又有小单在排时，空工位应先给小单`);
  const sOrder = claims.filter(c => c.size === 'S').map(c => S.tickets.find(t => t.id === c.id));
  for (let i = 1; i < sOrder.length; i++) if (sOrder[i].qAt !== undefined && sOrder[i - 1].qAt !== undefined) assert.ok(sOrder[i].qAt >= sOrder[i - 1].qAt, '小单先到先得');
  for (const t of S.tickets) { assert.equal(t.status, 'done'); assert.ok(legal(t), t.hist.join(',')); }
});

test('T5 进 in_review 时不占工位；iterate 时重新占', () => {
  const sim = mk(15, { effort: 'grind', params: { ...FORCE, ...BIGQ, delivFlaw: { S: 0, M: 1, L: 1 }, reworkHalve: 1 } }); const ck = checker(sim);
  const t = sim.spawn('M', 0); let iterOcc = false; const seen = [];
  runFor(sim, 900, ck, () => { if (t.status === 'in_review') seen.push(t.slot); if (t.status === 'iterate' && t.slot >= 0) iterOcc = true; });
  assert.ok(seen.length > 0 && seen.every(s => s === -1));
  assert.ok(iterOcc, 'iterate 时应重新占工位');
  assert.equal(t.revises, 2); assert.equal(t.status, 'done'); assert.ok(legal(t), t.hist.join(','));
});

test('T6/T9 人下班：几摞只进不出，没有新 merging、没有进主干；S 单照常完成', () => {
  const sim = mk(16); const ck = checker(sim); const { S } = sim;
  for (let i = 0; i < 16; i++) sim.spawn(i % 2 ? 'S' : 'M');
  runFor(sim, 260, ck);
  sim.setHuman(false);
  const logStart = S.log.length, cnt = () => Object.values(S.trays).map(v => v.length);
  let prev = cnt(); const doneS0 = S.tickets.filter(t => t.size === 'S' && t.status === 'done').length;
  for (let i = 0; i < 6; i++) sim.spawn(i % 2 ? 'S' : 'L');
  runFor(sim, 240, ck, () => {
    const c = cnt(); c.forEach((v, i) => assert.ok(v >= prev[i], 'T6 几摞不减少')); prev = c;
    const any = Object.values(S.trays).flat()[0];
    if (any) assert.ok(!sim.decide(any, any.bundle ? 'mergeBtn' : any.env ? 'approveEnv' : 'approve'), '下班不能点');
  });
  const clickedBefore = new Set(S.log.slice(0, logStart).filter(e => e.k === 'decide' && e.bundle).map(e => e.id));
  for (const e of S.log.slice(logStart)) {
    assert.ok(!(e.k === 'status' && e.s === 'merging'), 'T6 下班期间没有新 merging');
    if (e.k === 'master') assert.ok(clickedBefore.has(e.b), 'T9 下班期间进主干的只能是下班前已经点过合并的包裹');
    assert.ok(e.k !== 'decide', '下班不拍板');
  }
  assert.ok(S.tickets.filter(t => t.size === 'S' && t.status === 'done').length > doneS0, 'T6 S 单照常走到 done');
});

test('T7 随机 200 张单、穿插上下班，最后全部 done、不死锁', () => {
  const sim = mk(17); const ck = checker(sim); const { S } = sim;
  let spawned = 0, r = 12345;
  const rnd = () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648;
  runFor(sim, 1600, ck, () => {
    if (spawned < 200 && rnd() < 0.2) { const u = rnd(); sim.spawn(u < 0.6 ? 'S' : u < 0.9 ? 'M' : 'L'); spawned++; }
    if (rnd() < 0.004) sim.setHuman(!S.humanOn);
  });
  while (spawned < 200) { sim.spawn('S'); spawned++; }
  sim.setHuman(true); drain(sim, ck, 15000);
  const left = S.tickets.filter(t => t.status !== 'done');
  assert.equal(left.length, 0, '没做完：' + left.map(t => `#${t.id}${t.size}:${t.status}`).join(' '));
  for (const t of S.tickets) assert.ok(legal(t), `T13 #${t.id} ${t.size} ${t.hist.join(',')}`);
  assert.equal(Object.values(S.trays).flat().length, 0);
  assert.ok(S.bundle === null && S.master >= 1);
  runFor(sim, 40);
  assert.ok(S.tickets.every(t => t.reported), 'R16 每张 done 的单都回飞书汇报过');
});

test('T8 只有验收完成之后才进 merging；merging → done 不需要人', () => {
  const sim = mk(18); const ck = checker(sim); const { S } = sim;
  for (let i = 0; i < 5; i++) sim.spawn('M');
  let offAt = null;
  runFor(sim, 900, ck, () => { if (offAt === null && S.tickets.some(t => t.status === 'merging')) { sim.setHuman(false); offAt = S.t; } });
  for (const t of S.tickets) { const i = t.hist.indexOf('merging'); if (i >= 0) assert.equal(t.hist[i - 1], 'in_review'); }
  const acc = S.log.filter(e => e.k === 'decide' && e.ch === 'accept').map(e => e.id);
  for (const e of S.log) if (e.k === 'status' && e.s === 'merging') assert.ok(acc.includes(e.id));
  assert.ok(offAt !== null);
  assert.ok(S.log.some(e => e.k === 'status' && e.s === 'done' && e.t > offAt), '人下班后 merging 的单照样 done');
});

test('T9 周四的合并请求：人没点合并就不进主干，下班时停在待合并，点了才进', () => {
  const sim = mk(19, { params: { stuckP: 0 } }); const { S } = sim;
  for (let i = 0; i < 4; i++) sim.spawn('S', i % 3);
  let off = false;
  runFor(sim, 400, null, () => { if (!off && S.trays.merge.length === 1) { sim.setHuman(false); off = true; } });
  assert.ok(off, '周四应该有合并请求送到待合并');
  assert.equal(S.trays.merge.length, 1, '合并请求停在待合并');
  runFor(sim, 100);
  assert.equal(S.master, 0, '下班一直不进主干');
  sim.setHuman(true);
  const b = S.trays.merge[0], shelf0 = S.shelf;
  assert.ok(sim.decide(b, 'mergeBtn'), '玩家亲自点合并');
  runFor(sim, 30);
  assert.equal(S.master, 1); assert.equal(S.shelf, shelf0 - b.n, '这一批从货架上清掉，之后上架的留给下一批');
});

test('T10/T11 试玩最多 4 个、一个工位最多 1 个；审查、再改、打回都有上限', () => {
  const sim = mk(20, { effort: 'grind', params: { ...FORCE, ...BIGQ, failP: { S: 0, M: 1, L: 1 }, delivFlaw: { S: 0, M: 1, L: 1 }, bounceP: { S: 1, M: 1, L: 1 }, reworkHalve: 1, followUpP: 0 } });
  const ck = checker(sim); const { S } = sim; let maxPlay = 0;
  for (let i = 0; i < 10; i++) sim.spawn(i % 2 ? 'M' : 'L');
  runFor(sim, 600, ck, () => { maxPlay = Math.max(maxPlay, S.actors.filter(a => a.role === 'play' && a.act === 'playing').length); });
  drain(sim, ck, 4000);
  assert.ok(maxPlay >= 2, '应出现多个试玩分身同时测，实际 ' + maxPlay);
  for (const t of S.tickets) { assert.equal(t.status, 'done'); assert.equal(t.reviews, 2); assert.equal(t.revises, 2); assert.ok(legal(t), t.hist.join(',')); }
});

test('T12 卡住的小人被叫醒（或兜底超时）前进度不走，之后继续', () => {
  const sim = mk(21, { params: { stuckP: 0.5 } }); const ck = checker(sim); const { S } = sim;
  for (let i = 0; i < 10; i++) sim.spawn(i % 3 ? 'S' : 'M');
  drain(sim, ck, 4000);
  const stucks = S.log.filter(e => e.k === 'stuck'), wakes = S.log.filter(e => e.k === 'wake');
  assert.ok(stucks.length > 5);
  assert.ok(wakes.some(w => w.by === 'dog'), '巡检狗叫醒过');
  for (const s of stucks) { const w = wakes.find(x => x.a === s.a && x.t >= s.t); if (w) assert.ok(w.t - s.t <= 25.11, '兜底 25 秒'); }
  for (const t of S.tickets) assert.equal(t.status, 'done');
});

test('T14 合并进开发分支：小单做完、中单大单验收完成后上开发分支货架；合进开发分支不经过人、不跑 AI 审核', () => {
  const sim = mk(22); const ck = checker(sim); const { S } = sim;
  for (let i = 0; i < 14; i++) sim.spawn(i % 2 ? 'S' : 'M');
  drain(sim, ck, 2000);
  assert.equal(S.shelfTotal, S.tickets.length, '每张做完的单都上了货架');
  for (const t of S.tickets.filter(t => t.size !== 'S')) {
    const acc = S.log.find(e => e.k === 'decide' && e.id === t.id && e.ch === 'accept' && !e.bundle), done = S.log.find(e => e.k === 'status' && e.id === t.id && e.s === 'done');
    assert.ok(acc && done && done.t >= acc.t);
    assert.ok(!S.log.some(e => e.k === 'decide' && !e.bundle && e.id === t.id && e.t > acc.t), '合进开发分支不再经过人');
  }
  for (const e of S.log.filter(e => e.k === 'aiStart')) assert.ok(S.bundles.some(b => b.id === e.b), 'AI 审核只给周四的合并请求跑');
});

test('T15 M、L：审查通过在前、实测在后；实测不通过回到施工，打回不超过 2 次', () => {
  const sim = mk(23, { params: { bounceP: { S: 0.6, M: 0.6, L: 0.6 } } }); const ck = checker(sim); const { S } = sim;
  for (let i = 0; i < 10; i++) sim.spawn(i % 2 ? 'M' : 'L');
  drain(sim, ck, 4000);
  let bounced = 0;
  for (const t of S.tickets.filter(t => t.size !== 'S')) {                     // 后续单是小单，不审查
    const ev = S.log.filter(e => e.id === t.id && ['reviewPass', 'testStart', 'bounce', 'build'].includes(e.k));
    let passed = false, needBuild = false;
    for (const e of ev) {
      if (e.k === 'reviewPass') passed = true;
      if (e.k === 'testStart') { assert.ok(passed, `#${t.id} 实测前要先审查通过`); assert.ok(!needBuild, `#${t.id} 打回后要先返工`); }
      if (e.k === 'bounce') { needBuild = true; bounced++; }
      if (e.k === 'build') needBuild = false;
    }
    assert.ok(t.bounces <= 2);
  }
  assert.ok(bounced > 0, '用例应覆盖打回');
});

test('T16 每张 done 的单都带验收单；要实测的有结果和素材，免测的只有预览截图、没找过试玩', () => {
  const sim = mk(24); const ck = checker(sim); const { S } = sim;
  for (let i = 0; i < 24; i++) sim.spawn(['S', 'S', 'M', 'L'][i % 4]);
  drain(sim, ck, 4000);
  let free = 0;
  for (const t of S.tickets) {
    assert.ok(t.report, `#${t.id} 有验收单`);
    if (t.needPlay) { assert.ok(t.tested && t.report.media.length >= 1 && !t.report.previewOnly); assert.ok(t.by.includes('play')); }
    else { free++; assert.ok(t.report.previewOnly && !t.by.includes('play') && !t.tested); }
  }
  assert.ok(free > 0, '用例应覆盖免测的小单');
});

test('T17 L 单写方案前一定有侦察简报；S 单没有侦察；侦察兵只去它管的货架', () => {
  const sim = mk(25); const ck = checker(sim); const { S } = sim;
  for (let i = 0; i < 12; i++) sim.spawn(['S', 'M', 'L'][i % 3]);
  drain(sim, ck, 4000);
  for (const t of S.tickets) {
    const scouts = S.log.filter(e => e.k === 'scout' && e.id === t.id), briefs = S.log.filter(e => e.k === 'brief' && e.id === t.id);
    const plan = S.log.find(e => e.k === 'planStart' && e.id === t.id);
    if (t.size === 'S') assert.equal(scouts.length + briefs.length, 0, 'S 单不派侦察兵');
    if (t.size === 'L') { assert.ok(briefs.length >= 2, 'L 至少 2 份简报'); assert.ok(briefs.every(b => b.t <= plan.t), '简报齐了才写方案'); }
    for (const s of scouts) assert.ok(content.shelves[s.shelf].who.includes(s.role), `${s.role} 不该去 ${s.shelf}`);
  }
});

test('T18 试玩每张单首测前一定去过账号母池和服务器 GM 台', () => {
  const sim = mk(26); const ck = checker(sim); const { S } = sim;
  for (let i = 0; i < 16; i++) sim.spawn(['S', 'M', 'L', 'M'][i % 4]);
  drain(sim, ck, 4000);
  let tests = 0;
  for (const t of S.tickets.filter(t => t.needPlay)) {
    const first = S.log.find(e => e.k === 'testStart' && e.id === t.id); if (!first) continue; tests++;
    const c = S.log.find(e => e.k === 'clone' && e.id === t.id), g = S.log.find(e => e.k === 'gm' && e.id === t.id);
    assert.ok(c && g && c.t <= g.t && g.t <= first.t, `#${t.id} 首测前要先去母池再去 GM 台`);
  }
  assert.ok(tests > 0);
});

test('T19 人下班期间环境申请不会被批准，这张单不会交付', () => {
  const sim = mk(27, { params: { envP: { S: 0, M: 1, L: 1 }, stuckP: 0 } }); const { S } = sim;
  const t = sim.spawn('M', 0); t.needPlay = true;
  runFor(sim, 400, null, () => { if (S.humanOn && S.trays.env.length) sim.setHuman(false); });
  assert.equal(S.trays.env.length, 1, '申请停在待审批');
  assert.equal(t.status, 'in_progress'); assert.ok(!t.tested);
  assert.ok(!S.log.some(e => e.k === 'decide' && e.env));
  sim.setHuman(true); runFor(sim, 400);
  assert.ok(['in_review', 'merging', 'done'].includes(t.status), '批了之后能交付：' + t.status);
});

test('T20 默认全景：三种画布下整栋楼完整居中', () => {
  for (const [W, H] of [[1280, 720], [1440, 820], [1920, 1080]]) {
    const cam = fitView(W, H);
    const [l, top] = projectWith(cam, W, H, BOUNDS.x0, BOUNDS.y0, BOUNDS.zTop), [r, bot] = projectWith(cam, W, H, BOUNDS.x1, BOUNDS.y1, 0);
    assert.ok(l >= 0 && r <= W && top >= 0 && bot <= H, `${W}x${H} 越界 ${l},${r},${top},${bot}`);
    assert.ok(Math.abs(l - (W - r)) <= W * 0.02, `${W}x${H} 左右留白不均`);
    assert.ok((r - l) / W > 0.9 || (bot - top) / H > 0.9, `${W}x${H} 没有撑满`);
  }
});

const RUN = (seed, sec, params = {}) => { const sim = mk(seed, { auto: true, firstAuto: 1, params }); const ck = checker(sim); return { sim, ck }; };

test('T21 不饿死：默认自动来单跑 600 秒，M ≥5 完成，前 300 秒来的 L 都至少交付过一次，排队不超过 150 秒', () => {
  let earlyL = 0;
  for (const seed of [31, 32, 33]) {
    const { sim, ck } = RUN(seed); const { S } = sim;
    runFor(sim, 600, ck);
    const done = z => S.tickets.filter(t => t.size === z && t.status === 'done').length;
    assert.ok(done('M') >= 5, `seed ${seed} M 完成 ${done('M')}`);
    const early = S.tickets.filter(t => t.size === 'L' && t.t0 <= 300); earlyL += early.length;   // 大单一成，种子不同来得早晚不同
    // 「不饿死」说的是别卡在排队区、工位外面：做完了，或者至少交到过人手上（被人打回两三次还在改的不算饿死）
    for (const t of early) assert.ok(t.status === 'done' || S.log.some(e => e.k === 'tray' && e.id === t.id && e.tray === 'review'), `seed ${seed} #${t.id} L 在 ${t.t0.toFixed(0)} 秒来，600 秒时还在 ${t.status}，一次都没交付过`);
    const waits = S.log.filter(e => e.k === 'claim').map(e => e.wait).concat(S.queue.map(t => S.t - t.qAt));
    assert.ok(Math.max(0, ...waits) <= 150, `seed ${seed} 最久排了 ${Math.max(...waits).toFixed(0)} 秒`);
  }
  assert.ok(earlyL >= 2, '用例应覆盖大单');
});

test('T22 稳得住：默认自动来单跑 1800 秒，每 300 秒一段：每段平均排队都不超过 6，后半不比前半多出一半以上', () => {
  for (const seed of [41, 42, 43]) {
    const { sim, ck } = RUN(seed); const { S } = sim; const q = [];
    for (let s = 0; s < 1800; s++) { runFor(sim, 1, ck); q.push(S.queue.length); }
    const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
    const seg = [0, 1, 2, 3, 4, 5].map(i => avg(q.slice(i * 300, i * 300 + 300)));
    for (const [i, v] of seg.entries()) assert.ok(v <= 6, `seed ${seed} 第 ${i + 1} 段平均排队 ${v.toFixed(2)}`);
    // 排队平均只有两三张，相邻两段会上下波动（实测 1.6 → 3.3 → 3.8 → 2.5）；要拦的是越排越多，所以拿后半和前半比
    const first = avg(seg.slice(0, 3)), last = avg(seg.slice(3));
    assert.ok(last <= Math.max(first * 1.5, first + 1.5), `seed ${seed} 后半 ${last.toFixed(2)} > 前半 ${first.toFixed(2)}`);
  }
});

test('T23 小单专线：多出来的小单工位都满足溢出条件', () => {
  const { sim, ck } = RUN(51, 0, { mix: { S: 9, M: 1, L: 0 }, autoEvery: 4 }); const { S } = sim;
  runFor(sim, 600, ck);
  const over = S.log.filter(e => e.k === 'claim' && e.overflow);
  for (const e of over) { assert.ok(e.wait >= 40 - 1e-6, '队首等满 40 秒'); assert.equal(e.qm, 0, '排队区没有中单大单'); assert.ok(e.busy >= 1); }
  assert.ok(over.length > 0, '用例应覆盖溢出');
});

test('T24 人的工位有件：默认自动来单 300 秒内，待拍板、待验收、待合并各进过件', () => {
  for (const seed of [61, 62, 63]) {
    const { sim, ck } = RUN(seed); const { S } = sim;
    runFor(sim, 300, ck);
    for (const tray of ['confirm', 'review', 'merge']) assert.ok(S.log.some(e => e.k === 'tray' && e.tray === tray), `seed ${seed} ${tray} 没进过件`);
  }
});

test('T25 周转：不卡住、不打回、不等人批环境申请时，从进工位到放出来 S ≤20 秒、M ≤45 秒、L ≤75 秒', () => {
  const lim = { S: 20, M: 45, L: 75 }, worst = { S: 0, M: 0, L: 0 };
  for (const seed of [71, 72, 73]) {
    const { sim, ck } = RUN(seed, 0, { ...BIGQ, stuckP: 0, failP: { S: 0, M: 0, L: 0 }, bounceP: { S: 0, M: 0, L: 0 } }); const { S } = sim;
    for (let i = 0; i < 6; i++) sim.spawn(['S', 'M', 'L'][i % 3]);
    runFor(sim, 700, ck);
    for (const t of S.tickets) {
      const a = S.log.find(e => e.k === 'inSlot' && e.id === t.id), b = a && S.log.find(e => e.k === 'free' && e.id === t.id && e.t >= a.t);
      if (!b || t.envAsked) continue;                                          // 带环境申请的单要等人批，算「等人」不算工位周转
      const d = b.t - a.t; worst[t.size] = Math.max(worst[t.size], d);
      assert.ok(d <= lim[t.size], `seed ${seed} #${t.id} ${t.size} 占了 ${d.toFixed(1)} 秒`);
    }
  }
  assert.ok(worst.S > 0 && worst.M > 0 && worst.L > 0, JSON.stringify(worst));
});

test('T26 布局：主流程相邻两站、辅助区到所服务的站都不超过 6 格；四个工位到走廊的路程差不超过工位列高度', () => {
  for (const [n, d] of LAYOUT_ROWS) assert.ok(d <= 6, `${n} ${d} 格`);
  assert.ok(Math.max(...SLOTDOORS) - Math.min(...SLOTDOORS) <= 20, SLOTDOORS.join(','));
  assert.equal(MAIN.length, 8); assert.ok(AUX.length >= 5);
});

test('T27 走路占比：放着不点跑 600 秒，有活在身时「在路上」不超过「在路上 + 干活」的 30%', () => {
  for (const seed of [81, 82, 83]) {
    const { sim } = RUN(seed); const { S } = sim; sim.step(600);
    const busy = S.walkBusyT / (S.walkBusyT + S.workT);
    assert.ok(busy <= 0.30, `seed ${seed} 有活在身时走路占 ${(busy * 100).toFixed(1)}%（含空闲走动 ${(S.walkT / (S.walkT + S.workT) * 100).toFixed(1)}%）`);
  }
});

test('T28 瓶颈在人：人手上有件或托盘非空的时间 ≥55%，等工位的排队平均 ≤3 张', () => {
  for (const seed of [84, 85, 86]) {
    const { sim } = RUN(seed); const { S } = sim; sim.step(600);
    const busy = S.humanBusyT / S.humanOnT, q = S.qLenT / S.t;
    assert.ok(busy >= 0.55, `seed ${seed} 人忙 ${(busy * 100).toFixed(1)}%`);
    assert.ok(q <= 3, `seed ${seed} 平均排队 ${q.toFixed(2)}`);
  }
});

// T29/T42 合在一起：六个种子各跑 900 秒，三档都跑
const EFFORT_AGG = (() => { let v = null; return () => v || (v = (() => {
  const agg = {};
  for (const ef of ['normal', 'hard', 'grind']) {
    let done = 0, big = 0, ok = 0, dec = 0, rej = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      // 按规格的隐患率和拦截率，普通和卷的质量差本来就在 8 个百分点上下；900 秒样本太少会被随机性盖过，所以各跑 1800 秒
      const sim = mk(seed, { auto: true, firstAuto: 1, effort: ef }); sim.step(1800);
      for (const t of sim.S.tickets) if (t.status === 'done') { done++; if (t.size !== 'S') { big++; if (!t.flawed) ok++; } }
      for (const d of sim.S.decisions) { dec++; if (d.rej) rej++; }
    }
    agg[ef] = { done, q: ok / big, rej: rej / dec };
  }
  return agg;
})()); })();

const effortMsg = a => ['normal', 'hard', 'grind'].map(k => `${k} 质量 ${(a[k].q * 100).toFixed(1)}% 产出 ${a[k].done} 打回 ${(a[k].rej * 100).toFixed(1)}%`).join('；');
test('T29 努力程度：卷比普通质量高、产出少（质量只算过了人的中单、大单）', () => {
  const a = EFFORT_AGG();
  assert.ok(a.grind.q > a.normal.q && a.grind.done < a.normal.done, effortMsg(a));
});

test('T42 努力程度：卷比普通质量高 7 个百分点以上、产出不超过普通的 85%；努力夹在中间；打回比例卷 ≥ 努力 ≥ 普通（六个种子合起来）', () => {
  const a = EFFORT_AGG(), msg = effortMsg(a);
  assert.ok(a.grind.q - a.normal.q >= 0.07, msg);
  assert.ok(a.grind.done <= a.normal.done * 0.85, msg);
  assert.ok(a.hard.q >= a.normal.q - 0.02 && a.hard.q <= a.grind.q + 0.02, msg);
  assert.ok(a.grind.rej >= a.hard.rej && a.hard.rej >= a.normal.rej, msg);
});

test('T30 打回：L 的打回比例不低于 M；卷 ≥ 努力 ≥ 普通；同一环节不超过 2 次；打回后走对应的状态', () => {
  const rate = {};
  for (const st of ['normal', 'hard', 'grind']) {
    const c = { M: [0, 0], L: [0, 0] };
    for (const seed of [1, 2, 3]) {
      const sim = mk(seed, { auto: true, firstAuto: 1, effort: st, params: { mix: { S: 0, M: 1, L: 1 } } }); const { S } = sim; sim.step(1200);
      for (const e of S.log) if (e.k === 'decide' && ['approve', 'reject', 'accept', 'revise'].includes(e.ch)) {
        c[e.size][1]++; if (e.ch === 'reject' || e.ch === 'revise') c[e.size][0]++;
        const t = S.tickets.find(x => x.id === e.id), next = S.log.find(x => x.k === 'status' && x.id === e.id && x.t >= e.t);
        if (e.ch === 'reject') assert.equal(next.s, 'plan'); if (e.ch === 'revise') assert.equal(next.s, 'iterate');
        assert.ok(t.planRejects <= 2 && t.revises <= 2);
      }
    }
    rate[st] = { M: c.M[0] / c.M[1], L: c.L[0] / c.L[1], all: (c.M[0] + c.L[0]) / (c.M[1] + c.L[1]) };
  }
  // 第六轮起大单有一半请专家评方案、方案隐患减半，L 和 M 的差距变小：每档放 2 个百分点的余量，三档合起来仍然要 L ≥ M
  for (const st of ['normal', 'hard', 'grind']) assert.ok(rate[st].L >= rate[st].M - 0.02, `${st}: L ${rate[st].L.toFixed(3)} < M ${rate[st].M.toFixed(3)}`);
  const sum = k => ['normal', 'hard', 'grind'].reduce((x, st) => x + rate[st][k], 0);
  assert.ok(sum('L') >= sum('M'), `三档合起来 L ${sum('L').toFixed(3)} < M ${sum('M').toFixed(3)}`);
  assert.ok(rate.grind.all >= rate.hard.all && rate.hard.all >= rate.normal.all, JSON.stringify(rate));
});

test('T37 自动用重置卡按真实时间算：4 倍速下也要等满 45 秒真实时间', () => {
  const sim = mk(92, { auto: true, firstAuto: 1, params: { quotaCh: { claude: 1e12, codex: 4e5, gemini: 1e12 }, stuckP: 0 } }); const { S } = sim;
  const autoN = () => S.log.filter(e => e.k === 'quotaReset' && e.auto).length;
  let guard = 0; while (S.quota.ch.codex.emptyAt === null && guard++ < 20000) sim.step(0.4, 0.1);   // 4 倍速：0.4 秒模拟对应 0.1 秒真实
  assert.ok(S.quota.ch.codex.emptyAt !== null, 'Codex 应该见底');
  for (let i = 0; i < 400; i++) sim.step(0.4, 0.1);                                                  // 再过 40 秒真实时间（模拟已过 160 秒）
  assert.equal(autoN(), 0, '没满 45 秒真实时间不该自动用重置卡');
  for (let i = 0; i < 80; i++) sim.step(0.4, 0.1);                                                   // 再过 8 秒真实时间
  assert.ok(autoN() >= 1, '满 45 秒真实时间后自动用一张');
});

test('T38 质量和打回两个仪表只算过了人的单：只有小单完成时显示为空', () => {
  const sim = mk(93, { auto: false, params: { stuckP: 0 } }); const { S } = sim;
  for (let i = 0; i < 6; i++) sim.spawn('S');
  sim.step(200);
  const st = sim.stats();
  assert.ok(S.tickets.filter(t => t.status === 'done').length >= 3, '小单应该做完了几张');
  assert.equal(st.quality, null); assert.equal(st.rework, null); assert.ok(st.output >= 3);
});

test('T31 额度：渠道见底这一家全停、进度不走，别家照常；重置后恢复；模型见底只停这个模型；脚本、人、同事不烧', () => {
  const sim = mk(91, { auto: true, firstAuto: 1, params: { quotaCh: { claude: 1e12, codex: 4e5, gemini: 1e12 }, autoReset: 1e9, stuckP: 0 } }); const { S } = sim;
  for (let i = 0; i < 4000 && S.quota.ch.codex.left > 0; i++) sim.step(0.1);
  assert.equal(S.quota.ch.codex.left, 0, 'Codex 渠道应见底');
  sim.step(0.1);
  const codex = S.actors.filter(a => a.model && FAMILY_OF[a.model] === 'codex'), claude = S.actors.filter(a => a.model && FAMILY_OF[a.model] === 'claude');
  assert.ok(codex.every(a => a.down), 'Codex 家全躺下');
  assert.ok(claude.every(a => !a.down), 'Claude 家照常');
  const prog = new Map(codex.map(a => [a.id, a.prog])), tok0 = sim.tokenTotals().family.claude || 0, cx0 = sim.tokenTotals().family.codex;
  sim.step(20);
  for (const a of codex) if (prog.has(a.id) && S.actors.includes(a)) assert.equal(a.prog, prog.get(a.id), `${a.id} 躺着进度不该动`);
  assert.equal(sim.tokenTotals().family.codex, cx0, '躺着不烧 Codex');
  assert.ok((sim.tokenTotals().family.claude || 0) > tok0, 'Claude 家照常干活');
  sim.resetQuota('codex');
  sim.step(0.1);
  assert.ok(S.actors.filter(a => a.model && FAMILY_OF[a.model] === 'codex').every(a => !a.down), '重置后爬起来');
  S.quota.model.terra.left = 0; sim.step(0.1);
  assert.ok(S.actors.filter(a => a.model === 'terra').every(a => a.down) && S.actors.filter(a => a.model === 'astra').every(a => !a.down), '模型见底只停这个模型');
  for (const a of S.actors.filter(a => ['gate', 'dog', 'cat', 'human', 'planner', 'qa', 'artist', 'server'].includes(a.role))) assert.equal(a.model, null);
  assert.deepEqual(Object.keys(S.tokens).sort(), Object.keys(FAMILY_OF).sort());
});

test('T32 token：各模型之和等于总计，家族小计等于这一家模型之和；只在干活时涨', () => {
  const sim = mk(92, { auto: true, firstAuto: 1 }); const { S } = sim;
  let last = sim.tokenTotals().total;
  for (let i = 0; i < 3000; i++) {
    const working = S.actors.some(a => a.model && a.act && !a.stuck);
    sim.step(0.1);
    const tt = sim.tokenTotals();
    if (!working && !S.actors.some(a => a.model && a.act && !a.stuck)) assert.equal(tt.total, last, '没人干活时 token 不涨');
    assert.ok(tt.total >= last); last = tt.total;
  }
  const tt = sim.tokenTotals();
  assert.ok(Math.abs(Object.values(tt.model).reduce((s, v) => s + v, 0) - tt.total) < 1e-6);
  for (const f of ['claude', 'codex', 'gemini']) assert.ok(Math.abs(Object.entries(tt.model).filter(([m]) => FAMILY_OF[m] === f).reduce((s, [, v]) => s + v, 0) - (tt.family[f] || 0)) < 1e-6);
  assert.ok(tt.total > 0);
});

test('T33 来单节奏：积压越多间隔越长，20 件以上暂停，清下去恢复', () => {
  const sim = mk(93, { auto: true, firstAuto: 1 }); const { S, P } = sim;
  let sawPause = false, sawResume = false;
  for (let i = 0; i < 25; i++) sim.spawn(['S', 'M', 'L'][i % 3]);              // 玩家手动点的不受限
  for (let i = 0; i < 9000; i++) {
    sim.step(0.1);
    if (S.pace.paused) sawPause = true; else if (sawPause) sawResume = true;
    const pp = P.pace, b = S.pace.backlog;
    assert.equal(S.pace.every, Math.min(pp.max, pp.base + pp.per * Math.max(0, b - pp.over)));
    if (b >= pp.pauseAt) assert.ok(S.pace.paused, '20 件以上应暂停');
  }
  for (const e of S.log.filter(e => e.k === 'auto')) { assert.ok(e.backlog < P.pace.pauseAt, '暂停期间不该来单'); assert.ok(e.gap >= e.every * (1 - P.pace.jitter) - 0.11, '间隔不该比节奏短'); }
  assert.ok(sawPause && sawResume, `应先暂停再恢复 ${sawPause} ${sawResume}`);
  const autos = S.log.filter(e => e.k === 'auto'), lo = autos.filter(e => e.backlog <= 3), hi = autos.filter(e => e.backlog >= 10);
  assert.ok(lo.length && hi.length && Math.min(...hi.map(e => e.every)) > Math.max(...lo.map(e => e.every)), '积压多的间隔更长');
});

test('T34 回群：done 的单都经过回执口、由 Bugbot 带回提单同事；M、L 进 in_review 时回群说过；同事岗位和 asks.from 一致', () => {
  const sim = mk(94, { auto: true, firstAuto: 1 }); const { S } = sim;
  sim.step(900);
  const done = S.tickets.filter(t => t.status === 'done' && t.reported);
  assert.ok(done.length > 10);
  for (const t of done) {
    const ask = content.asks[t.size][t.ask];
    if (!t.follow) assert.equal(t.from, ask.from, `#${t.id} 提单岗位`);
    assert.equal(sim.A[t.col] ? sim.A[t.col].role : t.from, t.from);
    assert.ok(S.log.some(e => e.k === 'receipt' && e.id === t.id), `#${t.id} 没过回执口`);
    const pickE = S.log.find(e => e.k === 'receiptPick' && e.id === t.id), told = S.log.find(e => e.k === 'told' && e.id === t.id);
    assert.ok(pickE && told && told.t >= pickE.t && told.role === t.from && told.col === t.col, `#${t.id} 没由 Bugbot 带回提单同事`);
    assert.ok(pickE.bot.startsWith('bot' + t.group));
    if (t.size !== 'S') assert.ok(S.log.some(e => e.k === 'toldReview' && e.id === t.id), `#${t.id} 进 in_review 时没回群`);
  }
});

test('T35 就近待命：干完活 40 秒内不去休息角；空闲满 40 秒才去', () => {
  const sim = mk(95, { auto: true, firstAuto: 1 }); const { S } = sim; sim.step(900);
  const go = S.log.filter(e => e.k === 'toLounge');
  assert.ok(go.length > 0, '应有人空闲久了去休息角');
  for (const e of go) assert.ok(e.idle >= 40 - 1e-6, `${e.a} 空闲 ${e.idle.toFixed(1)} 秒就去了休息角`);
  for (const e of go) { const lastIdle = S.log.filter(x => x.k === 'idle' && x.a === e.a && x.t <= e.t).pop(); assert.ok(e.t - (lastIdle ? lastIdle.t : 0) >= 40 - 1e-6, `${e.a} 上次干完活到去休息角不足 40 秒`); }
});

test('T36 军师：L 单写方案前一定有方案军师的对照；军师只烧 Gemini', () => {
  const sim = mk(96, { auto: true, firstAuto: 1, params: { mix: { S: 1, M: 1, L: 2 } } }); const { S } = sim; sim.step(900);
  const Ls = S.tickets.filter(t => t.size === 'L' && S.log.some(e => e.k === 'planStart' && e.id === t.id));
  assert.ok(Ls.length >= 3);
  for (const t of Ls) { const adv = S.log.find(e => e.k === 'advise' && e.id === t.id), ps = S.log.find(e => e.k === 'planStart' && e.id === t.id); assert.ok(adv && adv.t <= ps.t, `#${t.id} 写方案前没有对照`); }
  assert.equal(MODEL_OF.advisor_plan, 'gemini'); assert.equal(MODEL_OF.advisor_copy, 'gemini');
  for (const [r, m] of Object.entries(MODEL_OF)) if (m === 'gemini') assert.ok(r.startsWith('advisor'), `${r} 不该烧 Gemini`);
  assert.ok(S.tokens.gemini > 0);
  assert.ok(S.log.some(e => e.k === 'proofread'), '文案军师也该冷读过');
});

test('确定性：同一种子结果一样', () => {
  const run = () => { const sim = mk(5, { auto: true }); sim.step(300); return sim.S.log.map(e => e.k + (e.id || '') + (e.s || '')).join('|'); };
  assert.equal(run(), run());
});

test('T39 名牌：每个 NPC（含分身、躺倒的、坐着的同事）都有名牌、写全名（主程-Opus、专家-Fable，狗猫写 title）；默认全景下任意两块重叠不超过较小那块的 20%', () => {
  const W = 1440, H = 820, cam = fitView(W, H), proj = (x, y, z) => projectWith(cam, W, H, x, y, z);
  const sim = mk(97, { auto: true, firstAuto: 1, params: { quotaCh: { claude: 10e6, codex: 3e6, gemini: 3.6e6 } } }); const { S } = sim;
  let worst = 0, seen = { clone: 0, down: 0, seated: 0 }, samples = 0;
  for (let t = 0; t < 600; t += 10) {
    sim.step(10);
    const vis = S.actors.filter(a => !(a.role === 'human' && !S.humanOn));
    const tags = layoutTags(tagItems(vis, a => tagName(a, content.roles, content.ui, cam.k >= 34), proj, cam.k), { x0: 0, y0: 0, x1: W, y1: H });
    assert.equal(tags.length, vis.length);
    vis.forEach((a, i) => { assert.ok(tags[i].label && tags[i].id === a.id, `${a.id} 没有名牌`); const r = content.roles[a.role]; if (r) assert.ok(tags[i].label.startsWith(a.role === 'dog' || a.role === 'cat' ? r.title : r.name), `${a.id} 名牌没写全名：${tags[i].label}`); if (a.clone) { seen.clone++; assert.equal(tags[i].label, `${r.name}-${a.letter}`, `${a.id} 分身的名牌写原名加字母`); assert.equal(tags[i].fs, tags.find(x => !SIM_CLONE(vis, x)).fs, '分身的名牌和本体一样大'); } if (a.down) seen.down++; if (a.seated && COL_ROLES.includes(a.role)) seen.seated++; });
    for (let i = 0; i < tags.length; i++) for (let j = i + 1; j < tags.length; j++) {
      const r = overlapRatio(tags[i], tags[j]); worst = Math.max(worst, r);
      assert.ok(r <= 0.2, `${S.t.toFixed(0)} 秒 ${tags[i].label} 和 ${tags[j].label} 重叠 ${(r * 100).toFixed(0)}%`);
    }
    samples++;
  }
  assert.ok(seen.clone && seen.down && seen.seated, JSON.stringify(seen));
  assert.ok(samples >= 60);
});

test('T40 服务器同事：每群都有；from 是 server 的单由服务器同事说出来，回执也回到他那里', () => {
  for (const g of sim0().S.groups) assert.ok(g.cols.some(c => c.role === 'server'), '每群都有服务器同事');
  const sim = mk(98, { params: { stuckP: 0 } }); const { S } = sim;
  const srv = [];
  for (const z of ['S', 'M', 'L']) content.asks[z].forEach((a, i) => { if (a.from === 'server') srv.push([z, i]); });
  assert.ok(srv.length >= 3, '文案里有服务器的单');
  srv.forEach(([z, i], k) => sim.spawn(z, k % 3, { ask: i }));
  drain(sim, null, 3000); sim.step(40);
  for (const t of S.tickets.filter(t => !t.follow)) {
    const col = sim.A[t.col];
    assert.equal(t.from, 'server'); assert.equal(col.role, 'server'); assert.equal(col.group, t.group);
    const told = S.log.find(e => e.k === 'told' && e.id === t.id);
    assert.ok(told && told.col === t.col && told.role === 'server', `#${t.id} 回执没回到服务器同事`);
  }
});
function sim0() { return mk(1); }

test('T41 模型归属：前端-Opus 烧 Opus、算 Claude；逻辑-Astra、资深-Astra 烧 Astra，修复-Sol 烧 Sol，都算 Codex', () => {
  assert.deepEqual(SPEC_ROLES, ['fe_opus', 'logic_astra', 'senior_astra', 'fix_sol']);
  assert.equal(MODEL_OF.fe_opus, 'opus'); assert.equal(FAMILY_OF.opus, 'claude');
  for (const r of ['logic_astra', 'senior_astra']) assert.equal(MODEL_OF[r], 'astra');
  assert.equal(MODEL_OF.fix_sol, 'sol'); for (const m of ['astra', 'sol']) assert.equal(FAMILY_OF[m], 'codex');
  assert.ok(!('fe_astra' in MODEL_OF), '前端-Astra 不出场');
  const sim = mk(99, { auto: true, firstAuto: 1, params: BIGQ }); const { S } = sim;
  assert.ok(!S.actors.some(a => a.role === 'fe_astra'));
  let saw = false;
  for (let i = 0; i < 6000 && !saw; i++) {
    const before = S.tokens.opus, w = S.actors.filter(a => a.role === 'fe_opus' && a.act && !a.stuck && !a.down);
    const others = S.actors.filter(a => a.model === 'opus' && a.role !== 'fe_opus' && a.act && !a.stuck && !a.down);
    sim.step(0.1);
    if (w.length && !others.length) { saw = true; assert.ok(S.tokens.opus > before, '前端-Opus 干活时 Opus 的 token 在涨'); }
  }
  assert.ok(saw, '应该看到前端-Opus 单独干活');
  S.quota.ch.claude.left = 0; sim.step(0.1);
  assert.ok(S.actors.filter(a => a.role === 'fe_opus').every(a => a.down), 'Claude 渠道见底，前端-Opus 躺下');
  assert.ok(S.actors.filter(a => ['logic_astra', 'senior_astra', 'fix_sol'].includes(a.role)).every(a => !a.down), 'Codex 家照常');
});

test('T43 巡检猫：托盘里的件等满 30 秒、或者额度见底之后，猫 20 秒内到过人的工位；狗不找人，猫不叫智能体；下班时猫在空椅子旁转圈', () => {
  const pen = LAYOUT.human.pen, inPen = a => a.x > pen.x0 && a.x < pen.x1 && a.y > pen.y0 && a.y < pen.y1;
  let trig = 0;
  for (const seed of [101, 102]) {
    const sim = mk(seed, { auto: true, firstAuto: 1, params: { quotaCh: { claude: 4e6, codex: 12.5e6, gemini: 3.6e6 } } }); const { S } = sim;
    const atHuman = [];
    for (let i = 0; i < 6000; i++) {
      sim.step(0.1);
      assert.ok(!inPen(sim.A.dog), '狗不进人的工位');
      const h = sim.A.human; if (inPen(sim.A.cat) || (!h.seated && Math.hypot(sim.A.cat.x - h.x, sim.A.cat.y - h.y) < 1.6)) atHuman.push(S.t);   // 人离开座位时，猫去他站的地方
    }
    const been = (t0) => atHuman.some(t => t >= t0 - 1e-6 && t <= t0 + 20);
    const trays = S.log.filter(e => e.k === 'tray');
    for (const e of trays) {
      const out = S.log.find(x => x.k === 'decide' && x.id === e.id && !!x.bundle === !!e.bundle && x.t >= e.t);
      const due = e.t + 30;
      if ((out ? out.t : S.t) < due + 0.2 || due > S.t - 20) continue;
      trig++; assert.ok(been(due), `seed ${seed} #${e.id} 在托盘里等满 30 秒（${due.toFixed(0)} 秒）后 20 秒内猫没来`);
    }
    for (const e of S.log.filter(e => e.k === 'quotaEmpty' && e.t < S.t - 20)) { trig++; assert.ok(been(e.t), `seed ${seed} ${e.ch} 在 ${e.t.toFixed(0)} 秒见底，猫没来`); }
    assert.ok(!S.log.some(e => e.k === 'wake' && e.by === 'cat'), '猫不叫智能体');
    assert.ok(S.log.some(e => e.k === 'meow'));
    // 下班：猫在空椅子旁转圈
    sim.setHuman(false); sim.step(15);
    let inside = 0; for (let i = 0; i < 100; i++) { sim.step(0.1); if (inPen(sim.A.cat)) inside++; }
    assert.ok(inside >= 90, `下班后猫该在空椅子旁转圈，实际 ${inside}/100 帧在工位里`);
    const m0 = S.log.filter(e => e.k === 'meow').length; sim.step(60);
    assert.equal(S.log.filter(e => e.k === 'meow').length, m0, '人下班时猫不叫');
  }
  assert.ok(trig >= 10, '用例应覆盖等满 30 秒和见底 ' + trig);
});

test('T44 大单上限：只开自动来单时在途的大单任何时刻不超过 3 张；手动点的不受限', () => {
  for (const seed of [111, 112, 113]) {
    const sim = mk(seed, { auto: true, firstAuto: 1, params: { mix: { S: 2, M: 2, L: 6 } } }); const { S } = sim;
    let max = 0;
    for (let i = 0; i < 9000; i++) { sim.step(0.1); const n = S.tickets.filter(t => t.size === 'L' && t.status !== 'done').length; max = Math.max(max, n); assert.ok(n <= 3, `seed ${seed} 在途大单 ${n}`); }
    assert.equal(max, 3, '大单多的时候应该顶到 3 张');
    assert.ok(S.log.some(e => e.k === 'auto' && e.capped), '应该有大单改成中单');
  }
  const sim = mk(114, { auto: false }); for (let i = 0; i < 6; i++) sim.spawn('L');
  sim.step(1); assert.equal(sim.S.tickets.filter(t => t.size === 'L' && t.status !== 'done').length, 6, '手动点的不受限');
});

test('T45 仪表换挡重计：换挡后质量和打回从头计，不足 3 个样本时为空；打回是比例', () => {
  const sim = mk(115, { auto: true, firstAuto: 1 }); const { S } = sim;
  sim.step(600);
  let st = sim.stats();
  assert.ok(st.quality !== null && st.rework !== null && !st.switched);
  assert.ok(st.rework >= 0 && st.rework <= 1, '打回是比例');
  const dec0 = S.decisions.slice(-20); assert.ok(Math.abs(st.rework - dec0.filter(d => d.rej).length / dec0.length) < 1e-9);
  sim.setEffort('grind');
  st = sim.stats(); assert.equal(st.quality, null); assert.equal(st.rework, null); assert.ok(st.switched);
  let sawPartial = false;
  for (let i = 0; i < 600; i++) {
    sim.step(1); st = sim.stats();
    const big = S.tickets.filter(t => t.status === 'done' && t.size !== 'S' && t.tDone >= S.effortAt), dec = S.decisions.filter(d => d.seq === S.effortSeq);
    assert.equal(st.quality === null, big.length < 3); assert.equal(st.rework === null, dec.length < 3);
    if (dec.length && dec.length < 3) sawPartial = true;
    if (dec.length >= 3) { const d = dec.slice(-20); assert.ok(Math.abs(st.rework - d.filter(x => x.rej).length / d.length) < 1e-9); assert.ok(d.every(x => x.effort === 'grind')); }
  }
  assert.ok(sawPartial && st.quality !== null && st.rework !== null);
});

test('T46 布局：工位房间宽不超过 10 格，合并码头宽不超过 16 格', () => {
  const slots = ROOMS.filter(r => r.zone === 'slot');
  assert.equal(slots.length, 4);
  for (const r of slots) assert.ok(r.x1 - r.x0 <= 10, `${r.id} 宽 ${r.x1 - r.x0}`);
  const dock = ROOMS.find(r => r.zone === 'dock'); assert.ok(dock.x1 - dock.x0 <= 16, `合并码头宽 ${dock.x1 - dock.x0}`);
  for (const sl of LAYOUT.slots) { const r = ROOMS.find(x => x.id === sl.room); for (const q of [sl.pad, sl.rev, ...sl.seats]) assert.ok(q.x > r.x0 && q.x < r.x1, `${r.id} 里的位子出界`); }
  for (const c of LAYOUT.dock.crates) assert.ok(c.x1 <= dock.x1, '码头的箱子出界');
});

test('T58 页面挂很久也不涨内存：传了 logCap 时日志不超过它的两倍，照样跑得动；不传时一条不丢', () => {
  const capped = mk(71, { auto: true, firstAuto: 1, logCap: 500 }), full = mk(71, { auto: true, firstAuto: 1 });
  for (let i = 0; i < 6000; i++) { capped.step(0.1); full.step(0.1); assert.ok(capped.S.log.length <= 1000, `日志涨到了 ${capped.S.log.length}`); }
  assert.ok(full.S.log.length > 1000, '不传 logCap 时全留');
  assert.equal(capped.S.doneCount, full.S.doneCount, '裁日志不影响模拟本身');
  assert.equal(capped.S.t, full.S.t);
  assert.deepEqual(capped.S.log.slice(-50), full.S.log.slice(-50), '留下来的是最近的那些');
});

test('T59 名牌让开挡不得的东西：给了门牌、单子卡片的矩形，名牌不压在上面；不给时照旧', () => {
  // 竖切片验收时看到的：走动的人的名牌被别的名牌挤开，正好落在门牌上，把「Unity 项目 2」盖掉大半
  const it = (id, x, y) => ({ id, label: '资深-Astra', fs: 12, w: 84, h: 16, ax: x, ay: y - 8, x, y, pri: 0 });
  const plate = { x: 60, y: 96, w: 150, h: 30 };
  const free = layoutTags([it('a', 110, 110)], null)[0];
  assert.ok(overlapRatio(free, plate) > 0.5, '不给障碍时名牌就放在原位，会压住门牌');
  const kept = layoutTags([it('a', 110, 110)], null, [plate])[0];
  assert.equal(overlapRatio(kept, plate), 0, '给了障碍就让开');
  assert.ok(kept.lead, '离本人远了要拉一条细线');
  // 三块名牌挤在门牌旁边：谁也不压门牌，彼此也不压
  const many = layoutTags([it('a', 100, 110), it('b', 130, 112), it('c', 160, 108)], { x0: 0, y0: 0, x1: 400, y1: 300 }, [plate]);
  for (const t of many) assert.equal(overlapRatio(t, plate), 0, `${t.id} 压住了门牌`);
  for (let i = 0; i < many.length; i++) for (let j = i + 1; j < many.length; j++) assert.equal(overlapRatio(many[i], many[j]), 0);
  assert.equal(many.length, 3, '障碍本身不算名牌，不出现在结果里');
});

test('T47 地面动线的箭头顺着 ①→⑨ 往前走，不倒退', () => {
  // 箭头离路线起点的距离随时间变大；满一个间隔才回到 0（下一个箭头接上，看起来还是往前）
  let wraps = 0;
  for (let t = 0; t < 30; t += 0.05) {
    const a = flowArrowStart(t), b = flowArrowStart(t + 0.05);
    assert.ok(a >= 0 && a < FLOW_GAP, `偏移 ${a} 出了一个间隔`);
    if (b < a) wraps++; else assert.ok(b > a, `t=${t.toFixed(2)} 箭头没往前`);
  }
  assert.ok(wraps >= 1 && wraps <= 30, '只在接上下一个箭头时回 0');
});

test('T48 文案自洽：导览每一站的 focus 都指得到东西；站号连续不重复；台子的 where、货架的 who、概念卡的 see 都存在', () => {
  const kinds = { zone: content.zones, role: content.roles, tray: content.trays, station: content.stations, hud: { dash: 1 }, flow: { iterate: 1 } };
  for (const s of content.tour) {
    const [k, id] = s.focus.split(':');
    assert.ok(kinds[k], `导览「${s.title}」的 focus 种类 ${k} 画面不认得`);
    assert.ok(kinds[k][id], `导览「${s.title}」的 focus ${s.focus} 指不到东西`);
    assert.ok(s.title && s.text, `导览 ${s.id} 缺标题或正文`);
  }
  assert.equal(new Set(content.tour.map(s => s.id)).size, content.tour.length, '导览的 id 不重复');
  const nos = Object.values(content.zones).map(z => z.station).filter(Boolean).sort((a, b) => a - b);
  assert.deepEqual(nos, nos.map((_, i) => i + 1), '站号从 1 起连续、不重复');
  for (const [k, s] of Object.entries(content.stations)) assert.ok(content.zones[s.where], `台子 ${k} 的 where ${s.where} 不是房间`);
  for (const [k, s] of Object.entries(content.shelves)) for (const w of s.who) assert.ok(content.roles[w], `货架 ${k} 的 who ${w} 不是角色`);
  for (const c of content.concepts) for (const z of c.see) assert.ok(content.zones[z], `概念卡 ${c.id} 的 see ${z} 不是房间`);
  for (const z of Object.values(content.zones)) if (z.concept) assert.ok(content.concepts.some(c => c.id === z.concept), `房间「${z.name}」的 concept ${z.concept} 没有这张概念卡`);
  for (const [k, a] of Object.entries(content.asks)) for (const q of a) assert.ok(content.roles[q.from], `${k} 单「${q.ask}」的 from ${q.from} 不是角色`);
  // 第六版统一的叫法：说明文字里不用这些旧说法（名字、岗位称呼、出处这些字段不查）
  const NAMEY = new Set(['src', 'name', 'title', 'term', 'id', 'key', 'family', 'model', 'look', 'where', 'focus', 'concept', 'who', 'see', 'from', 'type', 'station']);
  const OLD = ['实机测试', '试玩员', '审查员', '服务端', '施工卡', '老板', '办公室', '严格', '人的工位', '「人」', '人：上班', '人：已下班', '留给人', '等人拍板', '等人验收'];
  // 楼正中那位真人叫「用户」，位子叫「用户的工位」（原来叫「人」，读着怪）
  assert.equal(content.roles.human.name, '用户');
  assert.equal(content.zones.human.name, '用户的工位');
  assert.ok(content.ui.humanOn.startsWith('用户') && content.ui.humanOff.startsWith('用户'));
  (function walk(o, p) {
    for (const k of Object.keys(o)) {
      const v = o[k];
      if (typeof v === 'string') { if (!NAMEY.has(k)) for (const w of OLD) assert.ok(!v.includes(w), `${p}.${k} 里还有「${w}」：${v}`); }
      else if (v && typeof v === 'object' && !NAMEY.has(k)) walk(v, `${p}.${k}`);
    }
  })(content, 'content');
});

// ---------- 第六轮 ----------
test('T49 狗：从卡住到叫醒平均不超过 4 秒、95 分位不超过 8 秒；没有自己醒的；同时卡住的不超过 3 个', () => {
  const waits = []; let self = 0, maxN = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const sim = mk(seed, { auto: true, firstAuto: 1 }); const { S } = sim;
    for (let i = 0; i < 1800; i++) { sim.step(0.5); maxN = Math.max(maxN, S.actors.filter(a => a.stuck).length); }
    for (const s of S.log.filter(e => e.k === 'stuck')) { const w = S.log.find(x => x.k === 'wake' && x.a === s.a && x.t >= s.t); if (w) { waits.push(w.t - s.t); if (w.by === 'self') self++; } }
  }
  waits.sort((a, b) => a - b);
  const avg = waits.reduce((x, y) => x + y, 0) / waits.length, p95 = waits[Math.floor(waits.length * 0.95)];
  assert.ok(waits.length > 50, '用例应覆盖卡住');
  assert.ok(avg <= 4, `平均 ${avg.toFixed(2)} 秒`); assert.ok(p95 <= 8, `95 分位 ${p95.toFixed(2)} 秒`);
  assert.equal(self, 0, '没有等到兜底自己醒的'); assert.ok(maxN <= 3, `同时卡住 ${maxN} 个`);
});

test('T50 周四：合并请求只在周四发；货架只在进主干时减，减的正好是这一批；进主干前一定有人点合并；跑够 8 周进主干的批数不少于周数的一半', () => {
  const sim = mk(121, { auto: true, firstAuto: 1 }); const { S, P } = sim;
  let last = 0;
  for (let i = 0; i < Math.round(8 * 5 * P.day / 0.1) + 100; i++) {
    const before = S.shelf, m0 = S.master; sim.step(0.1);
    const added = S.log.filter(x => x.k === 'shelf' && x.t === S.t).length;
    if (S.shelf < before + added) { assert.equal(S.master, m0 + 1, '货架只在进主干时减'); const e = S.log.filter(x => x.k === 'master').pop(); assert.equal(before + added - S.shelf, e.n, '减的正好是这一批'); }
    last = S.shelf;
  }
  for (const e of S.log.filter(e => e.k === 'openMR')) assert.equal(e.weekday, 3, `第 ${e.week} 周的合并请求在周${e.weekday + 1}发`);
  for (const e of S.log.filter(e => e.k === 'master')) {
    const d = S.log.find(x => x.k === 'decide' && x.bundle && x.id === e.b && x.ch === 'mergeBtn' && x.t <= e.t);
    assert.ok(d, `第 ${e.b} 个合并请求没人点合并就进了主干`);
  }
  const weeks = S.t / (5 * P.day);
  assert.ok(weeks >= 8 && S.master >= weeks / 2, `${weeks.toFixed(1)} 周进主干 ${S.master} 批`);
});

test('T51 AI 审核循环：先审、再复核、有要改的才改；送人之前要改的筐空了或跑满上限；留给人的条数对得上；点名概率为 1 时送回最多 2 次；人没点合并不进主干', () => {
  for (const [seed, callP] of [[131, null], [132, { normal: 1, hard: 1, grind: 1 }]]) {
    const sim = mk(seed, { auto: true, firstAuto: 1, params: callP ? { callP } : {} }); const { S, P } = sim;
    sim.step(900);
    assert.ok(S.bundles.length >= 3);
    for (const b of S.bundles) {
      const ev = S.log.filter(e => e.b === b.id && ['aiStart', 'aiRound', 'aiFix', 'summarize', 'sendBack', 'master'].includes(e.k));
      let stage = 'idle', leftSum = 0, called = 0, rounds = 0;
      for (const e of ev) {
        if (e.k === 'aiStart') { assert.ok(['idle', 'fixed', 'sent'].includes(stage), `#${b.id} 审之前 ${stage}`); stage = 'review'; rounds++; }
        if (e.k === 'aiRound') { assert.equal(stage, 'review', `#${b.id} 复核要在机器审之后`); stage = 'checked'; leftSum += e.left; if (!e.fix) assert.ok(!ev.some(x => x.k === 'aiFix' && x.round === e.round && !x.called), '没有要改的不该改'); }
        if (e.k === 'aiFix') { if (!e.called) assert.equal(stage, 'checked'); stage = 'fixed'; }
        if (e.k === 'summarize') { assert.ok(e.fixBin === 0 || e.paused, `#${b.id} 送人时要改的筐还有 ${e.fixBin} 条`); assert.equal(e.left, leftSum - called, `#${b.id} 留给人的条数对不上`); stage = 'sent'; }
        if (e.k === 'sendBack') { called += e.n; assert.ok(e.times <= 2); stage = 'sent'; }
      }
      assert.ok(b.sendBacks <= P.maxSendBack);
      if (callP && b.inMaster) assert.ok(b.sendBacks === 2 || b.leftN === 0, `#${b.id} 点名概率为 1 时应送回到不能再送`);
    }
    for (const e of S.log.filter(e => e.k === 'master')) assert.ok(S.log.some(x => x.k === 'decide' && x.bundle && x.id === e.b && x.ch === 'mergeBtn' && x.t <= e.t));
    if (callP) assert.ok(S.log.some(e => e.k === 'sendBack'), '应出现送回');
  }
});

test('T52 工作树：工位灌满时能先写的中单大单在小桌开工；同时最多 3 张小桌；在小桌的单不占工位；写完的单进工位只编译不施工；写到一半进工位的施工总时长不超过 1.05 倍', () => {
  // 专员多给几个分身：工作树和工位不抢人，才看得到「写完再等」
  const sim = mk(141, { params: { ...BIGQ, stuckP: 0, wtP: { S: 0, M: 1, L: 1 }, caps: { ...PARAMS.caps, fe_opus: 6, logic_astra: 6, senior_astra: 6, fix_sol: 6 } } }); const ck = checker(sim); const { S, P } = sim;
  for (let i = 0; i < 14; i++) sim.spawn(i % 3 ? 'M' : 'L', i % 3);
  let maxWt = 0;
  runFor(sim, 1200, ck, () => {
    const on = S.wt.filter(Boolean); maxWt = Math.max(maxWt, on.length);
    for (const t of on) if (t.wtActive && S.actors.some(a => a.act === 'worktree' && a.tk === t.id)) assert.equal(t.slot, -1, `#${t.id} 在小桌上写却占着工位`);
  });
  assert.ok(maxWt >= 2 && maxWt <= 3, `同时在用的小桌 ${maxWt}`);
  const started = S.log.filter(e => e.k === 'wtStart').map(e => e.id);
  assert.ok(started.length >= 3, '应该有单在小桌开工');
  let full = 0, mid = 0;
  for (const id of started) {
    const t = S.tickets.find(x => x.id === id), d = P.build[t.size];
    if (S.log.some(e => e.k === 'wtDone' && e.id === id)) {
      full++;
      const wd = S.log.find(e => e.k === 'wtDone' && e.id === id), claim = S.log.find(e => e.k === 'claim' && e.id === id && e.t >= wd.t), comp = S.log.find(e => e.k === 'compile' && e.id === id);
      assert.ok(claim && comp && comp.t >= claim.t, `#${id} 占到工位后要先编译`);
      const builds = S.log.filter(e => e.k === 'build' && e.id === id && e.act === 'coding' && !e.iter);
      assert.equal(builds.length, 0, `#${id} 写好的单进工位后不该再施工`);
    }
    if (S.log.some(e => e.k === 'wtMove' && e.id === id)) { mid++; assert.ok(t.buildSpent <= d * 1.05 + 1e-6, `#${id} 施工 ${t.buildSpent.toFixed(2)} 秒，原定 ${d}`); }
  }
  assert.ok(full >= 1, '应该有写完再等的单'); assert.ok(mid >= 1, '应该有写到一半进工位的单');
  for (const t of S.tickets) assert.ok(legal(t), t.hist.join(','));
});

test('T53 同分支优先：验收迭代的单原工位空着、分支还是它的就回原工位不切分支；工位空出来时排队里有同分支的单它先上', () => {
  const sim = mk(151, { effort: 'grind', params: { ...FORCE, ...BIGQ, delivFlaw: { S: 0, M: 1, L: 1 }, reworkHalve: 1, stuckP: 0 } }); const ck = checker(sim); const { S } = sim;
  for (let i = 0; i < 6; i++) sim.spawn('M', i % 3);
  runFor(sim, 1500, ck);
  const claims = S.log.filter(e => e.k === 'claim');
  let back = 0;
  for (const c of claims) {
    if (c.prevOk) {
      back++; assert.equal(c.i, c.prev, `#${c.id} 原工位空着、分支对得上，应回原工位`);
      const free = S.log.find(e => e.k === 'free' && e.id === c.id && e.t >= c.t);
      assert.ok(!S.log.some(e => e.k === 'switchBranch' && e.id === c.id && e.t >= c.t && (!free || e.t <= free.t)), `#${c.id} 回原工位不该切分支`);
    }
    if (c.sameAvail) assert.ok(c.same, `#${c.id} 有同分支的单在排，却先上了别的`);
  }
  assert.ok(back >= 2, '用例应覆盖回原工位 ' + back);
  assert.ok(S.log.some(e => e.k === 'switchBranch') && S.log.some(e => e.k === 'sameBranch'));
});

test('T54 专家：人在班时 L 单里专家评过的占 35%～65%；人下班时为 0；中单小单不点名；专家烧 Fable 算 Claude；评过的单方案带隐患的比例更低', () => {
  let L = 0, ex = 0, flawEx = [0, 0], flawNo = [0, 0];
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const sim = mk(seed, { auto: true, firstAuto: 1, params: { mix: { S: 3, M: 3, L: 4 } } }); const { S } = sim; sim.step(900);
    for (const t of S.tickets.filter(t => S.log.some(e => e.k === 'planStart' && e.id === t.id))) {
      if (t.size !== 'L') { assert.ok(!t.expert && !S.log.some(e => e.k === 'expertCall' && e.id === t.id), `#${t.id} ${t.size} 不该点名专家`); continue; }
      L++; if (t.expert) ex++;
      const f = t.expert ? flawEx : flawNo; f[1]++; if (S.log.some(e => e.k === 'decide' && e.id === t.id && e.flaw === true && (e.ch === 'approve' || e.ch === 'reject'))) f[0]++;
    }
  }
  assert.ok(L >= 40, `L 单样本 ${L}`);
  assert.ok(ex / L >= 0.35 && ex / L <= 0.65, `专家评过 ${ex}/${L}`);
  assert.ok(flawEx[0] / flawEx[1] < flawNo[0] / flawNo[1], `评过的带隐患 ${flawEx} 没评过的 ${flawNo}`);
  const off = mk(7); off.setHuman(false); for (let i = 0; i < 6; i++) off.spawn('L'); off.step(200);
  assert.equal(off.S.tickets.filter(t => t.expert).length, 0, '人下班时不点名');
  assert.ok(off.S.tickets.some(t => off.S.log.some(e => e.k === 'planStart' && e.id === t.id)));
  assert.equal(MODEL_OF.expert, 'fable'); assert.equal(FAMILY_OF.fable, 'claude');
});

test('T55 验收迭代：每次打回后依次有读列表和拆意见、重新占工位、改、（要实测的）再测、回待验收；列表 2～4 条；验收单里有迭代轮数', () => {
  const sim = mk(161, { effort: 'grind', params: { ...FORCE, ...BIGQ, delivFlaw: { S: 0, M: 1, L: 1 }, reworkHalve: 1, stuckP: 0 } }); const ck = checker(sim); const { S } = sim;
  const ts = [sim.spawn('M', 0, { ask: 0 }), sim.spawn('L', 1)];
  drain(sim, ck, 3000);
  for (const t of ts) {
    assert.equal(t.revises, 2);
    const revs = S.log.filter(e => e.k === 'decide' && e.id === t.id && e.ch === 'revise');
    for (const r of revs) {
      const after = k => S.log.find(e => e.k === k && e.id === t.id && e.t >= r.t);
      const rl = after('readList'), sl = after('splitList'), cl = after('claim'), bd = S.log.find(e => e.k === 'build' && e.id === t.id && e.iter && e.t >= r.t), back = S.log.find(e => e.k === 'tray' && e.id === t.id && e.tray === 'review' && e.t > r.t);
      assert.ok(rl && sl && cl && bd && back, `#${t.id} 打回后缺步骤`);
      assert.ok(Math.max(rl.t, sl.t) <= cl.t && cl.t <= bd.t && bd.t <= back.t, `#${t.id} 迭代顺序不对`);
      if (t.needPlay) { const ts2 = S.log.find(e => e.k === 'testStart' && e.id === t.id && e.t >= bd.t); assert.ok(ts2 && ts2.t <= back.t, `#${t.id} 要实测的要再测`); }
    }
    for (let r = 1; r <= 2; r++) { const n = t.iterList.filter(x => x.round === r).length; assert.ok(n >= 2 && n <= 4, `第 ${r} 轮 ${n} 条`); }
    assert.ok(t.iterList.every(x => x.done), '每条都改完打勾');
    assert.equal(t.report.iterRounds, 2); assert.equal(t.report.iterItems, t.iterList.length);
    assert.ok(legal(t), t.hist.join(','));
  }
});

test('T56 人转圈：没件满 3 秒起身；有件进托盘后 4 秒内回到座位，回到之前处理进度不走；下班不转；有事做的时间不低于第五轮同口径的 0.9 倍', () => {
  const sim = mk(171, { auto: true, firstAuto: 1 }); const { S, A } = sim;
  let awayAt = null, maxBack = 0, ups = 0;
  for (let i = 0; i < 6000; i++) {
    const waiting = !!sim.nextItem();
    sim.step(0.1);
    const h = A.human;
    if (!h.seated) { assert.equal(h.prog, 0, '没回到座位不算处理进度'); assert.ok(!['deciding', 'accepting', 'readSummary', 'approving'].includes(h.act)); }
    if (!h.seated && sim.nextItem()) { if (awayAt === null) awayAt = S.t; } else if (h.seated && awayAt !== null) { maxBack = Math.max(maxBack, S.t - awayAt); awayAt = null; }
  }
  ups = S.log.filter(e => e.k === 'humanUp').length;
  assert.ok(ups >= 3, '应该起身转过 ' + ups);
  assert.ok(maxBack <= 4 + 1e-6, `来件后 ${maxBack.toFixed(1)} 秒才回到座位`);
  for (const e of S.log.filter(e => e.k === 'humanUp')) {
    const lastBusy = S.log.filter(x => (x.k === 'decide' || x.k === 'humanSit') && x.t <= e.t).pop();
    if (lastBusy) assert.ok(e.t - lastBusy.t >= 3 - 0.11, `没件 ${(e.t - lastBusy.t).toFixed(1)} 秒就起身了`);
  }
  assert.ok(S.log.some(e => e.k === 'watch'), '应该看过别人干活');
  const off = mk(172, { auto: true, firstAuto: 1 }); off.setHuman(false); off.step(120);
  assert.ok(!off.S.log.some(e => e.k === 'humanUp'), '下班不转圈');
  let busy = 0;
  for (const seed of [1, 2, 3]) { const s2 = mk(seed, { auto: true, firstAuto: 1 }); s2.step(900); busy += s2.S.humanBusyT / s2.S.humanOnT / 3; }
  assert.ok(busy >= 0.804 * 0.9, `有事做的时间 ${(busy * 100).toFixed(1)}%（第五轮同口径 80.4%）`);
});

test('T57 布局：站号 1～8，主干仓库没有站号；橙色动线不经过主干仓库的门；主干仓库到码头不超过 6 格；工位里开发区和实测间不重叠；排队区 3 张工作树小桌；方案室有评选桌和专家的位子', () => {
  const nos = Object.values(content.zones).map(z => z.station).filter(Boolean).sort((a, b) => a - b);
  assert.deepEqual(nos, [1, 2, 3, 4, 5, 6, 7, 8]); assert.ok(!content.zones.master.station);
  const door = ROOMS.find(r => r.zone === 'master').doors[0];
  for (let i = 1; i < FLOW.length; i++) {
    const [x0, y0] = FLOW[i - 1], [x1, y1] = FLOW[i];
    for (let u = 0; u <= 1; u += 0.01) assert.ok(Math.hypot(x0 + (x1 - x0) * u - door.x, y0 + (y1 - y0) * u - door.y) > 2, '橙色动线经过了主干仓库的门');
  }
  const [, , dm] = LAYOUT_ROWS.find(([n]) => n === MASTER[0]) ? [0, 0, LAYOUT_ROWS.find(([n]) => n === MASTER[0])[1]] : [0, 0, 99];
  assert.ok(dm <= 6, `主干仓库到码头 ${dm} 格`);
  for (const sl of LAYOUT.slots) {
    const r = ROOMS.find(x => x.id === sl.room);
    for (const a of [sl.dev, sl.test]) assert.ok(a.x0 >= r.x0 && a.x1 <= r.x1 && a.y0 >= r.y0 && a.y1 <= r.y1, `${r.id} 分区出界`);
    assert.ok(sl.dev.x1 <= sl.test.x0, `${r.id} 开发区和实测间重叠`);
    assert.ok(sl.desk.x1 < sl.wall && sl.pad.x > sl.wall, `${r.id} 开发桌在开发区、头显台在实测间`);
  }
  assert.equal(LAYOUT.queue.wt.length, 3);
  for (const w of LAYOUT.queue.wt) assert.equal(roomAt((w.desk.x0 + w.desk.x1) / 2, (w.desk.y0 + w.desk.y1) / 2).zone, 'queue');
  assert.equal(roomAt((LAYOUT.plan.picktable.x0 + LAYOUT.plan.picktable.x1) / 2, LAYOUT.plan.picktable.y0 + 0.2).zone, 'plan');
  assert.equal(roomAt(LAYOUT.plan.expertSeat.x, LAYOUT.plan.expertSeat.y).zone, 'plan');
});

test('T60 分身的字母：同一个岗位同时在场的分身字母不重复；在场期间不变；收起来以后空出来，下一个分身先用最靠前的空字母', () => {
  const sim = mk(61, { auto: true, firstAuto: 1, params: { pace: { ...PARAMS.pace, base: 3 } } }); const { S } = sim;
  const seen = new Map(); let clones = 0, reused = 0;
  for (let i = 0; i < 9000; i++) {
    sim.step(0.1);
    const by = new Map();
    for (const a of S.actors) if (a.clone) {
      assert.match(a.letter || '', /^[a-z]$/, `${a.id} 没有字母`);
      const k = a.base, set = by.get(k) || new Set();
      assert.ok(!set.has(a.letter), `${S.t.toFixed(1)} 秒 ${k} 有两个分身都叫 -${a.letter}`); set.add(a.letter); by.set(k, set);
      if (seen.has(a.id)) assert.equal(seen.get(a.id), a.letter, `${a.id} 在场期间字母变了`); else { seen.set(a.id, a.letter); clones++; }
    }
    // 新开的分身用的是这一刻没人用的最靠前的字母
    for (const a of S.actors) if (a.clone && a.born === S.t) { const used = new Set(S.actors.filter(x => x.clone && x.base === a.base && x !== a).map(x => x.letter)); const first = 'abcdefghijklmnopqrstuvwxyz'.split('').find(c => !used.has(c)); assert.equal(a.letter, first, `${a.id} 没用最靠前的空字母`); if (first === 'a' && [...seen.values()].length > 1) reused++; }
  }
  assert.ok(clones >= 20, '跑出来的分身太少：' + clones);
  assert.ok(reused >= 1, '收起来以后字母没空出来');
});

test('T61 无人机送单：给了 P.drone，3 格以上的时长 = 0.25 + 距离 ÷ 12 + 0.15，抓起前不动、空中高过 2.8、落在终点；不到 3 格的照旧；不给参数时照旧走抛物线', () => {
  const at = (sim, o) => [o.x, o.y, o.z];
  for (const drone of [null, DRONE]) {
    const sim = mk(62, drone ? { params: { drone } } : {}); const { S } = sim;
    const t = sim.spawn('S', 0); t.loc = { k: 'pt', x: 20, y: 10, z: 1 }; t.x = 20; t.y = 10; t.z = 1;
    // 远的：10 格
    sim.fly(t, { k: 'pt', x: 26, y: 18, z: 0.7 }, 1.0, 1.8);
    const f = t.fly, d = 10;
    if (!drone) { assert.equal(f.dur, 1.0); assert.equal(f.h, 1.8); assert.ok(!f.drone); }
    else { assert.ok(Math.abs(f.dur - (0.25 + d / 12 + 0.15)) < 1e-9, '时长 ' + f.dur); assert.ok(f.drone); }
    let maxZ = 0, prev = null; const t0 = S.t;
    while (t.fly) {
      const el = S.t - t0, u = Math.min(1, el / f.dur);
      if (drone && el < 0.25 - 1e-9) assert.deepEqual(at(sim, t), [20, 10, 1], '抓起之前东西原地不动');
      if (!drone && el > 0) { assert.ok(Math.abs(t.x - (20 + 6 * u)) < 1e-9 && Math.abs(t.z - (1 - 0.3 * u + 1.8 * 4 * u * (1 - u))) < 1e-9, '抛物线和原来一样'); }
      maxZ = Math.max(maxZ, t.z); prev = el;
      sim.step(0.05);
    }
    assert.deepEqual(at(sim, t), [26, 18, 0.7]); assert.equal(t.loc.k, 'pt');
    if (drone) assert.ok(maxZ >= 2.8 - 1e-9, '空中没升到 2.8：' + maxZ);
    // 近的：2 格，照旧
    sim.fly(t, { k: 'pt', x: 28, y: 18, z: 0.7 }, 0.6, 1.2);
    assert.equal(t.fly.dur, 0.6); assert.equal(t.fly.h, 1.2); assert.ok(!t.fly.drone);
  }
  // 跑一整段：每一趟都对得上式子，流程照样走完，状态走法合法
  const sim = mk(63, { auto: true, firstAuto: 1, params: { drone: DRONE } }); const ck = checker(sim); let n = 0, nd = 0; const last = new WeakSet();
  runFor(sim, 900, ck, () => {
    for (const o of [...sim.S.tickets, ...sim.S.bundles, ...sim.S.reqs]) if (o.fly && !last.has(o.fly)) {
      last.add(o.fly); n++; const f = o.fly, dd = Math.hypot(f.x1 - f.x0, f.y1 - f.y0);
      if (dd >= 3) { nd++; assert.ok(f.drone && Math.abs(f.dur - (0.25 + dd / 12 + 0.15)) < 1e-9, `#${o.id} 飞 ${dd.toFixed(1)} 格，时长 ${f.dur}`); } else assert.ok(!f.drone, `#${o.id} 飞 ${dd.toFixed(1)} 格不该用无人机`);
    }
  });
  sim.S.auto = false; drain(sim, ck);                                        // 停止自动来单，把手上的走完
  assert.ok(allDone(sim.S), '给了无人机参数，单子没全部走完');
  for (const t of sim.S.tickets) assert.ok(legal(t), `#${t.id} ${t.hist.join(',')}`);
  assert.ok(nd > 100 && n >= nd, `飞了 ${n} 趟，无人机 ${nd} 趟`);
});

// 指纹重录过一次（铺开第二批）：休息角补位子、项目经理改固定巡视点和调流程的点、Bugbot 改站桌子右前方，模拟的走法变了；
// 另修了一处：刚派了活的同一帧又被叫去休息时，去休息角的路线会盖掉去干活的路线。
// 原来是 f4f2d6b6、15994217。
test('T62 不给无人机参数：模拟和加无人机之前一模一样（两个种子各跑 900 秒，逐帧的位置、状态、飞行时长揉成的指纹不变）', () => {
  assert.equal(digest(7, 900), '1afbd5d8');
  assert.equal(digest(11, 900), '16349e47');
});

test('T63 休息角不叠人：来休息的本体各占一个位子（不重号、停在自己的位子上），满了就留在岗位上；没人停在门口；位子彼此相隔 1.15 格以上；没人在休息角里干活', () => {
  const LG = LAYOUT.lounge;
  for (let i = 0; i < LG.spots.length; i++) for (let j = i + 1; j < LG.spots.length; j++) {
    const d = Math.hypot(LG.spots[i].x - LG.spots[j].x, LG.spots[i].y - LG.spots[j].y);
    if (i >= LG.sitN || j >= LG.sitN || Math.abs(LG.spots[i].y - LG.spots[j].y) < 0.01) assert.ok(d >= 1.15 - 1e-9, `位子 ${i}、${j} 只隔 ${d.toFixed(2)} 格`);
  }
  const fast = { pace: { base: 4, per: 1.5, over: 3, max: 30, pauseAt: 20, resumeAt: 16, jitter: 0.15 } };
  for (const [seed, params] of [[41, {}], [99, {}], [1, fast], [7, fast]]) {   // 种子 99 原来在 886 秒碰上「刚派活又被叫去休息」
    const sim = createSim({ seed, content, auto: true, firstAuto: 1, params }), S = sim.S;
    for (let i = 0; i < 9000; i++) {
      sim.step(0.1);
      const here = S.actors.filter(a => (a.atLounge || a.toLounge) && !a.clone);
      const ks = here.map(a => a.loungeSpot);
      assert.equal(new Set(ks).size, ks.length, `种子 ${seed} ${S.t.toFixed(1)}s 两个人占了同一个位子：${here.map(a => a.id + ':' + a.loungeSpot).join(' ')}`);
      for (const a of here) assert.ok(a.loungeSpot != null && a.loungeSpot < LG.spots.length);
      for (const a of S.actors.filter(a => a.atLounge)) { const q = LG.spots[a.loungeSpot]; assert.ok(Math.hypot(a.x - q.x, a.y - q.y) < 0.05 || a.moving, `${a.id} 没停在自己的位子上`); }
      const work = S.actors.filter(a => a.act && !a.moving && roomAt(a.x, a.y) && roomAt(a.x, a.y).id === 'lounge');   // 刚派了活的同一帧又被叫去休息：路线被盖掉，人走到休息角在那里干活
      assert.equal(work.length, 0, `种子 ${seed} ${S.t.toFixed(1)}s 有人在休息角里干活：${work.map(a => a.id + ' ' + a.act).join(' ')}`);
      const still = S.actors.filter(a => !a.clone && !a.moving && Math.hypot(a.x - LG.door.x, a.y - LG.door.y) < 0.3);
      assert.equal(still.length, 0, `种子 ${seed} ${S.t.toFixed(1)}s 有人停在休息角门口：${still.map(a => a.id).join(' ')}`);
    }
  }
});

test('T64 项目经理只停在固定的点：看板墙下调流程，或者各房间两三个巡视点；巡视点都在各自房间里、不在家具占地里', () => {
  const ok = [LAYOUT.plan.boardFront, ...Object.values(LAYOUT.mikaSpots).flat()];
  for (const [r, ps] of Object.entries(LAYOUT.mikaSpots)) for (const q of ps) { const rm = roomAt(q.x, q.y); assert.ok(rm && rm.id === r && !blocked(q.x, q.y), `${r} 的巡视点 (${q.x}, ${q.y}) 不在这间房里或在家具占地里`); }
  for (const r of LAYOUT.mikaStops) assert.ok(LAYOUT.mikaSpots[r] && LAYOUT.mikaSpots[r].length >= 1, `${r} 没有巡视点`);
  const sim = createSim({ seed: 5, content, auto: true, firstAuto: 1 }), S = sim.S, m = S.actors.find(a => a.id === 'mika');
  let stops = 0, was = true;
  for (let i = 0; i < 9000; i++) {
    sim.step(0.1);
    if (!m.moving && was && !m.down && !m.stuck) { stops++; assert.ok(ok.some(q => Math.hypot(m.x - q.x, m.y - q.y) < 0.05), `项目经理停在 (${m.x.toFixed(2)}, ${m.y.toFixed(2)})，不是固定的点`); }
    was = m.moving;
  }
  assert.ok(stops > 20, `只停了 ${stops} 次`);
});

test('T65 钉住的名牌：放在要的位置不让开门牌这类挡不得的东西；彼此叠上时往下错一行；没钉住的让开钉住的', () => {
  const it = (id, x, y, pin) => ({ id, label: id, fs: 12, w: 80, h: 16, ax: x, ay: y, x, y, pri: 0, ...(pin ? { pin: true } : {}) });
  const block = { x: 60, y: 90, w: 80, h: 30 };                              // 一块门牌正好压在第一块钉住的名牌上
  const items = [it('a', 100, 100, true), it('b', 150, 100, true), it('c', 100, 100), it('d', 300, 100, true)];
  const out = layoutTags(items, { x0: 0, y0: 0, x1: 800, y1: 600 }, [block]);
  assert.equal(out[0].x, 60); assert.equal(out[0].y, 92);                      // 钉住的：就在要的位置（中心 100,100），不让门牌
  assert.ok(overlapRatio(out[0], out[1]) === 0 && out[1].y > out[0].y, '两块钉住的叠上了，后一块应该往下错一行');
  assert.equal(out[3].x, 260); assert.equal(out[3].y, 92);                     // 不和别的钉住的叠：原样
  for (const k of [0, 1, 3]) assert.equal(overlapRatio(out[2], out[k]), 0, '没钉住的名牌压在钉住的上面');
  assert.ok(!out[0].lead && !out[1].lead && !out[3].lead);
  // tagItems 把画面给的 pinTag 带过去
  const ti = tagItems([{ id: 'lead', role: 'lead', x: 1, y: 1, pinTag: true }, { id: 'review', role: 'review', x: 3, y: 1 }], a => a.id, (x, y) => [x * 30, y * 24], 30);
  assert.equal(ti[0].pin, true); assert.equal(ti[1].pin, undefined);
});

test('T66 做完的单不清理会越挂越慢（第四批）：传了 keepDone 时回执送到的单只留最近那些，模拟本身的走向一点不变；仪表、完成数、带问题的件数照旧', () => {
  const kept = mk(73, { auto: true, firstAuto: 1, keepDone: 30, logCap: 500 }), full = mk(73, { auto: true, firstAuto: 1, logCap: 500 });
  let maxT = 0;
  for (let i = 0; i < 36000; i++) {                                            // 一小时
    kept.step(0.1); full.step(0.1);
    if (i % 600 === 599) {
      const S = kept.S, live = S.tickets.filter(t => !(t.reported && t.loc.k === 'archive' && !t.fly)).length;
      maxT = Math.max(maxT, S.tickets.length);
      assert.ok(S.tickets.length - live <= 30 + 40, `清完还留着 ${S.tickets.length - live} 张做完的`);   // 30 张，加上最近 5 分钟、仪表要的、同事手上指着的
      assert.deepEqual(kept.stats(), full.stats(), `第 ${S.t.toFixed(0)} 秒仪表不一样`);
      // 每 5 秒清一次，两次之间最多再多出一两件
      assert.ok(S.bundles.filter(b => b.inMaster && !b.fly).length <= 5 && S.reqs.filter(o => o.done && !o.fly).length <= 10 && S.decisions.length <= 205);
    }
  }
  const a = kept.S, b = full.S;
  assert.ok(b.tickets.length > 150 && maxT < b.tickets.length * 0.6, `不清的 ${b.tickets.length} 张，清的最多 ${maxT} 张`);
  for (const k of ['t', 'doneCount', 'flawedN', 'master', 'shelf', 'tid']) assert.equal(a[k], b[k], k);
  assert.equal(a.flawedN, b.tickets.filter(t => t.status === 'done' && t.flawed).length, '带问题的件数由模拟另外数着，和不清时数出来的一样');
  assert.deepEqual(a.log.slice(-200), b.log.slice(-200), '清单子不改变模拟的走向');
  assert.deepEqual(a.actors.map(x => [x.id, x.x, x.y, x.act]), b.actors.map(x => [x.id, x.x, x.y, x.act]));
  for (const x of a.actors) if (x.checkId) assert.ok(a.tickets.some(t => t.id === x.checkId), `${x.id} 手上「打开验收单 #${x.checkId}」指着的单被清掉了`);
  assert.ok(a.tickets.filter(t => t.status === 'done').length >= 12, '完成柜的说明卡列最近 12 张');
});

test('T67 名牌的下沿线和先往上让（第四批）：给了 y1 的名牌放得下时不低于它，放不下才不管；up 的先往上让、少往旁边挪', () => {
  const it = (id, x, y, o = {}) => ({ id, label: id, fs: 12, w: 80, h: 16, ax: x, ay: y, x, y, pri: 0, ...o });
  const blockBelow = { x: 50, y: 94, w: 100, h: 10 };                          // 正好压在原位上（原位 92～108；往下、往上让一行都空着）
  const free = layoutTags([it('a', 100, 100)], null, [blockBelow])[0];
  assert.ok(free.y > 100, '不给 y1 时往下让（候选里下面排在前面）');
  const capped = layoutTags([it('a', 100, 100, { y1: 108 })], null, [blockBelow])[0];
  assert.ok(capped.y + capped.h <= 108.5, `给了 y1 就不往下让：下沿 ${capped.y + capped.h}`);
  assert.equal(overlapRatio(capped, blockBelow), 0);
  const nowhere = layoutTags([it('a', 100, 100, { y1: -50 })], { x0: 0, y0: 0, x1: 400, y1: 300 })[0];
  assert.ok(nowhere, '哪儿都放不下 y1 时照样给一个位置');
  // up：挡在原位上的东西两边都空着，普通名牌往下让一行，up 的往上让一行，都不往旁边挪老远
  const wall = { x: 40, y: 94, w: 120, h: 10 };
  const down = layoutTags([it('a', 100, 100)], null, [wall])[0], up = layoutTags([it('a', 100, 100, { up: true })], null, [wall])[0];
  assert.ok(down.y > 100 && up.y < 92, `普通的往下（${down.y}），up 的往上（${up.y}）`);
  assert.equal(up.x, 60, 'up 的没往旁边挪');
  const ti = tagItems([{ id: 'x', role: 'lead', x: 1, y: 1, upTag: true }], a => a.id, (x, y) => [x * 30, y * 24], 30);
  assert.equal(ti[0].up, true, 'tagItems 把画面给的 upTag 带过去');
});
