// 彩蛋层的规矩（纯函数，不碰 DOM，不碰模拟）：洗牌抽句、冷却、谁先说、什么时候闭嘴、全楼最多一个彩蛋气泡。
// 页面（eggs.js）每帧把「这会儿该不该闭嘴」「有没有正式气泡」「楼里刚出了什么事」告诉它，它回答这一帧画哪个彩蛋气泡。
// 计时一律用真实秒数（倍速开得再高也不刷屏）；随机数自己一个源，不碰模拟的随机数。

export const EGG_T = {
  show: 4,            // 彩蛋气泡停几秒
  melon: 6,           // 吃瓜的样子停几秒
  // 说明里给的是 35–60 秒、40–90 秒；页面挂 10 分钟实测（1 倍速）出了 36 个左右的彩蛋气泡，平均 16 秒一个，太吵，调长：
  idle: [60, 100],    // 鲸娘没事时隔多久自己说一句（原 35–60）
  compile: [100, 160],// Unity 编译转圈隔多久冒一次（原 40–90）
  bar: 3,             // 编译进度条走几秒
  cool: 60,           // 吃瓜的每种事件冷却
  coolOf: { dog: 150 },   // 巡检狗一分钟要冲出去好几趟：「有瓜？我看看。」单独冷却 150 秒（原 60）
  gagCool: 45,        // 「您说得完全正确！」「在我机器上是好的。」各自冷却（原 15）
  gagP: 0.4,          // 被打回那一下冒梗的概率
  gap: 6,             // 两个自己冒出来的彩蛋气泡之间至少空几秒
  evGap: 1,           // 楼里出事时，接着上一个气泡说，只空 1 秒
  keep: { deepseek: 12, gag: 3, v50: 6 },   // 事件赶上闭嘴、或前面有气泡时，最多等几秒；等不到就算了
  taps: 3, tapWin: 3, // 3 秒内连点 3 下：服务器繁忙
  peek: [12, 18], peekDur: 1.6,            // 站着时隔一会儿左右翻一下身，往楼里张望
};

