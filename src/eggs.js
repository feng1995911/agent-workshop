// 彩蛋层（只在第二版、美术开着时有；?egg=off 整体关掉）：门口来面试的鲸娘、招聘告示、几处梗、标签页标题、控制台。
// 单独一层：只读模拟的状态（SIM.S），不改模拟、不用模拟的随机数；规矩（抽句、冷却、闭嘴、最多一个气泡）在 eggs.mjs。
// 位置只用楼外、墙上：鲸娘和告示板站在唯一入口左边、楼外那条街的上头（② 站号立牌上面，飞书群的单子从下面递进投递口）。
const EGG = { on: false, eng: null, w: {}, logRef: null, pend: [], title: '', b: null, acts: new Map(), fxSeen: new WeakSet(), drone: null, cargo: [], help: null };
const EGG_DS = { x: 9.66, y: 1.55 };                                         // 鲸娘站在哪（脚底，世界坐标）：告示板两根腿中间，② 站号立牌的左上方
const EGG_BOARD = { x0: 8.95, x1: 10.72, y: 0.3, z0: 1.2, z1: 2.35 };       // 告示板：两根腿撑着立在她身后，板子在她头顶上方（这条街只有一格半宽，并排放不下）
const EGG_SCALE = 0.95;                                                      // 没有图时程序画的占位也按这个个头
const EGG_CON = ['fe_opus', 'logic_astra', 'senior_astra', 'fix_sol', 'fe_sonnet'];   // 施工专员（哪一家都算）

function eggOff() { return /[?&]egg=off\b/.test(location.search); }
function eggInit() {
  EGG.on = ART.on && !eggOff() && !!C.eggs;
  if (!EGG.on) return;
  document.body.classList.add('eggs');
  EGG.eng = createEggs(C.eggs, { rand: eggRand((Date.now() % 1e9) + 7), t: NOW, faceOf: k => k === 'plan' ? eggFace(22) : 1,
    onSay: b => { if (b.kind === 'tea') eggDroneGo('tea'); } });            // 下午茶那句说出来，无人机就从楼外起飞
  document.addEventListener('keydown', e => { if (!e.ctrlKey && !e.metaKey && !e.altKey) eggKey(e.key); });   // 秘籍
  const K = C.eggs.console;
  console.log('%c' + K.whale.join('\n') + '\n\n' + K.hire + '\n' + K.off, 'font-family:monospace;color:#2a55b8');
  EGG.title = document.title;
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { document.title = EGG.title; return; }
    const n = Object.values(SIM.S.trays).reduce((s, v) => s + v.length, 0);   // 用户桌上四摞加起来
    if (n > 0) document.title = C.eggs.tab.replace('{n}', n);
  });
}
const eggFace = x => x >= EGG_DS.x ? 1 : -1;                                 // 她的图朝左；在她右边的事要翻过来看

