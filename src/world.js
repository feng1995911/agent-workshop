// 场景：地面、墙、器具、角色、单子、特效、名牌。每帧重画，同时登记可点区域。
const FLOOR = { feishu: '#dcebff', gate: '#ece4fb', plan: '#fff0d4', data: '#f1e9da', queue: '#fbe9cc', lounge: '#f3e8d6', slot: '#e3f3e6', lab: '#d6ecf2', human: '#f6dcc6', review: '#dfe4fb', dock: '#eee3d3', archive: '#efece2', master: '#e4dfd3', receipt: '#e2ecfb' };
const ACT_ICON = { noting: '📝', investigating: '🔍', tossing: '📨', checking: '🛂', sizing: '📏', scouting: '📚', briefing: '📄', planning: '📋', claiming: '📌', coding: '⌨️', static: '🧪', reviewing: '👀', rework: '🔧', cloning: '🧬', gm: '🛠️', prepGm: '📱', advise: '🧭', proofread: '✒️', rewritePlan: '📝', tellGroup: '💬', expertAsk: '🎓', refresh: '🔄', applying: '📝', waitApprove: '⏳', envChange: '⚙️', restore: '↩️', playing: '🥽', recording: '⏺️', probing: '🔎', bounce: '↩️', merging: '🔀', building: '🏭', packing: '📦', aiReview: '🤖', fixing: '🩹', tuning: '⚙️', deciding: '🖋️', accepting: '✅', clickMerge: '🖱️', approving: '✍️', reporting: '💬', bark: '🐾', meow: '🐾', worktree: '💻', compile: '🔨', switchBranch: '🔀', expertPick: '🎓', pickPlan: '⚖️', readList: '👓', splitList: '✂️', recheck: '🧐', summarize: '📝', readSummary: '📑', openMR: '📦', watching: '👀', backToDesk: '🏃' };
const HITS = [], SIGNS = [];
const VIEW = { sel: null, follow: null, focus: null, chips: new Map(), signs: [] };
function hit(kind, id, r, pri) { if (r) HITS.push({ kind, id, r, pri }); }
function roleInfo(a) { return C.roles[a.role] || C.roles.colleague; }
// 说明卡、气泡、「谁在用」里写的名字：本体写原名，分身写「原名-a」（和名牌一个写法）
function actorName(a) { const n = roleInfo(a).name; return a.clone ? C.ui.cloneName.replace('{name}', n).replace('{letter}', a.letter || 'a') : n; }
function actLabel(k) { return C.acts[k] || C.ui[k] || (k === 'bark' ? C.ui.bark : k); }
function groupLetter(g) { return 'ABC'[g]; }

