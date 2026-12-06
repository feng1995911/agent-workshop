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
  ART.on = true; document.body.classList.add('art2');                         // 第二版的界面皮（style.css 里 body.art2 开头的那些）
  const jobs = [];
  for (const [key, c] of Object.entries(M.chars || {})) {
    if (key === 'deepseek' && eggOff()) continue;                             // 门口的鲸娘是彩蛋层的：彩蛋关着就不加载她
    const e = ART.chars[key] = { scale: c.scale || 1, flipWalk: !!c.flipWalk, footY: c.footY || 236, of: c.of || null, poses: {} };
    for (const [pose, f] of Object.entries(c.poses || {})) jobs.push([f, im => { e.poses[pose] = artMips(im); }]);
  }
  for (const [room, g] of Object.entries(M.props || {})) for (const [name, it] of Object.entries(g.items || {})) {
    jobs.push([it.file, im => { ART.props[room + '/' + name] = { size: it.size || [im.width, im.height], foot: it.foot || [1, 1], anchor: it.anchor || [im.width / 2, im.height], seats: it.seats, stickers: it.stickers, stickerSize: it.stickerSize, plate: it.plate, lamp: it.lamp, img: artMips(im) }; }]);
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
  if (r.zone === 'plan') return artTile('plan_floor', r.x0, r.y0, r.x1, r.y1);        // 方案室：暖色木地板
  if (r.zone === 'lounge') return artTile('lounge_floor', r.x0, r.y0, r.x1, r.y1);    // 休息角：短绒地毯
  if (ART_FLOOR3.includes(r.zone)) return artTile(r.zone + '_floor', r.x0, r.y0, r.x1, r.y1);   // 第三批：资料室木地板、入口地砖、排队区、测试准备间防静电地板、审查台、码头
  return false;
}
const ART_FLOOR3 = ['data', 'gate', 'queue', 'lab', 'review', 'dock', 'master', 'archive', 'receipt'];   // 第四批：主干仓库水泥地、完成柜、回执口（图没到的照旧纯色）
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
  if ((a.moving && !(a.role === 'human' && a.seated)) || (a._glide && P.walk_1)) { const i = Math.floor(NOW * 4 + artPh(a) * 2) % 2; return P['walk_' + (i + 1)] ? 'walk_' + (i + 1) : P.stand ? 'stand' : Object.keys(P)[0]; }   // 用户坐下那一刻模拟还没清 moving，按坐着算；往站点表的位置挪的路上也算在走
  const st = artStation(a);                                                  // 站点表：主程在指挥台后举指挥棒、专家坐在小桌后、休息角坐在茶几后
  if (st && st.pose && P[st.pose] && !(a.stuck && st.pose === 'act')) return st.pose;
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
  if (a.moving || a._glide) ctx.translate(0, -Math.abs(Math.sin((NOW * 4 + ph * 2) * Math.PI)) * 0.045 * u * e.scale);   // 每拍一次轻轻弹起，换脚时落地
  else if (pose !== 'down') { const b = Math.sin(NOW * 2.4 + ph * 6.28) * (pose === 'sit' ? 0.007 : 0.013); ctx.scale(1 - b * 0.4, 1 + b); }   // 呼吸
  if (e.flipWalk && ((a.moving && (a.face || 1) < 0) || a._glide < 0)) ctx.scale(-1, 1);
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
  const st = artStation(a); if (st) return st.at;                            // 站点表（方案室、休息角）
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
  artStationFrame();
  const dt = Math.min(0.1, Math.max(0, NOW - ART.lastT)); ART.lastT = NOW;
  for (const a of SIM.S.actors) {
    const sp = artSeatSpot(a);
    if (sp) { a._spot = sp; a._from = { x: a.x, y: a.y }; }                  // _from：坐下时模拟里的位置（用户是椅子点，开发区是座位点）
    const tgt = sp ? 1 : 0; a._sk = a._sk || 0;
    // 画的位置离模拟里的点远（排队区多出来的人要走到长桌右端，最远四五格）：按走路的速度匀速挪过去，路上用走路的姿势，不一闪就到
    const D = a._spot && a._from ? Math.hypot(a._spot.x - a._from.x, a._spot.y - a._from.y) : 0;
    if (D > ART_GLIDE_MIN) { const s = dt * ART_GLIDE_V / D; a._sk = tgt > a._sk ? Math.min(tgt, a._sk + s) : Math.max(tgt, a._sk - s); }
    else { a._sk += (tgt - a._sk) * Math.min(1, dt * 7); if (Math.abs(tgt - a._sk) < 0.01) a._sk = tgt; }
    a._glide = tgt === 1 && a._sk < 1 && D > ART_GLIDE_MIN ? Math.sign(a._spot.x - a._from.x) || 1 : 0;
  }
}
const ART_GLIDE_V = 6, ART_GLIDE_MIN = 0.6;                                   // 挪的速度（格/秒）；挪不到这么远的照旧一下子坐过去
// 角色画在哪：坐着（或正在坐下、起身）的人和模拟坐标不同，其余照模拟坐标
function actorXY(a) {
  if (!ART.on) return a;
  let q = a;
  if (a._sk && a._spot) {
    const k = a._sk * Math.max(0, 1 - Math.hypot(a.x - a._from.x, a.y - a._from.y) / 1.6);   // 起身走远了就不再偏
    if (k) q = { x: a.x + (a._spot.x - a.x) * k, y: a.y + (a._spot.y - a.y) * k };
  }
  const dy = artCorrDy(a);
  return dy ? { x: q.x, y: q.y + dy } : q;
}
// 下横廊（y = 19.5）上走的人画得往后（往上）挪一点：下排房间的矮后墙就在前面半格，原来巡检狗、巡检猫走过时被墙挡得只露头（第四批）。
// 只动画法。离走廊中线越近挪得越多，进出两头的门、走廊两端都平滑过渡，不跳；挪完仍在墙后面，墙只挡住脚
const ART_CORR = { y: 19.5, up: 0.42, half: 0.5, x0: 10, x1: 36.5, ramp: 0.6 };
function artCorrDy(a) {
  const C0 = ART_CORR, d = Math.abs(a.y - C0.y); if (d >= C0.half || a.x <= C0.x0 || a.x >= C0.x1) return 0;
  const fx = Math.min(1, (a.x - C0.x0) / C0.ramp, (C0.x1 - a.x) / C0.ramp);
  return -C0.up * (1 - d / C0.half) * fx;
}
// 排序键：坐着的人紧跟在自己的椅子后面、桌子前面画（椅子、人、桌子）
function actorKey(a) { const sp = artSeatSpot(a); return sp ? sp.y + 0.01 : actorXY(a).y + 0.01; }

