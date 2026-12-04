// 第二版美术：加载贴图，按清单画角色和家具，铺地面材质，叠投影和柔光。
// ART_MANIFEST 由 build.mjs 注入：第一版单文件里是 null，什么都不加载，全部走程序画法；地址带 ?art=off 也一样。
// 数据驱动：哪个角色、哪件家具的图加载成功了就用图，缺了或加载失败的那一样退回第一版的画法。
const ART = { on: false, chars: {}, props: {}, tiles: {}, pats: {}, seat: 0, lastT: 0, blocks: [] };   // blocks：这一帧画出来的门牌、单子卡片的屏幕矩形，名牌要让开
const ART_PROC = 0.78;                                                        // 没贴图的角色缩到和贴图角色差不多高（贴图站高约 1.7 格）
const ART_STAND_H = 218 / 128;                                                // 贴图角色站着的高度（格）
const SHADOW_RGB = '90,74,106';                                               // 投影 #5A4A6A
const ART_INK = '#4A3B4F', WOOD = '#C9A77A', WOOD_DK = '#9A7650', WOOD_LT = '#E2C79C';
// 各岗位的招牌动作：做这些事的时候用 act 姿势（'*' 表示做什么都用）。坐在位子上干的优先用 sit
// 用户不在这张表里：他的 act 画的是坐着抬手指点，只在工位上处理件的时候用（见 artPose）；起身转圈看人时站着，不然就成了坐在地上指人
const ART_SIG = {
  lead: '*', play: ['playing', 'recording'], review: ['reviewing', 'recheck'], bugbot: ['noting', 'tossing', 'reporting', 'tellGroup'],
  dog: ['bark'], cat: ['meow'], fix_sol: ['fixing', 'rework'], merge: ['merging'],                 // 合并-Sol：在货架前、审核台上合并时举印章；写审核汇总时站着
  advisor_plan: ['advise'], advisor_copy: ['proofread'], expert: ['expertPick'], mika: ['tuning'],   // 项目经理-Opus 在模拟里只干一件事：站在看板墙前调流程（读验收列表是采集-Haiku，拆意见是主程）
  scout_haiku: ['scouting'], scout_sonnet: ['scouting'], scout_luna: ['scouting'], fe_opus: ['worktree'], fe_sonnet: ['worktree'],
  logic_astra: ['worktree'], senior_astra: ['worktree'],
};

// ---------- 加载 ----------
function artLoad(done) {
  const M = typeof ART_MANIFEST !== 'undefined' ? ART_MANIFEST : null;
  if (!M || /[?&]art=off\b/.test(location.search)) return done();
  ART.on = true;
  const jobs = [];
  for (const [key, c] of Object.entries(M.chars || {})) {
    const e = ART.chars[key] = { scale: c.scale || 1, flipWalk: !!c.flipWalk, footY: c.footY || 236, of: c.of || null, poses: {} };
    for (const [pose, f] of Object.entries(c.poses || {})) jobs.push([f, im => { e.poses[pose] = artMips(im); }]);
  }
  for (const [room, g] of Object.entries(M.props || {})) for (const [name, it] of Object.entries(g.items || {})) {
    jobs.push([it.file, im => { ART.props[room + '/' + name] = { size: it.size || [im.width, im.height], foot: it.foot || [1, 1], anchor: it.anchor || [im.width / 2, im.height], seats: it.seats, stickers: it.stickers, stickerSize: it.stickerSize, img: artMips(im) }; }]);
  }
  for (const [name, f] of Object.entries(M.tiles || {})) jobs.push([f, im => { ART.tiles[name] = artMips(im); }]);
  const box = document.createElement('div'); box.id = 'artLoad';
  box.innerHTML = `<div class="al"><b></b><i><s></s></i><span></span></div>`;
  box.querySelector('b').textContent = (C.ui && C.ui.artLoading) || '';
  document.body.appendChild(box);
  let n = 0, finished = false; const fail = [];
  const bar = box.querySelector('s'), num = box.querySelector('span');
  const finish = () => {
    if (finished) return; finished = true; box.remove();
    for (const [k, e] of Object.entries(ART.chars)) if (!Object.keys(e.poses).length) delete ART.chars[k];   // 一个姿势都没加载到的角色整个退回程序画法（同事只有 sit 一帧也能用）
    ART.humanLooks = ['human', ...Object.keys(ART.chars).filter(k => ART.chars[k].of === 'human')].filter(k => ART.chars[k]);   // 用户的几套造型：每次打开随机取一套
    if (fail.length) console.warn('art: ' + fail.length + ' file(s) missing, drawn by code instead', fail);
    done();
  };
  const tick = () => { n++; bar.style.width = (n / jobs.length * 100).toFixed(1) + '%'; num.textContent = n + ' / ' + jobs.length; if (n >= jobs.length) finish(); };
  if (!jobs.length) return finish();
  setTimeout(finish, 20000);                                                  // 网络卡住也别一直停在加载页
  for (const [f, ok] of jobs) {
    const im = new Image();
    im.onload = () => { if (!finished) { try { ok(im); } catch (e) { fail.push(f); } } tick(); };
    im.onerror = () => { fail.push(f); tick(); };
    im.src = f;
  }
}
// 缩小用的多级图：全景下一格只有 30 像素，直接把 256 的图缩到 50 像素会起锯齿；先备好 1/2、1/4、1/8
function artMips(im) {
  const L = [{ c: im, s: 1 }]; let src = im, w = im.width, h = im.height, s = 1;
  while (w > 24 && h > 24 && L.length < 4) {
    w = Math.max(1, Math.round(w / 2)); h = Math.max(1, Math.round(h / 2)); s /= 2;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h);
    L.push({ c, s }); src = c;
  }
  return { w: im.width, h: im.height, L };
}
function artLevel(m, dw) {
  const need = dw * (window.devicePixelRatio || 1) / m.w;
  let lv = m.L[0]; for (const x of m.L) if (x.s >= need * 0.9) lv = x;
  return lv;
}
function artBlit(m, dx, dy, dw, dh) { const lv = artLevel(m, dw); ctx.drawImage(lv.c, dx, dy, dw, dh); }
function artProp(room, name) { return ART.on ? ART.props[room + '/' + name] || null : null; }
// 把一件家具按清单的 anchor（占地前沿正中）放到世界坐标 (x, y, z)；sc 是按布局算出来的等比缩放
function artPlace(it, x, y, z = 0, sc = 1, ax, ay) {
  const [sx, sy] = project(x, y, z), f = cam.k / 128 * sc;
  const dx = sx - (ax ?? it.anchor[0]) * f, dy = sy - (ay ?? it.anchor[1]) * f, dw = it.size[0] * f, dh = it.size[1] * f;
  artBlit(it.img, dx, dy, dw, dh);
  return [dx, dy, dw, dh];
}
// 贴图里某个像素点在屏幕上的位置（叠屏幕、录屏灯用）
function artPt(it, x, y, sc, px, py, z = 0) { const [sx, sy] = project(x, y, z), f = cam.k / 128 * sc; return [sx + (px - it.anchor[0]) * f, sy + (py - it.anchor[1]) * f, f]; }

