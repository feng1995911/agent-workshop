// 名牌：纯函数，不碰 DOM。页面和测试 T39 共用。
// 输入各人的屏幕锚点和名字，输出每块名牌的矩形；重叠了就上下（必要时左右）错开，离本人远了标记要拉一条细线。

// 名牌字号：跟着镜头缩放，最小 9 像素
export function tagFont(k) { return Math.max(9, k * 0.3); }
// 估字宽：中文一个字一个字号宽，英文数字约 0.58 个（页面和测试用同一个估法，免得两边量出来不一样）
export function textW(s, fs) { let w = 0; for (const ch of s) w += ch.charCodeAt(0) < 0x2e80 ? fs * 0.58 : fs; return w; }

// 名牌上写什么：第六轮起全景下也写全名（主程-Opus、专家-Fable），一眼看出谁用哪个模型；狗和猫写 title
export function tagName(a, roles, ui) {
  const r = roles[a.role] || roles.colleague || { name: a.role };
  const n = (a.role === 'dog' || a.role === 'cat') ? r.title : r.name;         // 狗和猫同叫「流程巡检」，名牌写巡检狗、巡检猫
  return a.clone ? ui.cloneName.replace('{name}', n).replace('{letter}', a.letter || 'a') : n;   // 分身：原名-a、原名-b（字母由模拟给）
}

// 每个人一块名牌的期望位置：脚下偏下一点。proj(x, y, z) → [sx, sy]；k：一格多少像素
export function tagItems(actors, nameOf, proj, k) {
  const fs0 = tagFont(k);
  return actors.map(a => {
    const fs = fs0, h = fs * 1.35;                                           // 分身的名牌和本体一样大
    const label = nameOf(a), [sx, sy] = proj(a.x, a.y, 0);
    const [ox, oy] = a.role === 'human' && a.seated ? [k * 1.25, -k * 0.75] : [0, k * 0.42];   // 人坐着：名牌放椅子旁边，别挡住五星脚
    return { id: a.id, label, fs, w: textW(label, fs) + fs * 0.7, h, ax: sx, ay: sy, x: sx + ox, y: sy + oy, pri: a.busy || a.act ? 1 : 0, ...(a.pinTag ? { pin: true } : {}), ...(a.upTag ? { up: true } : {}) };
  });
}

// 候选偏移（以名牌高、宽为单位），按离原位远近排好：先上下错开，再左右挪
const CANDS = (() => {
  const c = [];
  for (let dy = -7; dy <= 7; dy++) for (const dx of [0, -0.6, 0.6, -1.2, 1.2]) c.push([dx, dy, Math.abs(dy) + Math.abs(dx) * 2.2 + (dy < 0 ? 0.3 : 0)]);
  return c.sort((p, q) => p[2] - q[2]);
})();
// up：先往上让、少往旁边挪（排队区长桌后面坐着的人：名牌往下让会压进测试准备间那排机器顶上的牌子，往旁边挪会挪到老远，第四批）
const CANDS_UP = (() => {
  const c = [];
  for (let dy = -7; dy <= 7; dy++) for (const dx of [0, -0.3, 0.3, -0.6, 0.6, -1.2, 1.2]) c.push([dx, dy, Math.abs(dy) * (dy > 0 ? 1.8 : 1) + Math.abs(dx) * 3]);
  return c.sort((p, q) => p[2] - q[2]);
})();
const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

// items：tagItems 的输出（x, y 是期望的中心）。返回同样顺序的 [{ id, label, x, y, w, h, ax, ay, lead }]，x, y 是左上角。
// bounds（可选）：{ x0, y0, x1, y1 } 名牌不出这个框
// blocks（可选）：[{ x, y, w, h }] 画面上挡不得的东西（门牌、单子卡片），名牌让开它们
// pin：钉住的名牌（指挥台后那三位）最先排，就放在期望的位置，不让开别的东西；只在和另一块钉住的叠上时往下错一行
// y1（可选）：这块名牌的下沿不低于这条屏幕线（最下面一间 Unity 项目的名牌不往下挤进主干仓库，第四批）；哪儿都放不下时才不管它
export function layoutTags(items, bounds, blocks) {
  const order = items.map((it, i) => i).sort((i, j) => (items[j].pin ? 1 : 0) - (items[i].pin ? 1 : 0) || (items[j].pri - items[i].pri) || (items[i].y - items[j].y) || (items[i].x - items[j].x));
  const placed = blocks ? blocks.slice() : [], pinned = [], out = new Array(items.length);
  for (const i of order) {
    const it = items[i];
    let best = null, bestO = Infinity;
    if (it.pin) {
      for (let dy = 0; dy < 4; dy++) {
        let x = it.x - it.w / 2, y = it.y - it.h / 2 + dy * it.h * 1.04;
        if (bounds) { x = Math.max(bounds.x0, Math.min(bounds.x1 - it.w, x)); y = Math.max(bounds.y0, Math.min(bounds.y1 - it.h, y)); }
        best = { x, y, w: it.w, h: it.h };
        if (!pinned.some(p => overlap(best, p) > 0)) break;
      }
      pinned.push(best); placed.push(best);
      out[i] = { id: it.id, label: it.label, fs: it.fs, ...best, ax: it.ax, ay: it.ay, lead: false };
      continue;
    }
    for (let pass = it.y1 != null ? 0 : 1; pass < 2 && !best; pass++) for (const [dx, dy] of it.up ? CANDS_UP : CANDS) {
      let x = it.x - it.w / 2 + dx * it.w, y = it.y - it.h / 2 + dy * it.h * 1.04;
      if (bounds) { x = Math.max(bounds.x0, Math.min(bounds.x1 - it.w, x)); y = Math.max(bounds.y0, Math.min(bounds.y1 - it.h, y)); }
      if (!pass && y + it.h > it.y1 + 0.5) continue;
      const r = { x, y, w: it.w, h: it.h };
      let o = 0; for (const p of placed) { o += overlap(r, p); if (o >= bestO) break; }
      if (o < bestO) { bestO = o; best = r; if (o === 0) break; }
    }
    placed.push(best);
    const cx = best.x + best.w / 2, cy = best.y + best.h / 2;
    out[i] = { id: it.id, label: it.label, fs: it.fs, ...best, ax: it.ax, ay: it.ay, lead: Math.hypot(cx - it.x, cy - it.y) > it.h * 1.2 };
  }
  return out;
}
// 两块名牌重叠面积占较小那块的比例（测试用）
export function overlapRatio(a, b) { return overlap(a, b) / Math.min(a.w * a.h, b.w * b.h); }