// ---------- 站点表：模拟里的站点 → 画的位置和姿势（第二批） ----------
// 人停在模拟里某个站点上（离它不到 r 格、没在走）时，画的时候平滑挪到表里的位置、换成表里的姿势（actorXY 负责过渡）；模拟坐标不动。
// 同一个站点来了第二、第三个人（分身），按到的先后依次往旁边错 1.2 格（dx：往哪边错，0 表示左右交替）。
// 每项：at 模拟里的点；to(k) 第 k 个人画在哪；pose 姿势（不写就照原来的规矩）；need 这几件家具的图都到了才这么摆，
// 没到就照旧按模拟坐标画（家具也照旧程序画）；tag 名牌的世界 y；icon 头顶图标画在哪 [y, z]；clip() 点击区只算这条屏幕线以上；
// hold 手上的单子放在哪 [y, z]（站在桌后的人举在头顶会盖住脸，改成立在桌子前沿）。
// 这一批填方案室和休息角，后面几间往表里加。
const ART_SPREAD = 1.2, ART_ADV_BACK = 0.35, ART_CHAIR_BACK = 0.3;   // 军师软垫往后挪、专家的高背椅在她身后多远（格）
const ART_SPREAD_DX = 0.55;   // 指挥台后三位的名牌：两边那两块各往外挪多少格，三块排成一行不叠
function artSpotList() {
  if (ART.spots) return ART.spots;
  const out = [], P = L.plan, LG = L.lounge;
  const spread = (x, y, dx) => k => ({ x: x + (dx ? dx * k : (k % 2 ? 1 : -1) * Math.ceil(k / 2)) * ART_SPREAD, y });
  const deskPx = (it, d, px) => (d.x0 + d.x1) / 2 + (px - it.anchor[0]) / 128 * ((d.x1 - d.x0) / it.foot[0]);
  const behind = (it, d) => (d.x1 - d.x0) / it.foot[0] * it.foot[1] + 0.3;   // 人的脚落在桌子正面后面多少格：桌深 + 离后沿 0.3 格
  const topY = (d, it, h) => () => project((d.x0 + d.x1) / 2, d.y1, 0)[1] - (it.foot[1] * YS + h * ZS) * cam.k;   // 桌面后沿在屏幕上的 y
  // 方案室：主程和分身站在指挥台后面，桌子挡住腰以下，脸朝观众，举着指挥棒；三个座位按清单的 seats 摆（第四个在桌子左外侧，照旧站着）
  // 三位的名牌钉在桌子正面下沿排成一行（两边的往外挪一点），不被送单的施工网关挤走（第三批：原来中间那块下移一行，正好落在网关脸上，被挤开后像网关的名牌）
  const cd = artProp('plan', 'command_desk');
  if (cd && Array.isArray(cd.seats) && cd.seats.length >= 3) {
    const d = P.desk, by = d.y1 - behind(cd, d), order = [0, 1, 2].sort((i, j) => P.seats[i].x - P.seats[j].x), px = cd.seats.slice().sort((u, v) => u - v);
    order.forEach((si, n) => {
      const x = deskPx(cd, d, px[n]);
      out.push({ at: P.seats[si], to: spread(x, by, 0), pose: 'act', tag: d.y1 - 0.3, tagDx: (n - 1) * ART_SPREAD_DX, pin: true, icon: [d.y1, 0.34], clip: topY(d, cd, 0.8), hold: [d.y1 - 0.05, 0.62] });
    });
  }
  // 方案评选桌：主程、专家照旧站在桌后；分身来了往两边错开（主程往左、专家往右）
  out.push({ at: P.pickLead, to: spread(P.pickLead.x, P.pickLead.y, -1) }, { at: P.pickExpert, to: spread(P.pickExpert.x, P.pickExpert.y, 1) });
  // 专家坐在自己的小桌后面，身后是高背椅（只动画法：小桌画在她的模拟座位前面，见 artExpertDesk）；她的分身待命时站在小桌左边
  const ed = artProp('plan', 'expert_desk'), ex = artExpertDesk();
  if (ed && ex) {
    const sx = deskPx(ed, ex, Array.isArray(ed.seats) && ed.seats.length ? ed.seats[0] : ed.anchor[0]);
    out.push({ at: P.expertSeat, to: spread(sx, ex.y1 - behind(ed, ex), 1), pose: 'sit', tag: ex.y1 - 0.3, icon: [ex.y1, 0.3], clip: topY(ex, ed, 0.7), hold: [ex.y1 - 0.05, 0.62] });
    out.push({ at: { x: P.expertSeat.x - 0.8, y: P.expertSeat.y + 0.4 }, to: spread(ex.x0 - 0.75, ex.y1 - 0.5, -1) });
  }
  // 两位军师照旧站在各自的软垫上；专家的高背椅比她的头高出一截，软垫画的时候往后挪一点，椅背不顶到军师的脚
  if (ed && ex && artProp('plan', 'expert_chair')) for (const q of P.advisors) out.push({ at: q, to: spread(q.x, q.y - ART_ADV_BACK, 0) });
  // 休息角：沙发、长凳上坐三个人，前面的茶几挡住腿和鞋（脚底落在茶几正面底边上方 67 像素）；模拟里他们站在茶几前面，画的时候挪到茶几后面坐下
  const tt = artProp('lounge', 'tea_table');
  for (const [name, tea, first] of [['sofa', LG.tea, 0], ['bench', LG.tea2, 3]]) {
    const it = artProp('lounge', name), f = LG[name]; if (!it || !tt) continue;
    const seats = Array.isArray(it.seats) && it.seats.length >= 3 ? it.seats : [it.anchor[0] - 154, it.anchor[0], it.anchor[0] + 154];
    const y = tea.y1 - 67 / 128 / YS;
    // 名牌：长凳上的放在前面茶几的正面下沿；沙发上的放在头顶上方的后墙上（放茶几下沿会落在长凳那排人的脸上），中间那位再往上错开一行
    const tag = i => first ? tea.y1 - 0.3 + (i === 1 ? 0.53 : 0) : y - 2.71 - (i === 1 ? 0.53 : 0);
    for (let i = 0; i < 3; i++) out.push({ at: LG.spots[first + i], to: spread(deskPx(it, f, seats[i]), y, 1), pose: 'sit', tag: tag(i), clip: topY(tea, tt, 0.55) });
  }
  // ---------- 第三批：资料室、唯一入口、排队区、测试准备间、审查台、合并码头（贴图没到时家具程序画，人照样这么摆） ----------
  // 资料室：取资料的人画在书架左沿的前面，只挡柜子左边一条，右边大半和上面的牌子露着；同一个书架来了第二、第三个人往右各错 1.2 格
  // 动作图标画在头的左边，不盖柜子上的牌子。名牌：后排的往下挪一点，不擦到前排书架的牌子（擦到了会一路往下挤）；前排的收到脚边（脚下就是休息角的后墙，放那里像休息角的人）
  for (const s of Object.values(L.data.shelves)) out.push({ at: s.stand, to: spread(s.x0 + ART_EDGE, s.stand.y, 1), iconL: true, tag: s.stand.y + (s.h > 1.7 ? 0.15 : -0.6) });
  // 侦察兵待命：模拟里四个点在两排书架之间的过道里，离「飞书文档」的站点只有 0.3 格。画的时候各占过道里一个位置，夹在取资料的人中间、彼此 1.5 格。
  // （没挪到前排书架前面那一行：那一行在屏幕上正好被休息角的后墙挡住，只露头顶，名牌也落进休息角）
  for (const p of L.data.spots) out.push({ at: p, group: 'dataIdle', slots: ART_DATA_IDLE, pick: 'near', to: n => artSlotAt(ART_DATA_IDLE, n) });
  // 唯一入口：施工网关待命时站在门卫台后面，台子挡到腰，脸朝观众；验权限时照旧走到投递口旁边（不在表里）
  const gd = L.gate.desk, gi = artPropOr('gate', 'guard_desk', ART_FB.guard_desk), gx = deskPx(gi, gd, gi.seats ? gi.seats[0] : gi.anchor[0]);
  out.push({ at: L.gate.home, to: spread(gx, gd.y1 - behind(gi, gd), 1), pose: 'stand', tag: gd.y1 - 0.3, icon: [gd.y1, 0.34], clip: topY(gd, gi, 0.8) });
  // 排队区：三张工作树合成一张长桌，第 k 张工作树对应第 k 个座位，人坐在桌后；同一张单多出来的人站在长桌右端外侧（按到的先后排，三张桌共用）
  const wd = artWtDesk(), wsx = artWtSeats();
  L.queue.wt.forEach((w, k) => {
    out.push({ at: w.stands[0], to: () => wsx[k], pose: 'sit', tag: wd.y1 - 0.3 + (k === 1 ? 0.53 : 0), up: true, icon: [wd.y1, wd.h * 0.72], clip: () => project(wd.cx, wd.y0, wd.h)[1] });
    for (const j of [1, 2]) out.push({ at: w.stands[j], group: 'wtExtra', slots: ART_WT_EXTRA, up: true, to: n => artSlotAt(ART_WT_EXTRA, n) });
  });
  // 测试准备间：后排四台，人画在机器左沿的前面（机器正面要紧的屏、拉杆、指示灯都在右半边）；分身往右错。查证台照旧站在右侧（不在表里）
  for (const key of ['pool', 'server_gm', 'client_gm', 'env']) { const s = L.lab.stations[key]; out.push({ at: s.stand, to: spread(s.x0 + ART_EDGE, s.stand.y, 1), iconL: true }); }
  out.push({ at: L.lab.waitEnv, to: spread(ART_WAIT_ENV.x, ART_WAIT_ENV.y, -1) });      // 等批准：离环境台的站点 1.15 格以上
  // 审查台：前三个待命点坐到审查桌后面（按清单 seats，椅子、人、桌子），第四个照旧站着
  const rd = artReviewDesk(), ri = artPropOr('review', 'review_desk', ART_FB.review_desk), rs = artReviewSeats();
  const rOrder = [0, 1, 2].sort((i, j) => L.review.spots[i].x - L.review.spots[j].x);
  rOrder.forEach((si, n) => out.push({ at: L.review.spots[si], to: spread(rs[n].x, rs[n].y, 1), pose: 'sit', tag: rd.y1 - 0.3 + (n === 1 ? 0.53 : 0), icon: [rd.y1, 0.34], clip: topY(rd, ri, 0.8) }));
  // 合并码头：人都站在机器旁边。货架前合并的人在货架右端前面（只挡最右边一摞），分身往左错
  const DK = L.dock;
  out.push({ at: DK.shelfSpot, to: spread(ART_DOCK.shelf.x, ART_DOCK.shelf.y, -1) });
  // AI 审核台：审查-Sol 复核时在台子右侧；写汇总、最后合并的（主程或合并-Sol）在左侧。屏和眼睛露出来
  out.push({ at: DK.aiReview, who: a => a.role === 'review', to: spread(ART_DOCK.aiR.x, ART_DOCK.aiR.y, 1) });
  out.push({ at: DK.aiReview, to: k => ({ x: ART_DOCK.aiL.x, y: ART_DOCK.aiL.y + k * ART_SPREAD }) });
  out.push({ at: DK.aiFix, to: spread(ART_DOCK.fix.x, ART_DOCK.fix.y, 1) });            // 修复-Sol：最右边那个筐的右侧
  out.push({ at: DK.buildStand, to: spread(ART_DOCK.build.x, ART_DOCK.build.y, -1) });  // 主程发合并请求：打包机右侧
  return (ART.spots = out);
}
// 替补席（只摆着的那位）：长凳的图到了，它就是那条长凳，不再单独画人和名牌
function artBenchProp(a) { return a.role === 'bench' && !!artProp('lounge', 'bench'); }
// 专家的小桌画在哪（只动画法）：布局里小桌在她座位后面 0.55 格，人坐在桌前就背对它；画的时候挪到座位前面，人坐在桌后
function artExpertDesk() { const it = artProp('plan', 'expert_desk'); if (!it) return null; const s = L.plan.expertSeat, d = L.plan.expertDesk, w = d.x1 - d.x0, y1 = s.y + it.foot[1] + 0.3; return { x0: s.x - w / 2 + 0.05, x1: s.x + w / 2 + 0.05, y0: y1 - it.foot[1], y1 }; }
// 每帧：谁停在哪个站点、第几个到的（先到的画在原位，后到的往旁边错）
// who(a)：只对这些人生效（同一个点不同的人画在不同地方，比如 AI 审核台）；
// group + slots：几项共用一组画的位置，来一个占一个空位、走之前不换（别人走了也不挪）。pick 'near'：占离自己的模拟点最近的空位；不写就占最靠前的空位
function artStationFrame() {
  const L0 = artSpotList(), occ = new Map();
  for (const a of SIM.S.actors) {
    let e = null;
    if (!a.moving) for (const s of L0) if (Math.abs(a.x - s.at.x) < 0.15 && Math.abs(a.y - s.at.y) < 0.15 && (!s.who || s.who(a))) { e = s; break; }
    if (e !== a._stE) { a._stE = e; a._stAt = NOW; a._slot = -1; }
    if (e) { const g = e.group || e; if (!occ.has(g)) occ.set(g, []); occ.get(g).push(a); }
  }
  for (const L1 of occ.values()) {
    L1.sort((p, q) => p._stAt - q._stAt || (p.clone ? 1 : 0) - (q.clone ? 1 : 0));
    const sl = L1[0]._stE.slots;
    if (!sl) { L1.forEach((a, k) => { a._stK = k; }); continue; }
    const used = new Set(L1.filter(a => a._slot >= 0).map(a => a._slot));
    for (const a of L1) {
      if (a._slot < 0) {
        let best = -1, bd = Infinity;
        for (let i = 0; i < sl.length + L1.length; i++) {
          if (used.has(i)) continue;
          const p = artSlotAt(sl, i), d = a._stE.pick === 'near' ? Math.hypot(p.x - a._stE.at.x, p.y - a._stE.at.y) : i;
          if (d < bd) { bd = d; best = i; }
        }
        a._slot = best; used.add(best);
      }
      a._stK = a._slot;
    }
  }
}
// 一组位置的第 i 个：多出来的照最后两个的间隔往后排
function artSlotAt(sl, i) { if (i < sl.length) return sl[i]; const a = sl[sl.length - 2] || sl[0], b = sl[sl.length - 1], n = i - sl.length + 1; return { x: b.x + (b.x - a.x) * n, y: b.y + (b.y - a.y) * n }; }
// 这个人这一帧在站点表里的哪一项：{ at: 画的位置, pose, tag, icon, clip }，不在返回 null
function artStation(a) {
  if (!ART.on || !a._stE || a.moving) return null;
  const e = a._stE, k = a._stK || 0;
  return { at: e.to(k), pose: e.pose, tag: k && !e.group ? null : e.tag, tagDx: e.tagDx || 0, pin: !k && !!e.pin, up: !!e.up, icon: e.icon, iconL: !!e.iconL, clip: k && !e.group ? null : e.clip, hold: e.hold };
}

