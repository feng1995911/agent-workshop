// 角色造型：模型角色是 2 头身 Q 版娘化形象（只取发色、发型、发饰、服装配色、角和尾巴）；Bugbot、门卫、狗、猫、人、同事另画。
const OUT = '#2e2838';
const LOOKS = {
  lead: { fam: 'claude', model: 'Opus', tool: 'headphones' }, mika: { fam: 'claude', model: 'Opus', tool: 'clipboard' },
  scout_haiku: { fam: 'claude', model: 'Haiku', tool: 'magnifier' }, scout_sonnet: { fam: 'claude', model: 'Sonnet', tool: 'camera' },
  fe_sonnet: { fam: 'claude', model: 'Sonnet', tool: 'pencil' }, expert: { fam: 'claude', model: 'Fable', tool: 'cape' },
  scout_luna: { fam: 'codex', model: 'Luna', tool: 'basket' }, fe_opus: { fam: 'claude', model: 'Opus', tool: 'brush' },
  logic_astra: { fam: 'codex', model: 'Astra', tool: 'gear' }, senior_astra: { fam: 'codex', model: 'Astra', tool: 'book' },
  fix_sol: { fam: 'codex', model: 'Sol', tool: 'hammer' }, play: { fam: 'codex', model: 'Terra', tool: 'headset' },
  review: { fam: 'codex', model: 'Sol', tool: 'magnifier' }, merge: { fam: 'codex', model: 'Sol', tool: 'wrench' },
  advisor_plan: { fam: 'gemini', model: 'Gemini', tool: 'scroll', eyes: 0 }, advisor_copy: { fam: 'gemini', model: 'Gemini', tool: 'quill', eyes: 1 },
};
const MODEL_SCALE = { Opus: 1.1, Sonnet: 1, Haiku: 0.86, Fable: 1.05 };
const COL_SHIRTS = ['#ff8fa3', '#5cc8a8', '#ffb347', '#8fb7ff', '#c49bff', '#f6d365', '#7bd389', '#ff9f6b', '#9ad0ec', '#e58fd1', '#6fc3b2', '#f2a65a'];
const COL_HAIR = ['#8a5a3c', '#3a3340', '#c27a4a', '#3a3340', '#6b4a3a', '#2c2c2c', '#9b6b43', '#3a3340', '#5a3a2a', '#2c2c2c', '#7a4a2c', '#3a3340'];
function charScale(role) { const lk = LOOKS[role]; return lk ? (MODEL_SCALE[lk.model] || 1) : 1; }
function charHeight(role, a) {
  const h = artCharHeight(role, a); if (h) return h;                           // 有贴图：按贴图站高
  const v = role === 'dog' ? 1.15 : role === 'cat' ? 1.0 : role === 'bench' ? 1.4 : role === 'human' ? 2.35 : role === 'expert' ? 2.55 : 2.05 * charScale(role);
  return ART.on ? v * ART_PROC : v;                                         // 贴图模式下没贴图的角色缩到和贴图角色一样高
}

