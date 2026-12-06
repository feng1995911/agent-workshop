// 各房间的器具（U 形布局）。每件返回 {key, fn}，key 是排序用的前沿 y；fn 画完返回点击框。
const SIZE_COL = { S: '#7bd389', M: '#ffb347', L: '#ff6b6b' };
const SHELF_LOOK = { docs: ['#5b8def', '📁'], code: ['#7a5bd6', '📜'], config: ['#2fa37a', '▦'], i18n: ['#3aa0c8', '🌐'], proto: ['#e08a2c', '🔌'], events: ['#d0508a', '⠿'], logs: ['#8a6a4a', '🧾'] };
const actAt = at => SIM.S.actors.filter(a => a.at === at && a.act);
function humanMood() {
  const S = SIM.S; if (!S.humanOn) return 'off';
  const act = SIM.A.human.act, n = Object.values(S.trays).reduce((s, v) => s + v.length, 0) + (act && act !== 'watching' && act !== 'backToDesk' ? 1 : 0); // 手上正在处理的也算；转圈、走回工位不算
  return n >= 9 ? 'fried' : n >= 5 ? 'swamped' : n >= 1 ? 'busy' : 'calm';
}
function monitor(x0, x1, y, z0, on, glow) {
  face(x0, x1, y, z0, z0 + (x1 - x0) * 0.62, '#2b2b36', OUT, 0.06);
  if (on) { const a = project(x0 + 0.08, y, z0 + (x1 - x0) * 0.62 - 0.08), b = project(x1 - 0.08, y, z0 + 0.08); ctx.fillStyle = glow || '#9fe3c4'; ctx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); ctx.fillStyle = 'rgba(255,255,255,.6)'; for (let i = 0; i < 3; i++) { const w = (b[0] - a[0]) * (0.3 + ((i * 37 + Math.floor(NOW * 4)) % 5) * 0.12); ctx.fillRect(a[0] + 2, a[1] + 3 + i * (b[1] - a[1]) / 3.5, w, Math.max(1, cam.k * 0.05)); } }
}
// 引擎编辑器的样子：左边层级、右边检视、底下资源，中间一个三维小场景（不画商标）
function unityScreen(x0, x1, y, z0, busy) {
  face(x0, x1, y, z0, z0 + (x1 - x0) * 0.5, '#2b2b30', OUT, 0.05);
  const a = project(x0 + 0.06, y, z0 + (x1 - x0) * 0.5 - 0.06), b = project(x1 - 0.06, y, z0 + 0.06), w = b[0] - a[0], h = b[1] - a[1];
  ctx.fillStyle = '#3c3c42'; ctx.fillRect(a[0], a[1], w, h);
  ctx.fillStyle = '#4a4a52'; ctx.fillRect(a[0], a[1], w, h * 0.1);                                   // 工具条
  ctx.fillStyle = '#46464e'; ctx.fillRect(a[0], a[1] + h * 0.1, w * 0.18, h * 0.62); ctx.fillRect(a[0] + w * 0.8, a[1] + h * 0.1, w * 0.2, h * 0.9); ctx.fillRect(a[0], a[1] + h * 0.74, w * 0.8, h * 0.26);
  ctx.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 4; i++) { ctx.fillRect(a[0] + w * 0.02, a[1] + h * (0.16 + i * 0.13), w * 0.12, Math.max(1, h * 0.04)); ctx.fillRect(a[0] + w * 0.83, a[1] + h * (0.16 + i * 0.13), w * 0.14, Math.max(1, h * 0.04)); }
  const sx = a[0] + w * 0.19, sy = a[1] + h * 0.11, sw = w * 0.6, sh = h * 0.62;                       // 场景视图
  const g = ctx.createLinearGradient(0, sy, 0, sy + sh); g.addColorStop(0, '#8fb7e6'); g.addColorStop(0.55, '#c9dcef'); g.addColorStop(0.56, '#7d8a7a'); g.addColorStop(1, '#5f6b5c');
  ctx.fillStyle = g; ctx.fillRect(sx, sy, sw, sh);
  ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1; for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(sx + sw * i / 5, sy + sh * 0.56); ctx.lineTo(sx + sw / 2 + (i - 2.5) * sw * 0.4, sy + sh); ctx.stroke(); }
  const cx = sx + sw * 0.5, cy = sy + sh * 0.58, c = Math.min(sw, sh) * 0.22, rot = busy ? NOW * 1.5 : 0.6, dx = Math.cos(rot) * c, dy = Math.sin(rot) * c * 0.35;
  poly([[cx - dx, cy - dy - c], [cx + dy * 2, cy - c * 1.2 + dx * 0.15], [cx + dx, cy + dy - c], [cx - dy * 2, cy - c * 0.8 - dx * 0.15]], '#ffb36b');
  poly([[cx - dx, cy - dy - c], [cx - dx, cy - dy], [cx - dy * 2, cy - dx * 0.15 + c * 0.2], [cx - dy * 2, cy - c * 0.8 - dx * 0.15]], '#e0803a');
  poly([[cx + dx, cy + dy - c], [cx + dx, cy + dy], [cx - dy * 2, cy - dx * 0.15 + c * 0.2], [cx - dy * 2, cy - c * 0.8 - dx * 0.15]], '#c86a2a');
  if (busy) { ctx.fillStyle = '#7dff9b'; ctx.fillRect(a[0] + w * 0.03, a[1] + h * 0.03, w * 0.04, h * 0.04); }
}
// 升降桌：薄桌面 + 两条 T 形升降腿（人和同事同款）
function liftDesk(d, h, color) {
  shadow(d.x0, d.y0, d.x1, d.y1, h, 0.1);
  for (const x of [d.x0 + 0.25, d.x1 - 0.35]) { box(x, d.y1 - 0.25, x + 0.1, d.y1 - 0.15, h - 0.08, '#5b5f6b', '#4a4e59'); box(x - 0.2, d.y0 + 0.1, x + 0.3, d.y1 - 0.05, 0.06, '#5b5f6b', '#4a4e59'); }
  return box(d.x0, d.y0, d.x1, d.y1, 0.08, shade(color, 0.2), shade(color, -0.15), h - 0.08);
}
// 办公椅分两半画：靠背在人后面，座垫和五星脚在人前面（人坐在椅子和桌子之间）
function chairBack(p, empty) {
  const k = cam.k, a = project(p.x - 0.6, p.y - 0.3, 1.85), b = project(p.x + 0.6, p.y - 0.3, 0.6);
  rr(a[0], a[1], b[0] - a[0], b[1] - a[1], k * 0.22); fillStroke(empty ? '#4a5060' : '#3d4352', OUT, 1.5);
  rr(a[0] + k * 0.12, a[1] + k * 0.12, b[0] - a[0] - k * 0.24, (b[1] - a[1]) * 0.55, k * 0.15); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fill();
  const [sx, sy] = project(p.x, p.y - 0.3, 0.6), [tx, ty] = project(p.x, p.y, 0.55); ctx.strokeStyle = '#3a3a44'; ctx.lineWidth = Math.max(2, k * 0.08); ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx, ty); ctx.stroke();
  return [a[0], a[1], b[0] - a[0], b[1] - a[1]];
}
function chairSeat(p, empty) {
  const [cx, cy] = project(p.x, p.y, 0.05), k = cam.k;
  ctx.strokeStyle = '#2f2f38'; ctx.lineWidth = Math.max(2, k * 0.08); ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) { const an = i * Math.PI * 2 / 5 + Math.PI / 2; const ex = cx + Math.cos(an) * k * 0.5, ey = cy + Math.sin(an) * k * 0.5 * YS; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke(); ctx.beginPath(); ctx.arc(ex, ey + k * 0.03, k * 0.06, 0, 7); ctx.fillStyle = '#1e1e24'; ctx.fill(); }
  const [sx, sy] = project(p.x, p.y, 0.5); ctx.lineWidth = Math.max(2, k * 0.1); ctx.strokeStyle = '#555a66'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(sx, sy); ctx.stroke();
  ellipseAt(p.x, p.y + 0.05, 0.5, 0.55, 0.4, empty ? '#4a5060' : '#3d4352', OUT);
  return [cx - k * 0.55, sy - k * 0.3, k * 1.1, cy - sy + k * 0.35];
}
function props() {
  const S = SIM.S, D = [], k = cam.k;
  const add = (key, fn, kind, id) => D.push({ key, fn: () => { const r = fn(); if (kind && r) hit(kind, id, r, 1); } });
  const sign = (label, x, y, z, bg = '#fffdf7', fg = INK) => { const [sx, sy] = project(x, y, z); return pill(label, sx, sy, Math.max(8, k * 0.38), bg, fg, INK); };
  // ① 飞书群：后墙大屏、同事的升降桌
  L.groups.forEach((g, gi) => {
    add(g.y0 + 0.01, () => {
      const r = face(1.0, 8.0, g.y0, 0.3, 1.35, '#ffffff', '#3d7bff', 0.12), [x, y, w, h] = r;
      for (let i = 0; i < 3; i++) { const right = (i + gi) % 2, bw = w * (0.34 + ((i * 7 + gi * 3) % 4) * 0.08); rr(right ? x + w - bw - w * 0.05 : x + w * 0.05, y + h * (0.12 + i * 0.28), bw, h * 0.2, h * 0.1); ctx.fillStyle = right ? '#cdeccf' : '#dbe8ff'; ctx.fill(); }
      const waiting = S.tickets.filter(t => t.group === gi && t.loc.k === 'col').length;
      if (waiting) pill('+' + waiting, x + w - k * 0.3, y + k * 0.15, Math.max(8, k * 0.34), '#ff6b6b', '#fff', '#fff');
      return r;
    }, 'zone', g.room);
    g.desks.forEach((d, di) => add(d.y1, () => {
      const col = SIM.A[`col${gi}${di}`];
      if (col && ART.on && artColSeated(col)) {                               // 第二版、同事有贴图：人坐在桌后，桌子正面一整块挡板挡住腰以下；桌上一台背对观众的笔记本，不挡脸（STYLE 7.1）
        const ri = artDrawColDesk(d, di); if (ri) return ri;                  // 办公桌的图到了：两款交替
        const h = ART_COL_DESK_H; artGroundShadow(d.x0, d.y0, d.x1, d.y1, 0.2);
        const r = artBox(d.x0, d.y0, d.x1, d.y1, h, '#e8d8bc', '#d9c4a3'), cx = (d.x0 + d.x1) / 2, ly = d.y0 + 0.36;
        face(cx - 0.3, cx + 0.3, ly, h, h + 0.28, '#8a90a0', ART_INK, 0.03);
        flat(cx - 0.32, ly, cx + 0.32, ly + 0.18, '#a8adb8', h + 0.005);
        return r;
      }
      const r = liftDesk(d, d.h, '#d9c4a3');
      monitor(d.x0 + 0.4, d.x1 - 0.4, d.y0 + 0.15, d.h, true, '#dbe8ff');
      return r;
    }, 'actor', `col${gi}${di}`));
  });
  // ② 唯一入口
  add(0.02, () => sign(C.zones.gate.name, 13, 0, 2.1, '#6f5bb5', '#fff'), 'zone', 'gate');
  const MAILBOX = { x0: 10.85, y0: 2.85, x1: 11.45, y1: 4.0 };
  add(4.0, () => artMailbox(MAILBOX) || solid(MAILBOX, 1.4, '#4a4458'), 'zone', 'gate');   // 投递口（第二版：深色邮筒的图）
  add(L.gate.desk.y1, () => { const ar = artGuardDesk(); if (ar) return ar;   // 第二版：门卫台的图，施工网关站在它后面
    const r = solid(L.gate.desk, 0.8, '#b9a7e6'); const [sx, sy] = project(13.5, L.gate.desk.y0 + 0.3, 0.82); ctx.fillStyle = '#c0392b'; ctx.fillRect(sx - 3, sy - 3, 6, 6); return r; }, 'actor', 'gate');
  add(L.gate.post.y + 0.1, () => {
    const g = SIM.A.gate, up = g && g.moving && g.x > 14 && g.y > 4, p = L.gate.post;
    solid({ x0: p.x - 0.15, y0: p.y - 0.15, x1: p.x + 0.15, y1: p.y + 0.15 }, 1.0, '#8a8a8a');
    const [px, py] = project(p.x, p.y, 0.85); ctx.save(); ctx.translate(px, py); ctx.rotate(up ? -1.35 : 0);
    const l = k * 2.6; for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#fff' : '#e74c3c'; ctx.fillRect(-l + i * l / 6, -k * 0.08, l / 6, k * 0.16); }
    ctx.restore();
  });
  // ③ 方案室：看板墙、多屏桌、收件盘、两位军师的位子
  add(0.01, drawBoard, 'board', 'board');
  add(L.plan.desk.y1, () => {
    const d = L.plan.desk, on = leadsBusy(), it = artProp('plan', 'command_desk');
    if (it) { artGroundShadow(d.x0, d.y0, d.x1, d.y1); return artPlace(it, (d.x0 + d.x1) / 2, d.y1, 0, (d.x1 - d.x0) / it.foot[0]); }   // 第二版：指挥台的图（主程站在它后面）
    const r = solid(d, 0.8, '#d9b98a');
    for (let i = 0; i < 3; i++) { const x = d.x0 + 0.4 + i * 1.7; monitor(x, x + 1.2, d.y0 + 0.2, 0.8, on, i % 2 ? '#9fdcf0' : '#bff0c8'); }
    return r;
  }, 'zone', 'plan');
  add(5.5, () => {                                                          // 收件盘
    const it = artProp('plan', 'inbox'); if (it) { artGroundShadow(17.45, 5.05, 18.05, 5.5, 0.2); return artPlace(it, 17.75, 5.5, 0, 1); }
    return solid({ x0: 17.3, y0: 4.9, x1: 18.2, y1: 5.5 }, 0.6, '#f3eee4');
  }, 'zone', 'plan');
  // 图纸桶：放在右后角的墙根（看板墙右边、军师后面），不挡路
  if (artProp('plan', 'blueprints')) add(0.85, () => { artGroundShadow(26.25, 0.45, 26.85, 0.85, 0.18); artPlace(artProp('plan', 'blueprints'), 26.55, 0.85, 0, 1); return null; });
  const advBack = ART.on && artProp('plan', 'expert_chair') && artExpertDesk() ? ART_ADV_BACK : 0;
  for (const p of L.plan.advisors) add(p.y - advBack - 0.05, () => {        // 军师站的软垫（第二版有专家的高背椅时往后挪一点，和站点表一致）
    const it = artProp('plan', 'cushion'), back = advBack;
    if (it) { artPlace(it, p.x, p.y - back + it.foot[1] / 2, 0, 1); return null; }
    ellipseAt(p.x, p.y, 0.02, 0.55, 0.4, '#d9ccf2', 'rgba(58,51,64,.3)');
  });
  // 方案评选桌：几份方案摆开（主程的、军师的对照、专家的），评完专家那份盖「推荐」
  add(L.plan.picktable.y1, () => {
    const d = L.plan.picktable, busy = actAt('picktable').length, it = artProp('plan', 'pick_table');
    const pf = S.fx.filter(f => f.k === 'pick' && S.t - f.t < 4).pop();
    let r;
    if (it) {                                                                 // 第二版：评选桌的图；几份方案照旧程序画，摊在桌面上（图里桌面在第 12～55 行）
      const sc = (d.x1 - d.x0) / it.foot[0], cx = (d.x0 + d.x1) / 2;
      artGroundShadow(d.x0, d.y0, d.x1, d.y1); r = artPlace(it, cx, d.y1, 0, sc);
      if (busy || pf) [['#ffd9a8', -112], ['#e2d6fb', 0], ['#ffe58a', 112]].forEach(([c, px], i) => {
        const [qx, qy, f] = artPt(it, cx, d.y1, sc, it.anchor[0] + px, 33), w = 74 * f, h = 30 * f;
        rr(qx - w / 2, qy - h / 2, w, h, 2 * f); fillStroke(c, 'rgba(74,59,79,.7)', Math.max(1, 2 * f));
        ctx.fillStyle = 'rgba(74,59,79,.35)'; for (let j = 0; j < 2; j++) ctx.fillRect(qx - w * 0.32, qy - h * 0.18 + j * h * 0.32, w * 0.64, Math.max(1, 2.5 * f));
        if (pf && i === 2) pill(C.ui.pickBadge, qx, qy - h - k * 0.2, Math.max(8, k * 0.3), '#ff6b6b', '#fff', '#fff');
      });
    } else {
      r = solid(d, 0.8, '#e8d2a8');
      if (busy || pf) {
        [['#ffd9a8', 0], ['#e2d6fb', 1], ['#ffe58a', 2]].forEach(([c, i]) => { const x = d.x0 + 0.35 + i * 0.85; box(x, d.y0 + 0.15, x + 0.6, d.y0 + 0.5, 0.03, c, shade(c, -0.2), 0.8); });
        if (pf) { const [bx, by] = project(d.x0 + 0.35 + 2 * 0.85 + 0.3, d.y0 + 0.3, 1.05); pill(C.ui.pickBadge, bx, by - k * 0.25, Math.max(8, k * 0.3), '#ff6b6b', '#fff', '#fff'); }
      }
    }
    const [lx, ly] = project((d.x0 + d.x1) / 2, d.y1, 0.02); pill(C.stations.picktable.name, lx, ly + k * 0.3, Math.max(7, k * 0.25), '#fffdf7', INK, 'rgba(58,51,64,.4)');
    return r;
  }, 'station', 'picktable');
  // 专家-Fable 的位子：小桌、金色奖杯（P1 小摆设）、软垫。第二版有图时：高背椅在她身后、小桌在她前面（只动画法，见 artExpertDesk）
  const exD = ART.on && artExpertDesk(), exChair = ART.on && artProp('plan', 'expert_chair');
  if (exD) add(exD.y1, () => { const it = artProp('plan', 'expert_desk'); artGroundShadow(exD.x0, exD.y0, exD.x1, exD.y1); return artPlace(it, (exD.x0 + exD.x1) / 2, exD.y1, 0, (exD.x1 - exD.x0) / it.foot[0]); }, 'actor', 'expert');
  if (exD && exChair) { const s0 = artSpotList().find(e => e.at === L.plan.expertSeat), q = s0 ? s0.to(0) : L.plan.expertSeat; add(q.y - ART_CHAIR_BACK, () => { const y = q.y - ART_CHAIR_BACK; artGroundShadow(q.x - 0.4, y - 0.7, q.x + 0.4, y, 0.2); artPlace(exChair, q.x, y, 0, 1); return null; }); }
  if (!exD) add(L.plan.expertDesk.y1, () => {
    const d = L.plan.expertDesk, r = solid(d, 0.7, '#7a2f5a');
    const [cx, cy] = project(d.x0 + 0.35, d.y0 + 0.25, 0.72); ctx.fillStyle = '#f2c14e'; ctx.strokeStyle = OUT; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(cx - k * 0.14, cy - k * 0.36); ctx.lineTo(cx + k * 0.14, cy - k * 0.36); ctx.lineTo(cx + k * 0.08, cy - k * 0.12); ctx.lineTo(cx - k * 0.08, cy - k * 0.12); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillRect(cx - k * 0.03, cy - k * 0.12, k * 0.06, k * 0.1); ctx.fillRect(cx - k * 0.1, cy - k * 0.03, k * 0.2, k * 0.04);
    box(d.x1 - 0.65, d.y0 + 0.1, d.x1 - 0.15, d.y0 + 0.4, 0.05, '#fff3d6', '#e0c890', 0.7);
    return r;
  }, 'actor', 'expert');
  if (!(exD && exChair)) add(L.plan.expertSeat.y - 0.05, () => ellipseAt(L.plan.expertSeat.x, L.plan.expertSeat.y, 0.02, 0.5, 0.36, '#f2d38a', 'rgba(58,51,64,.3)'));
  // 资料室：七排货架
  for (const [key, s] of Object.entries(L.data.shelves)) add(s.y1, () => {
    const [col, ic] = SHELF_LOOK[key], busy = actAt('shelf:' + key).length;
    const ar = artShelf(key, s, busy, ic, (C.shelves[key] || {}).name || key); if (ar) return ar;   // 第二版：书架的图，图标和名字写在柜子正面上部的牌子上
    const r = solid(s, s.h, busy ? shade(col, 0.35) : col);
    for (let i = 1; i < 3; i++) { const a = project(s.x0 + 0.05, s.y1, s.h * i / 3), b = project(s.x1 - 0.05, s.y1, s.h * i / 3); ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = Math.max(1, k * 0.05); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    const [sx, sy] = project((s.x0 + s.x1) / 2, s.y1, s.h * 0.45); text(ic, sx, sy, k * 0.45, '#fff', 'center', 800);
    if (busy) { ctx.save(); ctx.globalAlpha = 0.35 + 0.25 * Math.sin(NOW * 8); ctx.fillStyle = '#fff6a8'; ctx.fillRect(r[0], r[1], r[2], r[3]); ctx.restore(); }
    const [px, py] = project((s.x0 + s.x1) / 2, s.y1, s.h - 0.22); pill((C.shelves[key] || {}).name || key, px, py, Math.max(7, k * 0.25), '#fffdf7', INK, 'rgba(58,51,64,.4)');
    return r;
  }, 'shelf', key);
  // ④ 排队区：两排（后排小单专线，前排中单大单）
  for (const [y0, y1] of L.queue.shelfRows) add(y1, () => { const o = { x0: 29.4, y0, x1: 34.6, y1 }; return artRail(o) || solid(o, 0.85, '#d8b98c'); }, 'zone', 'queue');   // 第二版：两条用同一张排队栏的图
  add(4.0, () => {
    const sSlot = S.slots.findIndex(t => t && t.size === 'S' && !t.overflow);
    const lanes = [[C.ui.laneS + (sSlot >= 0 ? ' → ' + C.ui.slot + ' ' + (sSlot + 1) : ''), S.qS, '#7bd389'], [C.ui.laneML, S.qML, '#ffb347']];
    lanes.forEach(([label, q, col], lane) => {
      const [y0, y1] = L.queue.shelfRows[lane];
      // 第二版：前排的牌子挪到这条排队栏的栏面右端（单子从左往右排，排到第七张才到这里）：栏的正面被坐在工作树长桌后面的人的头挡住
      const [lx, ly] = lane ? (ART.on ? project(33.9, (y0 + y1) / 2, 1.0) : project(32, y1, 0.42)) : project(32, 0, 1.55);
      const pr = pill(label, lx, ly, Math.max(7, k * 0.28), col);
      if (lane && pr) artBlock(...pr);
      if (q.length) { const [sx, sy] = project(29.7, y0 + 0.35, 2.0); text('▼', sx, sy + Math.sin(NOW * 6) * 3, Math.max(10, k * 0.5), '#e74c3c', 'center', 900); }
    });
  });
  // 第二版：三张工作树合成一张长桌（复用 Unity 项目的团队长桌），人坐在桌后，每人面前一台背对观众的笔记本；第 k 张工作树是第 k 个座位
  if (ART.on) {
    const wd = artWtDesk();
    add(wd.y1, artDrawWtDesk, 'station', 'worktree:0');                    // 不再贴「工作树桌」的名字：桌子正面要放三位的动作图标，下沿排三位的名牌（点桌子照样出说明）
    if (artProp('unity', 'chair')) for (const p of artWtSeats()) add(p.y - 0.02, () => artChair(p), 'station', 'worktree:0');
  }
  // R6a 工作树小桌：一张小桌一台笔记本（没有引擎的大屏）
  if (!ART.on) L.queue.wt.forEach((w, i) => add(w.desk.y1, () => {
    const d = w.desk, r = solid(d, 0.72, '#cdb48a'), busy = S.actors.some(a => a.at === 'worktree:' + i && a.act);
    box(d.x0 + 0.3, d.y0 + 0.12, d.x1 - 0.3, d.y0 + 0.4, 0.04, '#c9ced8', '#9aa1ae', 0.72);
    const a = project(d.x0 + 0.32, d.y0 + 0.14, 1.2), b = project(d.x1 - 0.32, d.y0 + 0.14, 0.76);
    rr(a[0], a[1], b[0] - a[0], b[1] - a[1], 2); fillStroke('#3a3f4b', OUT, 1);
    ctx.fillStyle = busy ? (Math.sin(NOW * 8 + i) > 0 ? '#bff0c8' : '#e8fff0') : '#6b7283'; ctx.fillRect(a[0] + 2, a[1] + 2, b[0] - a[0] - 4, b[1] - a[1] - 4);
    if (i === 1) { const [lx, ly] = project((d.x0 + d.x1) / 2, d.y1, 0.02); pill(C.stations.worktree.name, lx, ly + k * 0.3, Math.max(7, k * 0.25), '#fffdf7', INK, 'rgba(58,51,64,.4)'); }
    return r;
  }, 'station', 'worktree:' + i));
  // 休息角（第二批）：后墙一张沙发、中间一条替补席长凳，各自前面一张茶几；咖啡机在右后角。有图用图，没图程序画同样占地的
  const LG = L.lounge, lp = (name, o, fb) => add(o.y1, () => {
    const it = artProp('lounge', name);
    if (it) { artGroundShadow(o.x0, o.y0, o.x1, o.y1, 0.2); return artPlace(it, (o.x0 + o.x1) / 2, o.y1, 0, (o.x1 - o.x0) / it.foot[0]); }
    return fb(o);
  }, ...(name === 'bench' && artProp('lounge', 'bench') ? ['actor', 'bench'] : ['zone', 'lounge']));   // 点替补席长凳出「替补席」的说明
  lp('sofa', LG.sofa, o => { solid({ x0: o.x0, y0: o.y0, x1: o.x1, y1: o.y0 + 0.25 }, 1.05, '#a37cb8'); return solid({ x0: o.x0, y0: o.y0 + 0.25, x1: o.x1, y1: o.y1 }, 0.5, '#c9a3d9'); });
  lp('bench', LG.bench, o => { solid({ x0: o.x0, y0: o.y0, x1: o.x1, y1: o.y0 + 0.15 }, 0.85, '#b08a5e'); return solid({ x0: o.x0, y0: o.y0 + 0.15, x1: o.x1, y1: o.y1 }, 0.45, '#c9a77a'); });
  for (const o of [LG.tea, LG.tea2]) lp('tea_table', o, o => solid(o, 0.45, '#d9b98a'));
  lp('coffee_machine', LG.coffee, o => solid(o, 1.3, '#5b5560'));
  add(LG.coffee.y1 + 0.001, () => { const c = LG.coffee, [sx, sy] = project((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, 1.5 + (NOW % 1.5) * 0.5); ctx.globalAlpha = 0.5 * (1 - (NOW % 1.5) / 1.5); text('~', sx, sy, k * 0.6, '#999'); ctx.globalAlpha = 1; });
  if (!(ART.on && artProp('lounge', 'tea_table'))) for (const p of LG.spots.slice(0, LG.sitN)) add(p.y - 0.05, () => { ellipseAt(p.x, p.y, 0, 0.45, 0.32, '#e7d3b8', 'rgba(58,51,64,.25)'); });   // 第一版：坐的六个位子在茶几前面放坐垫
  // ⑤ Unity 项目：开发区（靠走廊）+ 隔板（下实上玻璃，留门洞）+ 实测间（头显台、录屏灯、出图口）
  L.slots.forEach((sl, i) => {
    const t = S.slots[i], r = ROOM[sl.room];
    if (ART.on) {                                                             // 第二版：团队长桌摆在座位前面，人坐在桌后（椅子、人、桌子）
      const td = artTeamDesk(sl);
      add(td.y1, () => {
        const rr2 = artDrawTeamDesk(sl);
        if (t && t.waitPlay) { const [px, py] = project(td.cx, td.y1, td.h * 0.45); pill('⏳ ' + C.acts.waitPlay, px, py, Math.max(7, k * 0.26), '#ffe9a8'); }   // 等试玩：贴在桌子正面
        return rr2;
      }, 'station', 'desk:' + i);
      if (artProp('unity', 'chair')) for (const p of artTeamSeats(sl)) add(p.y - 0.02, () => artChair(p), 'station', 'desk:' + i);
    } else add(sl.desk.y1, () => {
      const busy = S.actors.some(a => t && a.tk === t.id && a.at === 'desk' && a.act);
      const rr2 = solid(sl.desk, 0.8, '#d9b98a'); unityScreen(sl.desk.x0 + 1.75, sl.desk.x1 - 0.1, sl.desk.y0 + 0.15, 0.8, busy);   // 屏幕放在桌子右边，别被门牌挡住
      if (t && t.waitPlay) { const [px, py] = project(sl.desk.x1 - 0.5, sl.desk.y1 - 0.2, 1.15); pill('⏳ ' + C.acts.waitPlay, px, py, Math.max(7, k * 0.28), '#ffe9a8'); }
      return rr2;
    }, 'station', 'desk:' + i);
    for (const d of artDecor(sl)) add(d.key, d.fn, d.kind, d.id);
    for (const [y0, y1] of [[sl.y0, sl.wallDoor[0]], [sl.wallDoor[1], sl.y0 + 5]]) add(y0 + 0.01, () => {
      // 斜俯视下竖着的墙只看得到顶面一条：加厚一点，下半截木色实心，上半截淡蓝玻璃带框
      if (artWallStyle(r)) {                                                                        // 第二版：木色下半截、淡蓝玻璃，深棕紫描边
        artBox(sl.wall - 0.2, y0, sl.wall + 0.2, y1, 0.7, WOOD_LT, WOOD);
        artBox(sl.wall - 0.2, y0, sl.wall + 0.2, y1, 0.6, 'rgba(205,232,250,.62)', 'rgba(190,224,246,.5)', 0.7);
        const a = project(sl.wall - 0.12, y0 + 0.15, 1.28), b = project(sl.wall + 0.12, y1 - 0.15, 1.28); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = Math.max(1, cam.k * 0.03); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        return null;
      }
      box(sl.wall - 0.2, y0, sl.wall + 0.2, y1, 0.7, '#8c7350', '#b39a72');
      box(sl.wall - 0.2, y0, sl.wall + 0.2, y1, 1.3, 'rgba(110,175,225,.72)', 'rgba(150,200,240,.6)', 0.7, '#3f6a94');
      return null;
    });
    add(sl.wallDoor[0] + 0.005, () => { flat(sl.wall - 0.2, sl.wallDoor[0], sl.wall + 0.2, sl.wallDoor[1], '#f2c94c', 0.02, '#8a6d1a'); return null; });   // 门洞地面一道黄色门槛，一眼看出这里隔开了
    add(sl.y0 + 0.03, () => {                                                                                       // 隔板上的门楣：开发区 / 实测间
      if (ART.on) return artAreaLabels(sl, Math.max(7, k * 0.24));
      const [dx, dy] = project(sl.wall - 1.1, sl.y0 + 0.15, 1.75), [tx, ty] = project(sl.wall + 1.65, sl.y0 + 0.15, 1.75), fs = Math.max(7, k * 0.24);
      pill(C.ui.devArea, dx, dy, fs, '#e9f6ec', '#2f7d4a', 'rgba(47,125,74,.5)'); pill(C.ui.testRoom, tx, ty, fs, '#e3efff', '#2a55b8', 'rgba(42,85,184,.5)');
    });
    add(artProp('unity', 'vr_pad') ? sl.pad.y - 0.75 : sl.pad.y + 0.35, () => {                    // 贴图的体验台有厚度，人站在台面上：台子要先画
      const play = S.actors.find(a => a.role === 'play' && (a.act === 'playing' || a.act === 'recording') && Math.hypot(a.x - sl.pad.x, a.y - sl.pad.y) < 0.6);
      const ar = artPad(sl, play); if (ar) return ar;
      shadow(sl.pad.x - 0.7, sl.pad.y - 0.5, sl.pad.x + 0.7, sl.pad.y + 0.5, 0.1, 0.08);
      ellipseAt(sl.pad.x, sl.pad.y, 0.12, 0.72, 0.72, play ? `rgba(110,240,255,${0.55 + 0.3 * Math.sin(NOW * 8)})` : '#cfd8e6', OUT);
      const [sx, sy] = project(sl.pad.x, sl.pad.y, 0); return [sx - k * 0.8, sy - k * 0.6, k * 1.6, k * 1.2];
    }, 'station', 'headset:' + i);
    add(sl.rec.y + 0.05, () => {                                                                                    // 录屏灯：实测录屏时亮
      const on = S.actors.some(a => a.role === 'play' && a.act === 'recording' && a.tk === (t && t.id)) || S.actors.some(a => a.role === 'play' && a.act === 'playing' && Math.hypot(a.x - sl.pad.x, a.y - sl.pad.y) < 0.6);
      if (artCamera(sl, on)) return;
      solid({ x0: sl.rec.x - 0.05, y0: sl.rec.y - 0.05, x1: sl.rec.x + 0.05, y1: sl.rec.y + 0.05 }, sl.rec.z, '#555');
      const [lx, ly] = project(sl.rec.x, sl.rec.y, sl.rec.z + 0.15); ctx.beginPath(); ctx.arc(lx, ly, Math.max(3, k * 0.16), 0, 7);
      fillStroke(on ? (Math.sin(NOW * 8) > 0 ? '#ff3b3b' : '#b00') : '#5a3a3a', OUT, 1);
      if (on) { ctx.beginPath(); ctx.arc(lx, ly, k * 0.32, 0, 7); ctx.fillStyle = 'rgba(255,60,60,.18)'; ctx.fill(); }
    }, 'station', 'headset:' + i);
    add(sl.out.y + 0.25, () => {                                                                                    // 出截图和录屏的口子
      const ar = artPhotoSlot(sl); if (ar) return ar;
      const o = sl.out, rb = solid({ x0: o.x - 0.3, y0: o.y - 0.22, x1: o.x + 0.3, y1: o.y + 0.22 }, 0.65, '#cfd6e2');
      const [sx, sy] = project(o.x, o.y + 0.22, 0.42); ctx.fillStyle = '#2b2b36'; ctx.fillRect(sx - k * 0.2, sy - k * 0.04, k * 0.4, k * 0.08);
      return rb;
    }, 'station', 'headset:' + i);
    add(sl.y0 + 0.02, () => {
      if (ART.on) return artSlotLamp(sl, t, S.slotBranch[i]);                // 第二版：后墙上的牌子各占一块，谁也不盖谁
      const [sx, sy] = project(sl.lamp.x + 0.25, sl.lamp.y, sl.lamp.z), rad = Math.max(4, k * 0.26);
      ctx.beginPath(); ctx.arc(sx, sy, rad, 0, 7); fillStroke(t ? '#ff5d5d' : '#4cd17a', INK, 1.5);
      if (t) pill('#' + t.id + ' ' + t.size, sx + k * 1.1, sy, Math.max(8, k * 0.32), '#fff', INK);
      const br = S.slotBranch[i], bl = br === 'dev' ? C.ui.branchDev : C.ui.branchTask.replace('{n}', br.slice(1));   // 分支小牌
      pill('⑂ ' + bl, sx + k * 1.1, sy + k * 0.5, Math.max(7, k * 0.24), br === 'dev' ? '#eef3ff' : '#fff1dc', INK, 'rgba(58,51,64,.4)');
      return [sx - rad, sy - rad, rad * 2, rad * 2];
    }, 'zone', sl.room);
  });
  // 人的工位：矮隔板围一圈（四面各留口）、升降桌、左右两块屏、看得见的办公椅、四个托盘、灯牌
  const mood = humanMood(), H = L.human;
  for (const pt of PARTITIONS) {
    const side = pt.x1 - pt.x0 < 0.5, key = side ? pt.y0 + 0.05 : (pt.y0 < H.desk.y0 ? pt.y0 : pt.y1);
    add(key, () => ART.on && artProp('human', 'standing_desk') ? artBox(pt.x0, pt.y0, pt.x1, pt.y1, 0.72, WOOD_LT, side ? '#E6D8C2' : '#EFE3CF') : box(pt.x0, pt.y0, pt.x1, pt.y1, 0.72, '#8f9db4', side ? '#aab6c9' : '#bcc7d8'), 'zone', 'human');
  }
  add(H.pen.y0 - 0.02, () => sign(C.zones.human.name, H.pen.x0 + 1.3, H.pen.y0, 1.2, '#3d4f6b', '#fff'), 'zone', 'human');
  const away = !S.humanOn || !SIM.A.human.seated;                          // 人离开座位时椅子空着
  if (artProp('human', 'user_chair')) add(artSeatY() - 0.02, () => artChair({ x: H.chair.x, y: artSeatY() }, 'human', 'user_chair'), 'actor', 'human');   // 第二版：椅子推到桌后沿，顺序是椅子、人、桌子
  else {
    add(H.chair.y - 0.15, () => chairBack(H.chair, away), 'actor', 'human');
    add(H.chair.y + 0.05, () => chairSeat(H.chair, away), 'actor', 'human');
  }
  add(H.desk.y1, () => {
    const cans0 = Math.max({ calm: 0, busy: 0, swamped: 1, fried: 4, off: 0 }[mood], S.effort === 'grind' && S.humanOn ? 1 : 0);
    const ar = artHumanDesk(mood, S.humanOn, cans0); if (ar) return ar;
    const d = H.desk, r = liftDesk(d, 0.8, '#e6d2b0');
    for (const [x0, x1] of [[d.x0 + 0.1, d.x0 + 1.3], [d.x1 - 1.3, d.x1 - 0.1]]) box(x0, d.y0 + 0.12, x1, d.y0 + 0.26, 0.85, '#2b2b36', S.humanOn ? (mood === 'fried' ? '#ffb0b0' : '#9fd0ff') : '#3a3a44', 0.8);
    // 饮料罐：忙不过来时越堆越多；努力程度调到卷时桌上常备一罐（P1）
    const cans = Math.max({ calm: 0, busy: 0, swamped: 1, fried: 4, off: 0 }[mood], S.effort === 'grind' && S.humanOn ? 1 : 0);
    for (let i = 0; i < cans; i++) { const x = d.x1 - 0.42 - i * 0.24; box(x, d.y0 + 0.45, x + 0.14, d.y0 + 0.6, 0.4, '#d7dde8', i % 2 ? '#6d8fd8' : '#e0483e', 0.8); }
    return r;
  }, 'actor', 'human');
  for (const key of ['confirm', 'review', 'merge', 'env']) {
    const p = H.trays[key];
    add(p.y + 0.3, () => {
      const r = artTray(key) || solid({ x0: p.x - 0.5, y0: p.y - 0.28, x1: p.x + 0.5, y1: p.y + 0.3 }, 0.45, key === 'env' ? '#ffe9a8' : '#fffaf0');
      const n = S.trays[key].length;
      const [bx, by] = project(p.x + 0.5, p.y - 0.28, 0.5 + Math.min(n, 12) * 0.13);
      pill(String(n), bx, by - k * 0.2, Math.max(9, k * 0.34), n ? '#ff6b6b' : '#ddd', n ? '#fff' : INK);
      return [r[0], r[1] - Math.min(n, 12) * k * 0.13, r[2], r[3] + k * 0.6 + Math.min(n, 12) * k * 0.13];
    }, 'tray', key);
  }
  for (const key of ['confirm', 'review', 'merge', 'env']) add(H.pen.y1 + 0.2, () => {      // 托盘的名字压在前面那道隔板上，免得被挡住
    const p = H.trays[key], [sx, sy] = project(p.x, H.pen.y1, 0.45);
    pill(C.trays[key].name, sx, sy, Math.max(8, k * 0.3), key === 'env' ? '#ffe9a8' : '#fffaf0', INK, 'rgba(58,51,64,.4)');
  });
  add(H.sign.y + 0.1, () => {
    const p = H.sign; solid({ x0: p.x - 0.06, y0: p.y - 0.06, x1: p.x + 0.06, y1: p.y + 0.06 }, 1.3, '#666');
    const [sx, sy] = project(p.x, p.y, 1.6), on = S.humanOn;
    return pill(on ? C.ui.signOn : C.ui.signOff, sx, sy, Math.max(9, k * 0.36), on ? '#ffd95a' : '#5a5a5a', on ? INK : '#aaa');
  }, 'actor', 'human');
  // 测试准备区（不砌墙）
  const st = L.lab.stations;
  const tag = (key, o) => { const [px, py] = project((o.x0 + o.x1) / 2, o.y1, 0.02); pill((C.stations[key] || {}).name || key, px, py + k * 0.3, Math.max(7, k * 0.25), '#fffdf7', INK, 'rgba(58,51,64,.4)'); };
  // 第二版：五台机器的名字小牌放到机器顶上（原来在地上、台子前面，人一站到站点上就踩住）
  const topTag = (key, o) => {
    const it = artProp('lab', ART_LAB[key]), cx = (o.x0 + o.x1) / 2, top = artTopOf('lab', ART_LAB[key], cx, o.y1, (o.x1 - o.x0) / (it ? it.foot[0] : 1)) ?? project(cx, o.y0, o.h)[1];
    const fs = Math.max(7, k * 0.23);   // 高的机器：牌子压在顶边上（不伸进上面的排队区）；矮的放在顶上。不登记成名牌要让开的地方：这一排机器的顶在屏幕上和排队区前面那一条重叠，排队区的名牌会被挤到老远
    const pr = pill((C.stations[key] || {}).name || key, project(cx, o.y1, 0)[0], top + (o.h >= 1.5 ? fs * 0.8 : -fs * 0.35), fs, '#fffdf7', INK, 'rgba(58,51,64,.45)');
    artBlock(...pr);                                                        // 第四批：排队区长桌坐满时，名牌压在这排牌子上；让名牌让开它们
  };
  for (const key of Object.keys(st)) add(ART.on ? st[key].y1 + 0.001 : st[key].y1 + 0.5, () => ART.on ? topTag(key, st[key]) : tag(key, st[key]));
  add(L.dock.build.y1 + 0.5, () => tag('build', L.dock.build));
  add(L.dock.ai.y1 + 0.9, () => tag('aireview', { x0: L.dock.ai.x0, x1: L.dock.ai.x1, y1: L.dock.ai.y1 + 0.75 }));
  for (const key of Object.keys(ART_LAB)) if (artProp('lab', ART_LAB[key])) add(st[key].y1, () => artLab(key, key === 'client_gm' ? S.actors.some(a => a.role === 'play' && (a.act === 'playing' || a.act === 'prepGm')) : key === 'env' ? actAt('env').some(a => a.act === 'envChange' || a.act === 'refresh') : actAt(key).length), 'station', key);   // 第二版：机器的图（到了哪台换哪台）
  if (!artProp('lab', ART_LAB.pool)) add(st.pool.y1, () => {
    const s = st.pool, r = solid(s, s.h, '#8fb8d8'), busy = actAt('pool').length;
    for (let i = 0; i < 3; i++) { const x = s.x0 + 0.2 + i * 0.4; box(x, s.y0 + 0.1, x + 0.3, s.y0 + 0.4, 0.5, 'rgba(220,245,255,.9)', 'rgba(190,230,250,.9)', s.h); const [jx, jy] = project(x + 0.15, s.y0 + 0.4, s.h + 0.22 + (busy && i === Math.floor(NOW * 2) % 3 ? 0.15 : 0)); ctx.beginPath(); ctx.arc(jx, jy, k * 0.07, 0, 7); ctx.fillStyle = '#556'; ctx.fill(); }
    return r;
  }, 'station', 'pool');
  if (!artProp('lab', ART_LAB.server_gm)) add(st.server_gm.y1, () => {
    const s = st.server_gm, r = solid(s, s.h, '#4a5068'), busy = actAt('server_gm').length;
    for (let i = 0; i < 4; i++) { const [lx, ly] = project(s.x0 + 0.2 + i * 0.3, s.y1, s.h - 0.25); ctx.fillStyle = busy && (i + Math.floor(NOW * 6)) % 2 ? '#7dff9b' : '#2f7d4a'; ctx.fillRect(lx, ly, k * 0.12, k * 0.08); }
    monitor(s.x0 + 0.2, s.x1 - 0.2, s.y1, 0.35, true, busy ? '#a7ffbf' : '#4a6a5a');
    return r;
  }, 'station', 'server_gm');
  if (!artProp('lab', ART_LAB.client_gm)) add(st.client_gm.y1, () => {
    const s = st.client_gm, r = solid(s, s.h, '#c9b8a4'), busy = S.actors.some(a => a.role === 'play' && (a.act === 'playing' || a.act === 'prepGm'));
    const a = project(s.x0 + 0.2, s.y0 + 0.2, s.h + 0.8), b = project(s.x0 + 0.65, s.y0 + 0.2, s.h); rr(a[0], a[1], b[0] - a[0], b[1] - a[1], k * 0.08); fillStroke('#222', OUT, 1);
    ctx.fillStyle = busy ? '#ffe28a' : '#556'; ctx.fillRect(a[0] + 2, a[1] + 3, b[0] - a[0] - 4, b[1] - a[1] - 6);
    return r;
  }, 'station', 'client_gm');
  if (!artProp('lab', ART_LAB.env)) add(st.env.y1, () => {
    const s = st.env, r = solid(s, s.h, '#6b6f80'), on = actAt('env').some(a => a.act === 'envChange' || a.act === 'refresh');
    for (let i = 0; i < 4; i++) { const a = project(s.x0 + i * 0.3, s.y1, 0.35), b = project(s.x0 + i * 0.3 + 0.15, s.y1, 0.1); ctx.fillStyle = '#ffd400'; ctx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); }
    const [sx, sy] = project(s.x0 + 0.6, s.y1, s.h * 0.62); ctx.save(); ctx.translate(sx, sy); ctx.rotate(on ? 0.6 : -0.6); ctx.fillStyle = '#e74c3c'; ctx.fillRect(-k * 0.06, -k * 0.4, k * 0.12, k * 0.4); ctx.beginPath(); ctx.arc(0, -k * 0.4, k * 0.11, 0, 7); ctx.fill(); ctx.restore();
    if (S.trays.env.some(o => !o.expert)) pill('!', sx + k * 0.5, sy - k * 0.6, k * 0.34, '#ffd95a');
    return r;
  }, 'station', 'env');
  if (!artProp('lab', ART_LAB.probe)) add(st.probe.y1, () => {
    const s = st.probe, r = solid(s, s.h, '#7a6a90'), busy = actAt('probe').length;
    monitor(s.x0 + 0.15, s.x1 - 0.15, s.y0 + 0.3, s.h, true, busy ? '#ffe0a8' : '#9aa');
    const [mx, my] = project(s.x1 - 0.3, s.y1, s.h + 0.25); ctx.beginPath(); ctx.arc(mx, my, k * 0.15, 0, 7); fillStroke('rgba(200,235,255,.7)', OUT, k * 0.05);
    return r;
  }, 'station', 'probe');
  if (artProp('lab', ART_LAB.env)) add(st.env.y1 + 0.0005, () => {         // 第二版：有改环境的申请在等人批时，拉杆上方一个黄色「!」
    if (!S.trays.env.some(o => !o.expert)) return;
    const it = artProp('lab', ART_LAB.env), s = st.env, [px, py] = artPt(it, (s.x0 + s.x1) / 2, s.y1, (s.x1 - s.x0) / it.foot[0], 140, 128);
    pill('!', px, py, k * 0.34, '#ffd95a');
  });
  // 审查台（不砌墙）。第二版：前三个待命的坐在审查桌后面（椅子、人、桌子），桌子按图画（没有图就程序画同样的样子）
  if (ART.on) {
    const rd = artReviewDesk();
    add(rd.y1, () => artDrawReviewDesk(S.actors.some(a => a.role === 'review' && a.act)), 'actor', 'review');
    if (artProp('unity', 'chair')) for (const p of artReviewSeats()) add(p.y - 0.02, () => artChair(p), 'actor', 'review');
  } else add(L.review.desk.y1, () => { const d = L.review.desk, r = solid(d, 0.8, '#b9c6e4'), on = S.actors.some(a => a.role === 'review' && a.act); monitor(d.x0 + 0.4, d.x0 + 1.5, d.y0 + 0.15, 0.8, true, on ? '#ffe9a8' : '#cfd9e6'); monitor(d.x1 - 1.5, d.x1 - 0.4, d.y0 + 0.15, 0.8, true, on ? '#ffe9a8' : '#cfd9e6'); return r; }, 'actor', 'review');
  // ⑥ 合并码头：开发分支货架、AI 审核台和三个筐、墙上的周历、打包机
  add(L.dock.shelf.y1, () => {
    const s = L.dock.shelf, ar = artBranchShelf(), r = ar || solid(s, s.h, '#bfa27a'), n = S.shelf;   // 第二版：货架的图（木箱画在图里）
    if (!ar) for (let i = 0; i < Math.min(n, 12); i++) { const x = s.x0 + 0.15 + (i % 6) * 0.93, z = s.h + Math.floor(i / 6) * 0.42; box(x, s.y0 + 0.1, x + 0.7, s.y0 + 0.55, 0.38, '#f0cf98', '#c99f5f', z); }
    const [sx, sy] = project((s.x0 + s.x1) / 2, s.y1, 0.02); const pr = pill(C.stations.devshelf.name + ' · ' + n, sx, sy + k * 0.32, Math.max(8, k * 0.32), '#fffdf7'); artBlock(...pr);
    return r;
  }, 'station', 'devshelf');
  add(L.dock.ai.y1, () => {
    const d = L.dock.ai, on = !!S.aiBusy, ar = artAiReviewer(on); if (ar) return ar;   // 第二版：有眼睛的审核机（审的时候眼睛左右扫）
    const r = solid(d, 1.4, '#4a5068');
    const a = project(d.x0 + 0.2, d.y1, 1.25), b = project(d.x1 - 0.2, d.y1, 0.6);
    rr(a[0], a[1], b[0] - a[0], b[1] - a[1], 3); fillStroke('#1f2433', OUT, 1);
    for (let i = 0; i < 4; i++) { ctx.fillStyle = on && (i + Math.floor(NOW * 8)) % 4 === 0 ? '#7dff9b' : '#2f7d4a'; ctx.fillRect(a[0] + 4 + i * (b[0] - a[0] - 8) / 4, a[1] + 4, (b[0] - a[0] - 8) / 5, (b[1] - a[1]) * 0.25); }
    text('AI', (a[0] + b[0]) / 2, a[1] + (b[1] - a[1]) * 0.68, Math.max(8, k * 0.32), on ? '#a7ffbf' : '#6b8f7a', 'center', 900);
    if (on) { ctx.save(); ctx.translate(project(d.x0 + d.x1 >> 0 ? (d.x0 + d.x1) / 2 : 0, d.y0 + 0.3, 1.65)[0], project(0, d.y0 + 0.3, 1.65)[1]); ctx.rotate(NOW * 6); ctx.strokeStyle = '#7dff9b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, k * 0.2, 0, 4.2); ctx.stroke(); ctx.restore(); }
    return r;
  }, 'station', 'aireview');
  for (const [key, label] of [['fix', 'binFix'], ['skip', 'binSkip'], ['left', 'binLeft']]) add(L.dock.bins[key].y + 0.3, () => {
    const p = L.dock.bins[key], col = { fix: '#ff9f6b', skip: '#9ad0ec', left: '#ffd95a' }[key];
    const r = artBin(key, p) || solid({ x0: p.x - 0.32, y0: p.y - 0.22, x1: p.x + 0.32, y1: p.y + 0.22 }, 0.4, col);   // 第二版：三个彩色筐的图
    const n = S.bundle && S.bundle.bins ? (key === 'left' ? S.bundle.leftN : S.bundle.bins[key]) : 0;
    for (let i = 0; i < Math.min(n, 5); i++) box(p.x - 0.22 + (i % 3) * 0.15, p.y - 0.1, p.x - 0.1 + (i % 3) * 0.15, p.y + 0.05, 0.02, '#fffdf7', '#ddd', 0.4 + Math.floor(i / 3) * 0.04);
    const [sx, sy] = project(p.x, p.y + 0.22, 0); const pr = pill(C.ui[label] + (n ? ' ' + n : ''), sx, sy + k * 0.25, Math.max(7, k * 0.24), col, INK, 'rgba(58,51,64,.4)'); artBlock(...pr);   // 筐的名字：名牌让开
    return r;
  }, 'station', 'aireview');
  add(20.02, () => {                                                         // 周历：周一到周五，今天那格亮，周四画着主干仓库的门
    const c = L.dock.calendar, r = face(c.x0, c.x1, 20.02, 0.35, 1.45, '#fffdf7', INK, 0.06), [x, y, w, h] = r, cw = w / 5;
    C.ui.weekdays.forEach((d, i) => {
      const today = i === S.weekday, thu = i === 3;
      ctx.fillStyle = today ? (thu ? '#ffd95a' : '#ffe9a8') : thu ? '#f3ecff' : 'rgba(58,51,64,.05)'; ctx.fillRect(x + i * cw + 1, y + h * 0.3, cw - 2, h * 0.66);
      text(d.slice(-1), x + i * cw + cw / 2, y + h * 0.17, Math.max(6, Math.min(cw * 0.55, k * 0.24)), INK, 'center', 800);
      if (thu) { ctx.fillStyle = '#7d6a4a'; rr(x + i * cw + cw * 0.25, y + h * 0.45, cw * 0.5, h * 0.45, cw * 0.25); ctx.fill(); }
      if (today) { ctx.strokeStyle = '#e74c3c'; ctx.lineWidth = 2; ctx.strokeRect(x + i * cw + 1, y + h * 0.3, cw - 2, h * 0.66); }
    });
    eggCalendar(x, y, w, h, cw);                                             // 彩蛋：周四那格一只小炸鸡桶
    return r;
  }, 'station', 'calendar');
  add(L.dock.build.y1, () => {
    const on = actAt('build').length, ar = artPacker(on); if (ar) return ar;   // 第二版：打包机的图，发合并请求时正面的圆灯闪
    const r = solid(L.dock.build, 1.6, '#5a7d9a');
    const [lx, ly] = project(L.dock.build.x1 - 0.5, L.dock.build.y1, 1.25); ctx.beginPath(); ctx.arc(lx, ly, k * 0.14, 0, 7); ctx.fillStyle = on ? (Math.sin(NOW * 10) > 0 ? '#7dff9b' : '#2f7d4a') : '#334'; ctx.fill();
    return r;
  }, 'station', 'build');
  // ⑦ 完成柜（带问题的单有红点）
  add(L.archive.cab.y1, () => {
    const flawedN = S.flawedN ?? S.tickets.filter(t => t.status === 'done' && t.flawed).length;   // 做完的单会被清掉，带问题的件数由模拟另外数着
    const ar = artFileCabinet(S.doneCount, flawedN); if (ar) return ar;   // 第二版：大文件柜的图，「已完成 N」写在柜顶的空牌子上
    const c = L.archive.cab, r = solid(c, 2.0, '#cfc8b5');
    for (let i = 0; i < 3; i++) face(c.x0 + 0.2, c.x1 - 0.2, c.y1, 0.2 + i * 0.6, 0.65 + i * 0.6, 'rgba(255,255,255,.25)', 'rgba(58,51,64,.4)');
    const [sx, sy] = project((c.x0 + c.x1) / 2, c.y0, 2.0); pill(C.ui.statDone + ' ' + S.doneCount, sx, sy - k * 0.3, Math.max(9, k * 0.36), '#7bd389');
    const flawed = flawedN;
    if (flawed) { const [fx2, fy] = project(c.x1 - 0.2, c.y0, 2.0); ctx.beginPath(); ctx.arc(fx2, fy - k * 0.3, k * 0.24, 0, 7); fillStroke('#ff4d4d', '#fff', 1.5); text(String(flawed), fx2, fy - k * 0.29, k * 0.26, '#fff', 'center', 900); }
    return r;
  }, 'zone', 'archive');
  if (artProp('data', 'cart')) add(ART_CART.y, () => { artCart(); return null; });   // 第二版：资料室那辆小推车停在这里
  add(L.archive.cab2.y1, () => { const ar = artArchiveRow(); if (ar) return ar; const c = L.archive.cab2, r = solid(c, 1.1, '#d8d2c0'); for (let i = 0; i < 6; i++) face(c.x0 + 0.2 + i * 1.28, c.x0 + 1.3 + i * 1.28, c.y1, 0.2, 0.9, 'rgba(255,255,255,.3)', 'rgba(58,51,64,.35)'); return r; }, 'zone', 'archive');   // 下面一排归档柜
  // 主干仓库：后墙是大库门。平时关着、挂「周四才开」；周四的合并请求进来时门打开、亮灯
  add(L.master.vaultBox.y1, () => {                                          // 库门：码头侧门进来正对着的一座金库，平时关着
    const v = L.master.vaultBox, open = S.masterOpen !== undefined && S.t - S.masterOpen < 3.5, glow = open ? 1 - (S.t - S.masterOpen) / 3.5 : 0;
    const ar = artVault(open, glow, S.weekday === 3 && !!S.bundle);           // 第二版：金库门的图（开门那几秒换成开着的那张），灯由程序点
    if (ar) { const [cx, cy] = project(43, v.y1 + 0.6, 0); if (!open) pill('🔒 ' + C.ui.gateClosed, cx, cy, Math.max(8, k * 0.28), '#fffdf7', INK, 'rgba(58,51,64,.5)'); pill(C.ui.masterCount.replace('{n}', S.master), cx, cy + k * (open ? 0 : 0.55), Math.max(8, k * 0.3), '#ffd95a'); return ar; }
    solid(v, 1.6, '#8d8676');
    const r = face(v.x0 + 0.3, v.x1 - 0.3, v.y1 + 0.01, 0.05, 1.45, open ? `rgba(255,236,140,${0.6 + glow * 0.4})` : '#6b6457', INK, 0.12), [x, y, w, h] = r;
    if (open) { ctx.fillStyle = '#5a5448'; ctx.fillRect(x, y, w * 0.14, h); ctx.fillRect(x + w * 0.86, y, w * 0.14, h); ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, w * 0.6, 0, 7); ctx.fillStyle = `rgba(255,240,150,${glow * 0.35})`; ctx.fill(); }
    else { for (let i = 1; i < 6; i++) { ctx.fillStyle = 'rgba(40,32,50,.35)'; ctx.fillRect(x + w * i / 6 - 1, y + 3, 2, h - 6); } ctx.beginPath(); ctx.arc(x + w / 2, y + h * 0.55, k * 0.22, 0, 7); fillStroke('#c9c2a8', INK, 1.5); for (let i = 0; i < 6; i++) { const an = i * Math.PI / 3 + NOW * 0.2; ctx.beginPath(); ctx.moveTo(x + w / 2, y + h * 0.55); ctx.lineTo(x + w / 2 + Math.cos(an) * k * 0.3, y + h * 0.55 + Math.sin(an) * k * 0.3); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke(); } }
    const [cx, cy] = project(43, v.y1 + 0.6, 0);
    if (!open) pill('🔒 ' + C.ui.gateClosed, cx, cy, Math.max(8, k * 0.28), '#fffdf7', INK, 'rgba(58,51,64,.5)');
    pill(C.ui.masterCount.replace('{n}', S.master), cx, cy + k * (open ? 0 : 0.55), Math.max(8, k * 0.3), '#ffd95a');
    return [x, y, w, h];
  }, 'zone', 'master');
  add(25, () => { if (artCrates(S.master)) return; for (let i = 0; i < Math.min(S.master, 8); i++) box(41.2 + (i % 4) * 0.95, 24.9 + Math.floor(i / 4) * 0.9, 41.9 + (i % 4) * 0.95, 25.4 + Math.floor(i / 4) * 0.9, 0.45, '#e8c48a', '#c99f5f'); }, 'zone', 'master');   // 进过主干的批，一批一箱
  // ⑨ 回执口：朝飞书群开的小窗口
  // 第二版：柜台正面朝观众（左端顶着左墙上递回执的口子），窗口牌挂在后墙上、柜台正上方；有图用图，没图程序画同样的摆法
  if (ART.on) {
    add(ART_RCPT.counter.y1, artReceiptCounter, 'zone', 'receipt');
    add(ART_RCPT.win.y, () => { const r = artReceiptWindow(); const pr = pill(C.zones.receipt.name, r[0] + r[2] / 2, r[1] - k * 0.22, Math.max(8, k * 0.3), '#dbe8ff', '#2a55b8'); artBlock(...pr); return r; }, 'zone', 'receipt');   // 窗口立在柜台后沿上：先画窗口，再画柜台（台面上的小铃、信封在窗口前面）
  } else add(24.2, () => {
    const c = L.receipt.counter, r = solid(c, 0.95, '#e0cfb0');
    box(10.85, 22.9, 11.4, 24.1, 1.5, '#7fb0ff', '#4f7fd0');
    const [sx, sy] = project(11.1, 23.5, 1.7); pill(C.zones.receipt.name, sx + k * 1.0, sy - k * 0.2, Math.max(8, k * 0.34), '#dbe8ff', '#2a55b8');
    return r;
  }, 'zone', 'receipt');
  return D;
}
function leadsBusy() { return SIM.S.actors.some(a => a.role === 'lead' && a.act); }

// 看板墙：第二版主程站在指挥台后面时，下沿从 0.35 抬到 1.1，站着的人的头不盖住它
function drawBoard() {
  const S = SIM.S, bd = L.plan.board, up = ART.on && artProp('plan', 'command_desk'), r = face(bd.x0, bd.x1, 0, up ? 1.1 : 0.35, 2.15, '#fffdf7', INK, 0.08), [x0, y0, w, h] = r;
  const cw = w / 10, live = new Set();
  C.statuses.forEach((st, i) => {
    const x = x0 + i * cw; ctx.fillStyle = i % 2 ? 'rgba(58,51,64,.04)' : 'rgba(58,51,64,.09)'; ctx.fillRect(x + 1, y0 + 2, cw - 2, h - 4);
    if (cam.k > 30) text(st.name, x + cw / 2, y0 + cam.k * 0.18, Math.min(cam.k * 0.2, cw / 3.8), INK, 'center', 700);
  });
  const per = {};
  for (const t of S.tickets) {
    if (!t.status || (t.status === 'done' && S.t - t.tDone > 6)) continue;
    const ci = C.statuses.findIndex(s => s.key === t.status), n = per[ci] = (per[ci] || 0) + 1;
    const tx = x0 + ci * cw + cw * 0.15 + ((n - 1) % 2) * cw * 0.38, ty = y0 + h * 0.2 + Math.floor((n - 1) / 2) * h * 0.1;
    let c = VIEW.chips.get(t.id); if (!c) { c = { x: tx, y: ty }; VIEW.chips.set(t.id, c); }
    c.x += (tx - c.x) * 0.15; c.y += (ty - c.y) * 0.15; live.add(t.id);
    if (c.y < y0 + h - 4) { ctx.fillStyle = SIZE_COL[t.size]; ctx.fillRect(c.x, c.y, cw * 0.32, h * 0.07); if (VIEW.follow === t.id) { ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(c.x - 1, c.y - 1, cw * 0.32 + 2, h * 0.07 + 2); } }
  }
  for (const id of VIEW.chips.keys()) if (!live.has(id)) VIEW.chips.delete(id);
  return r;
}