// ---------- 每帧：读模拟的状态，看楼里出了什么事 ----------
function eggQuietEnv() {
  return { tour: tourI >= 0, card: $('card').classList.contains('show') || $('concepts').classList.contains('show') || $('report').classList.contains('show'), speed, paused, hidden: document.hidden };
}
// 正式气泡：选中的人头上那个、导览讲到某个人时那个、Bugbot 回群和同事要后续单（模拟的 say 特效，停 3.5 秒）
function eggFormal() {
  const S = SIM.S, s = VIEW.sel;
  if (s && s.kind === 'actor') { const a = SIM.A[s.id]; if (a && !(a.role === 'human' && !S.humanOn)) return true; }
  if (tourI >= 0 && VIEW.focus && VIEW.focus.actor) return true;
  return S.fx.some(f => f.k === 'say' && S.t - f.t < 3.5);
}
function eggSeats() {                                                        // 开发区长桌上有人坐的座位
  const out = [];
  for (const a of SIM.S.actors) { if (a.moving || !artSeated(a)) continue; const ss = artSlotSeat(a); if (ss) out.push({ actor: a.id, slot: L.slots.indexOf(ss[0]), seat: ss[1] }); }
  return out;
}
function eggWatch(quiet) {
  const S = SIM.S, w = EGG.w, eng = EGG.eng, now = NOW, ev = (k, d) => eng.event(k, now, d, quiet);
  for (const ch of CHANNELS) {                                               // 某一家额度见底
    const e = S.quota.ch[ch].emptyAt !== null;
    if (e && w['q' + ch] === false) ev('quota', { channel: C.quota.channels[ch].name, face: 1 });
    w['q' + ch] = e;
  }
  if (w.on === true && !S.humanOn) ev('off', { face: eggFace(SIM.A.human.x) });   // 用户下班
  w.on = S.humanOn;
  if (w.wd !== undefined && w.wd !== 3 && S.weekday === 3)                   // 周四到了，主干开门：这个周四同事「v 我 50」，下个周四鲸娘说，交替着来
    eng.thursday(now, { actors: S.actors.filter(a => COL_ROLES.includes(a.role)).map(a => a.id), face: eggFace(L.master.vault.x) }, quiet);
  w.wd = S.weekday;
  const d = SIM.A.dog;                                                       // 巡检狗冲去叫人
  if (d) { if (d.dash && w.dash === false) { const s = S.actors.find(a => a.dogged); ev('dog', { face: eggFace(s ? s.x : d.x) }); } w.dash = !!d.dash; }
  // 被打回、开始返工：读模拟的日志（只读）。审查、实测打回 → build rework；验收打回 → build coding iter；方案被打回 → planStart（重写方案）
  const G = S.log; let i = EGG.logRef ? G.lastIndexOf(EGG.logRef) + 1 : G.length;
  if (i === 0) i = G.length;                                                 // 找不到上次读到的那条（被裁掉了）：从现在起读
  const i0 = i;
  for (; i < G.length; i++) {
    const e = G[i];
    if (e.k === 'build' && (e.act === 'rework' || e.iter)) EGG.pend.push({ id: e.id, act: e.act === 'rework' ? 'rework' : 'coding', machine: e.act === 'rework' && eggWasBounce(G, i, e.id), t: now });
    else if (e.k === 'planStart') { const t = S.tickets.find(x => x.id === e.id); if (t && t.planRejects > 0) EGG.pend.push({ id: e.id, act: 'rewritePlan', machine: false, t: now }); }
  }
  EGG.logRef = G[G.length - 1] || null;
  EGG.pend = EGG.pend.filter(p => {                                          // 等到返工的人真的开始干（坐下、头上冒扳手）那一下
    if (now - p.t > 6) return false;
    const who = S.actors.filter(a => a.act === p.act && String(a.tk) === String(p.id)); if (!who.length) return true;
    // 刚说了「全部完成」的人、紧接着被审查打回：挑他，一定冒「您说得完全正确！」
    // 分身算同一个人：说「全部完成」的和回来返工的可能是同一岗位的不同分身，按岗位认
    const sb = !p.machine && p.act === 'rework' ? eng.shippedBy(p.id, now) : null, sr = sb && String(sb).split('~')[0];
    const me = sb && (who.find(x => x.id === sb) || who.find(x => (x.base || x.id) === sr));
    const a = me || who[Math.floor(Math.random() * who.length)];
    eng.bounced(now, { actor: a.id, claude: roleInfo(a).family === 'claude', machine: p.machine && EGG_CON.includes(a.role), quiet, force: !!me, tk: p.id });
    return false;
  });
  eggWatch2(quiet, G, i0);
}
// 第二批：挂在事件上的梗。读模拟的状态、日志、特效（都只读），抽中了交给 eggs.mjs 排队
const eggClaude = a => roleInfo(a).family === 'claude';
function eggWatch2(quiet, G, i0) {
  const S = SIM.S, eng = EGG.eng, now = NOW, w = EGG.w, ch = (k, d) => eng.chance(k, now, d, quiet);
  // 每个人手上这件活：交付（施工最后一步「静态检查」做完）、干得特别久、合并、资深-Astra 接大单
  const seen = new Set();
  for (const a of S.actors) {
    seen.add(a.id);
    const p = EGG.acts.get(a.id), cur = a.act || null;
    if (!p || p.act !== cur || p.tk !== a.tk) {
      if (p && p.act === 'static' && cur !== 'static' && eggClaude(a)) ch('ship', { actor: a.id, tk: p.tk });
      if (a.role === 'merge' && cur === 'merging') ch('lock', { actor: a.id });
      if (a.role === 'senior_astra' && (cur === 'coding' || cur === 'worktree')) { const t = S.tickets.find(x => x.id === a.tk); if (t && t.size === 'L') ch('incense', { actor: a.id }); }
      EGG.acts.set(a.id, { act: cur, tk: a.tk, t0: S.t, long: false });
    } else if (cur && !p.long && eggClaude(a) && S.t - p.t0 >= EGG_T.long) { p.long = true; ch('ctx', { actor: a.id }); }
  }
  for (const id of EGG.acts.keys()) if (!seen.has(id)) EGG.acts.delete(id);
  // 日志：Bugbot 回群说完、用户点合并
  for (let j = i0; j < G.length; j++) {
    const e = G[j];
    if (e.k === 'told' || e.k === 'toldReview') { const c = SIM.A[e.col], g = c && S.groups[c.group]; if (g) ch('ack', { actor: g.cols[Math.floor(Math.random() * g.cols.length)].id }); }
    else if (e.k === 'decide' && e.ch === 'mergeBtn') ch('shipit', { actor: 'human' });
  }
  // 特效：主程定规模定出大单 → 发单那个群的策划
  for (const f of S.fx) {
    if (EGG.fxSeen.has(f)) continue; EGG.fxSeen.add(f);
    if (f.k === 'size' && f.size === 'L') { const t = S.tickets.find(x => x.id === f.id), g = t && S.groups[t.group]; if (g) ch('small', { actor: g.cols[COL_ROLES.indexOf('planner')].id }); }
  }
  // 下午茶：每一天走到六成（下午三点），用户在班就送一杯奶茶（冷却按真实时间算，见 EGG_EV.tea）
  if (S.humanOn && (S.t / S.P.day) % 1 >= 0.6 && w.teaDay !== S.day) { w.teaDay = S.day; ch('tea', { actor: 'human' }); }
  // 无人机送饮料：心情到「再来一罐」，同一天最多一次（一天只有 30 秒：再加真实时间 120 秒的冷却）
  const mood = humanMood();
  if (mood === 'fried' && w.mood !== 'fried' && w.canDay !== S.day && now - (w.canAt ?? -1e9) >= 120 && !quiet && !EGG.drone) { w.canDay = S.day; w.canAt = now; eggDroneGo('can'); }
  w.mood = mood;
  eggHelpTick(quiet);
}
// 这次返工之前，这张单最近一次是被实测打回（bounce），还是被审查打回
function eggWasBounce(G, i, id) { for (let j = i - 1, n = 0; j >= 0 && n < 200; j--, n++) { const e = G[j]; if (e.id !== id) continue; if (e.k === 'bounce') return true; if (e.k === 'review' || e.k === 'reviewPass' || e.k === 'testStart') return false; } return false; }

function eggTick() {
  if (!EGG.on) return;
  const env = eggQuietEnv(), quiet = eggQuiet(env), formal = eggFormal();
  eggWatch(quiet);
  const A = SIM.S.actors, servers = A.filter(a => a.role === 'server').map(a => a.id), fes = A.filter(a => (a.role === 'fe_opus' || a.role === 'fe_sonnet') && !a.moving).map(a => a.id);
  EGG.b = EGG.eng.update(NOW, { ...env, formal, seats: eggSeats(), servers, fes });
  eggDroneUpdate();
}
// 点现有角色：第一下照旧是正式介绍；接着再点同一个人，选中气泡的正文换成他的梗。onPick 在 select 之前调
function eggTapActor(id) {
  if (!EGG.on) return;
  const a = SIM.A[id], s = VIEW.sel; if (!a) return;
  EGG.eng.tap(id, a.role, s && s.kind === 'actor' ? s.id : null, { day: SIM.S.day + 1 });
}
// 选中气泡这会儿该说哪句：换成梗的返回梗（俳句是三行），没有就 null（照旧是正式介绍）
function eggTapBody(id) {
  if (!EGG.on) return null;
  return EGG.eng.tapText(id);
}
// 秘籍：按对了全楼蹦三下，鲸娘冒一句
function eggKey(k) {
  if (!EGG.on) return;
  const b = EGG.eng.key(k, NOW); if (b) EGG.b = b;
}
// 蹦三下：这个人这一帧往上抬多少像素（只是画面上的偏移；没在蹦就是 0）
function eggHop(a) {
  if (!EGG.on) return 0;
  const id = a ? String(a.id) : 'deepseek', d = ([...id].reduce((s, c) => s + c.charCodeAt(0), 0) % 7) * 0.025;
  return EGG.eng.hop(NOW, d) * cam.k * 0.42;
}
// 点了鲸娘或告示
function eggPick(id) {
  if (!EGG.on) return;
  if (id === 'deepseek') EGG.b = EGG.eng.click(NOW);                      // 点她永远出一句（别处有正式气泡也说）
}