function wallsOf(r) {
  const out = []; if (r.open) { SIGNS.push([r, 0.2]); return out; }      // 测试准备区、审查台不砌墙
  // 工位之间的隔断矮一点，免得挡住下一间；下排房间（y0 = 20）的后墙也矮一点，下横廊上走的小人才看得见（P1）
  const top = r.y0 === 0, hgt = r.outside ? 1.6 : top ? 2.4 : r.zone === 'slot' ? 1.0 : r.y0 === 20 ? 1.05 : 1.8;
  const art = artWallStyle(r);                                              // 第二版的 Unity 项目：木色墙、深棕紫描边
  const faceC = art ? WOOD : r.outside ? '#c6dafa' : '#efe1c6', topC = art ? WOOD_LT : r.outside ? '#8fb0e8' : '#c4ac84', th = 0.2, line = art ? ART_INK : undefined;
  const gapsOn = (axis, v) => r.doors.filter(d => d[axis] === v).map(d => axis === 'y' ? [d.x - 0.85, d.x + 0.85] : [d.y - 0.85, d.y + 0.85]);
  const segs = (a, b, gaps) => { let s = [[a, b]]; for (const [g0, g1] of gaps) s = s.flatMap(([p, q]) => (g1 <= p || g0 >= q) ? [[p, q]] : [[p, g0], [g1, q]].filter(([u, v]) => v - u > 0.05)); return s; };
  out.push({ key: r.y0 - 0.01, fn: () => {
    ctx.save(); if (!top && !r.outside) ctx.globalAlpha = 0.92;
    for (const [a, b] of segs(r.x0, r.x1, gapsOn('y', r.y0))) {
      box(a, r.y0 - 0.3, b, r.y0, hgt, topC, faceC, 0, line);
      const p0 = project(a, r.y0, art ? 0.14 : hgt * 0.18), p1 = project(b, r.y0, 0); ctx.fillStyle = art ? WOOD_DK : 'rgba(120,90,60,.18)'; ctx.fillRect(p0[0], p0[1], p1[0] - p0[0], p1[1] - p0[1]); // 踢脚线
      if (art) { ctx.strokeStyle = ART_INK; ctx.lineWidth = 1; ctx.strokeRect(p0[0], p0[1], p1[0] - p0[0], p1[1] - p0[1]); }
    }
    ctx.restore(); SIGNS.push([r, hgt]);
  } });
  for (const side of ['x0', 'x1']) {
    const x = r[side], gaps = gapsOn('x', x);
    if (r.id === 'gate' && side === 'x0') gaps.push([2.85, 4.0]);
    if (r.id === 'receipt' && side === 'x0') gaps.push([22.9, 24.1]);
    out.push({ key: r.y0, fn: () => { for (const [a, b] of segs(r.y0, r.y1, gaps)) box(x - th, a, x + th, b, hgt, topC, art ? WOOD_DK : shade(faceC, -0.08), 0, line); } });
  }
  if (!r.outside && !art) out.push({ key: r.y1 + 0.02, fn: () => { for (const [a, b] of segs(r.x0, r.x1, gapsOn('y', r.y1))) box(a, r.y1 - 0.16, b, r.y1, 0.25, topC, faceC, 0, line); } });
  return out;
}
function roomSign(r, hgt) {
  const k = cam.k; let label;
  if (r.zone === 'feishu') label = C.ui.group + ' ' + groupLetter(r.group);
  else if (r.zone === 'slot') label = C.ui.slot + ' ' + (r.slot + 1);
  else if (r.zone === 'human' || r.zone === 'gate' || r.zone === 'receipt') return;
  else label = C.zones[r.zone].name;
  let [sx, sy] = project(r.x0 + 0.35, r.y0, hgt + (r.zone === 'data' && ART.on && artProp('data', 'shelf_docs') ? 0.22 : 0));   // 第二版资料室：门牌抬高一点，不压后排第一个书架上的牌子
  const fs = Math.max(9, k * (r.zone === 'slot' ? 0.32 : 0.42));            // Unity 项目的门牌小一号，别盖住桌上的屏幕
  if (r.zone === 'slot' && artPlateAt(r, label, fs)) return;                // 第二版：木牌门牌，挂在后墙左上角
  ctx.font = `800 ${fs}px system-ui,"Microsoft YaHei",sans-serif`;
  const w = ctx.measureText(label).width + k * 0.5;
  if (r.zone === 'lounge' && ART.on && artProp('lounge', 'sofa')) sx = project(r.x1 - 0.35, r.y0, hgt)[0] - w;   // 第二版休息角：门牌挂到后墙右边（咖啡机上方），左边留给沙发上那排人的名牌
  const at = ART.on && ROOM_SIGN_AT[r.zone];                                 // 第二版：压在家具上的门牌挪到房间左上角的墙外（第四批）
  if (at) { const p = project(r.x0 + (at.dx || 0), r.y0 + (at.dy || 0), at.z); sx = at.right ? p[0] - w : p[0]; sy = p[1]; }
  if (ART.on) { rr(sx, sy - k * 0.3 + 2, w, k * 0.6, k * 0.3); ctx.fillStyle = 'rgba(74,59,79,.2)'; ctx.fill(); }   // 第二版：象牙色牌子、深色边，底下一道唇
  rr(sx, sy - k * 0.3, w, k * 0.6, k * 0.3); if (ART.on) fillStroke(r.outside ? '#EAF1FF' : '#FFF8EE', 'rgba(74,59,79,.7)', 1.5); else fillStroke(r.outside ? '#e8f1ff' : 'rgba(255,253,247,.95)', 'rgba(58,51,64,.4)', 1);
  artBlock(sx, sy - k * 0.3, w, k * 0.6);                                    // 第二版：名牌让开房间的牌子
  VIEW.signs.push({ zone: r.zone, id: r.id, r: [sx, sy - k * 0.3, w, k * 0.6] });   // 自检用：这一帧各间门牌画在哪（tools 里查门牌压没压家具）
  text(label, sx + k * 0.25, sy, fs, r.outside ? '#2a55b8' : ART.on ? ART_INK : INK, 'left', 800);
}

// 第二版：这几间的门牌原来压在家具上（测试准备间的机器、审查桌、码头的货架、主干仓库的金库门），挪开（第四批）。
// dx、dy：相对房间左上角（格）；z：离地多高；right：牌子的右沿对齐这一点（挂在房间左边的走廊上空）
const ROOM_SIGN_AT = {
  lab: { dx: -0.05, dy: 0.05, z: 0.3, right: true },      // 测试准备间、审查台不砌墙：牌子挂在左边竖廊的上空，右沿贴着房间左沿
  review: { dx: -0.05, dy: 0.05, z: 0.3, right: true },
  // 合并码头、主干仓库：后墙左边是货架、正中是金库门，挂哪都压家具；挂到左墙外又正好在下横廊和竖廊的路口上空，巡检狗走过去被整个挡住。
  // 改成放在房间左下角的地上（这两间的左下角都空着）
  dock: { dx: 0.35, dy: 6.72, z: 0.2 },
  master: { dx: 0.35, dy: 6.72, z: 0.2 },
  plan: { dx: 0.35, dy: 0, z: 2.58 },                     // 方案室：抬一点，不压看板墙的上沿
  data: { dx: 0.35, dy: 0, z: 2.32 },                     // 资料室：抬到后排书架顶上面（原来压着第一个书架的顶）
};