function celestial(kind, x, y, u) {
  if (kind === 'Astra') star(x, y, 0.15 * u, 5, 0.45, '#ffd84a');
  else if (kind === 'Sol') { ctx.strokeStyle = '#ffa41b'; ctx.lineWidth = 0.04 * u; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 0.09 * u, y + Math.sin(a) * 0.09 * u); ctx.lineTo(x + Math.cos(a) * 0.16 * u, y + Math.sin(a) * 0.16 * u); ctx.stroke(); } ctx.beginPath(); ctx.arc(x, y, 0.075 * u, 0, 7); ctx.fillStyle = '#ffc93c'; ctx.fill(); }
  else if (kind === 'Luna') { ctx.beginPath(); ctx.arc(x, y, 0.13 * u, 0.5, 5.6); ctx.arc(x + 0.06 * u, y - 0.03 * u, 0.1 * u, 5.4, 0.7, true); ctx.fillStyle = '#ffe98a'; ctx.fill(); }
  else if (kind === 'Terra') { ctx.beginPath(); ctx.arc(x, y, 0.12 * u, 0, 7); ctx.fillStyle = '#3d8bfd'; ctx.fill(); ctx.fillStyle = '#4cc36a'; ctx.beginPath(); ctx.ellipse(x - 0.03 * u, y - 0.02 * u, 0.06 * u, 0.04 * u, 0.5, 0, 7); ctx.fill(); }
}
function eyesAt(u, y, col, sleepy, tired, dead) {
  for (const s of [-1, 1]) {
    const x = s * 0.19 * u;
    if (dead) { ctx.strokeStyle = OUT; ctx.lineWidth = 0.045 * u; const d = 0.075 * u; ctx.beginPath(); ctx.moveTo(x - d, y - d); ctx.lineTo(x + d, y + d); ctx.moveTo(x + d, y - d); ctx.lineTo(x - d, y + d); ctx.stroke(); continue; } // 没额度：眼睛打叉
    if (sleepy) { ctx.strokeStyle = OUT; ctx.lineWidth = 0.04 * u; ctx.beginPath(); ctx.arc(x, y, 0.07 * u, 0.2, Math.PI - 0.2); ctx.stroke(); continue; }
    ctx.beginPath(); ctx.ellipse(x, y, 0.085 * u, 0.115 * u, 0, 0, 7); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 0.025 * u; ctx.stroke();
    ctx.beginPath(); ctx.arc(x - 0.025 * u, y - 0.04 * u, 0.03 * u, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
    if (tired) { ctx.strokeStyle = `rgba(90,60,120,${tired})`; ctx.lineWidth = 0.035 * u; ctx.beginPath(); ctx.arc(x, y + 0.08 * u, 0.08 * u, 0.4, Math.PI - 0.4); ctx.stroke(); }
  }
}
function tool(kind, u, a) {
  const x = 0.44 * u, y = -0.6 * u; ctx.lineWidth = 0.05 * u; ctx.strokeStyle = OUT;
  switch (kind) {
    case 'magnifier': ctx.beginPath(); ctx.arc(x + 0.06 * u, y - 0.12 * u, 0.12 * u, 0, 7); fillStroke('rgba(200,235,255,.7)', OUT, 0.045 * u); ctx.beginPath(); ctx.moveTo(x - 0.02 * u, y); ctx.lineTo(x - 0.12 * u, y + 0.12 * u); ctx.lineWidth = 0.07 * u; ctx.stroke(); break;
    case 'wrench': ctx.save(); ctx.translate(x, y); ctx.rotate(-0.6); rr(-0.03 * u, -0.25 * u, 0.07 * u, 0.32 * u, 0.02 * u); fillStroke('#9aa3b5', OUT, 0.03 * u); ctx.beginPath(); ctx.arc(0, -0.28 * u, 0.08 * u, 0, 7); fillStroke('#9aa3b5', OUT, 0.03 * u); ctx.restore(); break;
    case 'hammer': ctx.save(); ctx.translate(x, y); ctx.rotate(a && a.act ? Math.sin(NOW * 14) * 0.5 : -0.3); rr(-0.025 * u, -0.28 * u, 0.05 * u, 0.32 * u, 0.02 * u); fillStroke('#b07a4a', OUT, 0.025 * u); rr(-0.12 * u, -0.36 * u, 0.24 * u, 0.1 * u, 0.02 * u); fillStroke('#7d8597', OUT, 0.03 * u); ctx.restore(); break;
    case 'brush': ctx.save(); ctx.translate(x, y); ctx.rotate(-0.5); rr(-0.025 * u, -0.3 * u, 0.05 * u, 0.3 * u, 0.02 * u); fillStroke('#c98f4a', OUT, 0.025 * u); ctx.beginPath(); ctx.ellipse(0, -0.34 * u, 0.045 * u, 0.08 * u, 0, 0, 7); fillStroke('#ff6b9a', OUT, 0.025 * u); ctx.restore(); break;
    case 'pencil': ctx.save(); ctx.translate(x, y); ctx.rotate(-0.5); rr(-0.03 * u, -0.3 * u, 0.06 * u, 0.3 * u, 0.01 * u); fillStroke('#ffd24a', OUT, 0.025 * u); ctx.restore(); break;
    case 'gear': ctx.save(); ctx.translate(x + 0.05 * u, y - 0.1 * u); ctx.rotate(NOW * (a && a.act ? 3 : 0.5)); star(0, 0, 0.16 * u, 8, 0.72, '#9aa3b5'); ctx.beginPath(); ctx.arc(0, 0, 0.05 * u, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.restore(); break;
    case 'book': rr(x - 0.1 * u, y - 0.2 * u, 0.24 * u, 0.3 * u, 0.03 * u); fillStroke('#6b4fa0', OUT, 0.03 * u); ctx.fillStyle = '#fff'; ctx.fillRect(x - 0.08 * u, y - 0.19 * u, 0.05 * u, 0.28 * u); break;
    case 'basket': ctx.beginPath(); ctx.arc(x + 0.02 * u, y - 0.12 * u, 0.12 * u, Math.PI, 0); ctx.stroke(); rr(x - 0.12 * u, y - 0.12 * u, 0.28 * u, 0.16 * u, 0.05 * u); fillStroke('#d9a35b', OUT, 0.03 * u); break;
    case 'camera': rr(x - 0.12 * u, y - 0.2 * u, 0.28 * u, 0.2 * u, 0.04 * u); fillStroke('#3a3340', OUT, 0.02 * u); ctx.beginPath(); ctx.arc(x + 0.02 * u, y - 0.1 * u, 0.06 * u, 0, 7); fillStroke('#8fd3ff', '#fff', 0.02 * u); break;
    case 'clipboard': rr(x - 0.12 * u, y - 0.26 * u, 0.26 * u, 0.34 * u, 0.03 * u); fillStroke('#fff', OUT, 0.03 * u); ctx.fillStyle = '#3d7bff'; ctx.fillRect(x - 0.07 * u, y - 0.17 * u, 0.16 * u, 0.035 * u); ctx.fillRect(x - 0.07 * u, y - 0.09 * u, 0.12 * u, 0.035 * u); break;
    case 'headset': if (!(a && (a.act === 'playing' || a.act === 'recording'))) { rr(x - 0.12 * u, y - 0.14 * u, 0.26 * u, 0.14 * u, 0.05 * u); fillStroke('#3a3340', OUT, 0.02 * u); } break;
  }
}
// 2 头身 Q 版娘化小人。lk 见 LOOKS；u：一格像素
function drawGirl(a, lk, u, opt = {}) {
  const claude = lk.fam === 'claude', codex = lk.fam === 'codex', gem = lk.fam === 'gemini';
  const hair = claude ? '#f0883a' : codex ? '#f4f0fa' : '#6d7cf0', hairSh = claude ? '#c8621e' : codex ? '#c3b2e4' : '#8b5ce6';
  const lw = Math.max(1, u * 0.04), hy = -1.45 * u, hr = 0.5 * u, len = lk.model === 'Opus' || lk.model === 'Fable' || codex ? 'long' : lk.model === 'Sonnet' ? 'mid' : lk.model === 'Haiku' ? 'twin' : 'gem';
  const sleepy = a && a.stuck, moving = a && a.moving, ph = NOW * 11 + (a ? a.x + a.y : 0) * 3;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (codex) { // 龙尾
    ctx.beginPath(); ctx.moveTo(-0.1 * u, -0.35 * u); ctx.quadraticCurveTo(-0.75 * u, -0.05 * u, -0.78 * u, -0.5 * u + Math.sin(NOW * 3) * 0.04 * u);
    ctx.strokeStyle = OUT; ctx.lineWidth = 0.2 * u; ctx.stroke(); ctx.strokeStyle = '#f2edf8'; ctx.lineWidth = 0.13 * u; ctx.stroke();
    for (const s of [-1, 1]) { // 小龙翼
      poly([[s * 0.2 * u, -0.95 * u], [s * 0.78 * u, -1.25 * u], [s * 0.66 * u, -1.0 * u], [s * 0.8 * u, -0.86 * u], [s * 0.3 * u, -0.72 * u]], '#e3d8f3', OUT, lw);
    }
  }
  if (lk.model === 'Fable') poly([[-0.34 * u, -0.98 * u], [0.34 * u, -0.98 * u], [0.6 * u, -0.12 * u], [-0.6 * u, -0.12 * u]], '#7a2f5a', OUT, lw);
  // 后面的头发
  ctx.fillStyle = hair; ctx.strokeStyle = OUT; ctx.lineWidth = lw;
  if (len === 'long' || len === 'mid') {
    const yb = len === 'long' ? (lk.model === 'Opus' ? -0.3 : -0.42) * u : -0.85 * u, wv = codex ? 0.07 * u : 0.03 * u;
    ctx.beginPath(); ctx.moveTo(-hr, hy); ctx.bezierCurveTo(-hr * 1.25, hy + 0.5 * u, -0.66 * u - wv, yb - 0.2 * u, -0.6 * u, yb);
    ctx.quadraticCurveTo(-0.3 * u, yb + 0.12 * u + wv, 0, yb); ctx.quadraticCurveTo(0.3 * u, yb + 0.12 * u - wv, 0.6 * u, yb);
    ctx.bezierCurveTo(0.66 * u + wv, yb - 0.2 * u, hr * 1.25, hy + 0.5 * u, hr, hy); ctx.arc(0, hy, hr, 0, Math.PI, true); ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (len === 'twin' || len === 'gem') {
    const g = len === 'gem';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * (g ? 0.62 : 0.55) * u, hy + (g ? 0.45 : 0.22) * u, (g ? 0.17 : 0.14) * u, (g ? 0.48 : 0.26) * u, s * 0.25, 0, 7); ctx.fillStyle = g ? hairSh : hair; ctx.fill(); ctx.stroke(); }
  }
  // 腿
  const st = moving ? Math.sin(ph) * 0.06 * u : 0;
  for (const s of [-1, 1]) { rr(s * 0.14 * u - 0.06 * u, -0.26 * u + s * st, 0.12 * u, 0.26 * u, 0.05 * u); fillStroke(codex ? '#ffffff' : '#fff8f0', OUT, lw * 0.8); rr(s * 0.14 * u - 0.07 * u, -0.06 * u + s * st, 0.14 * u, 0.08 * u, 0.04 * u); fillStroke(claude ? '#2b2430' : '#e9e2f5', OUT, lw * 0.6); }
  // 裙子和上衣
  const skirt = [[-0.28 * u, -0.66 * u], [0.28 * u, -0.66 * u], [0.52 * u, -0.22 * u], [-0.52 * u, -0.22 * u]];
  if (claude) {
    poly(skirt, '#f0883a', OUT, lw);
    poly([[-0.12 * u, -0.66 * u], [0.12 * u, -0.66 * u], [0.24 * u, -0.22 * u], [-0.24 * u, -0.22 * u]], '#fff6ea');
    ctx.fillStyle = '#2b2430'; ctx.fillRect(-0.5 * u, -0.3 * u, u, 0.08 * u);
    rr(-0.27 * u, -0.98 * u, 0.54 * u, 0.36 * u, 0.12 * u); fillStroke('#fffaf2', OUT, lw);
    ctx.fillStyle = '#2b2430'; ctx.fillRect(-0.25 * u, -0.72 * u, 0.5 * u, 0.1 * u);
  } else {
    const top = codex ? '#fbf9fe' : '#6d7cf0', bot = codex ? '#e2d8f2' : '#8b5ce6';
    const g = ctx.createLinearGradient(0, -1 * u, 0, -0.2 * u); g.addColorStop(0, top); g.addColorStop(1, bot);
    poly([[-0.26 * u, -0.98 * u], [0.26 * u, -0.98 * u], [0.54 * u, -0.22 * u], [-0.54 * u, -0.22 * u]], g, OUT, lw);
    if (codex) { ctx.strokeStyle = '#b9a7dc'; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(0.18 * u, -0.66 * u, 0.06 * u, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(0.26 * u, -0.6 * u, 0.045 * u, 0, 7); ctx.stroke(); }
  }
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 0.35 * u, -0.66 * u + (a && a.act && !sleepy ? Math.sin(NOW * 16 + s) * 0.03 * u : 0), 0.085 * u, 0, 7); fillStroke(SKIN, OUT, lw * 0.7); }
  // 头和脸
  ctx.beginPath(); ctx.arc(0, hy, hr, 0, 7); fillStroke(SKIN, OUT, lw);
  eyesAt(u, hy + 0.1 * u, claude ? '#b5651d' : codex ? '#8e7cc3' : '#4b6fe0', sleepy, opt.tired, a && a.down);
  ctx.fillStyle = 'rgba(255,130,150,.45)'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 0.3 * u, hy + 0.27 * u, 0.07 * u, 0.04 * u, 0, 0, 7); ctx.fill(); }
  ctx.strokeStyle = OUT; ctx.lineWidth = lw * 0.8; ctx.beginPath(); ctx.arc(0, hy + 0.28 * u, 0.05 * u, 0.3, Math.PI - 0.3); ctx.stroke();
  // 刘海
  ctx.beginPath(); ctx.moveTo(-hr * 1.04, hy + 0.12 * u); ctx.arc(0, hy, hr * 1.04, Math.PI * 1.05, Math.PI * 1.95);
  ctx.lineTo(hr * 0.95, hy + 0.08 * u); for (let i = 4; i >= 0; i--) { const x = (-0.45 + i * 0.225) * u; ctx.lineTo(x + 0.11 * u, hy - 0.05 * u); ctx.lineTo(x, hy - 0.16 * u + (i % 2) * 0.05 * u); }
  ctx.closePath(); ctx.fillStyle = hair; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = lw; ctx.stroke();
  if (codex) { ctx.strokeStyle = hairSh; ctx.lineWidth = lw * 1.2; ctx.beginPath(); ctx.arc(0, hy, hr * 0.8, Math.PI * 1.25, Math.PI * 1.45); ctx.stroke(); }
  if (len !== 'twin' && len !== 'gem') for (const s of [-1, 1]) { rr(s * (hr - 0.04 * u) - 0.07 * u, hy - 0.02 * u, 0.14 * u, (len === 'mid' ? 0.5 : 0.62) * u, 0.07 * u); fillStroke(hair, OUT, lw * 0.8); }
  // 发饰
  if (claude) {
    const fx0 = -0.4 * u, fy = hy - 0.32 * u;
    for (let i = 0; i < 10; i++) { const an = i * Math.PI / 5; ctx.beginPath(); ctx.ellipse(fx0 + Math.cos(an) * 0.11 * u, fy + Math.sin(an) * 0.11 * u, 0.07 * u, 0.035 * u, an, 0, 7); ctx.fillStyle = '#ffa21f'; ctx.fill(); }
    ctx.beginPath(); ctx.arc(fx0, fy, 0.065 * u, 0, 7); fillStroke('#5a3a1a', OUT, lw * 0.6);
    poly([[fx0 + 0.1 * u, fy + 0.12 * u], [fx0 + 0.3 * u, fy + 0.02 * u], [fx0 + 0.3 * u, fy + 0.22 * u]], '#2b2430');
    poly([[fx0 + 0.1 * u, fy + 0.12 * u], [fx0 - 0.08 * u, fy + 0.26 * u], [fx0 + 0.06 * u, fy + 0.3 * u]], '#2b2430');
  } else if (codex) {
    for (const s of [-1, 1]) { // 一对弯龙角：从头顶两侧向外后方弯下去
      ctx.beginPath(); ctx.moveTo(s * 0.2 * u, hy - 0.44 * u); ctx.quadraticCurveTo(s * 0.38 * u, hy - 0.86 * u, s * 0.72 * u, hy - 0.62 * u);
      ctx.quadraticCurveTo(s * 0.8 * u, hy - 0.56 * u, s * 0.74 * u, hy - 0.46 * u); ctx.quadraticCurveTo(s * 0.5 * u, hy - 0.62 * u, s * 0.36 * u, hy - 0.36 * u); ctx.closePath();
      fillStroke('#cfc5df', OUT, lw);
      ctx.strokeStyle = 'rgba(90,70,120,.45)'; ctx.lineWidth = lw * 0.7; for (const f of [0.35, 0.55]) { ctx.beginPath(); ctx.moveTo(s * (0.28 + f * 0.3) * u, hy - (0.62 + f * 0.08) * u); ctx.lineTo(s * (0.34 + f * 0.3) * u, hy - (0.5 + f * 0.04) * u); ctx.stroke(); }
    }
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = lw * 1.4; // 绳结
    for (const [dx, dy] of [[0, 0], [0.07, 0.05], [-0.07, 0.05], [0, 0.1]]) { ctx.beginPath(); ctx.arc(-0.44 * u + dx * u, hy - 0.08 * u + dy * u, 0.05 * u, 0, 7); ctx.stroke(); }
    ctx.strokeStyle = OUT; ctx.lineWidth = lw * 0.5; ctx.beginPath(); ctx.arc(-0.44 * u, hy - 0.03 * u, 0.12 * u, 0, 7); ctx.stroke();
    celestial(lk.model, 0.52 * u, hy - 0.52 * u, u);
  } else if (gem) { star(0, hy - 0.62 * u, 0.2 * u, 4, 0.3, '#ffffff'); star(0, hy - 0.62 * u, 0.12 * u, 4, 0.3, '#a98bff'); }
  // 专家-Fable：金冠和金边披风，一眼看得出是「最贵的那位」
  if (lk.model === 'Fable') {
    poly([[-0.34 * u, hy - 0.42 * u], [-0.3 * u, hy - 0.78 * u], [-0.15 * u, hy - 0.58 * u], [0, hy - 0.86 * u], [0.15 * u, hy - 0.58 * u], [0.3 * u, hy - 0.78 * u], [0.34 * u, hy - 0.42 * u]], '#f2c14e', OUT, lw);
    for (const [x, c] of [[-0.18, '#e74c3c'], [0, '#3d7bff'], [0.18, '#2ecc71']]) { ctx.beginPath(); ctx.arc(x * u, hy - 0.5 * u, 0.05 * u, 0, 7); ctx.fillStyle = c; ctx.fill(); }
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 0.06 * u; ctx.beginPath(); ctx.moveTo(-0.58 * u, -0.14 * u); ctx.lineTo(0.58 * u, -0.14 * u); ctx.stroke();
    if (a) { ctx.save(); ctx.globalAlpha *= 0.35 + 0.15 * Math.sin(NOW * 3); ctx.beginPath(); ctx.ellipse(0, hy - 0.95 * u, 0.4 * u, 0.1 * u, 0, 0, 7); ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 0.05 * u; ctx.stroke(); ctx.restore(); }
  }
  // 岗位道具
  if (lk.tool === 'headphones') { ctx.strokeStyle = '#3a3340'; ctx.lineWidth = 0.07 * u; ctx.beginPath(); ctx.arc(0, hy, hr * 1.08, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke(); for (const s of [-1, 1]) { rr(s * hr * 1.05 - 0.08 * u, hy - 0.05 * u, 0.16 * u, 0.24 * u, 0.06 * u); fillStroke('#3a3340', OUT, lw * 0.5); } }
  else if (lk.tool === 'headset' && a && (a.act === 'playing' || a.act === 'recording')) { rr(-0.42 * u, hy - 0.04 * u, 0.84 * u, 0.26 * u, 0.1 * u); fillStroke('#2b2b36', OUT, lw); ctx.fillStyle = '#6ef0ff'; ctx.fillRect(-0.32 * u, hy + 0.06 * u, 0.64 * u, 0.06 * u); }
  else tool(lk.tool, u, a);
}

