// 第二版美术：加载贴图，按清单画角色和家具，铺地面材质，叠投影和柔光。
// ART_MANIFEST 由 build.mjs 注入：第一版单文件里是 null，什么都不加载，全部走程序画法；地址带 ?art=off 也一样。
// 数据驱动：哪个角色、哪件家具的图加载成功了就用图，缺了或加载失败的那一样退回第一版的画法。
const ART = { on: false, chars: {}, props: {}, tiles: {}, pats: {}, seat: 0, lastT: 0 };
const ART_PROC = 0.78;                                                        // 没贴图的角色缩到和贴图角色差不多高（贴图站高约 1.7 格）
const ART_STAND_H = 218 / 128;                                                // 贴图角色站着的高度（格）
const SHADOW_RGB = '90,74,106';                                               // 投影 #5A4A6A
const ART_INK = '#4A3B4F', WOOD = '#C9A77A', WOOD_DK = '#9A7650', WOOD_LT = '#E2C79C';
// 各岗位的招牌动作：做这些事的时候用 act 姿势（'*' 表示做什么都用）。坐在位子上干的优先用 sit
// 用户不在这张表里：他的 act 画的是坐着抬手指点，只在工位上处理件的时候用（见 artPose）；起身转圈看人时站着，不然就成了坐在地上指人
const ART_SIG = {
  lead: '*', play: ['playing', 'recording'], review: ['reviewing', 'recheck'], bugbot: ['noting', 'tossing', 'reporting', 'tellGroup'],
  dog: ['bark'], cat: ['meow'], fix_sol: ['fixing', 'rework'], merge: ['merging', 'tuning'],
  advisor_plan: ['advise'], advisor_copy: ['proofread'], expert: ['expertPick'], mika: ['readList', 'splitList'],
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
    const e = ART.chars[key] = { scale: c.scale || 1, flipWalk: !!c.flipWalk, footY: c.footY || 236, poses: {} };
    for (const [pose, f] of Object.entries(c.poses || {})) jobs.push([f, im => { e.poses[pose] = artMips(im); }]);
  }
  for (const [room, g] of Object.entries(M.props || {})) for (const [name, it] of Object.entries(g.items || {})) {
    jobs.push([it.file, im => { ART.props[room + '/' + name] = { size: it.size || [im.width, im.height], foot: it.foot || [1, 1], anchor: it.anchor || [im.width / 2, im.height], img: artMips(im) }; }]);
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
    for (const [k, e] of Object.entries(ART.chars)) if (!e.poses.stand) delete ART.chars[k];   // 没有站姿的角色整个退回程序画法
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
// 分身：同一张图加一圈淡蓝描边（预先描好、按级缓存）
function artBlitOutlined(m, dx, dy, dw, dh) {
  const lv = artLevel(m, dw);
  if (!lv.o) {
    const p = 2, w = lv.c.width, h = lv.c.height, c = document.createElement('canvas'); c.width = w + p * 2; c.height = h + p * 2;
    const g = c.getContext('2d');
    for (let i = 0; i < 12; i++) { const an = i * Math.PI / 6; g.drawImage(lv.c, p + Math.cos(an) * p, p + Math.sin(an) * p); }
    g.globalCompositeOperation = 'source-in'; g.fillStyle = '#9fd0ff'; g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'source-over'; g.drawImage(lv.c, p, p);
    lv.o = { c, p };
  }
  const k = dw / lv.c.width, pp = lv.o.p * k;
  ctx.drawImage(lv.o.c, dx - pp, dy - pp, dw + pp * 2, dh + pp * 2);
}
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
  return false;
}
// 中间一段走道：用户的工位和 Unity 项目之间（排队区、测试准备区、审查台和四间 Unity 项目之间那条竖廊）
function artCorridor() { if (ART.on) artTile('corridor', 35, -0.4, 38, 19.9); }

// ---------- 墙（程序画，按风格文档收拾：木色、深棕紫描边、有厚度） ----------
function artWallStyle(r) { return ART.on && (r.zone === 'slot') && (ART.props['unity/dev_desk'] || ART.tiles.mint_mat); }
function artBox(x0, y0, x1, y1, h, top, front, z0 = 0) { return box(x0, y0, x1, y1, h, top, front, z0, ART_INK); }

