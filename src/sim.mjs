// 纯模拟：不碰 DOM；随机数由种子决定；时间只由 step(dt) 推进。
// 每条流程写成一个生成器（协程），每 yield 一次 = 等一帧。
import { PARAMS, MODEL_OF, FAMILY_OF } from './params.mjs';
import { L, route, roomAt, pathLen } from './layout.mjs';

export const STATUSES = ['backlog', 'plan', 'confirm', 'queued', 'todo', 'in_progress', 'in_review', 'iterate', 'merging', 'done'];
export const SPEC_ROLES = ['fe_opus', 'logic_astra', 'senior_astra', 'fix_sol'];
export const SCOUTS = ['scout_haiku', 'scout_sonnet', 'scout_luna'];
export const COL_ROLES = ['planner', 'qa', 'artist', 'server'];
export const CHANNELS = ['claude', 'codex', 'gemini'];
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
export { MODEL_OF, FAMILY_OF };

export function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// opt.content：content.zh.json（用到 asks 的 from/needPlay/points/media 和 shelves 的 who）
export function createSim(opt = {}) {
  const P = { ...PARAMS, ...(opt.params || {}) };
  const content = opt.content || {};
  const rnd = mulberry32(opt.seed ?? 7);
  const rr = (a, b) => a + (b - a) * rnd();
  const ri = ([a, b]) => a + Math.floor(rnd() * (b - a + 1));
  const pick = arr => arr[Math.floor(rnd() * arr.length)];
  const shuffle = arr => { const x = arr.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
  const S = {
    P, t: 0, dt: 0, tickets: [], bundles: [], reqs: [], actors: [], procs: [], fx: [], log: [],
    slots: Array(P.slots).fill(null), qS: [], qML: [], trays: { confirm: [], review: [], merge: [], env: [] },
    inbox: [], gateQ: [], crewQ: [], shelf: 0, shelfTotal: 0, bundle: null, master: 0, doneCount: 0, flawedN: 0,
    slotBranch: Array(P.slots).fill('dev'), wt: Array(P.wtN).fill(null),     // R6b 每个工位检出的分支；R6a 工作树小桌上是哪张单
    day: 0, weekday: 0, week: 1,                           // R20 周历：开局是周一
    humanOn: true, humanItem: null, effort: opt.effort || 'normal', effortAt: 0, decisions: [],
    auto: !!opt.auto, lastAuto: (opt.firstAuto ?? 2) - P.pace.base, autoJit: 1, pace: { every: P.pace.base, paused: false },
    groups: [], tid: 0, bid: 0, seq: 0, toast: null,
    quota: { ch: {}, model: {} }, tokens: {}, humanBusyT: 0, walkT: 0, workT: 0,
    realT: 0,                                                                // 真实经过的秒数（不随倍速变），自动用重置卡按它算
  };
  for (const c of CHANNELS) S.quota.ch[c] = { cap: P.quotaCh[c], left: P.quotaCh[c], emptyAt: null };
  for (const [m, c] of Object.entries(FAMILY_OF)) { const cap = P.quotaCh[c] * P.quotaModelShare; S.quota.model[m] = { cap, left: cap }; S.tokens[m] = 0; }
  Object.defineProperty(S, 'queue', { get: () => [...S.qS, ...S.qML], enumerable: true }); // 两条队合起来看
  const A = {}, Q = {};
  const fx = (k, o, extra) => S.fx.push({ k, x: o.x, y: o.y, a: o.id, t: S.t, ...extra });
  // 日志只给测试和排查用，画面不读。页面挂着不关时它会一直涨，所以页面那边传 logCap：攒到两倍就只留最近的 logCap 条。测试不传，全留。
  const log = e => { S.log.push({ t: S.t, ...e }); if (opt.logCap && S.log.length > opt.logCap * 2) S.log.splice(0, S.log.length - opt.logCap); };

  // ---------- 角色 ----------
  function actor(id, role, pos, o = {}) {
    const a = { id, role, x: pos.x, y: pos.y, home: { x: pos.x, y: pos.y }, path: [], speed: P.walk * (o.sp || 1), act: null, prog: 0, tk: null,
      busy: false, stuck: false, clone: false, face: 1, born: S.t, idleSince: 0, model: MODEL_OF[role] || null, ...o };
    S.actors.push(a); A[id] = a; return a;
  }
  L.groups.forEach((g, gi) => {
    const cols = COL_ROLES.map((r, k) => actor(`col${gi}${k}`, r, g.seats[k], { noStick: true, group: gi, look: gi * 4 + k, seated: true, desk: k }));
    const bot = actor('bot' + gi, 'bugbot', g.bot, { group: gi, sp: 1.2 });
    S.groups.push({ cols, bot });
  });
  actor('gate', 'gate', L.gate.home, { noStick: true, sp: 1.4 });
  actor('lead', 'lead', L.plan.seats[0], { seat: 0, sp: 1.2 });
  actor('mika', 'mika', L.plan.boardFront, { sp: 0.6 });
  SCOUTS.forEach((r, i) => actor(r, r, L.data.spots[i], { sp: r === 'scout_haiku' ? 1.3 : 1 }));
  ['fe_sonnet', ...SPEC_ROLES].forEach((r, i) => actor(r, r, L.corridorSpots[i]));
  actor('play', 'play', L.lab.spots[0], { sp: 2.0 });
  actor('review', 'review', L.review.home);
  actor('merge', 'merge', L.dock.home);
  actor('advisor_plan', 'advisor_plan', L.plan.advisors[0]);
  actor('advisor_copy', 'advisor_copy', L.plan.advisors[1]);
  actor('expert', 'expert', L.plan.expertSeat, { sp: 0.9 });               // R28 专家-Fable 平时坐在方案室自己的位子上
  actor('human', 'human', L.human.chair, { noStick: true, seated: true, sp: 1 });
  actor('dog', 'dog', L.dogLoop[0], { noStick: true });
  actor('cat', 'cat', L.catLoop[0], { noStick: true });
  if (opt.extras !== false) actor('bench', 'bench', L.lounge.benchSign, { noStick: true, decor: true }); // P2：只摆着（就是休息角那条替补席长凳）
  A.dog.speed = pathLen(L.dogLoop[0], [...L.dogLoop.slice(1), L.dogLoop[0]]) / P.dogLoop;
  A.cat.speed = pathLen(L.catLoop[0], [...L.catLoop.slice(1), L.catLoop[0]]) / P.catLoop;

  // ---------- 额度（R22）和 token（R23） ----------
  const famOf = a => a.model ? FAMILY_OF[a.model] : null;
  const isDown = a => !!a.model && (S.quota.model[a.model].left <= 0 || S.quota.ch[famOf(a)].left <= 0);
  function resetQuota(ch, auto) {
    const c = S.quota.ch[ch]; c.left = c.cap; c.emptyAt = null;
    for (const [m, f] of Object.entries(FAMILY_OF)) if (f === ch) S.quota.model[m].left = S.quota.model[m].cap;
    log({ k: 'quotaReset', ch, auto: !!auto }); if (auto) S.toast = { k: 'autoUsed', ch, t: S.t };
  }
  function burn(h) {
    for (const a of S.actors) {
      a.down = isDown(a);
      if (!a.model || !a.act || a.stuck || a.down) continue;
      const amt = P.burn[a.model] * h, mq = S.quota.model[a.model], cq = S.quota.ch[famOf(a)];
      const used = Math.min(amt, mq.left, cq.left);
      mq.left -= used; cq.left -= used; S.tokens[a.model] += used;
    }
    for (const ch of CHANNELS) {
      const c = S.quota.ch[ch], modelEmpty = Object.entries(FAMILY_OF).some(([m, f]) => f === ch && S.quota.model[m].left <= 0);
      if (c.left <= 0 || modelEmpty) { if (c.emptyAt === null) { c.emptyAt = S.realT; log({ k: 'quotaEmpty', ch, channel: c.left <= 0 }); } else if (S.realT - c.emptyAt >= P.autoReset - 1e-9) resetQuota(ch, true); }
      else c.emptyAt = null;
    }
  }
  function tokenTotals() {
    const fam = {}; let total = 0;
    for (const [m, v] of Object.entries(S.tokens)) { const f = FAMILY_OF[m]; fam[f] = (fam[f] || 0) + v; total += v; }
    return { model: { ...S.tokens }, family: fam, total };
  }

  // ---------- 分身池：每个岗位同时最多 cap 个在干活（含本体） ----------
  const capOf = role => role.startsWith('bot') ? P.botCap : (P.caps[role] || 1);
  const inst = role => S.actors.filter(a => a.id === role || a.base === role);
  const busyN = role => inst(role).filter(a => a.busy).length;
  // R25 就近待命：干完活留在自己常干活的地方
  function standby(a) {
    const r = a.base || a.id, k = inst(r).indexOf(a);
    if (r.startsWith('bot')) return { x: L.groups[A[r].group].bot.x - (k % 3) * 0.7, y: L.groups[A[r].group].bot.y - Math.floor(k / 3) * 0.6 };
    if (r === 'lead') return L.plan.seats[a.seat || 0];
    if (SCOUTS.includes(r)) return L.data.spots[(SCOUTS.indexOf(r) + k) % L.data.spots.length];
    if (r === 'fe_sonnet' || SPEC_ROLES.includes(r)) { const n = (['fe_sonnet', ...SPEC_ROLES].indexOf(r) + k * 2) % L.corridorSpots.length; return L.corridorSpots[n]; }
    if (r === 'play') return L.lab.spots[k % L.lab.spots.length];
    if (r === 'review') return L.review.spots[k % L.review.spots.length];
    if (r === 'merge') return L.dock.spots[k % L.dock.spots.length];
    if (r.startsWith('advisor')) return L.plan.advisors[r === 'advisor_plan' ? 0 : 1];
    if (r === 'expert') return k ? { x: L.plan.expertSeat.x - 0.8, y: L.plan.expertSeat.y + 0.4 } : L.plan.expertSeat;
    return a.home;
  }
  function claim(role) {
    const m = A[role];
    let a = (!m.busy && !m.stuck) ? m : inst(role).find(x => x.clone && !x.busy);
    if (!a) {
      const o = {};
      if (role === 'lead') { const used = inst('lead').map(x => x.seat); o.seat = [1, 2, 3].find(s => !used.includes(s)) ?? 1; }
      // 分身的字母：这个岗位在场的分身里没人用的、最靠前的那个；在场期间不变，收起来以后空出来（名牌写「原名-a」）
      const used = new Set(inst(role).filter(x => x.clone).map(x => x.letter));
      let li = 0; while (used.has(LETTERS[li])) li++;
      a = actor(`${role}~${++S.seq}`, m.role, o.seat ? L.plan.seats[o.seat] : standby(m), { clone: true, base: role, group: m.group, letter: LETTERS[li], ...o });
      a.speed = m.speed;
    }
    a.busy = true; a.atLounge = false; a.toLounge = false; a.loungeSpot = null; return a;
  }
  function* take(role, prio = 0) { // prio 高的插到前面（同级先到先得）
    const q = Q[role] || (Q[role] = []), tok = { prio };
    const at = q.findIndex(x => x.prio < prio); if (at < 0) q.push(tok); else q.splice(at, 0, tok);
    yield* until(() => q[0] === tok && busyN(role) < capOf(role));
    q.shift(); return claim(role);
  }
  function* takeCrew(roles) { // 施工的几个人一起到齐才开工，免得互相占着等
    const tok = {}; S.crewQ.push(tok);
    yield* until(() => S.crewQ[0] === tok && roles.every(r => busyN(r) < capOf(r) && !(Q[r] && Q[r].length)));
    S.crewQ.shift(); return roles.map(claim);
  }
  function despawn(a) { const i = S.actors.indexOf(a); if (i >= 0) S.actors.splice(i, 1); delete A[a.id]; }
  function release(a) {
    a.busy = false; a.act = null; a.prog = 0; a.tk = null; a.at = null; a.idleSince = S.t;
    a.path = route(a, standby(a)); log({ k: 'idle', a: a.id });
  }
  // 休息角的空位：先看这个岗位常坐的那个，再按「坐的先、站的后」找；都满了返回 null
  function loungeSpot(a) {
    const LG = L.lounge, taken = new Set(S.actors.filter(x => x !== a && (x.atLounge || x.toLounge) && x.loungeSpot != null).map(x => x.loungeSpot));
    const pref = LG.seats[a.role];
    for (const i of [...(pref != null ? [pref] : []), ...LG.spots.keys()]) if (!taken.has(i)) return i;
    return null;
  }
  // 空闲满 40 秒才去休息角（分身到门口就收起来）；本体去自己的位子，八个位子都满了就留在岗位上，过会儿再看
  function idleCheck() {
    for (const a of S.actors) {
      if (a.busy || a.act || a.toLounge || a.atLounge || !a.model || a.role === 'mika' || a.role === 'bugbot' || a.role.startsWith('advisor') || a.role === 'expert') continue;
      if (S.t - a.idleSince < P.idleToLounge - 1e-9 || a.path.length) continue;
      const k = a.clone ? null : loungeSpot(a);
      if (!a.clone && k === null) continue;
      a.toLounge = true; a.loungeSpot = k; log({ k: 'toLounge', a: a.id, idle: S.t - a.idleSince, spot: k });
      run((function* () {
        // 协程下一步才开始跑：这一帧里人已经被派了活（claim 清了 toLounge），就别再去休息角，
        // 不然这里设的路线会盖掉去干活的路线，人走到休息角，在那里干起活来（原来在门口合并、写审核汇总）
        if (a.busy || !a.toLounge) return;
        const seat = k !== null ? L.lounge.spots[k] : L.lounge.door;
        yield* walk(a, seat);
        if (a.busy) return;
        a.toLounge = false; a.atLounge = true;
        if (a.clone) despawn(a);
      })());
    }
  }

  // ---------- 协程 ----------
  const run = g => { S.procs.push(g); return g; };
  function* sleep(s) { const e = S.t + s - 1e-9; while (S.t < e) yield; }
  function* until(f) { while (!f()) yield; }
  function* walk(a, to) { a.path = route(a, to); while (a.path.length) yield; }
  function* walkWhile(a, to, ok) { a.path = route(a, to); while (a.path.length) { if (!ok()) { a.path = []; return false; } yield; } return true; }
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function* all(gs) { let live = gs; while (live.length) { live = live.filter(g => !g.next().done); if (live.length) yield; } }
  function touch(o, a) { const r = a.base ? A[a.base]?.role || a.role : a.role; if (o.by && !o.by.includes(r)) o.by.push(r); }
  // 「正在做」的一步：开始时可能卡住；卡住或没额度时进度不走。at：在哪个台子或货架
  function* work(a, act, dur, o, at) {
    a.act = act; a.prog = 0; a.tk = o ? o.id : null; a.at = at || null; if (o) touch(o, a);
    if (!a.noStick && rnd() < P.stuckP) { a.stuck = true; a.stuckAt = S.t; log({ k: 'stuck', a: a.id }); }
    let done = 0;
    while (done < dur - 1e-9) {
      yield;
      if (a.stuck) { if (S.t - a.stuckAt >= P.stuckMax - 1e-9) wake(a, 'self'); else continue; }
      if (a.down) continue;
      done += S.dt; a.prog = Math.min(1, done / dur);
      if (o && a.buildClock === o.id) o.buildSpent = (o.buildSpent || 0) + S.dt;   // T52：施工实际花了多久
    }
    a.act = null; a.prog = 0; a.tk = null; a.at = null;
  }
  function wake(a, by) { if (!a.stuck) return; a.stuck = false; fx('woken', a); log({ k: 'wake', a: a.id, by }); }
  function* handoff(a, b, o) {
    a.face = b.x >= a.x ? 1 : -1; b.face = -a.face;
    yield* sleep(P.handoff * 0.4); o.loc = { k: 'actor', a: b.id }; touch(o, b); yield* sleep(P.handoff * 0.6);
  }
  const leads = () => inst('lead');
  const nearLead = a => leads().filter(l => Math.hypot(l.x - a.x, l.y - a.y) < 4.5).sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y))[0];

  // ---------- 单子 ----------
  function setStatus(o, s) { o.status = s; o.hist.push(s); log({ k: 'status', id: o.id, s }); }
  function spawn(size, g, extra = {}) {
    if (g == null) g = Math.floor(rnd() * 3);
    const list = (content.asks || {})[size] || [];
    const ai = extra.ask ?? (list.length ? Math.floor(rnd() * list.length) : 0), ask = list[ai] || {};
    const from = extra.from || ask.from || pick(COL_ROLES), col = S.groups[g].cols[COL_ROLES.indexOf(from)];
    const t = { id: ++S.tid, size, group: g, col: col.id, from, ask: ai, status: null, hist: [], loc: { k: 'col', a: col.id },
      x: col.x, y: col.y, z: 2.9, fly: null, by: [from], reviews: 0, revises: 0, planRejects: 0, bounces: 0, briefs: 0, skip: 0, slot: -1, t0: S.t,
      needPlay: ask.needPlay ?? (size !== 'S' || rnd() < 0.5), points: ask.points ?? 3, media: ask.media || [{ type: 'shot' }], roles: null, sized: false, report: null,
      planFlaw: false, planEscaped: false, delivFlaw: false, flawed: false, follow: !!extra.follow };
    S.tickets.push(t); run(flow(t)); log({ k: 'spawn', id: t.id, size, from, manual: !!extra.manual }); return t;
  }
  function locPos(o) {
    const l = o.loc;
    switch (l.k) {
      case 'col': { const a = A[l.a]; const i = S.tickets.filter(x => x.loc.k === 'col' && x.loc.a === l.a).indexOf(o); return { x: a.x + 0.3 + Math.max(0, i) * 0.35, y: a.y + 0.01, z: 2.4 + Math.max(0, i) * 0.15 }; }
      case 'actor': { const a = A[l.a]; if (!a) return o; return { x: a.x, y: a.y + 0.02, z: 2.35 + (o.bundle ? 0.2 : 0) + (o.stack || 0) * 0.32 }; }
      case 'inbox': { const i = Math.max(0, S.inbox.indexOf(o)); return { x: L.plan.inbox.x, y: L.plan.inbox.y, z: 0.75 + i * 0.1 }; }
      case 'queue': { const s = o.size === 'S', i = Math.max(0, (s ? S.qS : S.qML).indexOf(o)); return L.queue.spot(s ? 0 : 1, i); }
      case 'slot': return L.slots[l.i].tspot;
      case 'tray': { const i = Math.max(0, S.trays[l.tray].indexOf(o)); const b = L.human.trays[l.tray]; return { x: b.x, y: b.y, z: 0.7 + i * 0.13 }; }
      case 'archive': return { x: (L.archive.cab.x0 + L.archive.cab.x1) / 2, y: L.archive.cab.y0 + 0.4, z: 1.6 };
      case 'receipt': return L.receipt.slot;
      case 'master': return { x: L.master.inside.x, y: L.master.inside.y, z: 0.4 };
      default: return l;
    }
  }
  function locPosOf(l, o) { const save = o.loc; o.loc = l; const r = locPos(o); o.loc = save; return { ...r }; }
  // 东西飞到 then：不给 P.drone 时照旧走一道抛物线（dur 秒、顶高 h）。
  // 给了 P.drone、水平距离又不短于 P.drone.min 格时改成无人机航线，时长 = 赶到抓起 + 距离 ÷ 速度 + 放下，dur、h 不用。
  function fly(o, then, dur = 0.9, h = 1.6) {
    const to = locPosOf(then, o), D = P.drone;
    const f = { x0: o.x, y0: o.y, z0: o.z, x1: to.x, y1: to.y, z1: to.z, t0: S.t, dur, h };
    if (D) {
      const d = Math.hypot(f.x1 - f.x0, f.y1 - f.y0);
      if (d >= D.min - 1e-9) { f.drone = { pick: D.pick, carry: d / D.speed, drop: D.drop, zc: Math.max(D.z, f.z0, f.z1), d }; f.dur = D.pick + d / D.speed + D.drop; f.h = 0; }
    }
    o.fly = f; o.then = then;
  }
  const ease = v => v * v * (3 - 2 * v);
  // 无人机航线上某一时刻东西在哪：抓起前原地不动；载着飞时水平匀一点地走（起落稍缓），高度先升到 zc、平飞、再降；放下时停在终点
  function droneAt(f, el) {
    const g = f.drone;
    if (el < g.pick) return [f.x0, f.y0, f.z0];
    const v = Math.min(1, (el - g.pick) / g.carry);
    if (v >= 1) return [f.x1, f.y1, f.z1];
    const s = 0.5 * v + 0.5 * ease(v), r = Math.min(0.4, Math.max(0.2, 0.3 / g.carry));
    const z = v < 0.5 ? f.z0 + (g.zc - f.z0) * ease(Math.min(1, v / r)) : f.z1 + (g.zc - f.z1) * ease(Math.min(1, (1 - v) / r));
    return [f.x0 + (f.x1 - f.x0) * s, f.y0 + (f.y1 - f.y0) * s, z];
  }
  function updItem(o, h) {
    if (o.fly) {
      const f = o.fly, u = Math.min(1, (S.t - f.t0) / f.dur);
      if (f.drone) [o.x, o.y, o.z] = u >= 1 ? [f.x1, f.y1, f.z1] : droneAt(f, S.t - f.t0);
      else { o.x = f.x0 + (f.x1 - f.x0) * u; o.y = f.y0 + (f.y1 - f.y0) * u; o.z = f.z0 + (f.z1 - f.z0) * u + f.h * 4 * u * (1 - u); }
      if (u >= 1) { o.fly = null; o.loc = o.then; }
      return;
    }
    const q = locPos(o), k = Math.min(1, h * 9);
    o.x += (q.x - o.x) * k; o.y += (q.y - o.y) * k; o.z += ((q.z ?? 1) - o.z) * k;
  }
  const trayOf = o => Object.keys(S.trays).find(k => S.trays[k].includes(o)) || null;
  function toTray(o, tray) { o.trayAt = S.t; o.catted = false; S.trays[tray].push(o); fly(o, { k: 'tray', tray }, 1.1, 1.8); log({ k: 'tray', id: o.id, tray, bundle: !!o.bundle }); }
  // 人先看哪一件：周四的合并请求到了就先看它（进主干是一周的头等事，拖到下周就看不出「周四统一进主干」了），其余先到先得
  function nextItem() {
    let best = null;
    if (P.mergeFirst) for (const o of S.trays.merge) if (!o.fly && (!best || o.trayAt < best.trayAt)) best = o;
    if (best) return best;
    for (const k in S.trays) for (const o of S.trays[k]) if (!o.fly && (!best || o.trayAt < best.trayAt)) best = o;
    return best;
  }

  // ---------- 工位与排队 ----------
  // R6：排队分两条。小单专线：同一时间只有 1 个工位做小单；中单、大单用其余工位，先到先得。
  // R6b：每个工位记着检出的分支（小单都用开发分支，中单大单各用自己的任务分支）；分支对得上的先上、先挑。
  const sBusy = () => S.slots.filter(x => x && x.size === 'S').length;
  const branchOf = t => t.size === 'S' ? 'dev' : 't' + t.id;
  function pickFree(t) {
    const free = [0, 1, 2, 3].filter(i => i < S.slots.length && !S.slots[i]);  // 离排队区近的先用
    return free.find(i => S.slotBranch[i] === branchOf(t)) ?? free[0] ?? -1;
  }
  function dispatch(self) {
    for (;;) {
      const free = [0, 1, 2, 3].filter(i => i < S.slots.length && !S.slots[i]);
      if (!free.length) return;
      let h = null, over = false, same = false;
      const busy = sBusy(), qs = S.qS.length, qm = S.qML.length;
      if (qs && busy === 0) h = S.qS.shift();                                 // 没有小单在做：小单先拿
      else {
        const m = S.qML.find(t => free.some(i => S.slotBranch[i] === branchOf(t)));   // 同分支的中单大单先上
        if (m) { h = m; S.qML.splice(S.qML.indexOf(m), 1); same = true; }
        else if (qm) h = S.qML.shift();
        else if (qs && S.t - S.qS[0].qAt >= P.overflowWait - 1e-9) { h = S.qS.shift(); over = true; } // 溢出
      }
      if (!h) return;
      const i = pickFree(h), prev = h.lastSlot ?? -1;
      const prevOk = prev >= 0 && free.includes(prev) && S.slotBranch[prev] === branchOf(h);
      const sameAvail = !(qs && busy === 0) && (same || S.qML.some(t => free.some(f => S.slotBranch[f] === branchOf(t))));
      S.slots[i] = h; h.slot = i; h.lastSlot = i; h.overflow = over;
      log({ k: 'claim', id: h.id, i, size: h.size, overflow: over, wait: S.t - h.qAt, qs, qm, busy, same: S.slotBranch[i] === branchOf(h), jump: same, prev, prevOk, sameAvail });
      if (h !== self) {
        if (!h.wtActive) h.loc = { k: 'pt', x: h.x, y: h.y, z: h.z };
        log({ k: 'dequeue', id: h.id, i, wait: S.t - h.qAt });
        if (h.status === 'queued') setStatus(h, 'todo');
      }
    }
  }
  function reserve(t) {
    t.qAt = S.t; (t.size === 'S' ? S.qS : S.qML).push(t);
    dispatch(t);
    if (t.slot >= 0) return t.slot;
    log({ k: 'enqueue', id: t.id, lane: t.size === 'S' ? 'S' : 'ML' });
    return -1;
  }
  function releaseSlot(t) {
    const i = t.slot; S.slots[i] = null; t.slot = -1; log({ k: 'free', id: t.id, i, size: t.size });
    dispatch(null);
  }
  // 单子先进排队区（主程或人的工位直接递过去），拿到工位后由开工的第一个专员顺路从排队区取走、带进工位；
  // 同时其余专员、试玩、审查就从各自待命的地方出发（job），不等单到了再动身。
  function* toSlot(t, job) {
    const got = reserve(t) >= 0;
    if (got) { if (t.status === 'plan') setStatus(t, 'in_progress'); }
    else if (t.status !== 'iterate') setStatus(t, 'queued');
    // R6a 先写再等：中单大单头一回没占到工位，按概率判定「能先写」，有空的工作树小桌就先在小桌开工
    let wt = -1;
    if (!got && t.status === 'queued' && !t.wtTried && t.size !== 'S') { t.wtTried = true; if (rnd() < P.wtP[t.size]) wt = S.wt.indexOf(null); }
    if (wt >= 0) { S.wt[wt] = t; t.wtActive = true; fly(t, { k: 'pt', ...L.queue.wt[wt].spot }, 1.0, 1.8); run(wtFlow(t, wt)); }
    else {
      if (got) t.loc = { k: 'pt', ...L.queue.pick };
      fly(t, got ? { k: 'pt', ...L.queue.pick } : { k: 'queue' }, 1.0, 1.8);
    }
    yield* until(() => t.slot >= 0 && !t.fly && !t.wtActive);
    if (t.loc.k !== 'slot') t.loc = { k: 'pt', ...L.queue.pick };
    yield* job(t);
  }
  // R6a 工作树：施工专员在小桌上照常写；写完单子回排队区等工位实测；写到一半轮到工位，就带着单进工位把剩下的写完
  function* wtFlow(t, k) {
    const tb = L.queue.wt[k], d = P.build[t.size];
    if (!t.roles) t.roles = shuffle(SPEC_ROLES).slice(0, P.crew[t.size]);
    const quit = () => { S.wt[k] = null; t.wtActive = false; };
    const ws = yield* takeCrew(t.roles);
    if (t.slot >= 0) { ws.forEach(release); quit(); return; }                 // 人还没到齐就轮到工位了：照常进工位施工
    setStatus(t, 'in_progress'); log({ k: 'wtStart', id: t.id, table: k });
    yield* all(ws.map((w, i) => (function* () { yield* walk(w, tb.stands[i]); w.face = -1; })()));
    if (P.drone) yield* until(() => !t.fly);                                 // 无人机送单比人走得慢时，等单子落到小桌上再开工
    t.wtDone = t.wtDone || 0;
    for (const w of ws) { w.act = 'worktree'; w.tk = t.id; w.at = 'worktree:' + k; touch(t, w); if (rnd() < P.stuckP) { w.stuck = true; w.stuckAt = S.t; log({ k: 'stuck', a: w.id }); } }
    while (t.wtDone < d - 1e-9 && t.slot < 0) {
      yield;
      let hold = false;
      for (const w of ws) if (w.stuck) { if (S.t - w.stuckAt >= P.stuckMax - 1e-9) wake(w, 'self'); else hold = true; }
      if (hold || ws.some(w => w.down)) continue;
      t.wtDone += S.dt; t.buildSpent = (t.buildSpent || 0) + S.dt; ws.forEach(w => { w.prog = Math.min(1, t.wtDone / d); });
    }
    ws.forEach(w => { w.act = null; w.prog = 0; w.at = null; });
    if (t.wtDone >= d - 1e-9) {                                               // 写完了
      t.coded = 'wt'; t.codeReady = true; log({ k: 'wtDone', id: t.id }); fx('ready', ws[0], { id: t.id });
      ws.forEach(release); S.wt[k] = null;
      if (t.slot < 0) { setStatus(t, 'queued'); fly(t, { k: 'queue' }, 0.8, 1.2); yield* until(() => !t.fly); }
      t.wtActive = false; return;
    }
    // 写到一半轮到工位：带着单进工位，把剩下的写完，已写的进度不丢
    log({ k: 'wtMove', id: t.id, done: t.wtDone, i: t.slot }); S.wt[k] = null;
    const sl = L.slots[t.slot];
    t.loc = { k: 'actor', a: ws[0].id };
    yield* all(ws.map((w, i) => (function* () { yield* walk(w, sl.seats[i]); w.face = 1; })()));
    yield* branchCheck(t, ws[0]);
    t.loc = { k: 'slot', i: t.slot }; log({ k: 'inSlot', id: t.id, i: t.slot });
    const left = d - t.wtDone;
    ws[0].buildClock = t.id;
    yield* all(ws.map(w => work(w, 'coding', left, t, 'desk')));
    ws.forEach(w => { w.buildClock = null; });
    t.coded = 'slot'; ws.forEach(release); t.wtActive = false;
  }
  // R6b 进了工位先看分支：对得上不用切（门楣闪一下），对不上先切
  function* branchCheck(t, w) {
    const i = t.slot, br = branchOf(t);
    if (S.slotBranch[i] === br) { fx('sameBranch', L.slots[i].lamp, { i }); log({ k: 'sameBranch', id: t.id, i }); return; }
    yield* work(w, 'switchBranch', P.switchBranch, t, 'desk');
    S.slotBranch[i] = br; log({ k: 'switchBranch', id: t.id, i, br });
  }
  function* fetchTicket(t, w) {                                              // 第一个专员去排队区取单
    yield* walk(w, L.queue.lead); w.face = -1;
    yield* until(() => !t.fly);
    t.loc = { k: 'actor', a: w.id }; touch(t, w);
    yield* walk(w, L.slots[t.slot].seats[0]); w.face = 1;
    if (t.status === 'todo') setStatus(t, 'in_progress');
    yield* branchCheck(t, w);                                                // 先切好分支，单子才放上桌、其余专员才开工
    t.loc = { k: 'slot', i: t.slot }; log({ k: 'inSlot', id: t.id, i: t.slot });
  }

  // ---------- 流程 ----------
  const talkSpot = (col, k = 0) => { const s = L.groups[col.group].talk[col.desk]; return { x: s.x + (k % 2) * 0.5, y: s.y + Math.floor(k / 2) * 0.4 }; };
  function* flow(t) {
    const col = A[t.col];
    const bot = yield* take('bot' + t.group);                                // R1：每群最多 3 个 Bugbot 同时忙
    yield* walk(bot, talkSpot(col, inst('bot' + t.group).indexOf(bot))); bot.face = -1;
    yield* work(bot, 'noting', 1, t);
    t.loc = { k: 'actor', a: bot.id }; touch(t, bot);                        // 撕下单子
    yield* work(bot, 'investigating', rr(P.ask[0], P.ask[1]) - 1, t);
    yield* walk(bot, L.groups[t.group].win); bot.face = 1;
    yield* work(bot, 'tossing', 0.4, t);
    const d = Math.hypot(L.gate.inlet.x - bot.x, L.gate.inlet.y - bot.y);
    fly(t, { k: 'pt', ...L.gate.inlet }, 0.7 + d * 0.05, 1.6 + d * 0.08);    // 抛进投递口
    release(bot);
    yield* until(() => !t.fly);
    S.gateQ.push(t);                                                         // R2：交给门卫（gateLoop）
    yield* until(() => t.loc.k === 'inbox');
    yield* planStep(t, null);
  }
  function* gateLoop() {
    const gate = A.gate;
    for (;;) {
      yield* until(() => S.gateQ.length);
      gate.busy = true;
      yield* walk(gate, L.gate.pick); gate.face = -1;
      const batch = S.gateQ.splice(0, P.gateBatch);
      batch.forEach((t, i) => { t.loc = { k: 'actor', a: gate.id }; t.stack = i; touch(t, gate); });
      for (const t of batch) { yield* work(gate, 'checking', P.gate, t); setStatus(t, 'plan'); fx('stamp', gate); }
      yield* walk(gate, L.plan.front);
      const lead = nearLead(gate);
      for (const [i, t] of batch.entries()) {
        if (lead && i === 0) yield* handoff(gate, lead, t); else yield* sleep(0.15);
        t.loc = { k: 'inbox' }; t.stack = 0; S.inbox.push(t);
      }
      release(gate);
      yield* until(() => S.gateQ.length || !gate.path.length);
    }
  }
  const shelvesOf = role => Object.keys(L.data.shelves).filter(k => !content.shelves || (content.shelves[k]?.who || []).includes(role));
  function* scoutRun(t, role) {                                              // R5：侦察兵在资料室翻它管的货架
    const a = yield* take(role);
    const ks = shuffle(shelvesOf(role)).slice(0, ri(P.scoutShelves));
    for (const sk of ks) {
      yield* walk(a, L.data.shelves[sk].stand); a.face = 1;
      yield* work(a, 'scouting', rr(P.scoutT[0], P.scoutT[1]), t, 'shelf:' + sk);
      log({ k: 'scout', id: t.id, role, shelf: sk }); fx('shelf', a, { shelf: sk });
    }
    yield* walk(a, { x: L.plan.front.x - 1.6, y: L.plan.front.y + 0.4 });
    yield* work(a, 'briefing', 0.6, t);
    t.briefs++; log({ k: 'brief', id: t.id, role }); fx('brief', a);
    release(a);
  }
  function* adviseRun(t) {                                                   // R5：L 单请方案军师给对照意见
    const a = yield* take('advisor_plan');
    yield* work(a, 'advise', P.advise, t);
    log({ k: 'advise', id: t.id }); release(a);
  }
  // R28 人点名请专家-Fable：专家到评选桌出一份方案，主程同时比方案；评完盖「推荐」
  function* expertPick(t, lead) {
    fx('say', A.human, { key: 'expertCall', id: t.id }); log({ k: 'expertCall', id: t.id });
    const ex = yield* take('expert');
    yield* all([
      (function* () { yield* walk(ex, L.plan.pickExpert); ex.face = -1; yield* until(() => dist(lead, L.plan.pickLead) < 0.05); yield* work(ex, 'expertPick', P.expertT, t, 'picktable'); })(),
      (function* () { yield* walk(lead, L.plan.pickLead); lead.face = 1; t.loc = { k: 'pt', x: (L.plan.picktable.x0 + L.plan.picktable.x1) / 2, y: L.plan.picktable.y0 + 0.3, z: 0.95 }; yield* until(() => dist(ex, L.plan.pickExpert) < 0.05); yield* work(lead, 'pickPlan', P.expertT, t, 'picktable'); })(),
    ]);
    t.expert = true; fx('pick', ex, { id: t.id }); log({ k: 'expert', id: t.id });
    release(ex);
    yield* walk(lead, L.plan.seats[lead.seat || 0]); lead.face = 1;
    t.loc = { k: 'actor', a: lead.id };
  }
  function* planStep(t, pickAt) {                                            // R3～R5
    let lead = yield* take('lead');
    if (pickAt) { yield* walk(lead, pickAt); yield* until(() => !t.fly); t.loc = { k: 'actor', a: lead.id }; touch(t, lead); }
    const seat = () => L.plan.seats[lead.seat || 0];
    yield* walk(lead, seat()); lead.face = 1;
    const ib = S.inbox.indexOf(t); if (ib >= 0) S.inbox.splice(ib, 1);
    t.loc = { k: 'actor', a: lead.id }; touch(t, lead);
    if (!t.sized) { yield* work(lead, 'sizing', P.size, t); t.sized = true; fx('size', lead, { size: t.size, id: t.id }); }
    if (t.size !== 'S' && !t.scouted) {
      t.scouted = true;
      const jobs = [];
      if (rnd() < P.scoutP[t.size]) jobs.push(...shuffle(SCOUTS).slice(0, ri(P.scoutN[t.size])).map(r => scoutRun(t, r)));
      if (t.size === 'L') jobs.push(adviseRun(t));
      if (jobs.length) {
        t.loc = { k: 'pt', x: seat().x, y: L.plan.desk.y1 - 0.15, z: 1.0 };
        release(lead);
        yield* all(jobs);
        lead = yield* take('lead', 1); yield* walk(lead, seat()); lead.face = 1;
        t.loc = { k: 'actor', a: lead.id }; touch(t, lead);
      }
      // R28 人在班时，大单有一半被他点名请专家一起评方案（不占他处理件的时间）
      if (t.size === 'L' && S.humanOn && rnd() < P.expertCallP) yield* expertPick(t, lead);
    }
    log({ k: 'planStart', id: t.id });
    yield* work(lead, t.planRejects ? 'rewritePlan' : 'planning', P.plan[t.size], t);
    t.planFlaw = rnd() < P.planFlaw[t.size] * P.reworkHalve ** t.planRejects * (t.expert ? P.expertHalve : 1); // R16 方案隐患，重写后减半；R28 专家评过再减半
    release(lead);
    if (t.size === 'S') { lead.face = 1; yield* toSlot(t, slotFlow); return; }
    setStatus(t, 'confirm'); toTray(t, 'confirm');
  }
  function* build(t, f, act) {                                               // R8
    if (!t.roles) t.roles = t.size === 'S' ? ['fe_sonnet'] : shuffle(SPEC_ROLES).slice(0, P.crew[t.size]);
    if (act === 'coding' && t.coded === 'slot') { t.coded = 'used'; return; }          // R6a 已经在工位里写完了
    if (act === 'coding' && t.coded === 'wt') {                                         // R6a 工作树里写好的：搬进工位编译，不再施工
      t.coded = 'used';
      const [w] = yield* takeCrew([t.roles[0]]);
      if (t.loc.k !== 'slot') yield* fetchTicket(t, w);
      yield* work(w, 'compile', P.compile, t, 'desk'); log({ k: 'compile', id: t.id });
      release(w); return;
    }
    const ws = yield* takeCrew(t.roles), d = P.build[t.size] * f, sl = L.slots[t.slot];
    log({ k: 'build', id: t.id, act, iter: !!(t.iterList && act === 'coding') });
    if (act === 'coding' && !t.iterList) ws[0].buildClock = t.id;                    // 施工计时只看第一个专员
    yield* all([...ws.map((w, k) => (function* () {
      if (k === 0 && t.loc.k !== 'slot') yield* fetchTicket(t, w);
      else { yield* walk(w, sl.seats[k]); w.face = 1; }
      yield* until(() => t.loc.k === 'slot');                                // 单还在路上，先在工位等
      yield* work(w, act, d * 0.75, t, 'desk');
      yield* work(w, 'static', d * 0.25, t, 'desk');
    })()), ...(t.iterList && act === 'coding' ? [iterTick(t, ws[0])] : [])]);
    ws.forEach(w => { w.buildClock = null; });
    ws.forEach(release);
  }
  // R16 验收列表：专员改完一条打一个勾
  function* iterTick(t, w) {
    const items = t.iterList.filter(x => x.round === t.revises), n = items.length;
    let seen = false;
    for (;;) {
      yield;
      if (w.act === 'coding') { seen = true; const k = Math.floor(w.prog * n + 1e-9); items.forEach((x, i) => { if (i < k && !x.done) { x.done = true; log({ k: 'iterCheck', id: t.id, i }); } }); }
      else if (seen && w.act !== 'coding') { items.forEach(x => { x.done = true; }); return; }
      if (!w.busy) { items.forEach(x => { x.done = true; }); return; }
    }
  }
  function* reviewerComes(t) {                                               // 施工期间审查-Sol 就过来，站在后面看屏幕
    const a = yield* take('review'); t.reviewer = a;
    yield* walk(a, L.slots[t.slot].rev); a.face = -1;
  }
  function* reviewStep(t) {                                                  // R9：先审查、后实测
    for (let r = 1; ; r++) {
      let a = t.reviewer; t.reviewer = null;
      if (!a) { a = yield* take('review'); yield* walk(a, L.slots[t.slot].rev); a.face = -1; }
      yield* work(a, 'reviewing', rr(P.review[0], P.review[1]), t, 'desk');
      t.reviews = r; log({ k: 'review', id: t.id, r });
      const fail = r < P.maxReview && rnd() < P.failP[t.size];
      release(a);
      if (!fail) { log({ k: 'reviewPass', id: t.id }); return; }
      fx('fail', a); yield* build(t, P.reworkF, 'rework');
    }
  }
  // R10：试玩分身先在测试准备区备好条件（和施工、审查同时进行），然后到工位头显台实测
  function* playPrep(t) {
    const a = yield* take('play'); t.player = a;
    const st = k => L.lab.stations[k].stand;
    yield* walk(a, st('pool')); yield* work(a, 'cloning', P.clone, t, 'pool'); log({ k: 'clone', id: t.id }); fx('pop', a);
    yield* walk(a, st('server_gm')); yield* work(a, 'gm', P.gm, t, 'server_gm'); log({ k: 'gm', id: t.id });
    yield* walk(a, st('client_gm')); yield* work(a, 'prepGm', P.prepGm, t, 'client_gm');
    if (rnd() < P.refreshP) { yield* walk(a, st('env')); yield* work(a, 'refresh', P.refresh, t, 'env'); }
    if (!t.envAsked && rnd() < P.envP[t.size]) {                             // R11：改压测服配置要人批
      t.envAsked = true;
      yield* walk(a, st('env')); yield* work(a, 'applying', 0.8, t, 'env');
      const req = { id: 'e' + t.id, env: true, ticket: t.id, by: [], hist: [], loc: { k: 'actor', a: a.id }, x: a.x, y: a.y, z: 2, fly: null, decided: null };
      S.reqs.push(req); toTray(req, 'env'); log({ k: 'envReq', id: t.id });
      yield* walk(a, L.lab.waitEnv); a.act = 'waitApprove'; a.tk = t.id; a.at = 'env';
      yield* until(() => req.decided);
      a.act = null;
      if (req.decided === 'approveEnv') {
        yield* walk(a, st('env'));
        if (P.drone) yield* until(() => !req.fly);                             // 批过的申请条由无人机送回来：落到台上再改表
        yield* work(a, 'envChange', P.envChange, t, 'env'); t.envChanged = true;
      }
      else t.skip += 1;
    }
    yield* walk(a, L.slots[t.slot].pad); a.face = 1;
  }
  function* playTest(t) {
    let a = t.player;
    const st = k => L.lab.stations[k].stand, video = t.media.some(m => m.type === 'video');
    for (;;) {
      yield* walk(a, L.slots[t.slot].pad); a.face = 1;
      t.waitPlay = false; log({ k: 'testStart', id: t.id });
      yield* work(a, 'playing', P.test[t.size] - (video ? 1 : 0), t, 'headset');
      fx('shot', a);
      if (video) yield* work(a, 'recording', 1, t, 'headset');
      if (rnd() < P.probeP) { yield* walk(a, st('probe')); yield* work(a, 'probing', P.probe, t, 'probe'); yield* walk(a, L.slots[t.slot].pad); }
      const pass = t.bounces >= P.maxBounce || rnd() >= P.bounceP[t.size];
      if (pass) break;
      t.bounces++; log({ k: 'bounce', id: t.id }); fx('fail', a);
      yield* work(a, 'bounce', 0.5, t, 'headset'); release(a);
      yield* build(t, P.reworkF, 'rework');                                  // 打回给原专员返工，改完再测（不用再跑准备区）
      t.waitPlay = true; a = yield* take('play'); t.player = a;
    }
    t.tested = true; log({ k: 'tested', id: t.id });
  }
  function* afterTest(t) {                                                   // 测完的试玩：改过环境的先去还原
    const a = t.player; t.player = null;
    if (t.envChanged) { t.envChanged = false; yield* walk(a, L.lab.stations.env.stand); yield* work(a, 'restore', P.envRestore, t, 'env'); }
    release(a);
  }
  function* proofreadRun(t) {                                                // R12：交付前请文案军师冷读
    const a = yield* take('advisor_copy');
    yield* work(a, 'proofread', P.proofread, t);
    log({ k: 'proofread', id: t.id }); release(a);
  }
  function* playBack(t) {                                                   // 验收打回后再测：测试号已经备好，直接到头显台
    const a = yield* take('play'); t.player = a;
    yield* walk(a, L.slots[t.slot].pad); a.face = 1;
  }
  function* buildAndTest(t, f, withReview, again) {
    yield* all([
      (function* () { yield* all([build(t, f, 'coding'), ...(withReview ? [reviewerComes(t)] : [])]); if (withReview) yield* reviewStep(t); t.waitPlay = t.needPlay; })(),
      ...(t.needPlay ? [again ? playBack(t) : playPrep(t)] : []),
    ]);
    if (t.needPlay) yield* playTest(t); else fx('preview', L.slots[t.slot].tspot);
    t.waitPlay = false;
    if (t.size !== 'S' && !t.proofread && rnd() < P.proofreadP) { t.proofread = true; yield* proofreadRun(t); }
  }
  function makeReport(t) {
    t.report = { pass: t.needPlay ? Math.max(0, t.points - t.skip) : 0, fail: 0, skip: t.needPlay ? t.skip : 0, bounced: t.bounces, previewOnly: !t.needPlay, media: t.needPlay ? t.media : [{ type: 'shot', preview: true }],
      expert: !!t.expert, worktree: !!t.wtTried && t.wtDone > 0, iterRounds: t.revises, iterItems: (t.iterList || []).length };
  }
  function rollDeliv(t) {                                                    // R16 交付隐患：方案带病漏过去的再加，验收打回重做后减半
    t.delivFlaw = rnd() < (P.delivFlaw[t.size] + (t.planEscaped ? P.planEscapeAdd : 0)) * P.reworkHalve ** t.revises;
  }
  function* slotFlow(t) {
    yield* buildAndTest(t, 1, t.size !== 'S');
    makeReport(t); rollDeliv(t);
    releaseSlot(t);                                                          // R13：先放工位再走
    if (t.needPlay) run(afterTest(t));
    if (t.size === 'S') { t.flawed = t.delivFlaw; setStatus(t, 'done'); finish(t); shelfAdd(); }
    else { setStatus(t, 'in_review'); toTray(t, 'review'); run(tellGroup(t, 'review')); }
  }
  // R16 验收迭代：生成验收列表 → 单子回方案室，主程拆意见、采集-Haiku 读新增的几条 → 重新占工位（优先回原来那个）→ 逐条改 → 再测 → 回待验收
  function makeIterList(t) {
    const N = content.iterNotes && content.iterNotes.items || {}, n = ri(P.iterN);
    const pool = shuffle([...(N[t.from] || []).map((x, i) => ({ role: t.from, i })), ...(t.from !== 'qa' ? (N.qa || []).map((x, i) => ({ role: 'qa', i })) : [])]);
    const got = pool.slice(0, n);
    while (got.length < n) got.push({ role: t.from, i: got.length });
    t.iterList = (t.iterList || []).concat(got.map(x => ({ ...x, round: t.revises, done: false })));
    log({ k: 'iterList', id: t.id, n, round: t.revises });
  }
  function* iterFlow(t) {
    makeIterList(t);
    fly(t, { k: 'pt', x: L.plan.front.x, y: L.plan.front.y, z: 1.2 }, 1.2, 2.0);
    yield* until(() => !t.fly);
    yield* all([
      (function* () { const a = yield* take('lead', 1); yield* walk(a, L.plan.front); a.face = 1; t.loc = { k: 'actor', a: a.id }; yield* work(a, 'splitList', P.splitList, t); log({ k: 'splitList', id: t.id }); release(a); t.loc = { k: 'pt', x: L.plan.front.x, y: L.plan.front.y + 0.2, z: 1.0 }; })(),
      (function* () { const a = yield* take('scout_haiku', 1); yield* walk(a, { x: L.plan.front.x - 1.4, y: L.plan.front.y + 0.5 }); a.face = 1; yield* work(a, 'readList', P.readList, t); log({ k: 'readList', id: t.id }); release(a); })(),
    ]);
    yield* toSlot(t, function* (t) {
      yield* buildAndTest(t, P.iterF, false, true);
      makeReport(t); rollDeliv(t);
      releaseSlot(t); if (t.needPlay) run(afterTest(t)); setStatus(t, 'in_review'); toTray(t, 'review');
    });
  }
  function* mergeFlow(t) {                                                   // R19：不经过人
    const m = yield* take('merge');
    yield* walk(m, L.dock.shelfSpot); m.face = -1;
    yield* until(() => !t.fly);
    t.loc = { k: 'actor', a: m.id }; touch(t, m);
    yield* work(m, 'merging', P.mergeT, t);
    setStatus(t, 'done'); release(m); finish(t); shelfAdd();
  }
  function finish(t) {
    S.doneCount++; t.tDone = S.t; t.flawed = !!t.flawed; if (t.flawed) S.flawedN++;
    log({ k: 'done', id: t.id, size: t.size, flawed: t.flawed, hb: t.planRejects + t.revises });
    fly(t, { k: 'archive' }, 1.2, 2.2); run(receiptFlow(t));
  }
  // R18：回执从完成柜到回执口，Bugbot 接了带回群里，走到提单同事桌边说一声
  function* tellGroup(t, kind) {
    const col = A[t.col], bot = yield* take('bot' + t.group, 1);
    yield* walk(bot, talkSpot(col)); bot.face = -1;
    fx('say', bot, { key: 'waitReviewSay', id: t.id });
    yield* work(bot, 'tellGroup', P.report, t);
    log({ k: 'toldReview', id: t.id, col: col.id, role: col.role }); release(bot);
  }
  function* receiptFlow(t) {
    if (P.drone) { yield* until(() => !t.fly); yield* sleep(0.2); }         // 等单子真的落进完成柜，停一下再送回执口
    else yield* sleep(1.4);                                                  // 抛物线 1.2 秒落地，再停 0.2 秒

    fly(t, { k: 'receipt' }, 0.9, 1.4); log({ k: 'receipt', id: t.id });
    const col = A[t.col], bot = yield* take('bot' + t.group, 1);
    yield* walk(bot, L.receipt.pickup); bot.face = 1;
    yield* until(() => !t.fly);
    t.loc = { k: 'actor', a: bot.id }; log({ k: 'receiptPick', id: t.id, bot: bot.id });
    yield* walk(bot, talkSpot(col)); bot.face = -1;
    fx('say', bot, { key: 'doneSay', id: t.id });
    yield* work(bot, 'tellGroup', P.report, t);
    t.loc = { k: 'archive' }; t.reported = true;
    col.check = S.t; col.checkId = t.id; fx('check', col, { id: t.id });
    log({ k: 'told', id: t.id, col: col.id, role: col.role, bot: bot.id });
    release(bot);
    if (t.flawed && !t.follow && rnd() < P.followUpP) {                       // R27（P1）后续单
      fx('say', col, { key: 'followUp' }); log({ k: 'followUp', id: t.id });
      spawn('S', t.group, { from: col.role, follow: true });
    }
  }
  // R19 合进开发分支就上货架，货架只增不减，直到周四整架打包
  function shelfAdd() { S.shelf++; S.shelfTotal++; log({ k: 'shelf', n: S.shelf }); }
  // R20 周四进主干：只有周四发合并请求；上一个还没进主干就不发新的
  function mrCheck() {
    if (S.weekday !== 3 || S.bundle || S.shelf <= 0) return;
    const s = L.dock.shelf, n = S.shelf;                                     // 周四当天就把这一架定下来：发合并请求
    const b = { id: ++S.bid, bundle: true, n, week: S.week, weekday: S.weekday, round: 0, sendBacks: 0, fixed: 0, skipped: 0, leftN: 0, leftIdx: [], called: 0, paused: false, bins: { fix: 0, skip: 0, left: 0 },
      loc: { k: 'pt', x: (s.x0 + s.x1) / 2, y: s.y0 + 0.3, z: 1.6 }, x: (s.x0 + s.x1) / 2, y: s.y0 + 0.3, z: 1.6, fly: null, by: [], hist: [], t0: S.t, rounds: [] };
    S.bundles.push(b); S.bundle = b;
    log({ k: 'openMR', b: b.id, n, weekday: S.weekday, week: S.week });
    run(mrFlow(b));
  }
  function* mrFlow(b) {
    const lead = yield* take('lead', 1);
    yield* walk(lead, L.dock.buildStand); lead.face = 1;
    fx('boxes', lead, { n: Math.min(b.n, 6) });
    const bd = L.dock.build;
    fly(b, { k: 'pt', x: (bd.x0 + bd.x1) / 2, y: bd.y0 + 0.3, z: 1.9 }, 1.0, 1.4);
    yield* work(lead, 'openMR', P.openMR, b, 'build');
    yield* until(() => !b.fly);                                              // 等包裹真的落到打包机上再拿（原来靠打包时长比飞行长）
    b.loc = { k: 'actor', a: lead.id }; touch(b, lead);
    yield* walk(lead, L.dock.aiReview); lead.face = -1;
    b.loc = { k: 'pt', ...L.dock.aiTop }; release(lead);
    yield* aiLoop(b, P.maxAiRounds, 'lead');
  }
  // 每一轮：机器审 → 审查-Sol 逐条复核分筐 → 有要改的修复-Sol 改掉、开下一轮；要改的筐空了或跑满上限就写汇总送人
  function* aiLoop(b, maxR, who) {
    for (let r = 1; r <= maxR; r++) {
      b.round++; S.aiBusy = b; log({ k: 'aiStart', b: b.id, round: b.round });
      yield* sleep(P.aiRev); S.aiBusy = null;                                  // 机器自己转，不烧模型额度
      const items = ri(P.aiItems), pf = P.bin0.fix * 0.5 ** (b.round - 1), rest = 1 - pf;
      const ps = rest * P.bin0.skip / (P.bin0.skip + P.bin0.left);
      const rv = yield* take('review');
      yield* walk(rv, L.dock.aiReview); rv.face = 1;
      yield* work(rv, 'recheck', P.recheck * items, b, 'aireview');
      const bins = { fix: 0, skip: 0, left: 0 };
      for (let i = 0; i < items; i++) { const u = rnd(); if (u < pf) bins.fix++; else if (u < pf + ps) bins.skip++; else { bins.left++; b.leftIdx.push(b.id * 3 + (b.leftSeq = (b.leftSeq || 0) + 1)); /* 按顺序取，画面那边再对文案条数取模：不在这里写死有几条 */ } }
      b.bins = bins; b.skipped += bins.skip; b.leftN += bins.left; b.rounds.push({ round: b.round, ...bins });
      log({ k: 'aiRound', b: b.id, round: b.round, items, ...bins }); fx('bins', rv, { ...bins });
      release(rv);
      if (bins.fix && r < maxR) {
        const fx2 = yield* take('fix_sol');
        yield* walk(fx2, L.dock.aiFix); fx2.face = -1;
        yield* work(fx2, 'fixing', P.aiFix * bins.fix, b, 'aireview');
        b.fixed += bins.fix; log({ k: 'aiFix', b: b.id, round: b.round, n: bins.fix }); b.bins.fix = 0;
        release(fx2); continue;
      }
      if (bins.fix) { b.paused = true; log({ k: 'aiPaused', b: b.id, round: b.round }); }
      break;
    }
    const a = yield* take(who, 1);
    yield* walk(a, L.dock.aiReview); a.face = 1;
    yield* work(a, 'summarize', P.summarize, b, 'aireview');
    log({ k: 'summarize', b: b.id, fixBin: b.bins.fix, paused: b.paused, left: b.leftN, rounds: b.round, who });
    b.loc = { k: 'actor', a: a.id }; touch(b, a);
    yield* walk(a, L.human.pickBottom);
    release(a); toTray(b, 'merge');
  }
  // 人点名「这几条也改掉」：回审核台，修复-Sol 改被点名的，再跑一轮，合并-Sol 写汇总送回来
  function* sendBack(b, n) {
    yield* until(() => !b.fly);
    const fx2 = yield* take('fix_sol');
    yield* walk(fx2, L.dock.aiFix); fx2.face = -1;
    yield* work(fx2, 'fixing', P.aiFix * n, b, 'aireview');
    b.fixed += n; log({ k: 'aiFix', b: b.id, round: b.round, n, called: true });
    release(fx2);
    yield* aiLoop(b, 1, 'merge');
  }
  function* bundleMerge(b) {                                                 // 他点了合并：合并-Sol 核对、收尾，整包进主干
    const m = yield* take('merge');
    yield* walk(m, L.dock.aiReview); yield* until(() => !b.fly);
    b.loc = { k: 'actor', a: m.id }; touch(b, m);
    yield* work(m, 'merging', P.mergeT, b, 'aireview');
    yield* walk(m, L.master.door);
    fly(b, { k: 'master' }, 0.8, 1); S.masterOpen = S.t; yield* until(() => !b.fly);
    b.inMaster = true; S.master++; S.shelf -= b.n; S.bundle = null; S.masterOpen = S.t; fx('flash', L.master.inside);
    log({ k: 'master', b: b.id, n: b.n, shelf: S.shelf });
    release(m);
  }

  // ---------- 人（R14～R17） ----------
  const canRevise = o => o.revises < P.maxHumanBounce;
  const canReject = o => o.planRejects < P.maxHumanBounce;
  const CHOICES = { confirm: ['approve', 'reject'], review: ['accept', 'revise'], merge: ['mergeBtn', 'mergeMore'], env: ['approveEnv', 'rejectEnv'] };
  const canMore = b => b.leftN > 0 && b.sendBacks < P.maxSendBack;
  function decide(o, ch, auto, n) {
    const tray = trayOf(o);
    if (!tray || !S.humanOn) return false;
    if (ch === 'revise' && !canRevise(o)) return false;
    if (ch === 'reject' && !canReject(o)) return false;
    if (ch === 'mergeMore' && !canMore(o)) return false;
    if (!CHOICES[tray].includes(ch)) return false;
    S.trays[tray].splice(S.trays[tray].indexOf(o), 1);
    if (tray === 'confirm' || tray === 'review') S.decisions.push({ t: S.t, rej: ch === 'reject' || ch === 'revise', effort: S.effort, seq: S.effortSeq || 0 }); // R21 打回比例
    fx('stamp', A.human, { ch }); log({ k: 'decide', id: o.id, ch, bundle: !!o.bundle, env: !!o.env, auto: !!auto, size: o.size, flaw: tray === 'confirm' ? o.planFlaw : tray === 'review' ? o.delivFlaw : undefined });
    const outTop = { k: 'pt', ...L.human.outTop, z: 1 }, outBottom = { k: 'pt', ...L.human.outBottom, z: 1 };
    const toDock = { k: 'pt', ...L.dock.shelfSpot, z: 1.6 };
    if (ch === 'approve') { if (o.planFlaw) o.planEscaped = true; setStatus(o, 'todo'); run(toSlot(o, slotFlow)); }
    else if (ch === 'reject') { o.planRejects++; setStatus(o, 'plan'); fly(o, outTop); run(planStep(o, L.human.pickTop)); }
    else if (ch === 'accept') { o.flawed = o.delivFlaw; setStatus(o, 'merging'); fly(o, toDock, 1.3, 2); run(mergeFlow(o)); }
    else if (ch === 'revise') { o.revises++; setStatus(o, 'iterate'); run(iterFlow(o)); }
    else if (ch === 'mergeBtn') { fly(o, { k: 'pt', ...L.dock.aiTop }, 1.3, 2); run(bundleMerge(o)); }
    else if (ch === 'mergeMore') {                                            // R20 点名再改：玩家点的是留给人的全部，自动按概率点
      const k = Math.max(1, Math.min(o.leftN, n ?? o.leftN));
      o.sendBacks++; o.called += k; o.leftN -= k; o.leftIdx.splice(0, k);
      log({ k: 'sendBack', b: o.id, n: k, times: o.sendBacks });
      fly(o, { k: 'pt', ...L.dock.aiTop }, 1.3, 2); run(sendBack(o, k));
    }
    else { o.decided = ch; fly(o, { k: 'pt', ...L.lab.stations.env.stand, z: 2 }, 1.2, 2); o.done = true; }
    return true;
  }
  const humanTime = o => { const tray = trayOf(o), f = P.effort[S.effort].time; return f * (tray === 'confirm' ? P.human.confirm[o.size] : tray === 'review' ? P.human.review[o.size] : tray === 'merge' ? P.human.merge + P.human.mergePer * o.leftN : P.human.env); };
  // R14 人：上班时一张张处理四摞；没件满 3 秒就起身转一圈，看正在干活的小人；来了件立刻回工位，坐下才开始算处理时间
  function* humanLoop() {
    const b = A.human, chair = L.human.chair;
    let idle = 0;
    const sit = () => { b.seated = true; b.x = chair.x; b.y = chair.y; b.path = []; b.face = 1; };
    for (;;) {
      if (!S.humanOn) { if (!b.seated) sit(); b.act = null; b.watch = null; idle = 0; yield; continue; }
      if (nextItem()) {
        if (!b.seated) {
          b.act = 'backToDesk'; b.watch = null; log({ k: 'humanBack' });
          yield* walkWhile(b, chair, () => S.humanOn);
          b.act = null; if (!S.humanOn) continue;
          sit(); log({ k: 'humanSit' });
        }
        const o = nextItem(), tray = trayOf(o), dur = humanTime(o);
        S.humanItem = o; b.act = { confirm: 'deciding', review: 'accepting', merge: 'readSummary', env: 'approving' }[tray]; b.tk = o.id;
        let d = 0;
        while (d < dur - 1e-9) { yield; if (trayOf(o) !== tray) break; if (S.humanOn) { d += S.dt; b.prog = d / dur; } }
        b.act = null; b.prog = 0; b.tk = null; S.humanItem = null; idle = 0;
        if (trayOf(o) === tray && S.humanOn) {
          const st = P.effort[S.effort];
          let ch, n;
          if (tray === 'confirm') ch = (o.planFlaw ? rnd() < st.catch : rnd() < st.falseRej) && canReject(o) ? 'reject' : 'approve';
          else if (tray === 'review') ch = (o.delivFlaw ? rnd() < st.catch : rnd() < st.falseRej) && canRevise(o) ? 'revise' : 'accept';
          else if (tray === 'merge') { n = 0; for (let i = 0; i < o.leftN; i++) if (rnd() < P.callP[S.effort]) n++; ch = n && canMore(o) ? 'mergeMore' : 'mergeBtn'; }
          else ch = 'approveEnv';
          decide(o, ch, true, n);
        }
        continue;
      }
      if (b.seated) { yield; idle += S.dt; if (idle >= P.idleUp - 1e-9) { b.seated = false; idle = 0; log({ k: 'humanUp' }); } continue; }
      // 转一圈：挑一个正在干活、没躺着的小人，走到旁边站一会儿
      const cand = S.actors.filter(a => a.model && a.act && a.busy && !a.down && a.role !== 'mika' && dist(a, chair) < 16 && a !== b.lastWatch);
      if (!cand.length) { yield* walkWhile(b, { x: chair.x, y: L.human.pen.y0 - 0.6 }, () => S.humanOn && !nextItem()); yield* sleepWhile(1, () => S.humanOn && !nextItem()); continue; }
      const tgt = pick(cand); b.lastWatch = tgt;
      const spot = { x: tgt.x + (tgt.x > chair.x ? -0.9 : 0.9), y: tgt.y + 0.5 };
      if (!(yield* walkWhile(b, spot, () => S.humanOn && !nextItem()))) continue;
      b.face = tgt.x >= b.x ? 1 : -1;
      b.act = 'watching'; b.watch = tgt.id; tgt.watchedAt = S.t;
      const say = (content.humanWatch || [''])[Math.floor(rnd() * Math.max(1, (content.humanWatch || []).length))];
      fx('say', b, { text: say }); log({ k: 'watch', a: tgt.id });
      yield* sleepWhile(rr(P.watchT[0], P.watchT[1]), () => S.humanOn && !nextItem());
      b.act = null; b.watch = null;
    }
  }
  function* sleepWhile(sec, ok) { const e = S.t + sec - 1e-9; while (S.t < e && ok()) yield; }
  // ---------- 巡检狗、巡检猫、项目经理 ----------
  function* dogLoop() {                                                      // R26 狗：沿路线巡；有卡住的就挑最近的冲过去叫醒
    const d = A.dog, base = d.speed; let i = 1;
    const stuckOnes = () => S.actors.filter(a => a.stuck && !a.dogged && A[a.id]);
    for (;;) {
      const c = stuckOnes();
      if (c.length) {
        const s = c.sort((p, q) => dist(d, p) - dist(d, q))[0];
        s.dogged = true; d.speed = base * P.dogDash; d.dash = true;
        yield* walkWhile(d, { x: s.x + (s.x > 2 ? -0.9 : 0.9), y: s.y + 0.4 }, () => s.stuck && !!A[s.id]);
        d.dash = false; d.speed = base;
        d.face = s.x >= d.x ? 1 : -1;
        if (s.stuck && A[s.id]) { d.act = 'bark'; fx('bark', d, { to: s.id }); yield* sleep(0.35); wake(s, 'dog'); d.act = null; }
        s.dogged = false; continue;
      }
      if (yield* walkWhile(d, L.dogLoop[i], () => !stuckOnes().length)) i = (i + 1) % L.dogLoop.length;
    }
  }
  // R26 猫：托盘里有件等满 30 秒、或者有渠道或模型见底，跑去人的工位叫一声；人下班就在空椅子旁转圈；没事沿自己的路线巡
  function catNeed() {
    const due = [];
    for (const k in S.trays) for (const o of S.trays[k]) if (!o.fly && !o.catted && S.t - o.trayAt >= P.catWait - 1e-9) due.push(o);
    const chs = CHANNELS.filter(ch => S.quota.ch[ch].emptyAt !== null && S.quota.ch[ch].catted !== S.quota.ch[ch].emptyAt);
    return due.length || chs.length ? { due, chs } : null;
  }
  function* walkWhile(a, to, ok) { a.path = route(a, to); while (a.path.length) { if (!ok()) { a.path = []; return false; } yield; } return true; }
  function* catLoop() {
    const c = A.cat, base = c.speed; let i = 1, k = 0;
    for (;;) {
      if (!S.humanOn) {                                                      // 下班：绕空椅子转圈
        c.speed = base * 0.6;
        yield* walkWhile(c, L.human.circle[k], () => !S.humanOn); k = (k + 1) % L.human.circle.length;
        continue;
      }
      const need = catNeed();
      if (need) {
        need.due.forEach(o => { o.catted = true; }); need.chs.forEach(ch => { S.quota.ch[ch].catted = S.quota.ch[ch].emptyAt; });
        log({ k: 'catGo', why: need.due.length ? 'wait' : 'quota' });
        c.speed = base * P.catDash;
        // 人离开座位时去他站的地方叫；他在走，就一路追着他现在的位置
        const h = A.human, spotOf = () => h.seated ? L.human.meow : { x: h.x + 0.9, y: h.y + 0.35 };
        for (let k = 0; k < 60; k++) { const sp = spotOf(); if (yield* walkWhile(c, sp, () => dist(spotOf(), sp) < 0.8)) break; }
        c.face = h.x >= c.x ? 1 : -1;
        c.act = 'meow'; fx('meow', c); log({ k: 'meow', why: need.due.length ? 'wait' : 'quota', ids: need.due.map(o => o.id), chs: need.chs });
        yield* sleep(1.4); c.act = null; c.speed = base;
        continue;
      }
      if (yield* walkWhile(c, L.catLoop[i], () => S.humanOn && !catNeed())) i = (i + 1) % L.catLoop.length;
    }
  }
  function* mikaLoop() {
    const m = A.mika;
    for (;;) {
      const r = pick(L.mikaStops);
      if (r === 'plan' && rnd() < 0.6) { yield* walk(m, L.plan.boardFront); m.face = 1; yield* work(m, 'tuning', 3); }
      else { yield* walk(m, pick(L.mikaSpots[r])); yield* sleep(rr(1.5, 3)); }   // 每间房两三个固定的巡视点，都在家具旁边
    }
  }
  run(humanLoop()); run(dogLoop()); run(catLoop()); run(mikaLoop()); run(gateLoop());

  // ---------- 推进 ----------
  const backlog = () => S.gateQ.length + S.inbox.length + S.qS.length + S.qML.length + Object.values(S.trays).reduce((s, v) => s + v.length, 0);
  function pace() {                                                          // R24：积压越多来得越慢，20 件以上先停
    const b = backlog(), pp = P.pace;
    const every = Math.min(pp.max, pp.base + pp.per * Math.max(0, b - pp.over));
    let paused = S.pace.paused;
    if (b >= pp.pauseAt) paused = true; else if (paused && b <= pp.resumeAt) paused = false;
    S.pace = { every, paused, backlog: b };
    if (S.auto && !paused && S.t >= S.lastAuto + every * S.autoJit) {
      const m = P.mix, u = rnd() * (m.S + m.M + m.L);
      let size = u < m.S ? 'S' : u < m.S + m.M ? 'M' : 'L';
      const bigN = S.tickets.filter(t => t.size === 'L' && t.status !== 'done').length;
      const capped = size === 'L' && bigN >= P.autoLCap; if (capped) size = 'M';   // R24 在途大单已满 3 张：这一张改成中单
      log({ k: 'auto', backlog: b, every, gap: S.t - S.lastAuto, size, capped });
      spawn(size);
      S.lastAuto = S.t; S.autoJit = 1 + rr(-pp.jitter, pp.jitter);
    }
  }
  function tick(h) {
    S.t += h; S.dt = h;
    const di = Math.floor(S.t / P.day + 1e-9); if (di !== S.day) { S.day = di; S.weekday = di % 5; S.week = Math.floor(di / 5) + 1; log({ k: 'day', weekday: S.weekday, week: S.week }); }
    mrCheck();
    pace();
    burn(h);
    for (const a of S.actors) {
      if (a.path.length && !a.down) {
        const q = a.path[0], dx = q.x - a.x, dy = q.y - a.y, d = Math.hypot(dx, dy), s = a.speed * h;
        if (Math.abs(dx) > 0.05) a.face = dx > 0 ? 1 : -1;
        if (d <= s) { a.x = q.x; a.y = q.y; a.path.shift(); } else { a.x += dx / d * s; a.y += dy / d * s; }
        a.moving = true;
      } else a.moving = false;
      if (a.model && a.role !== 'mika') { if (a.moving) { S.walkT += h; if (a.busy) S.walkBusyT = (S.walkBusyT || 0) + h; } else if (a.act && !a.stuck && !a.down) S.workT += h; }
    }
    if (S.humanOn) { S.humanOnT = (S.humanOnT || 0) + h; if ((A.human.act && A.human.act !== 'watching') || nextItem()) S.humanBusyT += h; }   // 转圈不算有事做
    S.qLenT = (S.qLenT || 0) + S.queue.length * h;
    dispatch(null);                                                          // 溢出要按时间判断
    idleCheck();
    const ps = S.procs.slice(); S.procs.length = 0;
    const keep = ps.filter(g => !g.next().done);
    S.procs.unshift(...keep);
    for (const o of S.tickets) if (o.loc.k !== 'archive' || o.fly) updItem(o, h);
    for (const o of S.bundles) if (!o.inMaster || o.fly) updItem(o, h);
    for (const o of S.reqs) if (!o.done || o.fly) updItem(o, h);
    if (S.fx.length > 80 || (S.fx.length && S.t - S.fx[0].t > 5)) S.fx = S.fx.filter(f => S.t - f.t < 5);
    if (opt.keepDone && S.t - (S.pruneAt || 0) >= 5) { S.pruneAt = S.t; prune(opt.keepDone); }
  }
  // 页面可能挂很久（第四批）：做完、回执也送到了的单只留最近 keep 张，再往前的清掉；仪表要用的、同事手上「打开验收单」指着的照留。
  // 进过主干的合并请求只留最近 4 个，批完的改环境申请只留最近 8 张，拍板记录只留最近 200 条（仪表只看最近 20 条）。
  // 只在页面传了 keepDone 时清（两个版本都传）；测试不传，一张不清。清的时候不抽随机数、不碰还在流程里的东西，模拟的走向不变。
  function prune(keep) {
    const fin = S.tickets.filter(t => t.reported && t.loc.k === 'archive' && !t.fly);
    if (fin.length > keep) {
      fin.sort((p, q) => p.tDone - q.tDone);
      const hold = new Set(fin.slice(-keep));
      fin.filter(t => S.t - t.tDone <= 300).forEach(t => hold.add(t));                        // 产出：最近 5 分钟
      fin.filter(t => t.size !== 'S' && t.tDone >= S.effortAt).slice(-P.meterN).forEach(t => hold.add(t));   // 质量：换挡后最近 20 张中单大单
      for (const a of S.actors) if (a.checkId) { const t = fin.find(x => x.id === a.checkId); if (t) hold.add(t); }
      S.tickets = S.tickets.filter(t => !fin.includes(t) || hold.has(t));
    }
    const old = S.bundles.filter(b => b.inMaster && !b.fly);
    if (old.length > 4) { const drop = new Set(old.slice(0, old.length - 4)); S.bundles = S.bundles.filter(b => !drop.has(b)); }
    const doneR = S.reqs.filter(o => o.done && !o.fly);
    if (doneR.length > 8) { const drop = new Set(doneR.slice(0, doneR.length - 8)); S.reqs = S.reqs.filter(o => !drop.has(o)); }
    if (S.decisions.length > 200) S.decisions.splice(0, S.decisions.length - 200);
  }
  // real：这一步对应的真实秒数。不传就当 1× 速度（测试里都这样）；页面按倍速推进时传没乘倍速的那个数。
  function step(dt, real = dt) { const k = dt > 1e-9 ? real / dt : 0; while (dt > 1e-9) { const h = Math.min(0.1, dt); dt -= h; S.realT += h * k; tick(h); } }
  function setHuman(on) { S.humanOn = !!on; log({ k: 'human', on: S.humanOn }); }
  function setEffort(s) { if (P.effort[s] && s !== S.effort) { S.effort = s; S.effortAt = S.t; S.effortSeq = (S.effortSeq || 0) + 1; log({ k: 'effort', s }); } }
  // R21 三个仪表：产出看最近 5 分钟；质量、打回只看换到这一档之后的，最多最近 20 个，不足 3 个为空
  function stats() {
    const done = S.tickets.filter(t => t.status === 'done' && t.tDone !== undefined).sort((p, q) => p.tDone - q.tDone);
    const big = done.filter(t => t.size !== 'S' && t.tDone >= S.effortAt).slice(-P.meterN);   // 过了人的中单、大单
    const dec = S.decisions.filter(d => d.seq === (S.effortSeq || 0)).slice(-P.meterN);       // 他的拍板和验收（换挡同一帧之前的不算）
    const enough = n => n >= P.meterMin;
    return {
      output: done.filter(t => S.t - t.tDone <= 300).length,
      quality: enough(big.length) ? big.filter(t => !t.flawed).length / big.length : null,
      rework: enough(dec.length) ? dec.filter(d => d.rej).length / dec.length : null,
      n: big.length, nDec: dec.length, switched: S.effortAt > 0,
    };
  }

  return { S, A, P, fly, step, spawn, decide, setHuman, setEffort, canMore, branchOf, resetQuota, tokenTotals, stats, isDown, trayOf, nextItem, canRevise, canReject, inst, backlog };
}