// ---------- 画：鲸娘、告示板（跟家具一起按前后排序）、名牌 ----------
function eggsInto(D) {
  if (!EGG.on) return;
  D.push({ key: EGG_BOARD.y, fn: eggDrawBoard });
  D.push({ key: EGG_DS.y + 0.01, fn: eggDrawDS });
  D.push({ key: EGG_FRI.y, fn: eggDrawFriday });
  D.push({ key: L.human.desk.y1 + 0.005, fn: eggDrawCargo });
  if (EGG.help) D.push({ key: 99, fn: eggDrawHelp });
}
function eggDSHeight() { return ART_STAND_H * EGG_SCALE / ZS; }
function eggDrawDS() {
  const u = cam.k, [sx, sy] = project(EGG_DS.x, EGG_DS.y, 0), lk = EGG.eng.look(NOW), e = ART.chars.deepseek, f = u / 128 * EGG_SCALE;
  artShadowAt(sx + 0.08 * u, sy + 0.02 * u, 0.4 * u * EGG_SCALE, 0.15 * u, 0.24);
  ctx.save(); ctx.translate(sx, sy - (Math.sin(NOW * 1.7) * 0.5 + 0.5) * 0.05 * u - eggHop(null));   // 轻轻上下浮（秘籍时一起蹦）
  const b = Math.sin(NOW * 2.4 + 1.3) * 0.013; ctx.scale(1 - b * 0.4, 1 + b);            // 呼吸
  if (lk.flip) ctx.scale(-1, 1);
  const m = e && (e.poses[lk.pose] || e.poses.stand);
  if (m) artBlit(m, -m.w / 2 * f, -(e.footY || 236) * f, m.w * f, m.h * f);
  else eggDrawPlaceholder(u * EGG_SCALE, lk.pose);
  ctx.restore();
  const h = eggDSHeight(), top = project(EGG_DS.x, EGG_DS.y, h)[1];
  if (lk.bang) { const bx = sx + (lk.flip ? 0.56 : -0.56) * u, by = top + 0.32 * u - Math.abs(Math.sin(NOW * 6)) * 0.08 * u; text('！', bx, by, Math.max(12, u * 0.55), '#FF7A2E', 'center', 900); }   // 头顶上方是名牌和气泡：「！」画在她看的那一侧、头的旁边
  const r = [sx - 0.5 * u, top, u, sy - top + 0.15 * u];
  hit('egg', 'deepseek', r, 2); artBlock(...r);
  eggTag(sx, sy);
}
// 名牌：v2 的小胶囊，底色淡一档（看得出不是楼里的人）。脚下右边是 ② 站号立牌、左边是飞书群里同事的头，
// 所以挂在告示板下沿和她头顶之间，像告示板下面挂的名牌
function eggTag(sx, sy) {
  const u = cam.k, fs = tagFont(u), label = C.eggs.deepseek.name, h = fs * 1.35, w = textW(label, fs) + fs * 0.7 + fs * TAG_DOT;
  const by = project(EGG_DS.x, EGG_BOARD.y, EGG_BOARD.z0)[1], hy = project(EGG_DS.x, EGG_DS.y, eggDSHeight())[1];
  const x = sx - w / 2, y = Math.max(by + 1, (by + hy) / 2 - h / 2);
  rr(x, y + Math.max(1, h * 0.12), w, h, h / 2); ctx.fillStyle = 'rgba(74,59,79,.12)'; ctx.fill();
  rr(x, y, w, h, h / 2); fillStroke('rgba(246,248,252,.88)', VIEW.sel && VIEW.sel.kind === 'egg' && VIEW.sel.id === 'deepseek' ? '#3d7bff' : 'rgba(74,59,79,.38)', 1);
  const d = fs * 0.52, cx = x + fs * 0.35 + d / 2, cy = y + h / 2;
  ctx.beginPath(); ctx.arc(cx, cy, d / 2, 0, 7); fillStroke('#7FA2E8', '#4E6FB8', Math.max(1, fs * 0.1));
  const dot = fs * TAG_DOT; text(label, x + dot + (w - dot) / 2 - fs * 0.05, cy + 0.5, fs, '#75697C', 'center', 700);
  hit('egg', 'deepseek', [x, y, w, h], 2); artBlock(x, y, w, h);
}
// 没有图时的占位：蓝色长发、白头饰、鲸鳍耳朵、深蓝裙子、白围裙、一条鲸鱼尾巴（认得出就行）
function eggDrawPlaceholder(u, pose) {
  const INKC = '#3B3550', NAVY = '#24346E', NAVY2 = '#33498F', lw = Math.max(1, u * 0.035);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 尾巴：从裙子后面伸出来，尾鳍朝上翘
  ctx.beginPath(); ctx.moveTo(0.12 * u, -0.42 * u); ctx.quadraticCurveTo(0.62 * u, -0.38 * u, 0.6 * u, -0.86 * u);
  ctx.lineTo(0.74 * u, -1.02 * u); ctx.quadraticCurveTo(0.62 * u, -0.98 * u, 0.56 * u, -0.92 * u); ctx.quadraticCurveTo(0.5 * u, -1.02 * u, 0.38 * u, -1.0 * u); ctx.lineTo(0.5 * u, -0.84 * u);
  ctx.quadraticCurveTo(0.48 * u, -0.56 * u, 0.1 * u, -0.6 * u); ctx.closePath(); fillStroke(NAVY, INKC, lw);
  // 后面的长卷发
  const g = ctx.createLinearGradient(0, -1.55 * u, 0, -0.45 * u); g.addColorStop(0, '#2B4FB0'); g.addColorStop(1, '#8CC8FF');
  ctx.beginPath(); ctx.moveTo(-0.36 * u, -1.25 * u); ctx.quadraticCurveTo(-0.52 * u, -0.8 * u, -0.38 * u, -0.48 * u); ctx.quadraticCurveTo(-0.2 * u, -0.58 * u, 0, -0.52 * u);
  ctx.quadraticCurveTo(0.2 * u, -0.58 * u, 0.38 * u, -0.48 * u); ctx.quadraticCurveTo(0.52 * u, -0.8 * u, 0.36 * u, -1.25 * u); ctx.closePath(); fillStroke(g, INKC, lw);
  // 裙子、围裙、荷叶边
  ctx.beginPath(); ctx.moveTo(-0.2 * u, -0.86 * u); ctx.lineTo(0.2 * u, -0.86 * u); ctx.lineTo(0.36 * u, -0.2 * u); ctx.lineTo(-0.36 * u, -0.2 * u); ctx.closePath(); fillStroke(NAVY2, INKC, lw);
  ctx.beginPath(); ctx.moveTo(-0.12 * u, -0.72 * u); ctx.lineTo(0.12 * u, -0.72 * u); ctx.lineTo(0.2 * u, -0.26 * u); ctx.lineTo(-0.2 * u, -0.26 * u); ctx.closePath(); fillStroke('#FFFFFF', INKC, lw * 0.8);
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(-0.29 * u + i * 0.145 * u, -0.2 * u, 0.075 * u, 0, Math.PI); fillStroke('#FFFFFF', INKC, lw * 0.7); }
  // 腿：白袜、深蓝鞋
  for (const s of [-1, 1]) { rr(s * 0.12 * u - 0.05 * u, -0.17 * u, 0.1 * u, 0.13 * u, 0.03 * u); fillStroke('#FFFFFF', INKC, lw * 0.7); rr(s * 0.12 * u - 0.07 * u, -0.06 * u, 0.14 * u, 0.07 * u, 0.035 * u); fillStroke(NAVY, INKC, lw * 0.7); }
  // 手上：简历 / 白米饭 / 西瓜
  if (pose === 'act') {
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo((-0.08 + i * 0.08) * u, -0.9 * u); ctx.quadraticCurveTo((-0.04 + i * 0.08) * u, -0.98 * u, (-0.08 + i * 0.08) * u, -1.05 * u); ctx.strokeStyle = 'rgba(160,170,190,.8)'; ctx.lineWidth = lw * 0.8; ctx.stroke(); }
    ctx.beginPath(); ctx.ellipse(0, -0.74 * u, 0.2 * u, 0.1 * u, 0, Math.PI, 0); fillStroke('#FFFFFF', INKC, lw * 0.8);
    ctx.beginPath(); ctx.moveTo(-0.22 * u, -0.74 * u); ctx.quadraticCurveTo(0, -0.5 * u, 0.22 * u, -0.74 * u); ctx.closePath(); fillStroke('#F3F6FF', INKC, lw);
    ctx.fillStyle = '#6E8FD8'; ctx.fillRect(-0.18 * u, -0.7 * u, 0.36 * u, 0.025 * u);
  } else if (pose === 'melon') {
    ctx.beginPath(); ctx.moveTo(-0.22 * u, -0.72 * u); ctx.lineTo(0.22 * u, -0.72 * u); ctx.lineTo(0, -0.98 * u); ctx.closePath(); fillStroke('#FF5E6C', INKC, lw);
    ctx.beginPath(); ctx.moveTo(-0.22 * u, -0.72 * u); ctx.lineTo(0.22 * u, -0.72 * u); ctx.strokeStyle = '#3FA34D'; ctx.lineWidth = lw * 2.4; ctx.stroke();
    ctx.fillStyle = '#2B2B2B'; for (const [px, py] of [[-0.06, -0.8], [0.05, -0.79], [0, -0.87]]) ctx.fillRect(px * u, py * u, 0.025 * u, 0.035 * u);
  } else { rr(-0.15 * u, -0.86 * u, 0.3 * u, 0.24 * u, 0.02 * u); fillStroke('#FFFFFF', INKC, lw * 0.8); ctx.fillStyle = 'rgba(74,59,79,.4)'; for (let i = 0; i < 3; i++) ctx.fillRect(-0.1 * u, -0.81 * u + i * 0.06 * u, 0.2 * u, Math.max(1, 0.015 * u)); }
  // 鲸鳍耳朵（外侧深蓝、内侧白）
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 0.36 * u, -1.15 * u, 0.15 * u, 0.07 * u, s * 0.55, 0, 7); fillStroke(NAVY, INKC, lw); ctx.beginPath(); ctx.ellipse(s * 0.34 * u, -1.15 * u, 0.08 * u, 0.03 * u, s * 0.55, 0, 7); ctx.fillStyle = '#FFFFFF'; ctx.fill(); }
  // 头、刘海、眼睛
  ctx.beginPath(); ctx.arc(0, -1.2 * u, 0.3 * u, 0, 7); fillStroke('#FFE7D6', INKC, lw);
  ctx.beginPath(); ctx.moveTo(-0.31 * u, -1.18 * u); ctx.quadraticCurveTo(-0.3 * u, -1.55 * u, 0, -1.53 * u); ctx.quadraticCurveTo(0.3 * u, -1.55 * u, 0.31 * u, -1.18 * u);
  ctx.quadraticCurveTo(0.18 * u, -1.32 * u, 0.06 * u, -1.26 * u); ctx.quadraticCurveTo(-0.06 * u, -1.34 * u, -0.18 * u, -1.26 * u); ctx.quadraticCurveTo(-0.26 * u, -1.3 * u, -0.31 * u, -1.18 * u); ctx.closePath(); fillStroke('#3A63C8', INKC, lw);
  ctx.beginPath(); ctx.moveTo(0.02 * u, -1.53 * u); ctx.quadraticCurveTo(0.12 * u, -1.68 * u, 0.2 * u, -1.6 * u); ctx.strokeStyle = '#3A63C8'; ctx.lineWidth = lw * 1.6; ctx.stroke();   // 呆毛
  for (const s of [-1, 1]) { ctx.beginPath(); if (pose === 'act') { ctx.arc(s * 0.11 * u - 0.03 * u, -1.15 * u, 0.045 * u, Math.PI * 1.1, Math.PI * 1.9); ctx.strokeStyle = INKC; ctx.lineWidth = lw; ctx.stroke(); } else { ctx.ellipse(s * 0.11 * u - 0.03 * u, -1.15 * u, 0.04 * u, pose === 'melon' ? 0.06 * u : 0.05 * u, 0, 0, 7); ctx.fillStyle = '#2E5FD0'; ctx.fill(); } }
  // 白色荷叶边头饰
  ctx.beginPath(); ctx.moveTo(-0.2 * u, -1.46 * u); for (let i = 0; i <= 4; i++) ctx.quadraticCurveTo((-0.2 + i * 0.1 - 0.05) * u, -1.6 * u, (-0.2 + i * 0.1) * u, -1.5 * u); ctx.closePath(); fillStroke('#FFFFFF', INKC, lw * 0.8);
}
// 招聘告示：软木板加一张白纸。全景下看得出是告示，放大了看得清字
function eggDrawBoard() {
  const B = EGG_BOARD, u = cam.k, xm = (B.x0 + B.x1) / 2;
  artGroundShadow(B.x0, B.y - 0.16, B.x1, B.y, 0.18);
  for (const x of [B.x0 + 0.12, B.x1 - 0.12]) { const a = project(x - 0.04, B.y - 0.05, B.z0 + 0.1), b = project(x + 0.04, B.y - 0.05, 0); ctx.fillStyle = WOOD_DK; ctx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); }
  const r = face(B.x0, B.x1, B.y, B.z0, B.z1, '#C9945A', ART_INK, 0.05), [x, y, w, h] = r;
  ctx.strokeStyle = '#A9743E'; ctx.lineWidth = Math.max(1, u * 0.035); ctx.strokeRect(x + w * 0.04, y + h * 0.04, w * 0.92, h * 0.92);
  const px = x + w * 0.09, py = y + h * 0.08, pw = w * 0.82, ph = h * 0.84;
  ctx.save(); ctx.translate(px + pw / 2, py + ph / 2); ctx.rotate(-0.025); ctx.translate(-(px + pw / 2), -(py + ph / 2));
  rr(px, py, pw, ph, 1); fillStroke('#FFFEFA', 'rgba(74,59,79,.35)', 1);
  ctx.beginPath(); ctx.arc(px + pw / 2, py + ph * 0.035, Math.max(1.5, u * 0.04), 0, 7); ctx.fillStyle = '#E0483E'; ctx.fill();   // 图钉
  const Bd = C.eggs.board, rows = Bd.rows.map(([tm, who]) => { const m = who.match(/^(.*?)(（.*）)?$/); return [tm, m[1], m[2] || '']; });
  // 字号按纸的大小定：标题一行写满；排期每家一行，括号里的话跟在名字后面，放不下才折到下一行。先按宽算，高放不下再缩
  const font = (f, wt) => { ctx.font = `${wt} ${f}px system-ui,"Microsoft YaHei",sans-serif`; };
  const plan = f => { let hh = f * 2.35; const out = rows.map(([tm, nm, note]) => { font(f * 0.8, 800); const nx = pw * 0.27 + ctx.measureText(nm).width + f * 0.25; font(f * 0.62, 600); const one = !note || nx + ctx.measureText(note).width <= pw * 0.97; hh += f * (one ? 1.05 : 1.92); return one; }); return { hh, out }; };
  let fs = pw / 12.6, P = plan(fs);
  for (let i = 0; i < 12 && P.hh > ph * 0.9; i++) { fs *= 0.94; P = plan(fs); }
  if (fs >= 2.6) {                                                           // 字小到看不清就只画几道线
    let ly = py + ph * 0.05 + fs * 0.75;
    text(Bd.title, px + pw / 2, ly, fs, '#C0392B', 'center', 900); ly += fs * 1.25;
    text(Bd.sub, px + pw * 0.05, ly, fs * 0.78, '#6C72E4', 'left', 800); ly += fs * 1.1;
    rows.forEach(([tm, nm, note], i) => {
      text(tm, px + pw * 0.05, ly, fs * 0.8, ART_INK, 'left', 800);
      text(nm, px + pw * 0.27, ly, fs * 0.8, ART_INK, 'left', 800);
      if (note) { font(fs * 0.8, 800); const nx = px + pw * 0.27 + ctx.measureText(nm).width + fs * 0.25; if (P.out[i]) text(note, nx, ly, fs * 0.62, '#7A6E80', 'left', 600); else { ly += fs * 0.87; text(note, px + pw * 0.27, ly, fs * 0.62, '#7A6E80', 'left', 600); } }
      ly += fs * 1.05;
    });
  } else {
    ctx.fillStyle = '#C0392B'; ctx.fillRect(px + pw * 0.15, py + ph * 0.1, pw * 0.7, Math.max(1, ph * 0.07));
    ctx.fillStyle = 'rgba(74,59,79,.45)'; for (let i = 0; i < 4; i++) ctx.fillRect(px + pw * 0.1, py + ph * (0.32 + i * 0.15), pw * (0.5 + (i % 2) * 0.25), Math.max(1, ph * 0.04));
  }
  ctx.restore();
  hit('egg', 'board', [x, y, w, project(xm, B.y, 0)[1] - y], 2); artBlock(x, y, w, h);
  return r;
}