// ---------- 投影、柔光 ----------
let ART_BLOB = null;
function artBlob() {
  if (ART_BLOB) return ART_BLOB;
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 32, 0, 64, 32, 64);
  r.addColorStop(0, `rgba(${SHADOW_RGB},1)`); r.addColorStop(0.55, `rgba(${SHADOW_RGB},.75)`); r.addColorStop(1, `rgba(${SHADOW_RGB},0)`);
  g.setTransform(1, 0, 0, 0.5, 0, 16); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return (ART_BLOB = c);
}
// 一块软投影：中心屏幕坐标、半宽、半高（像素）、不透明度
function artShadowAt(cx, cy, rx, ry, a = 0.24) {
  ctx.save(); ctx.globalAlpha *= a; ctx.drawImage(artBlob(), cx - rx * 1.25, cy - ry * 1.25, rx * 2.5, ry * 2.5); ctx.restore();
}
// 家具脚下：按占地往右下偏一点（光从左上来）
function artGroundShadow(x0, y0, x1, y1, a = 0.24) {
  const p = project((x0 + x1) / 2 + 0.14, (y0 + y1) / 2 + 0.1, 0), k = cam.k;
  artShadowAt(p[0], p[1], (x1 - x0) / 2 * k * 1.02, Math.max(0.18, (y1 - y0) / 2) * k * YS * 1.05, a);
}
function artLight() {
  if (!ART.on) return;
  const g = ctx.createLinearGradient(0, 0, W * 0.75, H * 1.0);
  g.addColorStop(0, 'rgba(255,214,150,0.13)'); g.addColorStop(0.5, 'rgba(255,220,170,0.04)'); g.addColorStop(1, 'rgba(255,220,170,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
// 屏幕、体验台的一圈微光（画在贴图后面）
function artGlow(cx, cy, rx, ry, rgb, a) {
  ctx.save(); const r = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
  r.addColorStop(0, `rgba(${rgb},${a})`); r.addColorStop(1, `rgba(${rgb},0)`);
  ctx.translate(cx, cy); ctx.scale(1, ry / rx); ctx.translate(-cx, -cy); ctx.fillStyle = r; ctx.beginPath(); ctx.arc(cx, cy, rx, 0, 7); ctx.fill(); ctx.restore();
}

// ---------- 地面材质 ----------
function artTile(name, x0, y0, x1, y1) {
  const m = ART.on && ART.tiles[name]; if (!m) return false;
  const tilePx = 2 * cam.k, lv = artLevel(m, tilePx), key = name + '@' + lv.s;
  const pat = ART.pats[key] || (ART.pats[key] = ctx.createPattern(lv.c, 'repeat'));
  const o = project(0, 0, 0), f = cam.k / 128 / lv.s;                        // 一张材质 256 像素 = 2 格，纵向跟着 0.8 压
  pat.setTransform(new DOMMatrix([f, 0, 0, f * YS, o[0], o[1]]));
  const a = project(x0, y0, 0), b = project(x1, y1, 0); ctx.fillStyle = pat; ctx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
  return true;
}
// 换了材质的地面：Unity 项目的开发区、实测间，用户的工位，中间一段走道
function artFloors(r) {
  if (!ART.on) return false;
  if (r.zone === 'slot') {
    const sl = L.slots[r.slot];
    if (!ART.tiles.mint_mat || !ART.tiles.esd_blue) return false;
    artTile('mint_mat', sl.dev.x0, sl.dev.y0, sl.dev.x1, sl.dev.y1); artTile('esd_blue', sl.test.x0, sl.test.y0, sl.test.x1, sl.test.y1);
    return true;
  }
  if (r.zone === 'human') {
    if (!ART.tiles.peach_carpet || !ART.tiles.corridor) return false;
    const p = L.human.pen;
    artTile('corridor', r.x0, r.y0, r.x1, r.y1);
    artTile('peach_carpet', p.x0 + 0.1, p.y0 + 0.1, p.x1 - 0.1, p.y1 - 0.1);
    const a = project(p.x0 + 0.1, p.y0 + 0.1, 0), b = project(p.x1 - 0.1, p.y1 - 0.1, 0);
    ctx.strokeStyle = 'rgba(154,118,80,.35)'; ctx.lineWidth = Math.max(1, cam.k * 0.03); ctx.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
    return true;
  }
  if (r.zone === 'feishu') return artTile('feishu_floor', r.x0, r.y0, r.x1, r.y1);   // 飞书群：浅蓝灰地毯；墙和群聊大屏照旧程序画
  return false;
}
// 中间一段走道：用户的工位和 Unity 项目之间（排队区、测试准备区、审查台和四间 Unity 项目之间那条竖廊）
function artCorridor() { if (ART.on) artTile('corridor', 35, -0.4, 38, 19.9); }

// ---------- 墙（程序画，按风格文档收拾：木色、深棕紫描边、有厚度） ----------
function artWallStyle(r) { return ART.on && r.zone === 'slot'; }
function artBox(x0, y0, x1, y1, h, top, front, z0 = 0) { return box(x0, y0, x1, y1, h, top, front, z0, ART_INK); }

// ---------- 角色 ----------
// 角色用哪一套贴图：同事按群取（群 A 用默认的，群 B 用 _b，群 C 用 _c，缺哪套用默认的）；用户用这次打开时随机到的那套；其余按岗位键
function artKeyOf(a) {
  if (typeof a === 'string') return a;
  if (COL_ROLES.includes(a.role) && a.group) { const v = a.role + ['', '_b', '_c'][a.group]; return ART.chars[v] && ART.chars[v].of === a.role ? v : a.role; }
  if (a.role === 'human' && ART.humanKey && ART.chars[ART.humanKey]) return ART.humanKey;
  return a.role;
}
function charArt(a) { if (!ART.on) return null; const e = ART.chars[artKeyOf(a)]; return e && Object.keys(e.poses).length ? e : null; }
// 「换一个造型」：贴图模式下在几套造型里换（只有一套时没得换），程序画法下换发型、眼镜、格子衫
function artHumanSets() { return ART.on && charArt('human') ? ART.humanLooks.length : 0; }
function artRerollHuman() { const L0 = ART.humanLooks || []; if (L0.length < 2) { ART.humanKey = L0[0] || null; return; } let k; do { k = L0[Math.floor(Math.random() * L0.length)]; } while (k === ART.humanKey); ART.humanKey = k; }
function artPh(a) { if (a._ph === undefined) { let h = 0; for (const ch of String(a.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; a._ph = (h % 1000) / 1000; } return a._ph; }
// 坐在桌后干活：Unity 项目开发区长桌后的座位上（桌子挡住腿，见 STYLE 7.1），或者用户坐在自己的椅子上
// 同事坐在飞书群的桌子后面（有贴图才这么摆；没有贴图照旧程序画）。ART_COL_SIT：人画在桌子后沿往后多少格，桌面挡住腰以下
const ART_COL_SIT = 0.19, ART_COL_DESK_H = 0.7;                             // 桌子画矮一点（模拟里 0.85），露出手和胸口
// 办公桌的图（feishu/col_desk_a、col_desk_b）到了就用图，两款按桌子的序号交替（a、b、a、b）；只到了一款就都用那一款
// 人的脚底落在桌子正面底边上方 ART_COL_FOOT_UP 像素（图里的像素，一格 128）那一行，横向对准清单的 seats
const ART_COL_FOOT_UP = 92;
function artColDeskImg(di) { const a = artProp('feishu', 'col_desk_a'), b = artProp('feishu', 'col_desk_b'); return (di % 2 ? b || a : a || b) || null; }
function artColDesk(a) { return COL_ROLES.includes(a.role) && a.group != null && L.groups[a.group] ? L.groups[a.group].desks[a.desk] : null; }
function artColSeat(a) {                                                      // 坐在哪（世界坐标）
  const d = artColDesk(a), it = artColDeskImg(a.desk), cx = (d.x0 + d.x1) / 2;
  if (!it) return { x: cx, y: d.y0 - ART_COL_SIT };
  const sc = (d.x1 - d.x0) / it.foot[0], seat = Array.isArray(it.seats) && it.seats.length ? it.seats[0] : it.anchor[0];
  return { x: cx + (seat - it.anchor[0]) / 128 * sc, y: d.y1 - ART_COL_FOOT_UP * sc / 128 / YS };
}
function artColDeskTopY(d, di) {                                              // 桌面前沿在屏幕上的 y（点击区只算这条线以上露出来的那截）
  const it = artColDeskImg(di), cx = (d.x0 + d.x1) / 2;
  if (!it) return project(cx, d.y0, ART_COL_DESK_H)[1];
  const sc = (d.x1 - d.x0) / it.foot[0]; return project(cx, d.y1, 0)[1] - 80 * cam.k / 128 * sc;   // 正面挡板约 80 像素高
}
function artDrawColDesk(d, di) {
  const it = artColDeskImg(di); if (!it) return null;
  const sc = (d.x1 - d.x0) / it.foot[0];
  artGroundShadow(d.x0, d.y0, d.x1, d.y1, 0.2);
  return artPlace(it, (d.x0 + d.x1) / 2, d.y1, 0, sc);
}
function artColSeated(a) { return !!artColDesk(a) && !!charArt(a); }
function artSeated(a) {
  if (a.role === 'human') return !!a.seated && !!artProp('human', 'user_chair');
  if (artColDesk(a)) return artColSeated(a);
  // 停在座位点上就算坐着，不管这会儿在不在干活（写完等审查、等实测时人还留在座位上）：
  // 模拟里的座位点落在长桌的占地里，按站着画的话人矮一截，脸被笔记本挡住一半
  return !a.moving && artSlotSeat(a) !== null;
}
function artOnPad(a) {
  if (a.moving || !artProp('unity', 'vr_pad')) return false;
  return L.slots.some(sl => Math.hypot(a.x - sl.pad.x, a.y - sl.pad.y) < 0.45);
}
function artSig(a) { const s = ART_SIG[a.role]; return s === '*' || (s && s.includes(a.act)); }
function artPose(a, e) {
  const P = e.poses;
  if (a.down && P.down) return 'down';
  if (a.moving && !(a.role === 'human' && a.seated)) { const i = Math.floor(NOW * 4 + artPh(a) * 2) % 2; return P['walk_' + (i + 1)] ? 'walk_' + (i + 1) : 'stand'; }   // 用户坐下那一刻模拟还没清 moving，按坐着算
  if (artSeated(a) && P.sit) return a.role === 'human' && a.act && P.act ? 'act' : 'sit';   // 用户坐着处理件：抬手指点；手上没件：手放膝上
  if (a.act && !a.stuck && !a.down && artSig(a) && P.act) return 'act';
  return P.stand ? 'stand' : P.sit ? 'sit' : Object.keys(P)[0];               // 只画了一帧的（同事只有 sit）就用那一帧
}
// 角色的高度（世界 z 单位，给头顶图标、点击框用）
function artCharHeight(role, a) { const e = charArt(a || role); return e ? ART_STAND_H * e.scale / ZS + 0.05 : 0; }
function drawCharArt(a, sx, sy, u) {
  const e = charArt(a); if (!e) return false;
  const pose = artPose(a, e), m = e.poses[pose], f = u / 128 * e.scale, ph = artPh(a);
  ctx.save(); ctx.translate(sx, sy);
  if (artOnPad(a)) ctx.translate(0, -0.12 * u);                              // 站在体验台上：抬到台面
  if (pose !== 'down') artShadowAt(0.08 * u, 0.02 * u, 0.42 * u * e.scale, 0.15 * u, 0.24);
  else artShadowAt(0.05 * u, 0.0, 0.8 * u * e.scale, 0.18 * u, 0.22);
  if (a.moving) ctx.translate(0, -Math.abs(Math.sin((NOW * 4 + ph * 2) * Math.PI)) * 0.045 * u * e.scale);   // 每拍一次轻轻弹起，换脚时落地
  else if (pose !== 'down') { const b = Math.sin(NOW * 2.4 + ph * 6.28) * (pose === 'sit' ? 0.007 : 0.013); ctx.scale(1 - b * 0.4, 1 + b); }   // 呼吸
  if (e.flipWalk && a.moving && (a.face || 1) < 0) ctx.scale(-1, 1);
  const dx = -m.w / 2 * f, dy = -e.footY * f, dw = m.w * f, dh = m.h * f;
  artBlit(m, dx, dy, dw, dh);                                                // 分身和本体画得一样（STYLE 6.4）
  ctx.restore();
  // 停着的人，脸（图里第 30～115 行、正中 116 像素宽）登记成名牌要让开的地方：方案室里军师的名牌原来正好盖住身后专家的脸
  if (!a.moving && pose !== 'down') artBlock(sx - 58 * f, sy + (30 - e.footY) * f, 116 * f, 85 * f);
  return true;
}
// 用户坐下时连人带椅往桌前挪：模拟里的椅子点在桌后一格多，画的时候拉到桌后沿，桌面挡住腿，才像坐在桌前
function artSeatY() { return L.human.desk.y0 - 0.32; }
// 坐下时人画在哪：用户是桌后沿那把椅子；开发区是长桌后、按清单 seats 摆的座位。不坐的返回 null
function artSeatSpot(a) {
  if (!ART.on) return null;
  if (a.role === 'human') return a.seated && artProp('human', 'user_chair') ? { x: L.human.chair.x, y: artSeatY() } : null;
  if (artColSeated(a)) return artColSeat(a);
  if (a.role === 'review' && !a.moving) for (const sl of L.slots) if (Math.hypot(a.x - sl.rev.x, a.y - sl.rev.y) < 0.15) return { x: sl.rev.x + 0.25, y: sl.rev.y + 0.3 };   // 审查站在长桌右端外侧，别压住桌角；往前半步，头顶的图标不碰墙根的盆栽
  if (!artSeated(a)) return null;
  const [sl, k] = artSlotSeat(a);
  return artTeamSeats(sl)[k];
}
// 坐下、起身时在模拟坐标和座位之间平滑过渡（约 0.15 秒），不跳
// 名牌挡不得的东西：画的时候登记一下它在屏幕上的矩形（每帧清空重记）
function artBlock(x, y, w, h) { if (ART.on) ART.blocks.push({ x, y, w, h }); }
function artFrame() {
  ART.blocks.length = 0;
  if (!ART.on) return;
  const dt = Math.min(0.1, Math.max(0, NOW - ART.lastT)); ART.lastT = NOW;
  for (const a of SIM.S.actors) {
    const sp = artSeatSpot(a);
    if (sp) { a._spot = sp; a._from = { x: a.x, y: a.y }; }                  // _from：坐下时模拟里的位置（用户是椅子点，开发区是座位点）
    const tgt = sp ? 1 : 0; a._sk = a._sk || 0;
    a._sk += (tgt - a._sk) * Math.min(1, dt * 7); if (Math.abs(tgt - a._sk) < 0.01) a._sk = tgt;
  }
}
// 角色画在哪：坐着（或正在坐下、起身）的人和模拟坐标不同，其余照模拟坐标
function actorXY(a) {
  if (!ART.on || !a._sk || !a._spot) return a;
  const k = a._sk * Math.max(0, 1 - Math.hypot(a.x - a._from.x, a.y - a._from.y) / 1.6);   // 起身走远了就不再偏
  return k ? { x: a.x + (a._spot.x - a.x) * k, y: a.y + (a._spot.y - a.y) * k } : a;
}
// 排序键：坐着的人紧跟在自己的椅子后面、桌子前面画（椅子、人、桌子）
function actorKey(a) { const sp = artSeatSpot(a); return sp ? sp.y + 0.01 : actorXY(a).y + 0.01; }

// ---------- 四间 Unity 项目 ----------
// 开发区：一张团队长桌摆在三个座位前面，人坐在桌后、脸朝观众，每人面前一台背对观众的笔记本（STYLE 7.1）。
// 长桌的图 unity/team_desk 到了就用图，没到就程序画一张同样占地的木色长桌。模拟和布局的坐标都不动。
const TEAM_DESK = { w: 3.6, d: 0.75, h: 0.66, seats: [95, 248, 401], anchor: 248 };   // 没有图时的占地和座位（和清单规格一致）
function artTeamDesk(sl) {                                                    // 长桌的占地：前沿正中在座位前面
  const cx = sl.dev.x0 + 2.25, y0 = sl.y0 + 1.9;
  return { cx, x0: cx - TEAM_DESK.w / 2, x1: cx + TEAM_DESK.w / 2, y0, y1: y0 + TEAM_DESK.d, h: TEAM_DESK.h };
}
// 三个座位：横向按清单 seats（图里的像素位置）摆，纵向在桌后沿后面一点，桌面刚好挡到腰
function artTeamSeats(sl) {
  const d = artTeamDesk(sl), it = artProp('unity', 'team_desk');
  const seats = it && Array.isArray(it.seats) && it.seats.length ? it.seats : TEAM_DESK.seats, ax = it ? it.anchor[0] : TEAM_DESK.anchor, sc = it ? d.x1 - d.x0 : 0;
  return seats.map(px => ({ x: d.cx + (px - ax) / 128 * (it ? sc / it.foot[0] : 1), y: d.y1 - 0.8 }));    // 桌面后沿挡到腰；下巴高过笔记本，脸不被挡
}
// 这个人坐在哪一间的第几个座位（模拟里的座位点，离得近才算）
function artSlotSeat(a) {
  for (const sl of L.slots) for (let k = 0; k < sl.seats.length; k++) if (Math.hypot(a.x - sl.seats[k].x, a.y - sl.seats[k].y) < 0.2) return [sl, k];
  return null;
}
// 桌面后沿在屏幕上的 y：坐着的人点击区只算这条线以上露出来的那截
function artDeskTopY(sl) { const d = artTeamDesk(sl); return project(d.cx, d.y0, d.h)[1]; }
function artDrawTeamDesk(sl) {
  const d = artTeamDesk(sl), it = artProp('unity', 'team_desk');
  artGroundShadow(d.x0, d.y0, d.x1, d.y1);
  if (it) {
    const sc = (d.x1 - d.x0) / it.foot[0], r = artPlace(it, d.cx, d.y1, 0, sc);
    // 笔记本盖子上的贴纸：图里画的是橙色立方体，程序在清单给的位置盖一张白底黑标的 Unity 贴纸（矢量，放大不糊）
    if (Array.isArray(it.stickers)) for (const [px, py] of it.stickers) { const [cx, cy, f] = artPt(it, d.cx, d.y1, sc, px, py); artSticker(cx, cy, (it.stickerSize || 28) * f); }
    return r;
  }
  // 程序画：木色长桌，正面是整块挡板（看不到桌下的腿），桌面上每个座位前一台背对观众的笔记本
  const r = artBox(d.x0, d.y0, d.x1, d.y1, d.h, WOOD_LT, WOOD);
  const a = project(d.x0 + 0.12, d.y1, d.h * 0.78), b = project(d.x1 - 0.12, d.y1, d.h * 0.12);
  ctx.strokeStyle = 'rgba(74,59,79,.35)'; ctx.lineWidth = Math.max(1, cam.k * 0.02); ctx.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
  for (const s of artTeamSeats(sl)) {
    const ly = d.y0 + 0.42, lid = face(s.x - 0.3, s.x + 0.3, ly, d.h, d.h + 0.3, '#6b6f7d', ART_INK, 0.03);
    artSticker(lid[0] + lid[2] / 2, lid[1] + lid[3] * 0.48, cam.k * 28 / 128);   // 和贴图长桌同一张贴纸
    flat(s.x - 0.32, ly, s.x + 0.32, ly + 0.2, '#8a8e9a', d.h + 0.005);   // 键盘那一截
  }
  return r;
}
// Unity 标志（简化重绘）：三个一样的箭头绕中心转 120° 摆开，尖分别朝右、左上、左下，尖落在正六边形的三个顶点上。R：六边形外接圆半径
function unityMark(cx, cy, R) {
  ctx.save(); ctx.translate(cx, cy); ctx.strokeStyle = '#222'; ctx.lineWidth = R * 0.22; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  const s = Math.sin(Math.PI / 3) * R, c = R / 2, w = 0.78;                   // 两片翼沿六边形的边往回画，各画边长的 78%
  for (let i = 0; i < 3; i++) {
    ctx.save(); ctx.rotate(Math.PI / 2 + i * Math.PI * 2 / 3);
    ctx.beginPath(); ctx.moveTo(0, R * 0.1); ctx.lineTo(0, -R); ctx.stroke();                                                       // 杆：从中心到顶点
    ctx.beginPath(); ctx.moveTo(-s * w, -R + (R - c) * w); ctx.lineTo(0, -R); ctx.lineTo(s * w, -R + (R - c) * w); ctx.stroke();   // 两片翼
    ctx.restore();
  }
  ctx.restore();
}
// 一张白色圆角小贴纸，中间一个黑色 Unity 标志；side：贴纸边长（屏幕像素）。太小时（全景）只剩一个小白点，不画标志
function artSticker(cx, cy, side) {
  const r = side * 0.18;
  rr(cx - side / 2, cy - side / 2, side, side, r); fillStroke('#fbfaf6', 'rgba(74,59,79,.55)', Math.max(0.5, side * 0.035));
  if (side >= 7) unityMark(cx, cy, side * 0.36);
}
function artChair(p, room = 'unity', name = 'chair', empty) {
  const it = artProp(room, name); if (!it) return null;
  artGroundShadow(p.x - 0.4, p.y - 0.7, p.x + 0.4, p.y - 0.05, 0.2);
  return artPlace(it, p.x, p.y, 0, 1);
}
function artPad(sl, play) {
  const it = artProp('unity', 'vr_pad'); if (!it) return null;
  const p = sl.pad, sc = 1.44 / it.foot[0];
  if (play) { const [cx, cy] = project(p.x, p.y, 0.1); artGlow(cx, cy, cam.k * 1.25, cam.k * 0.85, '110,240,255', 0.35 + 0.15 * Math.sin(NOW * 6)); }
  artGroundShadow(p.x - 0.72, p.y - 0.5, p.x + 0.72, p.y + 0.6, 0.18);
  const r = artPlace(it, p.x, p.y + 0.72, 0, sc);
  if (play) { const [cx, cy, f] = artPt(it, p.x, p.y + 0.72, sc, 128, 108); ctx.save(); ctx.globalAlpha = 0.35 + 0.25 * Math.sin(NOW * 8); ctx.strokeStyle = '#b8ffff'; ctx.lineWidth = Math.max(1.5, 7 * f); ctx.beginPath(); ctx.ellipse(cx, cy, 102 * f, 70 * f, 0, 0, 7); ctx.stroke(); ctx.restore(); }
  return r;
}
function artCamera(sl, on) {
  const it = artProp('unity', 'camera'); if (!it) return null;
  const p = { x: sl.rec.x, y: sl.y0 + 1.25 }, sc = 0.85;                       // 比模拟的录屏点往前挪：三脚架顶不顶到后墙上的牌子
  artGroundShadow(p.x - 0.35, p.y - 0.3, p.x + 0.35, p.y + 0.15, 0.18);
  const r = artPlace(it, p.x, p.y + 0.2, 0, sc);
  const [lx, ly, f] = artPt(it, p.x, p.y + 0.2, sc, 87, 59), rad = Math.max(1.5, 7 * f);
  if (on) { const lit = Math.sin(NOW * 8) > 0; artGlow(lx, ly, rad * 4, rad * 4, '255,70,70', lit ? 0.55 : 0.25); ctx.beginPath(); ctx.arc(lx, ly, rad, 0, 7); ctx.fillStyle = lit ? '#ff4040' : '#c01818'; ctx.fill(); }
  else { ctx.beginPath(); ctx.arc(lx, ly, rad, 0, 7); ctx.fillStyle = '#6a4048'; ctx.fill(); }   // 不录时灯是灭的
  return r;
}
// 出图口：程序画一个木色小柜，出图机放在柜子上，相片从柜子前沿垂下来
function artPhotoSlot(sl) {
  const it = artProp('unity', 'photo_slot'); if (!it) return null;
  const o = sl.out, sc = 0.72, c = { x0: o.x - 0.36, y0: o.y - 0.25, x1: o.x + 0.36, y1: o.y + 0.22 };
  artGroundShadow(c.x0, c.y0, c.x1, c.y1, 0.2);
  const rb = artBox(c.x0, c.y0, c.x1, c.y1, 0.48, WOOD_LT, WOOD);
  artPlace(it, o.x, c.y1 - 0.02, 0.48, sc, 64, 80);
  return rb;
}
function artDecor(sl) {
  const out = [], hs = artProp('unity', 'headset_stand'), pl = artProp('unity', 'plant');
  const x0 = sl.dev.x0;
  if (hs) { const p = { x: sl.wall + 0.75, y: sl.y0 + 1.1 }; out.push({ key: p.y, fn: () => { artGroundShadow(p.x - 0.3, p.y - 0.35, p.x + 0.3, p.y, 0.18); return artPlace(hs, p.x, p.y, 0, 0.8); }, kind: 'station', id: 'headset:' + L.slots.indexOf(sl) }); }
  // 盆栽贴着右后角的墙根，小一号。原来离墙一格，审查进来站在桌子右端时，盆栽正好顶在她头上（试过左后角：和左边座位那位的发饰挤在一起）
  if (pl) { const p = { x: x0 + 4.38, y: sl.y0 + 0.45 }; out.push({ key: p.y, fn: () => { artGroundShadow(p.x - 0.22, p.y - 0.26, p.x + 0.22, p.y, 0.18); artPlace(pl, p.x, p.y, 0, 0.56); return null; } }); }
  // 白板不挂了：后墙前面空出来的地方留给门牌、占用灯、单号牌和分支小牌（STYLE 7.1 第 6 条）
  return out;
}
// 后墙上的七样东西各占一块，都画在墙面上（不伸到墙顶上面去盖上一间），谁也不盖谁（STYLE 7.1 第 6 条）。
// 位置以这一间开发区墙根的左端为原点，x 单位是格，y 是屏幕上的格（负数往上）：
//   开发区那半面墙：门牌（左上，高 0.62 格）、单子卡片、「开发区」；
//   实测间那半面墙：上一行占用灯、单号牌、分支小牌，下一行左边「实测间」（右边留给体验台上那位头顶的图标）。
const ART_SIGN = { plateX: 0.2, plateY: -0.5, plateYTall: -1.7, plateH: 0.62, ticketX: 2.72, ticketBottom: -0.22, devX: 3.65, labelY: -0.5,   // 单子卡片离门牌远一点（原来 2.5）：大单左下角的星标不压门牌的右端
  lampX: 5.0, lampY: -0.66, pillX: 5.3, idY: -0.66, testX: 5.55, testY: -0.3 };
// 门牌：木牌两头（带铆钉）不拉，只把中间一段横向拉长到放得下字
function artPlate(label, sx, sy, fs, tall) {
  const it = artProp('unity', 'plate'); if (!it) return false;
  const k = cam.k, H = ART_SIGN.plateH * k, f = H / it.size[1];
  fs = Math.max(8, Math.min(fs, H * 0.42));
  ctx.font = `800 ${fs}px system-ui,"Microsoft YaHei",sans-serif`;
  const tw = ctx.measureText(label).width, cap = 52, mid = it.size[0] - cap * 2;
  const midW = Math.max(mid * f, tw + fs * 0.6 - (cap - 22) * f * 2), x = sx, y = sy - H / 2;
  const lv = artLevel(it.img, it.size[0] * f), s = lv.s, c = lv.c, ih = it.size[1] * s;
  ctx.drawImage(c, 0, 0, cap * s, ih, x, y, cap * f, H);
  ctx.drawImage(c, cap * s, 0, mid * s, ih, x + cap * f - 0.5, y, midW + 1, H);
  ctx.drawImage(c, (cap + mid) * s, 0, cap * s, ih, x + cap * f + midW, y, cap * f, H);
  text(label, x + cap * f + midW / 2, sy + H * 0.03, fs, '#4A3B4F', 'center', 800);
  artBlock(x, y, cap * f * 2 + midW, H);
  return true;
}
function artPlateAt(r, label, fs) {
  const [bx, by] = project(r.x0 + ART_SIGN.plateX, r.y0, 0), tall = r.y0 === 0;
  return artPlate(label, bx, by + (tall ? ART_SIGN.plateYTall : ART_SIGN.plateY) * cam.k, fs, tall);
}
// 占用灯、单号牌、分支小牌
function artSlotLamp(sl, t, br) {
  const k = cam.k, [bx, by] = project(sl.dev.x0, sl.y0, 0), lx = bx + ART_SIGN.lampX * k, ly = by + ART_SIGN.lampY * k, rad = Math.max(4, k * 0.22);
  ctx.beginPath(); ctx.arc(lx, ly, rad, 0, 7); fillStroke(t ? '#ff5d5d' : '#4cd17a', INK, 1.5);
  let x = bx + ART_SIGN.pillX * k; const y = by + ART_SIGN.idY * k;        // 单号牌、分支小牌在同一行，左对齐依次排
  const pillL = (label, fs, bg, fg, bd) => { ctx.font = `700 ${fs}px system-ui,"Microsoft YaHei",sans-serif`; const w = ctx.measureText(label).width + fs * 0.9; pill(label, x + w / 2, y, fs, bg, fg, bd); x += w + k * 0.1; };
  if (t) pillL('#' + t.id + ' ' + t.size, Math.max(8, k * 0.27), '#fff', INK);
  const bl = br === 'dev' ? C.ui.branchDev : C.ui.branchTask.replace('{n}', br.slice(1));
  pillL('⑂ ' + bl, Math.max(7, k * 0.21), br === 'dev' ? '#eef3ff' : '#fff1dc', INK, 'rgba(58,51,64,.4)');
  return [lx - rad, ly - rad, rad * 2, rad * 2];
}

// ---------- 用户的工位 ----------
const ART_HDESK_SCR = [[19, 51, 116, 95], [272, 51, 368, 95]];
function artHumanDesk(mood, on, cans) {
  const it = artProp('human', 'standing_desk'); if (!it) return null;
  const d = L.human.desk, sc = (d.x1 - d.x0) / it.foot[0], cx = (d.x0 + d.x1) / 2;
  artGroundShadow(d.x0, d.y0, d.x1, d.y1);
  if (on) for (const [x0, y0, x1, y1] of ART_HDESK_SCR) { const [gx, gy, f] = artPt(it, cx, d.y1, sc, (x0 + x1) / 2, (y0 + y1) / 2); artGlow(gx, gy, 90 * f, 60 * f, mood === 'fried' ? '255,150,150' : '150,200,255', 0.3); }
  const r = artPlace(it, cx, d.y1, 0, sc);
  for (const [x0, y0, x1, y1] of ART_HDESK_SCR) {
    const [ax, ay] = artPt(it, cx, d.y1, sc, x0, y0), [bx, by] = artPt(it, cx, d.y1, sc, x1, y1);
    if (!on) { ctx.fillStyle = 'rgba(30,26,40,.55)'; ctx.fillRect(ax, ay, bx - ax, by - ay); continue; }
    ctx.fillStyle = mood === 'fried' ? 'rgba(255,140,140,.35)' : 'rgba(170,215,255,.22)'; ctx.fillRect(ax, ay, bx - ax, by - ay);
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    for (let i = 0; i < 3; i++) { const w = (bx - ax) * (0.25 + ((i * 37 + Math.floor(NOW * 3)) % 5) * 0.1); ctx.fillRect(ax + (bx - ax) * 0.12, ay + (by - ay) * (0.3 + i * 0.2), w, Math.max(1, (by - ay) * 0.06)); }
  }
  const can = artProp('human', 'can');                                        // 饮料罐摆在右边那块屏幕前面，越忙越多
  if (can) for (let i = 0; i < cans; i++) { const [px, py, f] = artPt(it, cx, d.y1, sc, 352 - i * 22, 128), g = f * 0.95; artBlit(can.img, px - can.anchor[0] * g, py - can.anchor[1] * g, can.size[0] * g, can.size[1] * g); }
  return r;
}
const ART_TRAY = { confirm: 'tray_green', review: 'tray_orange', merge: 'tray_purple', env: 'tray_pink' };
// 托盘：程序画一个木色小几，托盘贴图放在几面上；摞着的单子照旧由程序画（z 从 0.7 起）
function artTray(key) {
  const it = artProp('human', ART_TRAY[key]); if (!it) return null;
  const p = L.human.trays[key], o = { x0: p.x - 0.46, y0: p.y - 0.26, x1: p.x + 0.46, y1: p.y + 0.26 };
  artGroundShadow(o.x0, o.y0, o.x1, o.y1, 0.2);
  const r = artBox(o.x0, o.y0, o.x1, o.y1, 0.4, WOOD_LT, WOOD);
  artPlace(it, p.x, p.y + 0.12, 0.4, 1.05);
  return r;
}

// ---------- 名牌、点击区 ----------
// 名牌位置：坐在开发区长桌后的三个人，名牌放到桌子正面下方，中间那位下移一行（STYLE 7.1 第 5 条）；
// 用户坐着时名牌放到桌子右边，不盖屏幕和托盘。其余照模拟坐标（tags.mjs 再负责错开）
function artTagActor(a) {
  const q = actorXY(a);
  if (!ART.on) return a;
  if (a.role === 'human' && a.seated && artProp('human', 'user_chair')) { const d = L.human.desk; return { ...a, seated: false, x: d.x1 + 0.85, y: d.y1 - 1.55 }; }
  if (artColSeated(a)) { const d = artColDesk(a); return { ...a, x: q.x, y: d.y1 - 0.3 }; }          // 同事：名牌贴在桌子正面下沿
  const ss = artSeated(a) ? artSlotSeat(a) : null;
  if (ss) { const d = artTeamDesk(ss[0]); return { ...a, x: q.x, y: d.y1 - 0.3 + (ss[1] === 1 ? 0.53 : 0) }; }   // 名牌顶边贴着桌子正面下沿，中间那位下移一行
  return q === a ? a : { ...a, x: q.x, y: q.y };
}
// 坐在长桌后的人：点击区只算桌面以上露出来的那截，点桌子出桌子
function artHitRect(a, r) {
  if (!ART.on || !artSeated(a) || a.role === 'human') return r;
  const cd = artColDesk(a), ss = cd ? null : artSlotSeat(a); if (!cd && !ss) return r;
  const bottom = Math.min(r[1] + r[3], cd ? artColDeskTopY(cd, a.desk) : artDeskTopY(ss[0]));
  return [r[0], r[1], r[2], Math.max(4, bottom - r[1])];
}
// 头顶图标（转圈、动作图标、Zz）画在哪：坐在长桌后的人头顶就是后墙上的牌子，图标挪到他面前的桌子正面
function artOverlayAt(a, z) {
  const q = actorXY(a);
  if (ART.on && artSeated(a) && a.role !== 'human') { const ss = artSlotSeat(a); if (ss) { const d = artTeamDesk(ss[0]); return project(q.x - 0.12, d.y1, d.h * 0.42); } }
  return project(q.x, q.y, z);
}
// 落在 Unity 项目里的单子卡片：模拟的 tspot 在墙顶上方，画的时候往下挪到后墙面上（飞过来的路上逐渐挪过去，不跳）
function artTicketXYZ(t) {
  if (!ART.on || t.loc.k !== 'slot' || t.fly) return [t.x, t.y, t.z];
  const sl = L.slots[t.loc.i], p = sl.tspot, w = Math.max(0, 1 - Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z) / 1.5);
  const z = ((p.y - sl.y0) * YS - ART_SIGN.ticketBottom) / ZS;               // 卡片底边在墙根上方 0.22 格
  return [t.x + (sl.dev.x0 + ART_SIGN.ticketX - p.x) * w, t.y, t.z + (z - p.z) * w];
}
// 「开发区」「实测间」两个标签：贴在两半面墙上
function artAreaLabels(sl, fs) {
  const k = cam.k, [bx, by] = project(sl.dev.x0, sl.y0, 0), y = by + ART_SIGN.labelY * k;
  pill(C.ui.devArea, bx + ART_SIGN.devX * k, y, fs, '#e9f6ec', '#2f7d4a', 'rgba(47,125,74,.5)');
  pill(C.ui.testRoom, bx + ART_SIGN.testX * k, by + ART_SIGN.testY * k, fs, '#e3efff', '#2a55b8', 'rgba(42,85,184,.5)');
}