// ---------- 单子、包裹、申请条 ----------
function drawTicket(t) {
  if (t.loc.k === 'col' && !t.fly) return drawAsk(t);
  const [sx, sy] = project(...artTicketXYZ(t)), u = cam.k, sz = t.sized ? { S: 0.85, M: 1, L: 1.18 }[t.size] : 0.9;
  const w = u * 0.5 * sz, h = u * 0.62 * sz;
  if (t.loc.k === 'slot' && !t.fly) artBlock(sx - w / 2, sy - h, w, h);       // 第二版：挂在后墙上的单子卡片，名牌要让开
  ctx.save(); if (VIEW.follow && VIEW.follow !== t.id) ctx.globalAlpha = 0.35;
  rr(sx - w / 2, sy - h, w, h, u * 0.06); fillStroke(t.sized ? SIZE_COL[t.size] : '#fffbe8', INK, Math.max(1, u * 0.05));
  ctx.fillStyle = 'rgba(58,51,64,.45)'; for (let i = 0; i < 2; i++) ctx.fillRect(sx - w * 0.3, sy - h * 0.72 + i * h * 0.2, w * 0.6, Math.max(1, u * 0.04));
  if (t.sized) { const r = u * 0.2 * sz; ctx.beginPath(); ctx.arc(sx + w * 0.45, sy - h, r, 0, 7); fillStroke('#fff', INK, 1); text(t.size, sx + w * 0.45, sy - h + 0.5, r * 1.3, INK, 'center', 900); }
  if (t.report && t.status !== 'done') { ctx.beginPath(); ctx.arc(sx - w * 0.45, sy - h, u * 0.13, 0, 7); fillStroke('#fff', INK, 1); text('📎', sx - w * 0.45, sy - h, u * 0.18); }
  if (t.expert) star(sx - w * 0.5, sy - h * 0.35, u * 0.14, 5, 0.45, '#ffd84a');                       // 专家评过
  const tagFs = Math.max(7, u * 0.24);
  if (t.status === 'iterate' || (t.revises && t.status === 'in_review' && t.loc.k !== 'tray')) pill(C.ui.iterRound.replace('{n}', t.revises), sx, sy - h - u * 0.35, tagFs, '#ffe3e3', '#c0392b', 'rgba(192,57,43,.5)');
  else if (t.codeReady && t.loc.k === 'queue') pill(C.ui.codeReady, sx, sy - h - u * 0.35, tagFs, '#d9f7e0', '#2f7d4a', 'rgba(47,125,74,.5)');
  else if (t.wtActive && t.status === 'in_progress' && !(ART.on && t.loc.k === 'pt')) pill(C.ui.worktreeTag, sx, sy - h - u * 0.35, tagFs, '#eef3ff', '#2a55b8', 'rgba(42,85,184,.5)');
  if (VIEW.iterHL && t.status === 'iterate') { ctx.beginPath(); ctx.arc(sx, sy - h / 2, u * 0.65 + Math.sin(NOW * 6) * u * 0.08, 0, 7); ctx.strokeStyle = '#ff6b6b'; ctx.lineWidth = 3; ctx.stroke(); }
  ctx.restore();
  hit('ticket', t.id, [sx - w / 2 - 3, sy - h - 3, w + 6, h + 6], 3);
}
function drawAsk(t) {
  const [sx, sy] = project(t.x, t.y, t.z), u = cam.k;
  rr(sx - u * 0.35, sy - u * 0.28, u * 0.7, u * 0.5, u * 0.2); fillStroke('#fff', INK, Math.max(1, u * 0.05));
  text('…', sx, sy - u * 0.05, u * 0.4, INK, 'center', 900);
  hit('ticket', t.id, [sx - u * 0.4, sy - u * 0.35, u * 0.8, u * 0.6], 3);
}
function drawBundle(b) {
  if (b.inMaster && !b.fly) return;
  const [sx, sy] = project(b.x, b.y, b.z), u = cam.k, s = b.packed ? 1 : 0.6;
  ctx.save(); if (VIEW.follow) ctx.globalAlpha = 0.35;
  rr(sx - u * 0.6 * s, sy - u * 0.9 * s, u * 1.2 * s, u * 0.9 * s, u * 0.08); fillStroke('#e8c48a', INK, 1.5);
  ctx.fillStyle = '#c99f5f'; ctx.fillRect(sx - u * 0.08, sy - u * 0.9 * s, u * 0.16, u * 0.9 * s);
  text('MR', sx, sy - u * 0.45 * s, u * 0.32 * s, INK, 'center', 900);
  pill(C.ui.weekN.replace('{n}', b.week) + ' · ' + b.n, sx, sy + u * 0.2, Math.max(7, u * 0.24), '#fff1dc', INK, 'rgba(58,51,64,.4)');
  const atHuman = SIM.S.trays.merge.includes(b);                              // 送到人的「待合并」之后是一份汇总，不是还在审
  if (!b.inMaster && (b.round || atHuman)) pill(atHuman ? C.ui.summary : C.ui.aiRound.replace('{n}', b.round), atHuman ? sx : sx + u * 2.0, atHuman ? sy - u * 1.2 : sy - u * 0.22, Math.max(8, u * 0.3), atHuman ? '#fff1dc' : '#e8fff0', atHuman ? INK : '#2f7d4a');   // 在审核台上时标签放右边，别压住货架的牌子
  ctx.restore();
  hit('bundle', b.id, [sx - u * 0.6, sy - u * 0.9, u * 1.2, u * 0.9], 3);
}
function drawReq(o) {
  if (o.done && !o.fly) return;
  const [sx, sy] = project(o.x, o.y, o.z), u = cam.k;
  rr(sx - u * 0.28, sy - u * 0.4, u * 0.56, u * 0.4, u * 0.05); fillStroke('#ffe9a8', INK, 1.2); text('⚙', sx, sy - u * 0.2, u * 0.26);
  hit('req', o.id, [sx - u * 0.3, sy - u * 0.42, u * 0.6, u * 0.44], 3);
}