// ---------- 第三批的家具：资料室、唯一入口、排队区、测试准备间、审查台、合并码头 ----------
// 图到了就用图；没到的那一件照旧程序画（尺寸、座位按清单的规格），人照样按站点表摆。
const ART_EDGE = 0.12;                                                        // 站在书架、机器左沿前面：人的中线离左沿多远（格）
const ART_FB = {                                                              // 没有图时的清单规格（和美术单约定的一致）
  guard_desk: { foot: [1.6, 0.7], anchor: [110, 196], seats: [110] },
  review_desk: { foot: [3.2, 0.7], anchor: [213, 192], seats: [65, 212, 359] },
};
function artPropOr(room, name, fb) { return artProp(room, name) || fb; }
// 排队区的工作树长桌：复用 Unity 项目的团队长桌，左端贴着房间左墙，摆在两条排队栏下面；人坐在桌后（模拟里三张小桌的坐标不动）
const ART_WT_X0 = 29.25, ART_WT_Y1 = 5.75;
// 同一张单多出来的人：站在长桌右端外侧，每人隔 1.15 格以上；往前站一点，名牌落在测试准备间那排高机器顶上的牌子下面。第三个（很少见）站到桌子右前方
const ART_WT_EXTRA = [{ x: 33.45, y: 6.35 }, { x: 34.6, y: 6.35 }, { x: 32.3, y: 6.6 }];
const ART_DATA_IDLE = [{ x: 12.07, y: 10.1 }, { x: 13.57, y: 10.1 }, { x: 15.07, y: 10.1 }, { x: 16.45, y: 10.1 }];   // 资料室过道里待命的四个位置：在后排相邻两个取资料的位置正中间
const ART_WAIT_ENV = { x: 34.65, y: 10.5 };                                   // 测试准备间等批准：离环境台的站点（画在机器左沿前面）1.15 格以上
const ART_REVIEW_DX = 0.35;                                                   // 审查桌画的时候往右挪：最左边的座位不往左，免得和查证台右侧站着的人叠上
const ART_DOCK = { shelf: { x: 34.75, y: 21.6 }, aiR: { x: 32.45, y: 24.1 }, aiL: { x: 29.6, y: 24.1 }, fix: { x: 35.45, y: 25.0 }, build: { x: 39.75, y: 25.0 } };
const ART_LAB = { pool: 'account_pool', server_gm: 'server_gm', client_gm: 'client_gm', env: 'env_rack', probe: 'probe_desk' };
const ART_BIN = { fix: 'bin_fix', skip: 'bin_skip', left: 'bin_user' };
// 书架正面上部的空牌子（图里的像素：中心 x、y，宽、高），图标和名字由程序写；清单里给了 plate 就用清单的
const SHELF_PLATE = { tall: [119, 57, 74, 43], low: [130, 66, 73, 46] };