// ---------- 画：彩蛋气泡（浅灰蓝底，字小一号，最宽约 180 像素，停 4 秒）、Unity 编译悬浮条 ----------
function eggDrawLate() {
  if (!EGG.on || !EGG.b) return;
  const b = EGG.b, u = cam.k, age = NOW - b.t0, left = b.until - NOW;
  let sx, sy;
  if (b.who === 'deepseek') { [sx, sy] = project(EGG_DS.x, EGG_DS.y, eggDSHeight()); sy = Math.min(sy, project(EGG_DS.x, EGG_BOARD.y, EGG_BOARD.z0)[1] + 4); }   // 她头顶挂着名牌：气泡放在名牌上面（盖住告示板下半截几秒）
  else { const a = SIM.A[b.who.actor]; if (!a) return; const q = actorXY(a); [sx, sy] = project(q.x, q.y, eggHeadZ(a) + 0.3); }
  ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, age * 5, left * 2));
  if (b.kind === 'compile') { const top = eggCompileBar(b, age); if (top !== null) sy = Math.min(sy, top - 2); }
  eggBalloon(sx, sy, b);
  ctx.restore();
}
// 头顶在哪（世界 z）：坐着的人（开发区长桌后、飞书群桌后）画得矮一截，按站高算的话气泡会飘到上一排去
function eggHeadZ(a) { return ART.on && a.role !== 'human' && artSeated(a) ? headTop(a) * 0.74 : headTop(a); }
function eggBalloon(sx, sy, b) {
  const u = cam.k, fs = Math.max(9, Math.min(12, u * 0.34 - 1)), fsT = fs - 2, maxW = 180;   // 正式气泡是 max(10, 0.34 格)：彩蛋小一号
  ctx.font = `600 ${fs}px system-ui,"Microsoft YaHei",sans-serif`;
  const lines = eggWrap(b.text, maxW - 14);
  let tw = Math.max(...lines.map(l => ctx.measureText(l).width));
  if (b.think) { ctx.font = `500 ${fsT}px system-ui,"Microsoft YaHei",sans-serif`; tw = Math.max(tw, ctx.measureText('▸ ' + b.think).width); }
  const w = tw + 14, h = lines.length * fs * 1.35 + 8 + (b.think ? fsT * 1.5 : 0);
  const x = Math.max(4, Math.min(W - w - 4, sx - w / 2)), y = Math.max(4, sy - h - 10);
  artBalloon(x, y, w, h, Math.max(x + 8, Math.min(x + w - 8, sx)), '#E8EEF6', ART_INK, 1.5);
  let ty = y + 4 + fs * 0.7;
  if (b.think) { text('▸ ' + b.think, x + 7, y + 4 + fsT * 0.75, fsT, '#8C93A3', 'left', 500); ty += fsT * 1.5; }
  lines.forEach((l, i) => text(l, x + 7, ty + i * fs * 1.35, fs, ART_INK, 'left', 600));
  return [x, y, w, h];
}
// 折行：句号、逗号这类标点不放到行首（挂在上一行末尾，宽一点点也行）
function eggWrap(s, maxW) { const L0 = wrap(s, maxW), out = []; for (const l of L0) { const m = out.length && l.match(/^[。，、！？；：）」』…—]+/); if (m) { out[out.length - 1] += m[0]; const r = l.slice(m[0].length); if (r) out.push(r); } else out.push(l); } return out; }
// 笔记本背对观众，悬浮条画在笔记本上方：转圈图标、「Reloading Domain」、一条走 3 秒的进度条。返回条的顶边（气泡放在它上面）
function eggCompileBar(b, age) {
  const s = b.seat, sl = L.slots[s.slot]; if (!sl || age > EGG_T.bar + 0.4) return null;
  const st = artTeamSeats(sl)[s.seat], d = artTeamDesk(sl), u = cam.k;
  const a = SIM.A[b.who.actor], top = a ? project(actorXY(a).x, actorXY(a).y, eggHeadZ(a) + 0.05)[1] : project(st.x, d.y0, d.h + 1.6)[1];
  const fs = Math.max(7, Math.min(10, u * 0.24)), w = Math.max(70, fs * 9.2), h = fs * 2.1, cx = project(st.x, d.y0, 0)[0], x = cx - w / 2, y = top - h - 3;
  ctx.save(); ctx.globalAlpha *= Math.min(1, (EGG_T.bar + 0.4 - age) * 3);
  rr(x, y, w, h, 3); fillStroke('rgba(56,56,62,.94)', '#1F1F24', 1);
  const r = fs * 0.42, ix = x + fs * 0.75, iy = y + h * 0.36;
  ctx.beginPath(); ctx.arc(ix, iy, r, NOW * 7, NOW * 7 + 4.4); ctx.strokeStyle = '#D6D6DC'; ctx.lineWidth = Math.max(1, fs * 0.16); ctx.stroke();
  text(C.eggs.gags.reloading, ix + r + fs * 0.45, iy + 0.5, fs * 0.9, '#E6E6EA', 'left', 600);
  const p = Math.min(1, age / EGG_T.bar), bx = x + fs * 0.5, by = y + h * 0.7, bw = w - fs, bh = Math.max(2, fs * 0.32);
  ctx.fillStyle = '#26262B'; ctx.fillRect(bx, by, bw, bh); ctx.fillStyle = '#5AA9F0'; ctx.fillRect(bx, by, bw * p, bh);
  ctx.restore();
  return y;
}
// 周历上周四那格：一只小炸鸡桶（红白条纹的桶，冒出几块鸡；不写字、不画牌子）
function eggCalendar(x, y, w, h, cw) {
  if (!EGG.on) return;
  const cx = x + 3 * cw + cw * 0.72, bw = Math.max(5, cw * 0.62), bh = bw * 0.82, by = y + h * 0.99;
  for (const [dx, dy, r] of [[-0.24, -0.98, 0.24], [0.06, -1.1, 0.26], [0.3, -0.96, 0.22]]) { ctx.beginPath(); ctx.ellipse(cx + dx * bw, by - bh + (dy + 1) * bh * 0.9, r * bw, r * bw * 0.8, 0, 0, 7); fillStroke('#D9913B', '#7A4A1C', Math.max(0.6, bw * 0.05)); }
  ctx.beginPath(); ctx.moveTo(cx - bw / 2, by - bh); ctx.lineTo(cx + bw / 2, by - bh); ctx.lineTo(cx + bw * 0.38, by); ctx.lineTo(cx - bw * 0.38, by); ctx.closePath();
  ctx.save(); ctx.clip(); for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? '#FFFFFF' : '#E3342F'; ctx.fillRect(cx - bw / 2 + i * bw / 5, by - bh, bw / 5 + 0.5, bh); } ctx.restore();
  ctx.beginPath(); ctx.moveTo(cx - bw / 2, by - bh); ctx.lineTo(cx + bw / 2, by - bh); ctx.lineTo(cx + bw * 0.38, by); ctx.lineTo(cx - bw * 0.38, by); ctx.closePath(); ctx.strokeStyle = '#5A2A22'; ctx.lineWidth = Math.max(0.6, bw * 0.06); ctx.stroke();
}