// ---------- 角色上方：圈、图标、名牌、气泡 ----------
function headTop(a) { return charHeight(a.role, a) + 0.15; }
function overlay(a) {
  const u = cam.k, [sx, sy] = artOverlayAt(a, headTop(a) + 0.15);
  if (a.role === 'human' && !SIM.S.humanOn) return;
  if (a.down) battery(a);                                                    // 没额度：身上只带一个小电池标记（整家见底的提示在顶栏）
  else if (a.stuck) text('Zz', sx + u * 0.3, sy - u * 0.2 - Math.abs(Math.sin(NOW * 2)) * u * 0.2, u * 0.45, '#6b6bb5', 'center', 900);
  else if (a.act && ACT_ICON[a.act]) {
    ctx.beginPath(); ctx.arc(sx, sy - u * 0.1, u * 0.2, NOW * 5, NOW * 5 + 4.2); ctx.strokeStyle = '#3d7bff'; ctx.lineWidth = Math.max(1.5, u * 0.06); ctx.stroke();
    if (a.prog) { ctx.beginPath(); ctx.arc(sx, sy - u * 0.1, u * 0.09, -Math.PI / 2, -Math.PI / 2 + a.prog * Math.PI * 2); ctx.lineTo(sx, sy - u * 0.1); ctx.fillStyle = 'rgba(61,123,255,.5)'; ctx.fill(); }
    const st = ART.on ? artStation(a) : null;                                // 站在书架、机器左沿前面的人：图标画在头的左边，不盖右边的牌子和屏
    text(ACT_ICON[a.act], sx + u * (st && st.iconL ? -0.45 : 0.45), sy - u * 0.12, u * 0.36, INK);
  }
  if (a.watchedAt && SIM.S.t - a.watchedAt < 3 && a.act) { ctx.beginPath(); ctx.ellipse(sx + u * 0.55, sy + u * 0.35 + ((SIM.S.t - a.watchedAt) % 1) * u * 0.25, u * 0.07, u * 0.11, 0, 0, 7); fillStroke('#8fd3ff', OUT, 1); }   // 被人盯着冒一滴汗（P1）
  if (a.check && SIM.S.t - a.check < 5) { ctx.beginPath(); ctx.arc(sx, sy - u * 0.2, u * 0.26, 0, 7); fillStroke('#2ecc71', INK, 1.5); text('✓', sx, sy - u * 0.18, u * 0.34, '#fff', 'center', 900); hit('check', a.id, [sx - u * 0.3, sy - u * 0.5, u * 0.6, u * 0.6], 3); }
}
// 躺倒时身上的小电池：空的，带一格红
function battery(a) {
  const q = actorXY(a), u = cam.k, [bx, by] = project(q.x + 0.35, q.y, 0.75), w = Math.max(9, u * 0.42), h = w * 0.5;
  rr(bx - w / 2, by - h / 2, w, h, h * 0.2); fillStroke('#fff', INK, Math.max(1, u * 0.04));
  ctx.fillStyle = INK; ctx.fillRect(bx + w / 2, by - h * 0.2, w * 0.1, h * 0.4);
  ctx.fillStyle = '#ff4d4d'; ctx.fillRect(bx - w / 2 + 2, by - h / 2 + 2, Math.max(1.5, w * 0.16), h - 4);
}
// 名牌：每个 NPC 都带（分身也带）。位置由 tags.mjs 的纯函数排开，离本人远了拉一条细线
function drawTags() {
  const S = SIM.S, sel = VIEW.sel && VIEW.sel.kind === 'actor' ? VIEW.sel.id : null;
  const vis = S.actors.filter(a => { if ((a.role === 'human' && !S.humanOn) || artBenchProp(a)) return false; const [x, y] = project(a.x, a.y, 0); return x > -40 && x < W + 40 && y > -40 && y < H + 60; }); // 镜头外的不排
  const items = tagItems(vis.map(artTagActor), a => tagName(a, C.roles, C.ui), project, cam.k);
  if (ART.on) items.forEach((it, i) => {                                     // 第二版：名牌前面一个家族色的小圆点（STYLE 8）；最下面一间 Unity 项目的名牌不往下挤进主干仓库
    it.w += it.fs * TAG_DOT;
    const a = vis[i], r = roomAt(a.x, a.y);
    if (r && r.zone === 'slot' && r.y1 >= 20) it.y1 = Math.max(project(a.x, r.y1, 1.05)[1], it.y + it.h / 2);
  });
  const tags = layoutTags(items, { x0: 2, y0: 2, x1: W - 2, y1: H - 2 }, ART.blocks);   // 第二版：名牌让开门牌和后墙上的单子卡片（美术关着时这张表是空的）
  ctx.save();
  for (const t of tags) if (t.lead) {
    ctx.strokeStyle = 'rgba(58,51,64,.45)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(t.ax, t.ay); ctx.lineTo(t.x + t.w / 2, t.y + (t.y > t.ay ? 0 : t.h)); ctx.stroke();
    ctx.beginPath(); ctx.arc(t.ax, t.ay, 1.8, 0, 7); ctx.fillStyle = 'rgba(58,51,64,.6)'; ctx.fill();
  }
  vis.forEach((a, i) => {
    const t = tags[i];
    if (ART.on) return artTag(a, t, a.id === sel);
    rr(t.x, t.y, t.w, t.h, t.h / 2); fillStroke(a.down ? 'rgba(230,230,230,.92)' : 'rgba(255,253,247,.94)', a.id === sel ? '#3d7bff' : 'rgba(58,51,64,.35)', a.id === sel ? 2 : 1);   // 分身的名牌和本体一样，只是名字后面带 -a、-b
    text(t.label, t.x + t.w / 2, t.y + t.h / 2 + 0.5, t.fs, a.down ? '#777' : INK, 'center', 700);
  });
  ctx.restore();
}
// 第二版的名牌：象牙色小胶囊，深棕紫细边，底下一道浅浅的唇；前面一个家族色的圆点（Claude 橙、Codex 白底银蓝边、Gemini 紫、程序灰、同事蓝、用户绿）
const TAG_DOT = 0.85, FAM_DOT = { claude: ['#F08A24', '#B85F10'], codex: ['#FFFFFF', '#7F9CD6'], gemini: ['#8E6CFF', '#5B3FC4'], script: ['#BDB7C9', '#857D94'], human: ['#3D7BFF', '#2450B8'], user: ['#6CCB7B', '#3E8C4C'] };
function artTag(a, t, sel) {
  const fam = a.role === 'human' ? 'user' : roleInfo(a).family, [dc, de] = FAM_DOT[fam] || FAM_DOT.script, h = t.h, r = h / 2;
  rr(t.x, t.y + Math.max(1, h * 0.12), t.w, h, r); ctx.fillStyle = 'rgba(74,59,79,.22)'; ctx.fill();   // 唇
  rr(t.x, t.y, t.w, h, r); fillStroke(a.down ? '#ECE8E4' : '#FFF8EE', sel ? '#3d7bff' : 'rgba(74,59,79,.62)', sel ? 2 : 1);
  const d = t.fs * 0.52, cx = t.x + t.fs * 0.35 + d / 2, cy = t.y + h / 2;
  ctx.beginPath(); ctx.arc(cx, cy, d / 2, 0, 7); fillStroke(a.down ? '#cfcfcf' : dc, a.down ? '#999' : de, Math.max(1, t.fs * 0.1));
  const dot = t.fs * TAG_DOT; text(t.label, t.x + dot + (t.w - dot) / 2 - t.fs * 0.05, cy + 0.5, t.fs, a.down ? '#777' : ART_INK, 'center', 700);
}
// 地面动线：沿主流程 ①→⑨ 画一条带箭头的淡色带，再回到 ①
function drawFlow() {
  const u = cam.k, pts = FLOW.map(([x, y]) => project(x, y, 0.01));
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.strokeStyle = 'rgba(255,170,60,.22)'; ctx.lineWidth = u * 0.95; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,150,40,.35)'; ctx.lineWidth = Math.max(1, u * 0.05); ctx.setLineDash([u * 0.5, u * 0.35]); ctx.lineDashOffset = -NOW * u * 0.8; ctx.stroke(); ctx.setLineDash([]);
  // 箭头：每 3 格一个，顺着 ①→⑨ 的方向往前流（next：下一个箭头离这一段起点还有多远，随时间变大，箭头才是往前走）
  let next = flowArrowStart(NOW);
  for (let i = 1; i < FLOW.length; i++) {
    const [x0, y0] = FLOW[i - 1], [x1, y1] = FLOW[i], len = Math.hypot(x1 - x0, y1 - y0);
    let d = next;
    for (; d < len; d += FLOW_GAP) {
      const f = d / len, [cx, cy] = project(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, 0.01), an = Math.atan2((y1 - y0) * YS, x1 - x0);
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(an); ctx.beginPath(); ctx.moveTo(-u * 0.22, -u * 0.26); ctx.lineTo(u * 0.12, 0); ctx.lineTo(-u * 0.22, u * 0.26);
      ctx.strokeStyle = 'rgba(230,120,20,.55)'; ctx.lineWidth = Math.max(1.5, u * 0.09); ctx.stroke(); ctx.restore();
    }
    next = d - len;
  }
  ctx.restore();
}
// 周四专线：AI 审核台 → 主干仓库的库门，紫色虚线，平时淡、周四亮
function drawThuLine() {
  const u = cam.k, pts = FLOW_THU.map(([x, y]) => project(x, y, 0.02)), thu = SIM.S.weekday === 3;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.strokeStyle = thu ? 'rgba(124,77,255,.75)' : 'rgba(124,77,255,.35)'; ctx.lineWidth = Math.max(2, u * 0.14); ctx.setLineDash([u * 0.35, u * 0.25]); ctx.lineDashOffset = -NOW * u * (thu ? 1 : 0.3); ctx.stroke(); ctx.setLineDash([]);
  const [mx, my] = pts[3]; pill(C.ui.flowThu, mx, my - u * 0.45, Math.max(8, u * 0.28), thu ? '#7c4dff' : '#ece4ff', thu ? '#fff' : '#5b3fc4', 'rgba(124,77,255,.6)');
  ctx.restore();
}
// 九站的圆形站号：立在每站的后墙上（工位列立在第一间）；导览走到哪站，哪站亮起来；点了出这一站的说明
const BADGE_AT = { feishu: [8.2, 0, 2.0, 'feishuA'], gate: [14.4, 0, 2.75, 'gate'], plan: [26.3, 0, 2.75, 'plan'], queue: [34.3, 0, 2.75, 'queue'], slot: [45.3, 0, 2.75, 'slot0'], dock: [35.0, 20, 1.5, 'dock'], archive: [26.4, 20, 1.5, 'archive'], receipt: [14.4, 20, 1.5, 'receipt'] };
function tourZone() {
  if (tourI < 0) return null;
  const f = C.tour[tourI].focus, [k, id] = f.split(':');
  if (k === 'zone') return id;
  if (k === 'role') return id === 'bugbot' ? 'feishu' : id === 'expert' ? 'plan' : null;
  if (k === 'station') return (C.stations[id] || {}).where || null;         // 讲到某张台子时，亮它所在那一站
  return null;
}
function drawBadges() {
  if (ART.on && artStationSigns()) return;                                   // 第二版：站号是走廊上的立牌（立牌的图到了才这么摆，见 stationSignsInto）
  const u = cam.k, lit = tourZone();
  for (const [zone, [x, y, z, room]] of Object.entries(BADGE_AT)) {
    const n = C.zones[zone] && C.zones[zone].station; if (!n) continue;
    // 第二版休息角：长凳那排坐着的人名牌在茶几下沿，正好压在回执口后墙上的 ⑧ 上，圆牌挪到墙的下半截（名牌也让开它）
    const low = zone === 'receipt' && ART.on && artProp('lounge', 'bench');
    const [sx, sy] = project(x, y, low ? ART_BADGE8_Z : z), on = zone === lit, r = Math.max(8, u * (on ? 0.5 : 0.36)) * (on ? 1 + 0.08 * Math.sin(NOW * 6) : 1);
    if (on) { ctx.beginPath(); ctx.arc(sx, sy, r * 1.55, 0, 7); ctx.fillStyle = 'rgba(255,217,90,.45)'; ctx.fill(); }
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); fillStroke(on ? '#ffd95a' : '#ff9a3c', '#fff', Math.max(1.5, u * 0.06));
    ctx.beginPath(); ctx.arc(sx, sy, r + Math.max(1, u * 0.03), 0, 7); ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke();
    text(String(n), sx, sy + 0.5, r * 1.15, on ? INK : '#fff', 'center', 900);
    hit('zone', room, [sx - r - 2, sy - r - 2, r * 2 + 4, r * 2 + 4], 4);
    artBlock(sx - r - 2, sy - r - 2, r * 2 + 4, r * 2 + 4);                 // 站号圆牌：名牌让开（第二版）
  }
}
const ART_BADGE8_Z = 0.4;
// 第二版：八块站号立牌跟家具一起按前后排序画（立在地上，人走过时前后遮挡对）
function stationSignsInto(D) {
  if (!ART.on || !artStationSigns()) return;
  for (const [zone, [, , , room]] of Object.entries(BADGE_AT)) {
    const n = C.zones[zone] && C.zones[zone].station, at = ART_SIGNS[zone]; if (!n || !at) continue;
    D.push({ key: at[1], fn: () => { const o = artStationSign(zone, n, zone === tourZone()); if (!o) return; const [r, p] = o; hit('zone', room, [Math.min(r[0], p[0]) - 2, r[1] - 2, Math.max(r[2], p[2]) + 4, r[3] + 4], 4); artBlock(p[0] - 2, p[1] - 2, p[2] + 4, p[3] + 4); } });
  }
}
function bubble(sx, sy, title, body, maxW) {
  ctx.font = `600 13px system-ui,"Microsoft YaHei",sans-serif`;
  const lines = Array.isArray(body) ? body.flatMap(l => wrap(l, maxW || 220)) : wrap(body, maxW || 220); const w = Math.min(maxW || 220, Math.max(...lines.map(l => ctx.measureText(l).width), ctx.measureText(title).width)) + 20, h = 24 + lines.length * 18;
  const x = Math.max(4, Math.min(W - w - 4, sx - w / 2)), y = Math.max(4, sy - h - 12);
  if (ART.on) { artBalloon(x, y, w, h, sx, '#FFF8EE', ART_INK); text(title, x + 10, y + 13, 11, '#6C72E4', 'left', 800); lines.forEach((l, i) => text(l, x + 10, y + 31 + i * 18, 13, ART_INK, 'left', 600)); return; }
  rr(x, y, w, h, 12); fillStroke('#fff', INK, 2);
  ctx.beginPath(); ctx.moveTo(sx - 7, y + h - 1); ctx.lineTo(sx, y + h + 9); ctx.lineTo(sx + 7, y + h - 1); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = INK; ctx.stroke();
  text(title, x + 10, y + 13, 11, '#3d7bff', 'left', 800);
  lines.forEach((l, i) => text(l, x + 10, y + 31 + i * 18, 13, INK, 'left', 500));
}
// 第二版的对话气泡：手绘感的圆角气泡，尖角和气泡一笔描出来（不在接缝处断开），底下一道淡淡的唇（风格板第 3 组）
function artBalloon(x, y, w, h, tx, fill, line, lw = 2) {
  const r = Math.min(14, h / 2), t = Math.max(x + r + 6, Math.min(x + w - r - 6, tx)), path = () => {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(t + 7, y + h); ctx.lineTo(tx, y + h + 10); ctx.lineTo(t - 5, y + h); ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  };
  ctx.save(); ctx.translate(0, 3); path(); ctx.fillStyle = 'rgba(74,59,79,.18)'; ctx.fill(); ctx.restore();
  path(); ctx.fillStyle = fill; ctx.fill(); ctx.lineJoin = 'round'; ctx.strokeStyle = line; ctx.lineWidth = lw; ctx.stroke();
}
function wrap(s, maxW) { const out = []; let cur = ''; for (const ch of s) { if (ctx.measureText(cur + ch).width > maxW) { out.push(cur); cur = ch; } else cur += ch; } if (cur) out.push(cur); return out; }
// Bugbot 回群说话、同事要后续单的气泡（几秒后消失）
function sayBubble(f, age) {
  const a = f.a && SIM.A[f.a]; if (!a) return;
  const t = f.id && SIM.S.tickets.find(x => x.id === f.id);
  let msg = f.text ? f.text : f.key === 'followUp' ? C.stats.followUp : (C.ui[f.key] || '').replace('{n}', f.id).replace('{text}', t ? askOf(t).done || '' : '');
  const q = actorXY(a), u = cam.k, [sx, sy] = project(q.x, q.y, headTop(a) + 0.5);
  ctx.save(); ctx.globalAlpha = Math.min(1, (3.5 - age) * 2);
  ctx.font = `600 ${Math.max(10, u * 0.34)}px system-ui,"Microsoft YaHei",sans-serif`;
  const lines = wrap(msg, Math.max(120, u * 6)), fs = Math.max(10, u * 0.34), w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 14, h = lines.length * fs * 1.35 + 8;
  const x = sx - w / 2, y = sy - h - 6;
  if (ART.on) artBalloon(x, y - 4, w, h, sx, f.key === 'followUp' ? '#FFE3DD' : '#FFF8EE', ART_INK, 1.5);   // 第二版：象牙色气泡、深色边，带尖角
  else rr(x, y, w, h, 8), fillStroke(f.key === 'followUp' ? '#ffe3e3' : '#e8f1ff', '#3d7bff', 1.5);
  lines.forEach((l, i) => text(l, x + 7, y - (ART.on ? 4 : 0) + 4 + fs * 0.7 + i * fs * 1.35, fs, ART.on ? ART_INK : INK, 'left', 600));
  ctx.restore();
}
function drawFx() {
  const S = SIM.S, u = cam.k;
  for (const f of S.fx) {
    const age = S.t - f.t;
    if (f.k === 'say') { if (age < 3.5) sayBubble(f, age); continue; }
    if (age > 1.6) continue;
    const a = f.a && SIM.A[f.a], x = a ? a.x : f.x, y = a ? a.y : f.y, [sx, sy] = project(x, y, 2.5 + age * 0.6);
    ctx.globalAlpha = Math.max(0, 1 - age / 1.6);
    if (f.k === 'stamp') { ctx.beginPath(); ctx.arc(sx, sy, u * (0.3 + age * 0.4), 0, 7); ctx.strokeStyle = '#e74c3c'; ctx.lineWidth = 3; ctx.stroke(); text('✓', sx, sy, u * 0.4, '#e74c3c', 'center', 900); }
    else if (f.k === 'size') pill(f.size, sx, sy - u * 0.3, u * { S: 0.4, M: 0.5, L: 0.62 }[f.size], SIZE_COL[f.size]);
    else if (f.k === 'shot' || f.k === 'preview') { const [px, py] = project(x, y, 1); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(px - u, py - u * 1.4, u * 2, u * 1.8); pill(C.acts.shot, sx, sy, u * 0.34, '#fff'); }
    else if (f.k === 'bark') pill(C.ui.bark, sx, sy, u * 0.42, '#ffd95a');
    else if (f.k === 'meow') { const [mx, my] = project(x, y, 1.6 + age * 0.4); pill(C.ui.meow, mx, my, Math.max(10, u * 0.42), '#d8e4ff', '#2a55b8', '#3d7bff'); }
    else if (f.k === 'woken') text('!', sx, sy, u * 0.6, '#e74c3c', 'center', 900);
    else if (f.k === 'fail') { ctx.beginPath(); ctx.arc(sx, sy, u * 0.3, 0, 7); fillStroke('#ff6b6b', INK, 1.5); text('✗', sx, sy, u * 0.4, '#fff', 'center', 900); }
    else if (f.k === 'brief') { rr(sx - u * 0.2, sy - u * 0.25, u * 0.4, u * 0.5, u * 0.04); fillStroke('#fff', INK, 1); }
    else if (f.k === 'pop') { const pool = L.lab.stations.pool, [px, py] = project(pool.x0 + 1.1, pool.y0 + 0.2, pool.h + 0.5 + age * 1.2); ctx.beginPath(); ctx.arc(px, py, u * 0.14, 0, 7); fillStroke('#ffe3cc', INK, 1); }
    else if (f.k === 'pick') { const [px, py] = project(x, y, 2.6 + age * 0.4); pill('⭐ ' + C.ui.pickBadge, px, py, u * 0.36, '#ffd95a'); }
    else if (f.k === 'sameBranch') { const sl = L.slots[f.i]; const [px, py] = project(sl.lamp.x + 1.6, sl.lamp.y, 2.3 + age * 0.3); pill(C.ui.sameBranch, px, py, u * 0.3, '#d9f7e0', '#2f7d4a'); }
    else if (f.k === 'ready') pill('✓ ' + C.ui.codeReady, sx, sy, u * 0.28, '#d9f7e0', '#2f7d4a');
    else if (f.k === 'bins') { const d = L.dock; [['fix', f.fix], ['skip', f.skip], ['left', f.left]].forEach(([b, n], j) => { for (let i = 0; i < n; i++) { const u2 = Math.min(1, age / (0.5 + i * 0.12 + j * 0.1)), p0 = d.aiTop, p1 = d.bins[b]; const [bx, by] = project(p0.x + (p1.x - p0.x) * u2, p0.y + (p1.y - p0.y) * u2, 1.5 + Math.sin(u2 * Math.PI) * 0.8 - u2 * 1.1); ctx.fillStyle = '#fffdf7'; ctx.fillRect(bx - u * 0.12, by - u * 0.08, u * 0.24, u * 0.16); ctx.strokeStyle = INK; ctx.strokeRect(bx - u * 0.12, by - u * 0.08, u * 0.24, u * 0.16); } }); }
    else if (f.k === 'boxes') { const s = L.dock.shelf, pk = L.dock.build; for (let i = 0; i < f.n; i++) { const u2 = Math.min(1, age / (0.5 + i * 0.15)), x0 = s.x0 + 0.6 + i * 0.93, x1 = (pk.x0 + pk.x1) / 2, y0 = s.y0 + 0.4, y1 = (pk.y0 + pk.y1) / 2; const [bx, by] = project(x0 + (x1 - x0) * u2, y0 + (y1 - y0) * u2, 1.6 + Math.sin(u2 * Math.PI) * 1.2); ctx.globalAlpha = u2 < 1 ? 1 : Math.max(0, 1 - (age - 1)); rr(bx - u * 0.25, by - u * 0.25, u * 0.5, u * 0.4, 3); fillStroke('#f0cf98', INK, 1); } }
    ctx.globalAlpha = 1;
  }
}