function artWtDesk() {
  const it = artProp('unity', 'team_desk'), w = it ? it.foot[0] : TEAM_DESK.w, d = it ? it.foot[1] : TEAM_DESK.d;
  return { cx: ART_WT_X0 + w / 2, x0: ART_WT_X0, x1: ART_WT_X0 + w, y0: ART_WT_Y1 - d, y1: ART_WT_Y1, h: TEAM_DESK.h };
}
function artWtSeats() {
  const d = artWtDesk(), it = artProp('unity', 'team_desk');
  const seats = it && Array.isArray(it.seats) && it.seats.length ? it.seats : TEAM_DESK.seats, ax = it ? it.anchor[0] : TEAM_DESK.anchor, f = it ? (d.x1 - d.x0) / it.foot[0] : 1;
  return seats.map(px => ({ x: d.cx + (px - ax) / 128 * f, y: d.y1 - 0.8 }));
}
// 工作树长桌：笔记本盖子上贴一张白底的分支贴纸（这里只有代码，没有 Unity）
function artDrawWtDesk() { return artLaptopDesk(artWtDesk(), artWtSeats(), artBranchSticker); }
function artBranchSticker(cx, cy, side) {
  rr(cx - side / 2, cy - side / 2, side, side, side * 0.18); fillStroke('#fbfaf6', 'rgba(74,59,79,.55)', Math.max(0.5, side * 0.035));
  if (side >= 7) text('⑂', cx, cy + side * 0.04, side * 0.7, '#2f7d4a', 'center', 900);
}
// 审查桌：模拟里的占地往右挪 ART_REVIEW_DX 格画
function artReviewDesk() { const d = L.review.desk; return { x0: d.x0 + ART_REVIEW_DX, x1: d.x1 + ART_REVIEW_DX, y0: d.y0, y1: d.y1 }; }
function artReviewSeats() {
  const d = artReviewDesk(), it = artPropOr('review', 'review_desk', ART_FB.review_desk), sc = (d.x1 - d.x0) / it.foot[0];
  const seats = (Array.isArray(it.seats) && it.seats.length >= 3 ? it.seats : ART_FB.review_desk.seats).slice().sort((u, v) => u - v);
  return seats.slice(0, 3).map(px => ({ x: (d.x0 + d.x1) / 2 + (px - it.anchor[0]) / 128 * sc, y: d.y1 - (it.foot[1] * sc + 0.3) }));
}
function artDrawReviewDesk(on) {
  const d = artReviewDesk(), it = artProp('review', 'review_desk'), cx = (d.x0 + d.x1) / 2;
  artGroundShadow(d.x0, d.y0, d.x1, d.y1);
  if (it) return artPlace(it, cx, d.y1, 0, (d.x1 - d.x0) / it.foot[0]);
  // 程序画：正面一整块挡板；桌面上三台背对观众的笔记本、一摞纸、一枚印章，右端一盏放大镜台灯
  const h = 0.8, r = artBox(d.x0, d.y0, d.x1, d.y1, h, WOOD_LT, WOOD);
  for (const s of artReviewSeats()) face(s.x - 0.28, s.x + 0.28, d.y0 + 0.3, h, h + 0.26, '#6b6f7d', ART_INK, 0.03);
  box(cx - 0.95, d.y0 + 0.25, cx - 0.55, d.y0 + 0.5, 0.06, '#fffdf7', '#e8e0d0', h);
  box(cx + 0.5, d.y0 + 0.3, cx + 0.62, d.y0 + 0.42, 0.1, '#c0392b', '#962d22', h);
  const [lx, ly] = project(d.x1 - 0.2, d.y0 + 0.3, h + 0.55); ctx.beginPath(); ctx.arc(lx, ly, cam.k * 0.12, 0, 7); fillStroke(on ? 'rgba(255,240,170,.9)' : 'rgba(200,235,255,.7)', ART_INK, Math.max(1, cam.k * 0.03));
  return r;
}
// 资料室的书架：牌子上写图标和名字（牌子按字的宽度往左拉长，右沿不动；放不下字就只写图标）；有人在取资料时牌子亮
function artShelf(key, s, busy, icon, label) {
  const it = artProp('data', 'shelf_' + key); if (!it) return null;
  const sc = (s.x1 - s.x0) / it.foot[0], cx = (s.x0 + s.x1) / 2;
  artGroundShadow(s.x0, s.y0, s.x1, s.y1, 0.22);
  const r = artPlace(it, cx, s.y1, 0, sc);
  const [px, py, pw, ph] = Array.isArray(it.plate) ? it.plate : s.h > 1.7 ? SHELF_PLATE.tall : SHELF_PLATE.low;
  const [qx, qy, f] = artPt(it, cx, s.y1, sc, px, py), w0 = pw * f, h0 = ph * f, right = qx + w0 / 2, maxW = right - (r[0] + 10 * f);
  let fs = Math.max(7, cam.k * 0.2), s1 = icon + ' ' + label;
  ctx.font = `800 ${fs}px system-ui,"Microsoft YaHei",sans-serif`; let tw = ctx.measureText(s1).width;
  if (tw + fs * 0.6 > maxW) { fs = Math.max(6, fs * (maxW - fs * 0.6) / tw); ctx.font = `800 ${fs}px system-ui,"Microsoft YaHei",sans-serif`; tw = ctx.measureText(s1).width; }
  if (tw + fs * 0.6 > maxW) { s1 = icon; tw = ctx.measureText(s1).width; }
  const w = Math.max(w0, tw + fs * 0.8), h = Math.max(h0, fs * 1.45), x = right - w;
  if (busy) artGlow(x + w / 2, qy, w * 0.75, h * 1.1, '255,236,140', 0.55 + 0.25 * Math.sin(NOW * 8));
  rr(x, qy - h / 2, w, h, h * 0.2); fillStroke(busy ? '#fff3b0' : '#f7e8c6', ART_INK, Math.max(1, 3 * f));
  text(s1, x + w / 2, qy + 0.5, fs, ART_INK, 'center', 800);
  artBlock(x, qy - h / 2, w, h);                                              // 名牌让开书架的牌子
  return r;
}
// 唯一入口：门卫台（施工网关站在后面）、投递口
function artGuardDesk() { const it = artProp('gate', 'guard_desk'); if (!it) return null; const d = L.gate.desk; artGroundShadow(d.x0, d.y0, d.x1, d.y1); return artPlace(it, (d.x0 + d.x1) / 2, d.y1, 0, (d.x1 - d.x0) / it.foot[0]); }
function artMailbox(o) { const it = artProp('gate', 'mailbox'); if (!it) return null; artGroundShadow(o.x0, o.y0, o.x1, o.y1, 0.22); return artPlace(it, (o.x0 + o.x1) / 2, o.y1, 0, (o.x1 - o.x0) / it.foot[0]); }
// 排队栏：两条用同一张图
function artRail(o) { const it = artProp('queue', 'rail'); if (!it) return null; artGroundShadow(o.x0, o.y0, o.x1, o.y1, 0.2); return artPlace(it, (o.x0 + o.x1) / 2, o.y1, 0, (o.x1 - o.x0) / it.foot[0]); }
// 测试准备间的机器：在用的时候屏幕那一块发一圈光（图里的像素位置）
const ART_LAB_GLOW = { server_gm: [118, 100, '160,255,190'], client_gm: [103, 58, '255,226,138'], env: [106, 180, '255,120,100'], probe: [64, 58, '255,224,168'], pool: [98, 112, '190,240,255'] };
function artLab(key, busy) {
  const it = artProp('lab', ART_LAB[key]); if (!it) return null;
  const s = L.lab.stations[key], sc = (s.x1 - s.x0) / it.foot[0], cx = (s.x0 + s.x1) / 2;
  artGroundShadow(s.x0, s.y0, s.x1, s.y1, 0.22);
  const g = ART_LAB_GLOW[key];
  if (busy && g) { const [gx, gy, f] = artPt(it, cx, s.y1, sc, g[0], g[1]); artGlow(gx, gy, 70 * f, 60 * f, g[2], 0.45 + 0.2 * Math.sin(NOW * 7)); }
  return artPlace(it, cx, s.y1, 0, sc);
}
// 一件贴图家具在屏幕上的顶边（机器的名字小牌放在这里）
function artTopOf(room, name, x, y, sc) { const it = artProp(room, name); if (!it) return null; const [, sy] = project(x, y, 0); return sy - it.anchor[1] * cam.k / 128 * sc; }
// 合并码头
function artBranchShelf() { const it = artProp('dock', 'branch_shelf'); if (!it) return null; const s = L.dock.shelf; artGroundShadow(s.x0, s.y0, s.x1, s.y1); return artPlace(it, (s.x0 + s.x1) / 2, s.y1, 0, (s.x1 - s.x0) / it.foot[0]); }
function artAiReviewer(on) {
  const it = artProp('dock', 'ai_reviewer'); if (!it) return null;
  const d = L.dock.ai, cx = (d.x0 + d.x1) / 2, sc = (d.x1 - d.x0) / it.foot[0];
  artGroundShadow(d.x0, d.y0, d.x1, d.y1);
  if (on) { const [gx, gy, f] = artPt(it, cx, d.y1, sc, 128, 92); artGlow(gx, gy, 120 * f, 70 * f, '110,240,255', 0.4 + 0.2 * Math.sin(NOW * 6)); }
  const r = artPlace(it, cx, d.y1, 0, sc);
  const [ex, ey, f] = artPt(it, cx, d.y1, sc, 127, 92);                       // 眼睛：审的时候左右扫，不审的时候隔一会儿眨一下
  if (on) { const dx = Math.sin(NOW * 5) * 14 * f; ctx.fillStyle = 'rgba(150,255,255,.85)'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(ex + s * 27 * f + dx, ey, 5 * f, 5 * f, 0, 0, 7); ctx.fill(); } }
  else if (NOW % 4 < 0.15) { ctx.fillStyle = '#2b2f45'; ctx.fillRect(ex - 45 * f, ey - 9 * f, 90 * f, 18 * f); }
  return r;
}
function artBin(key, p) { const it = artProp('dock', ART_BIN[key]); if (!it) return null; artGroundShadow(p.x - 0.32, p.y - 0.22, p.x + 0.32, p.y + 0.22, 0.2); return artPlace(it, p.x, p.y + 0.22, 0, 0.64 / it.foot[0]); }
function artPacker(on) {
  const it = artProp('dock', 'packer'); if (!it) return null;
  const b = L.dock.build, cx = (b.x0 + b.x1) / 2, sc = (b.x1 - b.x0) / it.foot[0];
  artGroundShadow(b.x0, b.y0, b.x1, b.y1);
  const r = artPlace(it, cx, b.y1, 0, sc);
  const [lx, ly, f] = artPt(it, cx, b.y1, sc, 123, 186);                      // 正面那盏圆灯：发合并请求时一闪一闪
  if (on) { const lit = Math.sin(NOW * 10) > 0; artGlow(lx, ly, 46 * f, 46 * f, '255,230,120', lit ? 0.7 : 0.3); }
  else { ctx.beginPath(); ctx.arc(lx, ly, 17 * f, 0, 7); ctx.fillStyle = 'rgba(70,60,80,.45)'; ctx.fill(); }
  return r;
}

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
function artDrawTeamDesk(sl) { return artLaptopDesk(artTeamDesk(sl), artTeamSeats(sl), artSticker); }
// 团队长桌（Unity 项目的开发区、排队区的工作树长桌共用）：sticker 是笔记本盖子上那张贴纸的画法
function artLaptopDesk(d, seats, sticker) {
  const it = artProp('unity', 'team_desk');
  artGroundShadow(d.x0, d.y0, d.x1, d.y1);
  if (it) {
    const sc = (d.x1 - d.x0) / it.foot[0], r = artPlace(it, d.cx, d.y1, 0, sc);
    // 笔记本盖子上的贴纸：图里画的是橙色立方体，程序在清单给的位置盖一张白底的贴纸（矢量，放大不糊）
    if (Array.isArray(it.stickers)) for (const [px, py] of it.stickers) { const [cx, cy, f] = artPt(it, d.cx, d.y1, sc, px, py); sticker(cx, cy, (it.stickerSize || 28) * f); }
    return r;
  }
  // 程序画：木色长桌，正面是整块挡板（看不到桌下的腿），桌面上每个座位前一台背对观众的笔记本
  const r = artBox(d.x0, d.y0, d.x1, d.y1, d.h, WOOD_LT, WOOD);
  const a = project(d.x0 + 0.12, d.y1, d.h * 0.78), b = project(d.x1 - 0.12, d.y1, d.h * 0.12);
  ctx.strokeStyle = 'rgba(74,59,79,.35)'; ctx.lineWidth = Math.max(1, cam.k * 0.02); ctx.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
  for (const s of seats) {
    const ly = d.y0 + 0.42, lid = face(s.x - 0.3, s.x + 0.3, ly, d.h, d.h + 0.3, '#6b6f7d', ART_INK, 0.03);
    sticker(lid[0] + lid[2] / 2, lid[1] + lid[3] * 0.48, cam.k * 28 / 128);   // 和贴图长桌同一张贴纸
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
  const st = artStation(a); if (st && st.tag != null) return { ...a, x: q.x + st.tagDx, y: st.tag, pinTag: st.pin, upTag: st.up };
  if (st && st.up) return { ...a, x: q.x, y: q.y, upTag: true };
  return q === a ? a : { ...a, x: q.x, y: q.y };
}
// 坐在长桌后的人：点击区只算桌面以上露出来的那截，点桌子出桌子
function artHitRect(a, r) {
  const st = ART.on ? artStation(a) : null;
  if (st && st.clip != null) return [r[0], r[1], r[2], Math.max(4, Math.min(r[1] + r[3], st.clip()) - r[1])];
  if (!ART.on || !artSeated(a) || a.role === 'human') return r;
  const cd = artColDesk(a), ss = cd ? null : artSlotSeat(a); if (!cd && !ss) return r;
  const bottom = Math.min(r[1] + r[3], cd ? artColDeskTopY(cd, a.desk) : artDeskTopY(ss[0]));
  return [r[0], r[1], r[2], Math.max(4, bottom - r[1])];
}
// 头顶图标（转圈、动作图标、Zz）画在哪：坐在长桌后的人头顶就是后墙上的牌子，图标挪到他面前的桌子正面
function artOverlayAt(a, z) {
  const q = actorXY(a);
  if (ART.on && artSeated(a) && a.role !== 'human') { const ss = artSlotSeat(a); if (ss) { const d = artTeamDesk(ss[0]); return project(q.x - 0.12, d.y1, d.h * 0.42); } }
  const st = ART.on ? artStation(a) : null; if (st && st.icon) return project(q.x - 0.12, st.icon[0], st.icon[1]);   // 站在指挥台后的主程：图标画在台子正面，不盖看板墙
  return project(q.x, q.y, z);
}
// 落在 Unity 项目里的单子卡片：模拟的 tspot 在墙顶上方，画的时候往下挪到后墙面上（飞过来的路上逐渐挪过去，不跳）
function artTicketXYZ(t) {
  if (ART.on && t.loc.k === 'actor' && !t.fly) {                             // 拿在手上的单子：人画的位置挪了，单子跟着挪；站在桌后的放到桌子前沿
    const a = SIM.A[t.loc.a]; if (!a) return [t.x, t.y, t.z];
    const st = artStation(a), q = actorXY(a);
    if (st && st.hold) return [q.x + 0.42, st.hold[0], st.hold[1] + (t.stack || 0) * 0.12];
    return [t.x + q.x - a.x, t.y + q.y - a.y, t.z];
  }
  if (ART.on && t.loc.k === 'pt' && !t.fly) {                                // 工作树上在写的单子：立在长桌前沿、那个座位的右手边
    const k = L.queue.wt.findIndex(w => Math.abs(t.x - w.spot.x) < 0.05 && Math.abs(t.y - w.spot.y) < 0.05);
    if (k >= 0) { const s = artWtSeats()[k]; return [s.x + 0.5, artWtDesk().y1 - 0.05, 0.62 + (t.stack || 0) * 0.12]; }
  }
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

// ---------- 第四批：主干仓库、完成柜、回执口的家具，走廊的站号立牌 ----------
// 图到了就用图；没到的那一件照旧程序画（props.js 里原来的画法）。模拟坐标一处不动。
// 主干仓库：金库门（关着 / 周四开门那几秒换成开着的那张），门框上方的灯由程序点亮；门前摞进过主干的木箱
function artVault(open, glow, thu) {
  const shut = artProp('master', 'vault_door'), it = (open && artProp('master', 'vault_door_open')) || shut; if (!it) return null;
  const v = L.master.vaultBox, cx = (v.x0 + v.x1) / 2, sc = (v.x1 - v.x0) / it.foot[0];
  artGroundShadow(v.x0, v.y0, v.x1, v.y1, 0.26);
  if (open) { const [gx, gy, f] = artPt(it, cx, v.y1, sc, it.anchor[0], it.size[1] * 0.55); artGlow(gx, gy, 200 * f, 150 * f, '255,214,110', 0.35 + glow * 0.4); }
  const r = artPlace(it, cx, v.y1, 0, sc);
  const np0 = Array.isArray(it.nameplate) ? it.nameplate : [it.anchor[0], it.size[1] * 0.245, 120];   // 门框上沿那块空铭牌：写 master（主干分支的名字）
  { const [nx, ny, f] = artPt(it, cx, v.y1, sc, np0[0], np0[1]); text('master', nx, ny + 0.5, Math.max(6, 19 * f), ART_INK, 'center', 900); }
  if (open && it === shut) { ctx.save(); ctx.globalAlpha = 0.35 + glow * 0.3; ctx.fillStyle = '#ffe9a0'; ctx.fillRect(r[0] + r[2] * 0.3, r[1] + r[3] * 0.25, r[2] * 0.4, r[3] * 0.6); ctx.restore(); }   // 只有关着的那张：门前叠一块暖光
  // 门框上方那盏灯：清单给了 lamp（图里的像素）就用，没给就在图的上沿正中往下一点
  const lp = Array.isArray(it.lamp) ? it.lamp : [it.anchor[0], it.size[1] * 0.075];
  const [lx, ly, f] = artPt(it, cx, v.y1, sc, lp[0], lp[1]), rad = Math.max(2.5, 13 * f);
  const blink = thu && !open && Math.sin(NOW * 5) > 0;                        // 周四在等合并：琥珀色一闪一闪
  if (open || blink) artGlow(lx, ly, rad * 4.5, rad * 4.5, open ? '255,226,120' : '255,170,60', open ? 0.75 : 0.45);
  ctx.beginPath(); ctx.arc(lx, ly, rad, 0, 7); fillStroke(open ? '#ffe46a' : blink ? '#ffb347' : '#8a7f6a', ART_INK, Math.max(1, 3 * f));
  return r;
}
// 进过主干的批：一批一只木箱，摞在金库门前两边（中间留给周四专线和两块牌子），最多 8 只
const ART_CRATE_LID = 79;                                                    // 图里木箱盖子的前沿离 anchor 多少像素（量的第四批那张图）
const ART_CRATES = [[41.15, 25.7], [41.95, 25.75], [44.05, 25.75], [44.85, 25.7]];
function artCrates(n) {
  const it = artProp('master', 'crate'); if (!it) return false;
  const sc = 0.7 / it.foot[0], out = [];
  for (let i = 0; i < Math.min(n, 8); i++) { const [x, y] = ART_CRATES[i % 4], lv = Math.floor(i / 4); out.push([x + (lv ? (i % 2 ? 0.05 : -0.05) : 0), y, lv]); }
  for (const [x, y] of ART_CRATES.slice(0, Math.min(n, 4))) artGroundShadow(x - 0.35, y - 0.6, x + 0.35, y, 0.2);
  const up = (Array.isArray(it.lid) ? it.anchor[1] - it.lid[1] : ART_CRATE_LID) * sc / 128 / ZS;   // 上面那只的底边落在下面那只盖子的前沿
  out.sort((a, b) => a[2] - b[2] || a[1] - b[1]).forEach(([x, y, lv]) => artPlace(it, x, y, lv * up, sc));
  return true;
}
// 完成柜：大文件柜顶上那块空牌子写「已完成 N」，带问题的单在牌子右边一个红点；前排一排矮归档柜
const ART_CAB_PLATE = [0.5, 0.112, 140, 36];                                  // 没给 plate 时：横向在图的正中，纵向在图高 11% 处，约 140×36 像素（量的第四批那张图）
function artFileCabinet(n, flawed) {
  const it = artProp('archive', 'file_cabinet'); if (!it) return null;
  const c = L.archive.cab, cx = (c.x0 + c.x1) / 2, sc = (c.x1 - c.x0) / it.foot[0];
  artGroundShadow(c.x0, c.y0, c.x1, c.y1, 0.24);
  const r = artPlace(it, cx, c.y1, 0, sc);
  const [px, py, pw, ph] = Array.isArray(it.plate) ? it.plate : [it.size[0] * ART_CAB_PLATE[0], it.size[1] * ART_CAB_PLATE[1], ART_CAB_PLATE[2], ART_CAB_PLATE[3]];
  const [qx, qy, f] = artPt(it, cx, c.y1, sc, px, py), w0 = pw * f, h0 = ph * f;
  // 字照着图里那块空牌子的大小写；全景下牌子太小，字不小于 9 像素，牌子跟着字放大（奶油色、深色边，和图里的牌子一样）
  const s = C.ui.statDone + ' ' + n, fs = Math.max(9, cam.k * 0.3, h0 * 0.56);
  ctx.font = `800 ${fs}px system-ui,"Microsoft YaHei",sans-serif`;
  const w = Math.max(w0, ctx.measureText(s).width + fs * 1.1), h = Math.max(h0, fs * 1.5);
  rr(qx - w / 2, qy - h / 2, w, h, h * 0.22); fillStroke('#F7E9C9', ART_INK, Math.max(1, 3 * f));
  text(s, qx, qy + 0.5, fs, '#2f6b3f', 'center', 900);
  if (flawed) { const rx = qx + w / 2 + fs * 0.2, rad = Math.max(7, fs * 0.62), ry = qy - h * 0.45; ctx.beginPath(); ctx.arc(rx, ry, rad, 0, 7); fillStroke('#ff4d4d', '#fff', 1.5); text(String(flawed), rx, ry + 0.5, rad * 1.1, '#fff', 'center', 900); }
  artBlock(qx - w / 2, qy - h / 2, w + (flawed ? fs : 0), h);                // 名牌让开这块牌子
  return r;
}
function artArchiveRow() { const it = artProp('archive', 'archive_row'); if (!it) return null; const c = L.archive.cab2; artGroundShadow(c.x0, c.y0, c.x1, c.y1, 0.22); return artPlace(it, (c.x0 + c.x1) / 2, c.y1, 0, (c.x1 - c.x0) / it.foot[0]); }
// 资料室没用上的小推车：停在完成柜这间右上角、大文件柜右边（单子都是飞进柜子的，这里没人走；项目经理的巡视点在它左前方）
const ART_CART = { x: 26.3, y: 21.35 };
function artCart() { const it = artProp('data', 'cart'); if (!it) return null; const p = ART_CART; artGroundShadow(p.x - 0.4, p.y - 0.5, p.x + 0.4, p.y, 0.2); return artPlace(it, p.x, p.y, 0, 1); }
// 回执口：柜台正面朝观众，左端顶着左墙上那道递回执的口子（Bugbot 照旧在门外隔着口子取）；回执落在柜台台面的后沿（模拟里的点不动）。
// 窗口牌立在柜台后沿上，像邮局的小窗，窗台上的信封槽正好接住落下来的回执。表示「朝飞书群开的窗口」。
// 妥协：说明里是挂在后墙上。下排房间的后墙只有 1.05 格高，牌子挂上去要伸出墙顶压到休息角那排人的名牌；离柜台也有三格远，看不出是同一个窗口。
// 只动画法：模拟里柜台还是竖着的那块占地（只有项目经理会进来，她的两个巡视点都在柜台右边）
// 图里柜台台面画得浅（后沿在 anchor 上方 147 像素）：柜台的前沿摆在 y 23.87，台面后沿正好落在模拟里回执落下的那一行（y 23.5、离地 0.95）
const ART_RCPT = { counter: { x0: 11.25, y0: 23.07, x1: 13.45, y1: 23.87 }, h: 0.95, top: 24, win: { x: 12.15, y: 23.5, w: 1.45 } };
function artReceiptCounter() {
  const c = ART_RCPT.counter, it = artProp('receipt', 'receipt_counter');
  artGroundShadow(c.x0, c.y0, c.x1, c.y1, 0.22);
  if (it) return artPlace(it, (c.x0 + c.x1) / 2, c.y1, 0, (c.x1 - c.x0) / it.foot[0]);
  // 程序画：木色柜台，正面一整块挡板；台面上一只小铃、一摞回执信封
  const r = artBox(c.x0, c.y0, c.x1, c.y1, ART_RCPT.h, WOOD_LT, WOOD), h = ART_RCPT.h;
  const a = project(c.x0 + 0.15, c.y1, h * 0.8), b = project(c.x1 - 0.15, c.y1, h * 0.15); ctx.strokeStyle = 'rgba(74,59,79,.35)'; ctx.lineWidth = Math.max(1, cam.k * 0.02); ctx.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
  box(c.x1 - 0.75, c.y0 + 0.2, c.x1 - 0.3, c.y0 + 0.5, 0.08, '#fffdf7', '#e8e0d0', h); box(c.x1 - 0.72, c.y0 + 0.22, c.x1 - 0.33, c.y0 + 0.48, 0.05, '#dbe8ff', '#b9cbe8', h + 0.08);
  const [bx, by] = project(c.x0 + 1.5, c.y0 + 0.4, h + 0.12); ctx.beginPath(); ctx.arc(bx, by, cam.k * 0.12, Math.PI, 0); ctx.closePath(); fillStroke('#f2c14e', ART_INK, 1);
  return r;
}
function artReceiptWindow() {
  const W0 = ART_RCPT.win, it = artProp('receipt', 'receipt_window'), z0 = ART_RCPT.h;
  if (it) {                                                                   // 窗口的底边对准柜台图里台面的后沿（没有柜台的图就按模拟的高度）
    const sc = W0.w / it.foot[0], ct = artProp('receipt', 'receipt_counter'), c = ART_RCPT.counter;
    const base = ct ? artPt(ct, (c.x0 + c.x1) / 2, c.y1, (c.x1 - c.x0) / ct.foot[0], ct.anchor[0] + (W0.x - (c.x0 + c.x1) / 2) * 128 * ct.foot[0] / (c.x1 - c.x0), Array.isArray(ct.top) ? ct.top[1] : ART_RCPT.top) : project(W0.x, W0.y, z0);
    const f = cam.k / 128 * sc, dx = base[0] - it.anchor[0] * f, dy = base[1] - it.anchor[1] * f, dw = it.size[0] * f, dh = it.size[1] * f;
    artBlit(it.img, dx, dy, dw, dh); return [dx, dy, dw, dh];
  }
  // 程序画：一扇带格栅的蓝色小窗，窗台上一个信封槽
  const x0 = W0.x - W0.w / 2, x1 = W0.x + W0.w / 2, r = face(x0, x1, W0.y, z0 + 0.1, z0 + 1.0, '#cfe0ff', ART_INK, 0.06), [x, y, w, h] = r;
  ctx.fillStyle = '#7fb0ff'; ctx.fillRect(x + w * 0.1, y + h * 0.12, w * 0.8, h * 0.62);
  ctx.strokeStyle = '#4f7fd0'; ctx.lineWidth = Math.max(1, cam.k * 0.04); ctx.beginPath(); for (let i = 1; i < 4; i++) { ctx.moveTo(x + w * (0.1 + 0.2 * i), y + h * 0.12); ctx.lineTo(x + w * (0.1 + 0.2 * i), y + h * 0.74); } ctx.stroke();
  face(x0 - 0.05, x1 + 0.05, W0.y + 0.02, z0, z0 + 0.1, WOOD_LT, ART_INK, 0.02);
  return r;
}
// ---------- 走廊的站号立牌：一根短杆顶着橙色圆牌，数字由程序写。立在每一站门口的走廊边上，不在人走的线上 ----------
// [x, y]：立牌占地前沿正中（世界坐标）。导览讲到哪站，哪块牌子亮起来；点了出这一站的说明
const ART_SIGNS = { feishu: [9.4, 7.35], gate: [10.45, 2.55], plan: [16.55, 3.55], queue: [28.55, 3.55], slot: [37.45, 2.45], dock: [36.95, 19.75], archive: [27.6, 22.55], receipt: [15.6, 22.55] };
const ART_SIGN_W = 0.8;                                                      // 立牌画多宽（格）：圆牌直径约 0.6 格，全景下和原来墙上的圆牌差不多大（清单的占地是 0.5，全景下只有 11 像素，数字看不清）
const ART_SIGN_PLATE = [0.49, 0.37, 0.74];                                   // 没给 plate 时：圆牌中心在图宽 49%、图高 37% 处，直径约图宽的 74%（量的第四批那张图）
function artStationSigns() { return !!artProp('common', 'station_sign'); }
function artStationSign(zone, n, lit) {
  const it = artProp('common', 'station_sign'), at = ART_SIGNS[zone]; if (!it || !at) return null;
  const sc = ART_SIGN_W / it.foot[0], [x, y] = at;
  artGroundShadow(x - ART_SIGN_W / 2, y - 0.3, x + ART_SIGN_W / 2, y, 0.2);
  const pl = Array.isArray(it.plate) ? it.plate : [it.size[0] * ART_SIGN_PLATE[0], it.size[1] * ART_SIGN_PLATE[1], it.size[0] * ART_SIGN_PLATE[2], it.size[0] * ART_SIGN_PLATE[2]];
  const [px, py, f] = artPt(it, x, y, sc, pl[0], pl[1]), rad = pl[2] / 2 * f;
  if (lit) artGlow(px, py, rad * 2.6, rad * 2.6, '255,217,90', 0.55 + 0.25 * Math.sin(NOW * 6));
  const r = artPlace(it, x, y, 0, sc);
  if (lit) { ctx.beginPath(); ctx.arc(px, py, rad * 0.86, 0, 7); ctx.fillStyle = 'rgba(255,233,140,.9)'; ctx.fill(); }
  text(String(n), px, py + rad * 0.06, rad * 1.25, ART_INK, 'center', 900);
  return [r, [px - rad, py - rad, rad * 2, rad * 2]];
}