// ---------- 说明卡 ----------
function eggCard(id) {
  const E = C.eggs, u = C.ui;
  if (id === 'board') {
    const B = E.board;
    return `<h3>${esc(B.name)} <span class="tag">${esc(E.deepseek.tag)}</span></h3><blockquote><b>${esc(B.title)}</b></blockquote><div class="sec"><h4>${esc(B.sub)}</h4><table>${B.rows.map(([t, w]) => `<tr><td>${esc(t)}</td><td class="eggw">${esc(w)}</td></tr>`).join('')}</table></div>`;
  }
  const D = E.deepseek, lic = `<a href="${esc(D.licenseUrl)}" target="_blank" rel="noopener noreferrer">${esc(D.license)}</a>`;
  return `<h3>${esc(D.name)} <span class="tag">${esc(D.tag)}</span></h3><p>${esc(D.card)}</p><p class="who eggcredit">${esc(D.credit).replace('{license}', lic)}</p>`;
}

// ---------- 第二批：墙上的「周五发版」、无人机送饮料和下午茶、联盟帮助 ----------
// 合并码头后墙：开发分支货架右端上方（货架和周历之间是门，门里立着 ⑥ 站号；周历、房间牌、站号都不压）
const EGG_FRI = { x0: 34.0, x1: 35.2, y: 20.03, z0: 1.25, z1: 1.95 };
function eggDrawFriday() {
  const F = EGG_FRI, u = cam.k, [x, y, w, h] = face(F.x0, F.x1, F.y, F.z0, F.z1, '#FFFBEA', 'rgba(74,59,79,.55)', 0.02);
  ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(0.03); ctx.translate(-(x + w / 2), -(y + h / 2));
  ctx.fillStyle = 'rgba(240,200,120,.75)'; ctx.fillRect(x + w * 0.36, y - h * 0.08, w * 0.28, h * 0.16);   // 一截胶带
  const [l1, l2] = C.eggs.friday, fs = Math.min(w / 4.9, h * 0.34);
  if (fs >= 3) { text(l1, x + w / 2, y + h * 0.36, fs, '#C0392B', 'center', 900); text(l2, x + w / 2, y + h * 0.72, fs * 0.86, ART_INK, 'center', 800); }
  else { ctx.fillStyle = '#C0392B'; ctx.fillRect(x + w * 0.15, y + h * 0.3, w * 0.7, Math.max(1, h * 0.1)); ctx.fillStyle = 'rgba(74,59,79,.5)'; ctx.fillRect(x + w * 0.2, y + h * 0.62, w * 0.6, Math.max(1, h * 0.08)); }
  ctx.restore();
  artBlock(x, y, w, h);
}