// 人：每次打开随机一套（发型 6 种、眼镜 4 种、格子衫 5 色），说明卡里可以换。HUMAN_LOOK 由页面设定。
const PLAID = ['#c0392b', '#2e6fb7', '#2f8f5b', '#7d4fb0', '#d9822b'];
let HUMAN_LOOK = { hair: 5, glasses: 1, shirt: 0 };
// 人：坐在办公椅上时不画腿（腿在桌下），身子抬到座垫的高度；起身转圈时站着、走路摆腿。格子衫、发型、眼镜都跟随机到的那一套
function drawHuman(a, u, mood) {
  const L0 = HUMAN_LOOK, tired = mood === 'fried' ? 0.9 : mood === 'swamped' ? 0.55 : 0, hy = -1.4 * u, hr = 0.5 * u, lw = Math.max(1, u * 0.04);
  if (a && a.seated) ctx.translate(0, -0.32 * u);
  else {
    const st = a && a.moving ? Math.sin(NOW * 11 + (a.x + a.y) * 3) * 0.07 * u : 0;
    for (const s of [-1, 1]) { rr(s * 0.14 * u - 0.07 * u, -0.3 * u + s * st, 0.14 * u, 0.3 * u, 0.05 * u); fillStroke('#3b5b8c', OUT, lw * 0.7); rr(s * 0.14 * u - 0.08 * u, -0.06 * u + s * st, 0.17 * u, 0.08 * u, 0.04 * u); fillStroke('#3a2a22', OUT, lw * 0.6); }
  }
  rr(-0.34 * u, -0.95 * u, 0.68 * u, 0.7 * u, 0.2 * u); fillStroke(PLAID[L0.shirt % PLAID.length], OUT, lw);
  ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(30,20,30,.42)'; ctx.lineWidth = 0.05 * u;
  for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * 0.13 * u, -1 * u); ctx.lineTo(i * 0.13 * u, -0.2 * u); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(255,255,255,.28)'; for (let j = 0; j < 6; j++) { ctx.beginPath(); ctx.moveTo(-0.4 * u, (-0.9 + j * 0.13) * u); ctx.lineTo(0.4 * u, (-0.9 + j * 0.13) * u); ctx.stroke(); }
  ctx.restore();
  const typing = a && a.act && !(mood === 'calm');
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 0.36 * u, -0.6 * u + (typing ? Math.sin(NOW * 18 + s * 2) * 0.05 * u : 0), 0.09 * u, 0, 7); fillStroke(SKIN, OUT, lw * 0.7); }
  if (mood === 'calm') { rr(0.3 * u, -0.78 * u, 0.2 * u, 0.22 * u, 0.04 * u); fillStroke('#fff', OUT, lw * 0.7); ctx.strokeStyle = 'rgba(160,160,160,.6)'; ctx.lineWidth = 0.03 * u; ctx.beginPath(); ctx.moveTo(0.4 * u, -0.85 * u); ctx.quadraticCurveTo(0.46 * u, -0.95 * u, 0.4 * u, -1.05 * u + Math.sin(NOW * 3) * 0.02 * u); ctx.stroke(); }
  // 头：先画脸，再按发型盖头发；秃的画成圆润带高光
  ctx.beginPath(); ctx.arc(0, hy, hr, 0, 7); fillStroke(SKIN, OUT, lw);
  const HAIR = '#3a2a22';
  const shine = () => { ctx.beginPath(); ctx.ellipse(-0.14 * u, hy - 0.3 * u, 0.13 * u, 0.06 * u, -0.4, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill(); };
  const sides = (top) => { for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 0.42 * u, hy + 0.0 * u, 0.13 * u, top * u, 0, 0, 7); ctx.fillStyle = HAIR; ctx.fill(); } };
  switch (L0.hair) {
    case 0: // 稀疏：几缕
      ctx.strokeStyle = HAIR; ctx.lineWidth = 0.05 * u; for (const dx of [-0.18, 0, 0.18]) { ctx.beginPath(); ctx.moveTo(dx * u, hy - 0.42 * u); ctx.quadraticCurveTo((dx + 0.1) * u, hy - 0.62 * u, (dx + 0.18) * u, hy - 0.5 * u); ctx.stroke(); }
      sides(0.18); shine(); break;
    case 1: sides(0.24); shine(); break;                                       // 地中海：只剩两侧
    case 2: shine(); break;                                                    // 光头：圆润高光
    case 3: // 茂密：大蓬
      ctx.beginPath(); for (let i = 0; i <= 10; i++) { const an = Math.PI * (0.95 + i * 1.1 / 10), r2 = hr * (i % 2 ? 1.32 : 1.15); ctx.lineTo(Math.cos(an) * r2, hy - 0.06 * u + Math.sin(an) * r2); } ctx.lineTo(hr * 0.7, hy - 0.1 * u); ctx.lineTo(-hr * 0.7, hy - 0.1 * u); ctx.closePath(); ctx.fillStyle = HAIR; ctx.fill(); break;
    case 4: // 飞机头：前面一大坨往上翘
      ctx.beginPath(); ctx.arc(0, hy - 0.05 * u, hr * 1.03, Math.PI * 1.05, Math.PI * 1.95); ctx.closePath(); ctx.fillStyle = HAIR; ctx.fill();
      ctx.beginPath(); ctx.moveTo(-0.3 * u, hy - 0.4 * u); ctx.bezierCurveTo(-0.2 * u, hy - 0.95 * u, 0.5 * u, hy - 0.95 * u, 0.42 * u, hy - 0.45 * u); ctx.closePath(); ctx.fill(); break;
    default: // 普通短发，有点乱
      ctx.fillStyle = HAIR; ctx.beginPath(); ctx.moveTo(-hr * 1.05, hy + 0.05 * u);
      for (let i = 0; i <= 8; i++) { const an = Math.PI * (1.0 + i / 8), r2 = hr * (i % 2 ? 1.22 : 1.06); ctx.lineTo(Math.cos(an) * r2, hy - 0.04 * u + Math.sin(an) * r2); }
      ctx.lineTo(hr * 1.05, hy + 0.05 * u); ctx.lineTo(hr * 0.6, hy - 0.14 * u); ctx.lineTo(-hr * 0.5, hy - 0.12 * u); ctx.closePath(); ctx.fill();
  }
  eyesAt(u, hy + 0.08 * u, '#3a2a22', false, tired);
  ctx.strokeStyle = '#111'; ctx.lineWidth = 0.05 * u;                       // 眼镜：没有、黑方框、圆框、半框
  if (L0.glasses === 1) { for (const s of [-1, 1]) { rr(s * 0.19 * u - 0.15 * u, hy - 0.04 * u, 0.3 * u, 0.24 * u, 0.03 * u); ctx.stroke(); } }
  else if (L0.glasses === 2) { for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 0.19 * u, hy + 0.08 * u, 0.14 * u, 0, 7); ctx.stroke(); } }
  else if (L0.glasses === 3) { for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 0.19 * u - 0.15 * u, hy - 0.02 * u); ctx.lineTo(s * 0.19 * u + 0.15 * u, hy - 0.02 * u); ctx.lineTo(s * 0.19 * u + 0.13 * u, hy + 0.08 * u); ctx.stroke(); } }
  if (L0.glasses) { ctx.beginPath(); ctx.moveTo(-0.04 * u, hy + 0.04 * u); ctx.lineTo(0.04 * u, hy + 0.04 * u); ctx.stroke(); }
  ctx.strokeStyle = OUT; ctx.lineWidth = lw * 0.8; ctx.beginPath(); if (mood === 'calm') ctx.arc(0, hy + 0.28 * u, 0.06 * u, 0.3, Math.PI - 0.3); else { ctx.moveTo(-0.06 * u, hy + 0.32 * u); ctx.lineTo(0.06 * u, hy + 0.32 * u); } ctx.stroke();
  if (mood === 'fried') for (const [dx, dy] of [[0.5, -0.2], [-0.55, -0.05]]) { ctx.beginPath(); ctx.ellipse((dx + Math.sin(NOW * 4) * 0.02) * u, hy + dy * u, 0.06 * u, 0.1 * u, 0, 0, 7); fillStroke('#8fd3ff', OUT, lw * 0.5); }
}
// Gemini 军师：紫色猫娘（蓝紫到粉紫渐变长发、呆毛、两侧小丸子、猫耳、四角星发饰、异色瞳、深色衣服配紫腰带、紫猫尾）
function drawCatgirl(a, lk, u) {
  const lw = Math.max(1, u * 0.04), hy = -1.45 * u, hr = 0.5 * u, sleepy = a && a.stuck;
  const g = ctx.createLinearGradient(0, hy - hr, 0, -0.2 * u); g.addColorStop(0, '#6f7cf2'); g.addColorStop(1, '#d58df0');
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0.15 * u, -0.35 * u); ctx.quadraticCurveTo(0.8 * u, -0.25 * u + Math.sin(NOW * 3) * 0.05 * u, 0.7 * u, -0.85 * u);
  ctx.strokeStyle = OUT; ctx.lineWidth = 0.16 * u; ctx.stroke(); ctx.strokeStyle = '#9a6fe0'; ctx.lineWidth = 0.1 * u; ctx.stroke();   // 猫尾
  ctx.beginPath(); ctx.moveTo(-hr, hy); ctx.bezierCurveTo(-hr * 1.3, hy + 0.5 * u, -0.72 * u, -0.6 * u, -0.62 * u, -0.32 * u);   // 后面的长发
  ctx.quadraticCurveTo(0, -0.18 * u, 0.62 * u, -0.32 * u); ctx.bezierCurveTo(0.72 * u, -0.6 * u, hr * 1.3, hy + 0.5 * u, hr, hy); ctx.arc(0, hy, hr, 0, Math.PI, true); ctx.closePath();
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = lw; ctx.stroke();
  for (const s of [-1, 1]) { rr(s * 0.14 * u - 0.06 * u, -0.26 * u, 0.12 * u, 0.26 * u, 0.05 * u); fillStroke('#2b2440', OUT, lw * 0.8); }
  poly([[-0.26 * u, -0.98 * u], [0.26 * u, -0.98 * u], [0.5 * u, -0.22 * u], [-0.5 * u, -0.22 * u]], '#2f2a4a', OUT, lw);   // 深色衣服
  ctx.fillStyle = '#9b5de5'; ctx.fillRect(-0.36 * u, -0.66 * u, 0.72 * u, 0.1 * u);                                          // 紫腰带
  for (const [x, y] of [[-0.18, -0.85], [0.2, -0.42], [-0.25, -0.38]]) star(x * u, y * u, 0.06 * u, 4, 0.35, '#ffd86b');
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 0.35 * u, -0.66 * u, 0.085 * u, 0, 7); fillStroke(SKIN, OUT, lw * 0.7); }
  ctx.beginPath(); ctx.arc(0, hy, hr, 0, 7); fillStroke(SKIN, OUT, lw);
  // 异色瞳：一只紫一只金，两位军师左右对调
  const cols = lk.eyes ? ['#e3b23c', '#b05be0'] : ['#b05be0', '#e3b23c'];
  [-1, 1].forEach((s, i) => { const x = s * 0.19 * u, y = hy + 0.1 * u; if (a && a.down) { eyesAt(u, y, '', false, 0, true); return; } if (sleepy) { ctx.strokeStyle = OUT; ctx.lineWidth = 0.04 * u; ctx.beginPath(); ctx.arc(x, y, 0.07 * u, 0.2, Math.PI - 0.2); ctx.stroke(); return; } ctx.beginPath(); ctx.ellipse(x, y, 0.085 * u, 0.115 * u, 0, 0, 7); ctx.fillStyle = cols[i]; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 0.025 * u; ctx.stroke(); ctx.beginPath(); ctx.arc(x - 0.025 * u, y - 0.04 * u, 0.03 * u, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); });
  ctx.fillStyle = 'rgba(255,130,150,.45)'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 0.3 * u, hy + 0.27 * u, 0.07 * u, 0.04 * u, 0, 0, 7); ctx.fill(); }
  ctx.strokeStyle = OUT; ctx.lineWidth = lw * 0.8; ctx.beginPath(); ctx.arc(0.02 * u, hy + 0.27 * u, 0.05 * u, 0.2, Math.PI - 0.6); ctx.stroke();
  // 刘海、两侧小丸子、猫耳、呆毛、四角星发饰
  ctx.beginPath(); ctx.moveTo(-hr * 1.04, hy + 0.12 * u); ctx.arc(0, hy, hr * 1.04, Math.PI * 1.05, Math.PI * 1.95); ctx.lineTo(hr * 0.95, hy + 0.08 * u);
  for (let i = 4; i >= 0; i--) { const x = (-0.45 + i * 0.225) * u; ctx.lineTo(x + 0.11 * u, hy - 0.03 * u); ctx.lineTo(x, hy - 0.15 * u + (i % 2) * 0.05 * u); }
  ctx.closePath(); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = lw; ctx.stroke();
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 0.46 * u, hy - 0.22 * u, 0.15 * u, 0, 7); ctx.fillStyle = '#7a78ea'; ctx.fill(); ctx.stroke(); }
  for (const s of [-1, 1]) {
    poly([[s * 0.12 * u, hy - 0.45 * u], [s * 0.3 * u, hy - 0.92 * u], [s * 0.46 * u, hy - 0.36 * u]], '#6f7cf2', OUT, lw);
    poly([[s * 0.2 * u, hy - 0.46 * u], [s * 0.3 * u, hy - 0.78 * u], [s * 0.38 * u, hy - 0.42 * u]], '#ffe3ef');
  }
  ctx.beginPath(); ctx.moveTo(0, hy - 0.5 * u); ctx.quadraticCurveTo(0.08 * u, hy - 0.85 * u, -0.1 * u, hy - 0.8 * u); ctx.strokeStyle = '#6f7cf2'; ctx.lineWidth = 0.06 * u; ctx.stroke();
  star(0.4 * u, hy - 0.05 * u, 0.15 * u, 4, 0.3, '#ffd86b'); star(0.4 * u, hy - 0.05 * u, 0.08 * u, 4, 0.3, '#b98cff');
  const x = 0.44 * u, y = -0.6 * u;                                         // 方案军师拿卷轴，文案军师拿羽毛笔
  if (lk.tool === 'scroll') { rr(x - 0.08 * u, y - 0.26 * u, 0.2 * u, 0.32 * u, 0.04 * u); fillStroke('#f7ecd0', OUT, lw * 0.7); ctx.fillStyle = '#b08850'; ctx.fillRect(x - 0.1 * u, y - 0.28 * u, 0.24 * u, 0.05 * u); ctx.fillRect(x - 0.1 * u, y + 0.04 * u, 0.24 * u, 0.05 * u); }
  else { ctx.save(); ctx.translate(x, y); ctx.rotate(-0.5); ctx.beginPath(); ctx.ellipse(0, -0.2 * u, 0.06 * u, 0.2 * u, 0, 0, 7); fillStroke('#fff', OUT, lw * 0.6); ctx.strokeStyle = OUT; ctx.beginPath(); ctx.moveTo(0, -0.38 * u); ctx.lineTo(0, 0.05 * u); ctx.stroke(); ctx.restore(); }
}
function drawColleague(a, u) {
  const i = a.look || 0, lw = Math.max(1, u * 0.04), hy = -1.35 * u, moving = a.moving, ph = NOW * 11 + (a.x + a.y) * 3, st = moving ? Math.sin(ph) * 0.06 * u : 0;
  for (const s of [-1, 1]) { rr(s * 0.13 * u - 0.07 * u, -0.28 * u + s * st, 0.14 * u, 0.28 * u, 0.05 * u); fillStroke(INK, OUT, lw * 0.6); }
  rr(-0.33 * u, -0.92 * u, 0.66 * u, 0.68 * u, 0.24 * u); fillStroke(COL_SHIRTS[i % COL_SHIRTS.length], OUT, lw);
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 0.36 * u, -0.6 * u, 0.085 * u, 0, 7); fillStroke(SKIN, OUT, lw * 0.7); }
  ctx.beginPath(); ctx.arc(0, hy, 0.46 * u, 0, 7); fillStroke(SKIN, OUT, lw);
  ctx.fillStyle = COL_HAIR[i % COL_HAIR.length]; ctx.beginPath(); ctx.arc(0, hy - 0.04 * u, 0.47 * u, Math.PI * 1.02, Math.PI * 1.98); ctx.closePath(); ctx.fill();
  eyesAt(u, hy + 0.1 * u, INK, false, 0);
  ctx.fillStyle = 'rgba(255,130,150,.45)'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 0.28 * u, hy + 0.26 * u, 0.06 * u, 0.035 * u, 0, 0, 7); ctx.fill(); }
}
function drawBot(a, u) {
  const lw = Math.max(1, u * 0.045), moving = a.moving, ph = NOW * 11 + (a.x + a.y) * 3, st = moving ? Math.sin(ph) * 0.06 * u : 0;
  for (const s of [-1, 1]) { rr(s * 0.14 * u - 0.07 * u, -0.26 * u + s * st, 0.14 * u, 0.26 * u, 0.05 * u); fillStroke('#2a55b8', OUT, lw * 0.6); }
  rr(-0.34 * u, -0.8 * u, 0.68 * u, 0.6 * u, 0.14 * u); fillStroke('#3d7bff', OUT, lw);
  text('>_', 0, -0.5 * u, 0.24 * u, '#fff', 'center', 800);
  ctx.strokeStyle = '#3d7bff'; ctx.lineWidth = 0.08 * u; ctx.beginPath(); ctx.moveTo(0, -1.7 * u); ctx.lineTo(0, -1.95 * u); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -2.0 * u, 0.1 * u, 0, 7); fillStroke('#ffd95a', OUT, lw * 0.7);
  rr(-0.5 * u, -1.72 * u, u, 0.9 * u, 0.22 * u); fillStroke('#fff', '#3d7bff', 0.1 * u);
  rr(-0.36 * u, -1.58 * u, 0.72 * u, 0.6 * u, 0.15 * u); fillStroke('#dbe8ff');
  const sl = a.stuck; ctx.fillStyle = '#3d7bff';
  if (a.down) eyesAt(u, -1.29 * u, '', false, 0, true);
  else for (const s of [-1, 1]) { if (sl) { ctx.fillRect(s * 0.17 * u - 0.07 * u, -1.28 * u, 0.14 * u, 0.04 * u); } else { rr(s * 0.17 * u - 0.05 * u, -1.38 * u, 0.1 * u, 0.18 * u, 0.04 * u); ctx.fill(); } }
  if (a.act === 'noting' || a.act === 'investigating') { rr(0.3 * u, -0.85 * u, 0.3 * u, 0.38 * u, 0.03 * u); fillStroke('#fffbe8', OUT, lw * 0.6); }
}
function drawGate(a, u) {
  const lw = Math.max(1, u * 0.045);
  ctx.fillStyle = '#5b6ea8'; ctx.fillRect(-0.3 * u, -0.25 * u, 0.15 * u, 0.25 * u); ctx.fillRect(0.15 * u, -0.25 * u, 0.15 * u, 0.25 * u);
  rr(-0.52 * u, -1.45 * u, 1.04 * u, 1.22 * u, 0.1 * u); fillStroke('#a9b4cc', OUT, lw);
  for (const yy of [-1.3, -0.38]) { ctx.fillStyle = '#7d89a6'; ctx.fillRect(-0.52 * u, yy * u, 1.04 * u, 0.06 * u); }
  rr(-0.35 * u, -1.22 * u, 0.7 * u, 0.4 * u, 0.08 * u); fillStroke('#26314f');
  ctx.fillStyle = '#7dff9b'; ctx.fillRect(-0.22 * u, -1.08 * u, 0.12 * u, 0.1 * u); ctx.fillRect(0.1 * u, -1.08 * u, 0.12 * u, 0.1 * u);
  ctx.beginPath(); ctx.arc(0, -1.56 * u, 0.1 * u, 0, 7); fillStroke('#ff6b6b', OUT, lw * 0.6);
  rr(0.42 * u, -0.75 * u, 0.2 * u, 0.28 * u, 0.05 * u); fillStroke('#c0392b', OUT, lw * 0.6);
}
function drawDog(a, u) {
  const run = a.moving ? Math.sin(NOW * (a.dash ? 26 : 16)) * 0.1 * u : 0, s = 1.25;
  ctx.save(); ctx.scale(s, s); u = u / 1;
  if (a.dash) {                                                              // 冲过去叫人：速度线、耳朵往后飘（P1）
    ctx.strokeStyle = 'rgba(58,51,64,.45)'; ctx.lineWidth = 0.05 * u; ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) { const y = (-0.25 - i * 0.16) * u, l = (0.35 + ((i * 37 + Math.floor(NOW * 12)) % 3) * 0.15) * u; ctx.beginPath(); ctx.moveTo(-0.55 * u, y); ctx.lineTo(-0.55 * u - l, y); ctx.stroke(); }
  }
  ctx.strokeStyle = '#e0a95c'; ctx.lineWidth = 0.1 * u; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-0.38 * u, -0.42 * u); ctx.lineTo(-0.5 * u, -0.62 * u + Math.sin(NOW * 14) * 0.06 * u); ctx.stroke();
  ctx.fillStyle = '#e0a95c'; ctx.fillRect(-0.3 * u, -0.22 * u + run, 0.11 * u, 0.22 * u); ctx.fillRect(0.14 * u, -0.22 * u - run, 0.11 * u, 0.22 * u);
  ctx.beginPath(); ctx.ellipse(-0.04 * u, -0.38 * u, 0.4 * u, 0.22 * u, 0, 0, 7); fillStroke('#f4c27a', OUT, 0.04 * u);
  ctx.beginPath(); ctx.arc(0.32 * u, -0.62 * u, 0.24 * u, 0, 7); fillStroke('#f4c27a', OUT, 0.04 * u);
  if (a.dash) { poly([[0.18 * u, -0.78 * u], [-0.08 * u, -0.92 * u], [0.12 * u, -0.7 * u]], '#c98f4a'); poly([[0.3 * u, -0.84 * u], [0.06 * u, -1.0 * u], [0.24 * u, -0.76 * u]], '#c98f4a'); }
  else { poly([[0.18 * u, -0.8 * u], [0.22 * u, -1.0 * u], [0.32 * u, -0.84 * u]], '#c98f4a'); poly([[0.38 * u, -0.84 * u], [0.48 * u, -1.0 * u], [0.5 * u, -0.78 * u]], '#c98f4a'); }
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(0.38 * u, -0.66 * u, 0.04 * u, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(0.55 * u, -0.58 * u, 0.05 * u, 0, 7); ctx.fill();
  ctx.fillStyle = '#e74c3c'; ctx.fillRect(0.12 * u, -0.48 * u, 0.3 * u, 0.06 * u);
  ctx.restore();
}
// 巡检猫：灰蓝虎斑，尖耳朵，尾巴翘起，蓝项圈（狗是金黄色、红项圈）；叫的时候张嘴
function drawCat(a, u) {
  const run = a.moving ? Math.sin(NOW * 18) * 0.08 * u : 0, lw = 0.04 * u, meow = a.act === 'meow';
  ctx.save(); ctx.scale(1.15, 1.15); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-0.36 * u, -0.36 * u); ctx.quadraticCurveTo(-0.72 * u, -0.5 * u, -0.6 * u, -0.95 * u + Math.sin(NOW * 4) * 0.05 * u);
  ctx.strokeStyle = OUT; ctx.lineWidth = 0.13 * u; ctx.stroke(); ctx.strokeStyle = '#7f8aa3'; ctx.lineWidth = 0.08 * u; ctx.stroke();
  ctx.fillStyle = '#6c7690'; ctx.fillRect(-0.28 * u, -0.2 * u + run, 0.1 * u, 0.2 * u); ctx.fillRect(0.14 * u, -0.2 * u - run, 0.1 * u, 0.2 * u);
  ctx.beginPath(); ctx.ellipse(-0.04 * u, -0.34 * u, 0.36 * u, 0.19 * u, 0, 0, 7); fillStroke('#8e98b0', OUT, lw);
  ctx.strokeStyle = 'rgba(60,66,90,.55)'; ctx.lineWidth = 0.05 * u; for (const x of [-0.22, -0.08, 0.06]) { ctx.beginPath(); ctx.moveTo(x * u, -0.5 * u); ctx.lineTo((x + 0.04) * u, -0.38 * u); ctx.stroke(); }
  ctx.beginPath(); ctx.ellipse(0.12 * u, -0.3 * u, 0.12 * u, 0.1 * u, 0, 0, 7); ctx.fillStyle = '#f4f1ea'; ctx.fill();
  const hx = 0.3 * u, hy = -0.6 * u;
  for (const s of [-1, 1]) poly([[hx + s * 0.08 * u, hy - 0.12 * u], [hx + s * 0.2 * u, hy - 0.36 * u], [hx + s * 0.22 * u, hy - 0.06 * u]], '#8e98b0', OUT, lw);
  ctx.beginPath(); ctx.arc(hx, hy, 0.22 * u, 0, 7); fillStroke('#8e98b0', OUT, lw);
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(hx + s * 0.09 * u, hy - 0.02 * u, 0.035 * u, meow ? 0.03 * u : 0.055 * u, 0, 0, 7); ctx.fillStyle = '#ffd84a'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = lw * 0.6; ctx.stroke(); }
  ctx.fillStyle = '#ff8fa3'; ctx.beginPath(); ctx.arc(hx, hy + 0.07 * u, 0.025 * u, 0, 7); ctx.fill();
  if (meow) { ctx.beginPath(); ctx.ellipse(hx, hy + 0.13 * u, 0.04 * u, 0.05 * u, 0, 0, 7); ctx.fillStyle = '#7a2f3a'; ctx.fill(); }
  ctx.strokeStyle = 'rgba(46,40,56,.6)'; ctx.lineWidth = 0.02 * u; for (const s of [-1, 1]) for (const d of [-0.03, 0.03]) { ctx.beginPath(); ctx.moveTo(hx + s * 0.1 * u, hy + 0.08 * u); ctx.lineTo(hx + s * 0.32 * u, hy + (0.06 + d * 2) * u); ctx.stroke(); }
  ctx.fillStyle = '#3d7bff'; ctx.fillRect(0.14 * u, -0.46 * u, 0.26 * u, 0.05 * u);
  ctx.restore();
}
function drawBench(u) {
  ctx.fillStyle = '#9b7a55'; rr(-0.95 * u, -0.45 * u, 1.9 * u, 0.2 * u, 0.05 * u); ctx.fill(); ctx.fillRect(-0.85 * u, -0.25 * u, 0.1 * u, 0.25 * u); ctx.fillRect(0.75 * u, -0.25 * u, 0.1 * u, 0.25 * u);
  for (const [dx, lk] of [[-0.45, { fam: 'codex', model: 'Astra', tool: 'none' }], [0.45, { fam: 'claude', model: 'Opus', tool: 'none' }]]) {
    ctx.save(); ctx.globalAlpha *= 0.55; ctx.translate(dx * u, -0.3 * u); ctx.scale(0.55, 0.55); drawGirl(null, lk, u); ctx.restore();
  }
}
// 总入口：sx, sy 是脚底屏幕坐标
function drawChar(a, sx, sy, u, mood) {
  const role = a.role, lk = LOOKS[role];
  const sc = lk ? (MODEL_SCALE[lk.model] || 1) : 1, face = a.face || 1;
  if (ART.on && role !== 'bench' && drawCharArt(a, sx, sy, u)) return;      // 有贴图的角色用贴图画
  const bob = a.moving ? -Math.abs(Math.sin(NOW * 11 + (a.x + a.y) * 3)) * 0.12 * u : 0;
  ctx.save(); ctx.translate(sx, sy);
  if (ART.on) { artShadowAt(0.08 * u, 0.02 * u, 0.42 * u * sc, 0.15 * u, 0.24); ctx.scale(ART_PROC, ART_PROC); }   // 软投影；程序画的角色缩到贴图角色的个头
  else { ctx.beginPath(); ctx.ellipse(0.08 * u, 0.02 * u, 0.5 * u * sc, 0.15 * u, 0, 0, 7); ctx.fillStyle = 'rgba(50,35,25,.22)'; ctx.fill(); }
  ctx.translate(0, bob);
  if (role === 'bench') { drawBench(u); ctx.restore(); return; }
  if (a.down) { ctx.translate(-0.3 * u, -0.25 * u); ctx.rotate(-Math.PI / 2 * face); }   // 没额度：原地躺倒
  ctx.scale(face * sc, sc);
  if (lk && lk.fam === 'gemini') drawCatgirl(a, lk, u);
  else if (lk) drawGirl(a, lk, u);
  else if (role === 'bugbot') drawBot(a, u);
  else if (role === 'gate') drawGate(a, u);
  else if (role === 'dog') drawDog(a, u);
  else if (role === 'cat') drawCat(a, u);
  else if (role === 'human') drawHuman(a, u, mood);
  else drawColleague(a, u);
  ctx.restore();
}