// ---------- 一帧 ----------
function drawWorld() {
  HITS.length = 0; SIGNS.length = 0; VIEW.signs.length = 0;
  const S = SIM.S, mood = humanMood();
  droneUpdate();                                                             // 第二版：给这一帧在飞的东西配无人机
  ctx.fillStyle = '#efe8da'; ctx.fillRect(0, 0, W, H);
  flat(-0.6, -0.4, 9.6, 27.6, '#e6f1ff');
  flat(9.6, -0.4, 10.6, 28.2, '#e0dacd');
  flat(10.6, -0.4, BOUNDS.x1, 28.2, '#e8e0d0');
  floorGrid({ x0: 10.6, y0: 0, x1: BOUNDS.x1, y1: 28 }, 'rgba(120,100,70,.06)');
  for (const r of ROOMS) if (!r.outside && !r.open) shadow(r.x0, r.y0, r.x1, r.y1, 1.2, 0.07);   // 房间外墙的落地影
  artFrame(); artCorridor();
  for (const r of ROOMS) {
    const rect = flat(r.x0, r.y0, r.x1, r.y1, r.zone === 'human' ? '#ece3d3' : FLOOR[r.zone]);    // 人的工位是开放区：外圈是走道地面，隔板里铺地毯
    if (artFloors(r)) { hit('zone', r.id, rect, 0); continue; }             // 第二版：铺材质（不画格纹）
    floorGrid(r, r.outside ? 'rgba(61,123,255,.08)' : 'rgba(110,80,40,.08)');
    if (r.zone === 'human') { const p = L.human.pen; flat(p.x0 + 0.1, p.y0 + 0.1, p.x1 - 0.1, p.y1 - 0.1, FLOOR.human, 0, 'rgba(160,90,60,.3)'); }
    if (r.zone === 'slot') { const sl = L.slots[r.slot]; flat(sl.test.x0, sl.test.y0, sl.test.x1, sl.test.y1, '#dbe6f7'); floorGrid(sl.test, 'rgba(42,85,184,.08)'); }   // 实测间换一种地面
    hit('zone', r.id, rect, 0);
  }
  drawFlow(); drawThuLine();
  droneShadows(); eggDroneShadow();                                          // 无人机在地上的影子：家具和人之前（彩蛋层送饮料的那架也是）
  const D = [];
  for (const r of ROOMS) D.push(...wallsOf(r));
  D.push(...props());
  stationSignsInto(D);
  eggsInto(D);                                                               // 彩蛋层：门口的鲸娘和招聘告示（第二版、美术开着才有）
  for (const a of S.actors) {
    if (a.role === 'human' && !S.humanOn) continue;
    if (artBenchProp(a)) continue;                                           // 替补席：第二版长凳的图到了就是那条长凳（点长凳出它的说明）
    D.push({ key: actorKey(a), fn: () => {
      const q = actorXY(a), [sx, sy] = project(q.x, q.y, 0);
      ctx.save(); let al = a.clone ? Math.min(1, (S.t - a.born) * 2 + 0.2) : 1;   // 分身和本体画得一样，只在刚出现时淡入一下
      if (VIEW.follow) { const t = S.tickets.find(x => x.id === VIEW.follow); if (!(t && t.loc.k === 'actor' && t.loc.a === a.id)) al *= 0.45; }
      ctx.globalAlpha = al; drawChar(a, sx, sy - eggHop(a), cam.k, mood); ctx.restore();   // eggHop：秘籍时原地蹦三下（彩蛋关着恒为 0）
      const u = cam.k, ht = charHeight(a.role, a) * ZS;
      hit('actor', a.id, artHitRect(a, [sx - u * 0.6, sy - u * ht - u * 0.1, u * 1.2, u * ht + u * 0.25]), 2);
    } });
  }
  for (const t of S.tickets) if (!(t.loc.k === 'archive' && !t.fly) && !droneAir(t)) D.push({ key: artTicketXYZ(t)[1] + 0.3, fn: () => drawTicket(t) });   // 吊在无人机下面的由无人机层画
  for (const b of S.bundles) if (!droneAir(b)) D.push({ key: b.y + 0.3, fn: () => drawBundle(b) });
  for (const o of S.reqs) if (!droneAir(o)) D.push({ key: o.y + 0.3, fn: () => drawReq(o) });
  D.sort((p, q) => p.key - q.key);
  for (const d of D) d.fn();
  droneLayer(); eggDroneLayer();                                             // 无人机和吊着的东西：在所有东西上面，牌子和名牌下面（彩蛋层送饮料的那架画在后面）
  artLight();                                                                // 第二版：整个画面从左上来一层很淡的暖光（名牌、站号画在它上面）
  for (const [r, h] of SIGNS) roomSign(r, h);
  drawBadges();
  for (const a of S.actors) overlay(a);
  drawTags();
  drawFx();
  const b = SIM.A.human; const [sx, sy] = project(b.x + 2.6, b.y + 0.2, 2.6);
  pill((mood === 'fried' ? '💦 ' : mood === 'off' ? '🌙 ' : '') + C.humanMoods[mood], sx, sy, Math.max(9, cam.k * 0.36), mood === 'fried' ? '#ffb0b0' : mood === 'swamped' ? '#ffd0d0' : mood === 'off' ? '#ddd' : '#fff');
  eggDrawLate();                                                             // 彩蛋气泡（全楼最多一个）、Unity 编译悬浮条：画在用户心情牌子上面，不被它挡
}