// 用户桌上放东西的那一点（桌面，两块屏幕之间偏左）：屏幕坐标 [x, y]，桌图没到就按布局估
function eggDeskSpot() {
  const d = L.human.desk, it = artProp('human', 'standing_desk');
  if (it) { const sc = (d.x1 - d.x0) / it.foot[0], [px, py] = artPt(it, (d.x0 + d.x1) / 2, d.y1, sc, 150, 128); return [px, py]; }   // 左边那块屏幕右边的桌面上
  return project(d.x0 + 1.5, d.y0 + 0.45, 0.85);
}
// 无人机（真实时间）：从楼外上空飞进来 → 降到桌面上方放下 → 抬起来 → 飞出楼外。kind 'can' 一罐饮料，'tea' 一杯奶茶
const EGG_DRONE_T = { in: 2.4, down: 0.7, drop: 0.35, up: 0.5, out: 2.0 };
function eggDroneGo(kind) {
  if (!EGG.on || EGG.drone) return;
  EGG.drone = { kind, t0: NOW, dropped: false };
}
function eggDroneUpdate() {
  if (!EGG.on) return;
  const d = EGG.drone, T = EGG_DRONE_T;
  if (d && !d.dropped && NOW - d.t0 >= T.in + T.down + T.drop) { d.dropped = true; EGG.cargo.push({ kind: d.kind, t0: NOW }); }
  if (d && NOW - d.t0 >= T.in + T.down + T.drop + T.up + T.out) EGG.drone = null;
  EGG.cargo = EGG.cargo.filter(c => NOW - c.t0 < 25).slice(-2);
}
// 这一刻无人机在哪（屏幕坐标）、影子在哪、货还挂没挂着
function eggDronePos() {
  const d = EGG.drone; if (!d) return null;
  const T = EGG_DRONE_T, u = cam.k, el = NOW - d.t0, dk = L.human.desk, [tx, ty0] = eggDeskSpot(), hang = u * 0.34, ty = ty0 - hang, hover = 1.5 * u * ZS * 0.9;   // 夹爪停在货顶上：货底正好落到桌面
  const ease = v => v * v * (3 - 2 * v), lerp = (a, b, v) => a + (b - a) * v;
  const from = project(dk.x0 - 3, -3, 3.4), to = project(dk.x1 + 4, -3, 3.4), g0 = project(dk.x0 - 3, -3, 0), g1 = project(dk.x1 + 4, -3, 0), gt = project((dk.x0 + dk.x1) / 2 - 0.4, dk.y1 + 0.1, 0);
  let x, y, gx, gy, carry = !d.dropped, t1 = T.in, t2 = t1 + T.down, t3 = t2 + T.drop, t4 = t3 + T.up;
  if (el < t1) { const v = ease(el / t1); x = lerp(from[0], tx, v); y = lerp(from[1], ty - hover, v); gx = lerp(g0[0], gt[0], v); gy = lerp(g0[1], gt[1], v); }
  else if (el < t3) { const v = ease(Math.min(1, (el - t1) / T.down)); x = tx; y = lerp(ty - hover, ty, v); gx = gt[0]; gy = gt[1]; }
  else if (el < t4) { const v = ease((el - t3) / T.up); x = tx; y = lerp(ty, ty - hover, v); gx = gt[0]; gy = gt[1]; }
  else { const v = ease(Math.min(1, (el - t4) / T.out)); x = lerp(tx, to[0], v); y = lerp(ty - hover, to[1], v); gx = lerp(gt[0], g1[0], v); gy = lerp(gt[1], g1[1], v); }
  return { x, y, gx, gy, carry, hang, tilt: el < t1 ? 0.1 : el >= t4 ? 0.1 : 0 };
}
function eggDroneShadow() {
  if (!EGG.on) return;
  const p = eggDronePos(); if (!p) return;
  artShadowAt(p.gx, p.gy, 0.2 * cam.k, 0.07 * cam.k, 0.18);
}
// 空中那一层（送单的无人机之后画）：小无人机和挂着的那罐 / 那杯
function eggDroneLayer() {
  if (!EGG.on) return;
  const p = eggDronePos(); if (!p) return;
  const u = cam.k, it = artProp('common', 'drone'), wpx = Math.max(DRONE_W * u, DRONE_MIN_PX) * 0.85;
  if (p.carry) eggDrawThing(EGG.drone.kind, p.x, p.y + p.hang, 1);         // 货挂在夹爪下面
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.tilt);
  if (it) { const f = wpx / 86; artBlit(it.img, -it.anchor[0] * f, -it.anchor[1] * f, it.size[0] * f, it.size[1] * f); }
  else droneProc(wpx / 0.5);
  ctx.restore();
}
// 放下的东西在桌上留 25 秒（最后一秒淡掉）
function eggDrawCargo() {
  if (!EGG.cargo.length) return;
  const [x, y] = eggDeskSpot();
  EGG.cargo.forEach((c, i) => eggDrawThing(c.kind, x - i * cam.k * 0.32, y, Math.min(1, 25 - (NOW - c.t0))));
}
// 一罐饮料（用桌上那种罐子的图）或一杯奶茶（程序画：透明杯、奶茶、珍珠、封口和吸管）。(x, y) 是底边正中
function eggDrawThing(kind, x, y, alpha) {
  const u = cam.k, can = artProp('human', 'can');
  ctx.save(); ctx.globalAlpha *= Math.max(0, alpha);
  if (kind === 'can') {
    if (can) { const it = artProp('human', 'standing_desk'), f = u / 128 * (it ? (L.human.desk.x1 - L.human.desk.x0) / it.foot[0] : 1) * 0.95; artBlit(can.img, x - can.anchor[0] * f, y - can.anchor[1] * f, can.size[0] * f, can.size[1] * f); }
    else { const w = u * 0.16, h = u * 0.26; rr(x - w / 2, y - h, w, h, w * 0.2); fillStroke('#E0483E', ART_INK, Math.max(1, u * 0.03)); }
  } else {
    const w = Math.max(9, u * 0.24), h = w * 1.35, lw = Math.max(1, u * 0.028);
    ctx.beginPath(); ctx.moveTo(x - w / 2, y - h); ctx.lineTo(x + w / 2, y - h); ctx.lineTo(x + w * 0.38, y); ctx.lineTo(x - w * 0.38, y); ctx.closePath(); ctx.fillStyle = '#E9C9A0'; ctx.fill();   // 奶茶
    ctx.fillStyle = '#4A3328'; for (const [dx, dy] of [[-0.18, 0.12], [0.02, 0.1], [0.2, 0.13], [-0.06, 0.24], [0.12, 0.25]]) { ctx.beginPath(); ctx.arc(x + dx * w, y - dy * h, w * 0.08, 0, 7); ctx.fill(); }   // 珍珠
    ctx.beginPath(); ctx.moveTo(x - w / 2, y - h); ctx.lineTo(x + w / 2, y - h); ctx.lineTo(x + w * 0.38, y); ctx.lineTo(x - w * 0.38, y); ctx.closePath(); ctx.strokeStyle = ART_INK; ctx.lineWidth = lw; ctx.stroke();
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x - w / 2 - lw * 0.5, y - h - lw * 1.2, w + lw, lw * 1.6);   // 封口
    ctx.beginPath(); ctx.moveTo(x + w * 0.08, y - h); ctx.lineTo(x + w * 0.22, y - h * 1.45); ctx.strokeStyle = '#E0483E'; ctx.lineWidth = Math.max(1.5, w * 0.12); ctx.stroke();   // 吸管
  }
  ctx.restore();
}
// 联盟帮助：排队区等得久的单子上，偶尔冒出一只小手和「帮助 +1」（不是气泡，飘一下就散）
const EGG_HELP = { every: [70, 120], wait: 15, dur: 1.8 };
function eggHelpTick(quiet) {
  const w = EGG.w, S = SIM.S;
  if (EGG.help && NOW - EGG.help.t0 > EGG_HELP.dur) EGG.help = null;
  if (w.helpAt === undefined) w.helpAt = NOW + EGG_HELP.every[0];
  if (EGG.help || NOW < w.helpAt) return;
  if (quiet) { w.helpAt = NOW + 10; return; }
  const c = S.tickets.filter(t => t.loc.k === 'queue' && !t.fly && S.t - (t.qAt ?? S.t) >= EGG_HELP.wait);
  w.helpAt = NOW + EGG_HELP.every[0] + Math.random() * (EGG_HELP.every[1] - EGG_HELP.every[0]);
  if (c.length) EGG.help = { id: c[Math.floor(Math.random() * c.length)].id, t0: NOW };
}
function eggDrawHelp() {
  const h = EGG.help, t = h && SIM.S.tickets.find(x => x.id === h.id); if (!t) return;
  const age = NOW - h.t0, u = cam.k, [sx, sy] = project(t.x, t.y, t.z + 0.55 + age * 0.35);
  ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, age * 5, (EGG_HELP.dur - age) * 2.5));
  pill('✋ ' + C.eggs.help, sx, sy, Math.max(8, u * 0.26), '#E8EEF6', '#2a55b8', 'rgba(42,85,184,.6)');
  ctx.restore();
}