// ---------- 角色 ----------
function charArt(role) { if (!ART.on) return null; const e = ART.chars[role]; return e && e.poses.stand ? e : null; }
function artPh(a) { if (a._ph === undefined) { let h = 0; for (const ch of String(a.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; a._ph = (h % 1000) / 1000; } return a._ph; }
// 在 Unity 项目开发桌前的位子上干活（那里摆着椅子），或者用户坐在自己的椅子上
function artSeated(a) {
  if (a.role === 'human') return !!a.seated && !!artProp('human', 'user_chair');
  if (a.at !== 'desk' || a.moving || !artProp('unity', 'chair')) return false;
  for (const sl of L.slots) for (const s of sl.seats) if (Math.hypot(a.x - s.x, a.y - s.y) < 0.2) return true;
  return false;
}
function artOnPad(a) {
  if (a.moving || !artProp('unity', 'vr_pad')) return false;
  return L.slots.some(sl => Math.hypot(a.x - sl.pad.x, a.y - sl.pad.y) < 0.45);
}
function artSig(a) { const s = ART_SIG[a.role]; return s === '*' || (s && s.includes(a.act)); }
function artPose(a, e) {
  const P = e.poses;
  if (a.down && P.down) return 'down';
  if (a.moving) { const i = Math.floor(NOW * 4 + artPh(a) * 2) % 2; return P['walk_' + (i + 1)] ? 'walk_' + (i + 1) : 'stand'; }
  if (artSeated(a) && P.sit) return a.role === 'human' && a.act && P.act ? 'act' : 'sit';   // 用户坐着处理件：抬手指点；手上没件：手放膝上
  if (a.act && !a.stuck && !a.down && artSig(a) && P.act) return 'act';
  return 'stand';
}
// 角色的高度（世界 z 单位，给头顶图标、点击框用）
function artCharHeight(role) { const e = charArt(role); return e ? ART_STAND_H * e.scale / ZS + 0.05 : 0; }
function drawCharArt(a, sx, sy, u) {
  const e = charArt(a.role); if (!e) return false;
  const pose = artPose(a, e), m = e.poses[pose], f = u / 128 * e.scale, ph = artPh(a);
  ctx.save(); ctx.translate(sx, sy);
  if (artOnPad(a)) ctx.translate(0, -0.12 * u);                              // 站在体验台上：抬到台面
  if (pose !== 'down') artShadowAt(0.08 * u, 0.02 * u, 0.42 * u * e.scale, 0.15 * u, 0.24);
  else artShadowAt(0.05 * u, 0.0, 0.8 * u * e.scale, 0.18 * u, 0.22);
  if (a.moving) ctx.translate(0, -Math.abs(Math.sin((NOW * 4 + ph * 2) * Math.PI)) * 0.045 * u * e.scale);   // 每拍一次轻轻弹起，换脚时落地
  else if (pose !== 'down') { const b = Math.sin(NOW * 2.4 + ph * 6.28) * (pose === 'sit' ? 0.007 : 0.013); ctx.scale(1 - b * 0.4, 1 + b); }   // 呼吸
  if (e.flipWalk && a.moving && (a.face || 1) < 0) ctx.scale(-1, 1);
  const dx = -m.w / 2 * f, dy = -e.footY * f, dw = m.w * f, dh = m.h * f;
  if (a.clone) artBlitOutlined(m, dx, dy, dw, dh); else artBlit(m, dx, dy, dw, dh);
  ctx.restore();
  return true;
}
// 用户坐下时连人带椅往桌前挪：模拟里的椅子点在桌后一格多，画的时候拉到桌后沿，桌面挡住腿，才像坐在桌前
function artSeatY() { return L.human.desk.y0 - 0.22; }
function artFrame() {
  if (!ART.on) return;
  const dt = Math.min(0.1, Math.max(0, NOW - ART.lastT)); ART.lastT = NOW;
  const h = SIM.A.human, tgt = h && h.seated && artProp('human', 'user_chair') ? 1 : 0;
  ART.seat += (tgt - ART.seat) * Math.min(1, dt * 7); if (Math.abs(tgt - ART.seat) < 0.01) ART.seat = tgt;
}
// 角色画在哪：只有用户坐着时和模拟坐标不同
function actorXY(a) {
  if (!ART.on || a.role !== 'human' || !ART.seat) return a;
  const c = L.human.chair, k = ART.seat * Math.max(0, 1 - Math.hypot(a.x - c.x, a.y - c.y) / 1.5);
  return k ? { x: a.x, y: a.y + (artSeatY() - c.y) * k } : a;
}
function actorKey(a) { return a.role === 'human' && a.seated && artProp('human', 'user_chair') ? artSeatY() + 0.01 : actorXY(a).y + 0.01; }

// ---------- 四间 Unity 项目 ----------
// 返回要加进排序表的东西（每件一个 {key, fn, kind, id}）；缺图的那件返回 null，由 props.js 照第一版画
const ART_DESK_SCR = [[36, 63, 179, 120], [208, 63, 354, 120]];               // 开发桌两块屏幕在图里的位置
function artDevDesk(sl, busy) {
  const it = artProp('unity', 'dev_desk'); if (!it) return null;
  const d = sl.desk, sc = (d.x1 - d.x0) / it.foot[0], cx = (d.x0 + d.x1) / 2;
  artGroundShadow(d.x0, d.y0, d.x1, d.y1);
  const [gx, gy, f] = artPt(it, cx, d.y1, sc, 195, 92);
  artGlow(gx, gy, 190 * f, 90 * f, '150,200,255', busy ? 0.32 : 0.14);
  const r = artPlace(it, cx, d.y1, 0, sc);
  for (const [i, [x0, y0, x1, y1]] of ART_DESK_SCR.entries()) {
    const [ax, ay] = artPt(it, cx, d.y1, sc, x0, y0), [bx, by] = artPt(it, cx, d.y1, sc, x1, y1), w = bx - ax, h = by - ay;
    ctx.save(); ctx.beginPath(); ctx.rect(ax, ay, w, h); ctx.clip();
    if (busy) {                                                               // 在写：一道扫描光从上往下走，左上角亮一颗绿灯
      const t = (NOW * 0.7 + i * 0.37) % 1, yy = ay + t * h;
      const g = ctx.createLinearGradient(0, yy - h * 0.25, 0, yy + 2); g.addColorStop(0, 'rgba(190,230,255,0)'); g.addColorStop(1, 'rgba(210,240,255,.45)');
      ctx.fillStyle = g; ctx.fillRect(ax, yy - h * 0.25, w, h * 0.25 + 2);
      if (i === 0 && Math.sin(NOW * 6) > -0.3) { ctx.fillStyle = '#7dff9b'; ctx.beginPath(); ctx.arc(ax + w * 0.06, ay + h * 0.1, Math.max(1.2, h * 0.05), 0, 7); ctx.fill(); }
    } else { ctx.fillStyle = 'rgba(40,32,60,.28)'; ctx.fillRect(ax, ay, w, h); }   // 没人写：屏幕暗一点
    ctx.restore();
  }
  return r;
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
  const p = sl.rec, sc = 0.85;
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
  const out = [], hs = artProp('unity', 'headset_stand'), pl = artProp('unity', 'plant'), wb = artProp('unity', 'whiteboard');
  const x0 = sl.dev.x0;
  if (hs) { const p = { x: sl.wall + 0.75, y: sl.y0 + 0.95 }; out.push({ key: p.y, fn: () => { artGroundShadow(p.x - 0.3, p.y - 0.35, p.x + 0.3, p.y, 0.18); return artPlace(hs, p.x, p.y, 0, 0.8); }, kind: 'station', id: 'headset:' + L.slots.indexOf(sl) }); }
  if (pl) { const p = { x: x0 + 4.27, y: sl.y0 + 1.05 }; out.push({ key: p.y, fn: () => { artGroundShadow(p.x - 0.25, p.y - 0.3, p.x + 0.25, p.y, 0.18); artPlace(pl, p.x, p.y, 0, 0.62); return null; } }); }
  // 白板挂在后墙上：只有最上面那间的后墙够高；下面三间的后墙是矮隔断，挂上去会挡住上一间
  if (wb && sl.y0 === 0) out.push({ key: 0.005, fn: () => { artPlace(wb, x0 + 2.3, 0, 0.98, 0.7, 128, 176); return null; } });
  return out;
}
// 门牌：木牌底，上面写房间名；字比牌宽时牌子等比放大
function artPlate(label, sx, sy, fs) {
  const it = artProp('unity', 'plate'); if (!it) return false;
  fs = Math.max(9, Math.min(fs, cam.k * 0.24));                              // 牌子上的字比第一版的胶囊小一号，牌子才不会大过墙
  ctx.font = `800 ${fs}px system-ui,"Microsoft YaHei",sans-serif`;
  const tw = ctx.measureText(label).width, f = Math.max(cam.k / 128 * 0.6, (tw + fs * 1.2) / 150);
  const w = it.size[0] * f, h = it.size[1] * f, cx = sx + w / 2 - 6 * f;
  artBlit(it.img, cx - w / 2, sy - 55 * f, w, h);
  text(label, cx, sy + 0.5, fs, '#4A3B4F', 'center', 800);
  return true;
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