// 随机数：mulberry32，自己一个源
export function eggRand(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const between = (rand, [a, b]) => a + (b - a) * rand();

// 洗牌抽句：一轮里每句出一次，抽完才重新洗；新一轮的第一句不和上一轮最后一句相同
export function eggBag(n, rand) {
  let order = [], last = -1;
  const refill = () => {
    order = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    if (n > 1 && order[0] === last) { const j = 1 + Math.floor(rand() * (n - 1)); [order[0], order[j]] = [order[j], order[0]]; }
  };
  return { next() { if (!order.length) refill(); last = order.shift(); return last; }, left: () => order.length };
}

// 什么时候闭嘴：导览进行中、说明卡开着、4 倍速及以上、暂停、页面在后台
export function eggQuiet(env) { return !!(env.tour || env.card || (env.speed || 1) >= 4 || env.paused || env.hidden); }

// lines：content.zh.json 的 eggs 段。返回的气泡：{ who, text, think?, pose?, face?, kind, t0, until, user, ... }
//   who：'deepseek' 是门口的鲸娘；{ actor: id } 是楼里某个人；kind 'compile' 还带 seat（坐在哪）
//   faceOf(key)：说明里写「面朝方案室」这类的句子，page 告诉它往哪边（1 右、-1 左）
export function createEggs(lines, { rand = eggRand(1), t = 0, faceOf = () => 1 } = {}) {
  const D = lines.deepseek;
  const E = {
    bubble: null, queue: [], cool: {}, taps: [], lastEnd: -Infinity,
    nextIdle: t + between(rand, EGG_T.idle), nextCompile: t + between(rand, EGG_T.compile),
    pose: null,                      // { name: 'act' | 'melon', until, face, bang }
    peek: { at: t + between(rand, EGG_T.peek), until: -1 },
    clickBag: eggBag(D.click.length, rand), idleBag: eggBag(D.idle.length, rand),
    said: [],                        // 说过的（测试数句子用）
  };
  const say = (b, now, user) => {
    E.bubble = { ...b, t0: now, until: now + EGG_T.show, user: !!user };
    E.said.push(E.bubble);
    if (b.who === 'deepseek') {
      if (b.kind === 'event') E.pose = { name: 'melon', until: now + EGG_T.melon, face: b.face || 0, bang: true };
      else if (b.pose === 'act') E.pose = { name: 'act', until: E.bubble.until, face: b.face || 0, bubble: true };
      else E.pose = b.face ? { name: 'stand', until: E.bubble.until, face: b.face, bubble: true } : (E.pose && E.pose.name === 'melon' ? E.pose : null);
    }
    return E.bubble;
  };
  const end = now => { if (E.bubble) { E.lastEnd = now; E.bubble = null; } if (E.pose && E.pose.bubble) E.pose = null; };
  const line = (o, extra) => ({ who: 'deepseek', text: o.text, ...(o.think ? { think: o.think } : {}), ...(o.pose ? { pose: o.pose } : {}), ...(o.face ? { face: faceOf(o.face) } : {}), ...extra });

  // 楼里出事了：kind 是 quota / off / thu / dog（鲸娘吃瓜，各冷却 60 秒）、claude / machine（被打回那一下）、v50（周四同事）
  //   data：{ face: -1 | 1（她朝哪边看）, channel（额度见底的是哪家）, actor（冒梗的是谁）, actors（从这几位里随机挑一位） }
  // quiet：这会儿在闭嘴（导览、说明卡、4 倍速、暂停、后台），事件直接不收，也不记冷却。返回 true 表示收下了（之后找空当说）
  function event(kind, now, data = {}, quiet = false) {
    if (quiet) return false;
    const isGag = kind === 'claude' || kind === 'machine';
    const cd = isGag ? EGG_T.gagCool : EGG_T.coolOf[kind] ?? EGG_T.cool;
    if (E.cool[kind] !== undefined && now - E.cool[kind] < cd) return false;
    E.cool[kind] = now;
    let b;
    if (isGag) b = { who: { actor: data.actor }, text: lines.gags[kind], kind: 'gag' };
    else if (kind === 'v50') { const pool = data.actors || []; if (!pool.length) return false; b = { who: { actor: pool[Math.floor(rand() * pool.length)] }, text: lines.gags.v50, kind: 'v50' }; }
    else b = { who: 'deepseek', text: D.events[kind].replace('{channel}', data.channel || ''), kind: 'event', face: data.face || 0 };
    E.queue.push({ b, t: now, keep: EGG_T.keep[isGag ? 'gag' : kind === 'v50' ? 'v50' : 'deepseek'] });
    return true;
  }
  // 周四到了：每个周四只出一句，交替着来。第 1、3、5… 个周四一位飞书群同事「v 我 50」，第 2、4… 个鲸娘「周四开门了！……」
  // 闭嘴时那个周四就算过了（轮次照样往下走）
  let thuN = 0;
  function thursday(now, { actors, face } = {}, quiet = false) {
    const k = thuN++ % 2 === 0 ? 'v50' : 'thu';
    return { kind: k, ok: event(k, now, k === 'v50' ? { actors } : { face }, quiet) };
  }
  // 被打回、开始返工的那一下：claude 是不是 Claude 家的人，machine 是不是被实测打回的施工专员。40% 冒一句；两条都满足各一半
  function bounced(now, { actor, claude, machine, quiet }) {
    if ((!claude && !machine) || quiet) return false;
    if (rand() >= EGG_T.gagP) return false;
    const kind = claude && machine ? (rand() < 0.5 ? 'claude' : 'machine') : claude ? 'claude' : 'machine';
    return event(kind, now, { actor });
  }
  // 用户点了鲸娘：抽一句（洗牌）；3 秒内连点 3 下出「服务器繁忙」（不算抽句）。
  // 用户点出来的永远回应：闭嘴的时候、别处正有正式气泡（Bugbot 回群、同事要后续单）的时候都照常说
  function click(now) {
    E.taps = E.taps.filter(x => now - x <= EGG_T.tapWin); E.taps.push(now);
    const busy = E.taps.length >= EGG_T.taps;
    if (busy) E.taps = [];
    const b = busy ? { who: 'deepseek', text: D.busy, kind: 'busy' } : line(D.click[E.clickBag.next()], { kind: 'click' });
    return say(b, now, true);
  }
  // 每帧：env = { quiet, formal, seats: [{ actor, slot, seat }]（开发区长桌上有人坐的座位） }。返回这一帧要画的彩蛋气泡（没有就 null）
  function update(now, env = {}) {
    if (E.pose && now >= E.pose.until && !(E.pose.bubble && E.bubble)) E.pose = null;
    if (E.bubble && ((env.formal && !E.bubble.user) || now >= E.bubble.until)) end(now);   // 正式气泡来了：她自己冒出来的立刻收起（用户点出来的不收）
    E.queue = E.queue.filter(q => now - q.t <= q.keep);
    // 站着时翻身张望
    if (now >= E.peek.at) { E.peek.until = now + EGG_T.peekDur; E.peek.at = now + between(rand, EGG_T.peek); }
    if (E.bubble || env.formal) return E.bubble;
    const quiet = eggQuiet(env);
    if (quiet) {                      // 闭嘴期间不攒自言自语：重新开始计时
      if (now >= E.nextIdle) E.nextIdle = now + between(rand, [10, 20]);
      if (now >= E.nextCompile) E.nextCompile = now + between(rand, [10, 20]);
      return null;
    }
    if (E.queue.length) { if (now - E.lastEnd < EGG_T.evGap) return null; const q = E.queue.shift(); return say(q.b, now); }   // 有事先说事（事件之间只空 1 秒）
    if (now - E.lastEnd < EGG_T.gap) return null;
    if (now >= E.nextIdle) {
      E.nextIdle = now + between(rand, EGG_T.idle);
      return say(line(D.idle[E.idleBag.next()], { kind: 'idle' }), now);
    }
    if (now >= E.nextCompile) {
      const seats = env.seats || [];
      if (!seats.length) { E.nextCompile = now + 10; return null; }       // 开发区没人坐：过一会儿再看
      E.nextCompile = now + between(rand, EGG_T.compile);
      const s = seats[Math.floor(rand() * seats.length)];
      return say({ who: { actor: s.actor }, text: lines.gags.compile, kind: 'compile', seat: s }, now);
    }
    return null;
  }
  // 鲸娘这一帧的样子：{ pose: 'stand' | 'act' | 'melon', flip: 是否左右翻转, bang: 头顶的「！」 }
  // 她的图朝左看；face = 1 表示朝右（翻过来），-1 朝左
  function look(now) {
    const p = E.pose && now < E.pose.until ? E.pose : null;
    if (p) return { pose: p.name, flip: p.face > 0, bang: !!p.bang };
    return { pose: 'stand', flip: now < E.peek.until, bang: false };
  }
  return { E, event, thursday, bounced, click, update, look, get bubble() { return E.bubble; } };
}
