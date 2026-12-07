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
  coolOf: { dog: 150 },   // 巡检狗一分钟要冲出去好几趟：「有瓜？刚切好，带我一起看！」单独冷却 150 秒（原 60）
  gagCool: 45,        // 「您说得完全正确！」「在我机器上是好的。」各自冷却（原 15）
  gagP: 0.4,          // 被打回那一下冒梗的概率
  // 第二批：所有自己冒出来的彩蛋气泡之间，从上一个开口算起至少隔 12 秒（第一批是收起后空 6 秒、出事时空 1 秒）；
  // 上一个气泡（用户点出来的也算）收起后再至少空 rest 秒。挂 10 分钟实测：12 秒时第一批加第二批平均 17 秒一个，14、15 秒时都是 20 秒一个（间隔卡满了），调成 18 秒、事件梗冷却加长
  gap: 18, rest: 4,
  keep: { deepseek: 24, gag: 3, v50: 8 },   // 事件赶上闭嘴、或前面有气泡时，最多等几秒；等不到就算了
  urgentKeep: 8,      // 「全部完成」紧接着被审查打回的那句「您说得完全正确！」：和前一句算一对，不受上面 gap 的限制，最多等 8 秒
  // 两句对口（算一次）：第一句停 2 秒，第二句接上；中间不插别的彩蛋
  pairLead: 2, pairKeep: 8,
  blame: [90, 180],   // 服务器同事「客户端的锅。」→ 楼里一位前端「服务器的锅。」
  banter: [180, 300], // 门卫「名单上没你。」→ 鲸娘「我在 GitHub 上很有名的！」（每 3–5 分钟最多一次）
  trio: [180, 300],   // 三人接龙（算一次）：鲸娘 → 一位 Codex 家 → 一位 Gemini 军师，各隔 pairLead 秒；两组轮流，每 3–5 分钟最多一次
  long: 10,           // Claude 家的人一件活干满几秒（模拟时间）算「特别久」
  shipFor: 30,        // 「全部完成」说完多久之内被审查打回，算「紧接着」
  hop: 1.2,           // 秘籍：蹦三下一共几秒
  taps: 3, tapWin: 3, // 3 秒内连点 3 下：服务器繁忙
  peek: [12, 18], peekDur: 1.6,            // 站着时隔一会儿左右翻一下身，往楼里张望
};

// 第二批：挂在事件上的梗。p 概率、cool 同一种的冷却（真实秒）、keep 前面有气泡时最多等几秒
// 下午茶的冷却按真实时间 360 秒：模拟里一天只有 30 秒，天天送就是半分钟一杯
export const EGG_EV = {
  ship: { p: 0.3, cool: 120, keep: 3 },     // Claude 家的人交付：「✅ 全部完成，生产就绪 🚀」
  ctx: { p: 0.2, cool: 120, keep: 4 },      // Claude 家的人一件活干得特别久：「等等，我刚才在干嘛？」
  ack: { p: 0.15, cool: 120, keep: 5 },     // Bugbot 回群说完：群里一位同事「收到👍」
  small: { p: 0.5, cool: 90, keep: 4 },    // 定规模定出大单：那个群的策划「就改一个小地方，真的！」
  lock: { p: 0.15, cool: 90, keep: 3 },    // 合并-Sol 合并：「配置表被锁了，谁锁的站出来。」
  shipit: { p: 0.15, cool: 60, keep: 3 },  // 用户点合并：「又不是不能用。」
  incense: { p: 0.3, cool: 120, keep: 4 },  // 资深-Astra 接大单：「祖传代码，动之前先上香。」
  tea: { p: 1, cool: 360, keep: 15 },      // 下午茶：用户「下午三点，奶茶续命，班味退散！」（楼里正式气泡多，多等一会儿）
};
// 点现有角色第二下起说的梗：角色 → eggs.tap 里的哪一组
// 口癖梗：Codex 家「防御龙」（叠甲）、Gemini 军师「极其猫」、Claude 家「文学 Claude」（前端-Opus、前端-Sonnet、项目经理、解读-Sonnet；主程、专家、采集-Haiku 照旧用自己的）
export const EGG_TAP_OF = { lead: 'lead', expert: 'expert', scout_haiku: 'haiku', logic_astra: 'codex', senior_astra: 'codex', fix_sol: 'codex', review: 'codex', merge: 'codex',
  advisor_plan: 'gemini', advisor_copy: 'gemini', fe_opus: 'claude', fe_sonnet: 'claude', mika: 'claude', scout_sonnet: 'claude', bench: 'bench', gate: 'gate', dog: 'dog' };
export const EGG_KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];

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
//   onSay(b)：一句真的说出来时告诉页面（下午茶那句说出来，无人机才起飞）
export function createEggs(lines, { rand = eggRand(1), t = 0, faceOf = () => 1, onSay = () => {} } = {}) {
  const D = lines.deepseek;
  const E = {
    bubble: null, queue: [], cool: {}, taps: [], lastEnd: -Infinity, lastStart: -Infinity, chain: null,
    nextIdle: t + between(rand, EGG_T.idle), nextCompile: t + between(rand, EGG_T.compile),
    nextBlame: t + between(rand, EGG_T.blame), nextBanter: t + between(rand, EGG_T.banter), nextTrio: t + between(rand, EGG_T.trio), trioN: 0,
    shipped: {},                     // 单号 → { actor, t }：谁刚说了「全部完成」
    tapBags: {}, tapNow: null,       // 点现有角色出梗：每组一个洗牌袋；这会儿选中气泡换成了哪句
    keys: [], hopT: -Infinity,       // 秘籍：最近按的几个键、蹦起来的时刻
    pose: null,                      // { name: 'act' | 'melon', until, face, bang }
    peek: { at: t + between(rand, EGG_T.peek), until: -1 },
    clickBag: eggBag(D.click.length, rand), idleBag: eggBag(D.idle.length, rand),
    said: [],                        // 说过的（测试数句子用）
  };
  const say = (b, now, user, dur = EGG_T.show) => {
    E.bubble = { ...b, t0: now, until: now + dur, user: !!user };
    E.said.push(E.bubble);
    if (!user) E.lastStart = now;
    if (b.kind === 'ship' && b.tk != null) E.shipped[b.tk] = { actor: b.who.actor, t: now };
    onSay(E.bubble);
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
  // 第二批的事件梗：按 EGG_EV 的概率抽，抽中了才记冷却；data.actor 是谁说，data.tk 是哪张单（交付那句要记下来）
  function chance(kind, now, data = {}, quiet = false) {
    const k = EGG_EV[kind];
    if (!k || quiet || !data.actor) return false;
    if (E.cool[kind] !== undefined && now - E.cool[kind] < k.cool) return false;
    if (rand() >= k.p) return false;
    E.cool[kind] = now;
    E.queue.push({ b: { who: { actor: data.actor }, text: lines.gags[kind], kind, ...(data.tk != null ? { tk: data.tk } : {}) }, t: now, keep: k.keep });
    return true;
  }
  // 这张单刚才是谁说的「全部完成」（shipFor 秒以内）；页面拿它挑返工的人
  function shippedBy(tk, now) { const s = E.shipped[tk]; return s && now - s.t <= EGG_T.shipFor ? s.actor : null; }
  // 周四到了：每个周四只出一句，交替着来。第 1、3、5… 个周四一位飞书群同事「v 我 50」，第 2、4… 个鲸娘「周四开门了！……」
  // 闭嘴时那个周四就算过了（轮次照样往下走）
  let thuN = 0;
  function thursday(now, { actors, face } = {}, quiet = false) {
    const k = thuN++ % 2 === 0 ? 'v50' : 'thu';
    return { kind: k, ok: event(k, now, k === 'v50' ? { actors } : { face }, quiet) };
  }
  // 被打回、开始返工的那一下：claude 是不是 Claude 家的人，machine 是不是被实测打回的施工专员。40% 冒一句；两条都满足各一半
  //   force：这个人刚说了「全部完成」、紧接着被审查打回 → 一定冒「您说得完全正确！」，不抽 40%、不看冷却，和前一句算一对（不受 12 秒限制）
  function bounced(now, { actor, claude, machine, quiet, force, tk }) {
    if ((!claude && !machine) || quiet) return false;
    if (force && claude) {
      if (tk != null) delete E.shipped[tk];
      E.cool.claude = now;
      E.queue.unshift({ b: { who: { actor }, text: lines.gags.claude, kind: 'gag', forced: true }, t: now, keep: EGG_T.urgentKeep, urgent: true });
      return true;
    }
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
  // 点现有角色（第二批）：第一下是正式介绍（返回 null）；接着再点同一个人，选中气泡的正文换成他的梗（洗牌）；点了别人再点回来，又从正式介绍开始。
  //   selId：点之前选中的是谁（actor id，没有就 null）。data.day：模拟过了几天（替补席那句用）
  //   返回换上去的那句（字符串，俳句是三行的数组）；没有梗的人一直返回 null
  function tap(id, role, selId, data = {}) {
    const key = EGG_TAP_OF[role], pool = key && lines.tap && lines.tap[key];
    if (selId !== id || !pool || !pool.length) { E.tapNow = null; return null; }
    const bag = E.tapBags[key] || (E.tapBags[key] = eggBag(pool.length, rand));
    let text = pool[bag.next()];
    if (typeof text === 'string') text = text.replace('{n}', data.day ?? 1);
    E.tapNow = { id, text };
    return text;
  }
  const tapText = selId => (E.tapNow && E.tapNow.id === selId ? E.tapNow.text : null);
  // 秘籍：依次按 ↑↑↓↓←→←→BA。按对了全楼蹦三下，鲸娘冒「这算录用了吗？」（用户按出来的，永远回应）
  function key(k, now) {
    const n = EGG_KONAMI.length, kk = k.length === 1 ? k.toLowerCase() : k;
    E.keys.push(kk); if (E.keys.length > n) E.keys.shift();
    if (E.keys.length < n || E.keys.some((x, i) => x !== EGG_KONAMI[i])) return null;
    E.keys = []; E.hopT = now;
    return say({ who: 'deepseek', text: lines.gags.konami, kind: 'konami' }, now, true);
  }
  // 蹦三下：这一刻离地多高（0～1）；delay 让各人错开一点点
  function hop(now, delay = 0) {
    const p = (now - E.hopT - delay) / EGG_T.hop; if (p <= 0 || p >= 1) return 0;
    return Math.abs(Math.sin(p * Math.PI * 3)) * (1 - Math.floor(p * 3) * 0.15);
  }
  // 对口：第一句停 pairLead 秒，下一句接上，最后一句停 show 秒。两句对口、三人接龙都算一次；E.chain 在的时候不开新的一段（一次只跑一段）
  function pair(b1, ...rest) { const now = rest.pop(); E.chain = { list: rest, at: now + EGG_T.pairLead, keep: EGG_T.pairKeep }; return say(b1, now, false, EGG_T.pairLead); }
  // 每帧：env = { quiet, formal, seats: [{ actor, slot, seat }]（开发区长桌上有人坐的座位）, servers, fes（服务器同事、楼里的前端）,
  //   codexes, geminis（没在走路、没躺的 Codex 家、Gemini 军师；三人接龙用），都是 actor id }。
  // 返回这一帧要画的彩蛋气泡（没有就 null）
  function update(now, env = {}) {
    if (E.pose && now >= E.pose.until && !(E.pose.bubble && E.bubble)) E.pose = null;
    if (E.bubble && ((env.formal && !E.bubble.user) || now >= E.bubble.until)) end(now);   // 正式气泡来了：她自己冒出来的立刻收起（用户点出来的不收）
    E.queue = E.queue.filter(q => now - q.t <= q.keep);
    // 站着时翻身张望
    if (now >= E.peek.at) { E.peek.until = now + EGG_T.peekDur; E.peek.at = now + between(rand, EGG_T.peek); }
    const quiet = eggQuiet(env);
    if (E.chain && (quiet || now > E.chain.at + E.chain.keep)) E.chain = null;   // 对口的第二句：闭嘴了、或等太久，就不接了
    if (E.bubble || env.formal) return E.bubble;
    if (quiet) {                      // 闭嘴期间不攒自言自语：重新开始计时
      for (const k of ['nextIdle', 'nextCompile', 'nextBlame', 'nextBanter', 'nextTrio']) if (now >= E[k]) E[k] = now + between(rand, [10, 20]);
      return null;
    }
    if (E.chain) {                    // 对口接下一句：中间不插别的
      if (now < E.chain.at) return null;
      const b = E.chain.list.shift();
      if (!E.chain.list.length) { E.chain = null; return say(b, now); }
      E.chain.at = now + EGG_T.pairLead; return say(b, now, false, EGG_T.pairLead);
    }
    const u = E.queue.find(q => q.urgent);
    if (u) { if (now - E.lastEnd < 0.6) return null; E.queue.splice(E.queue.indexOf(u), 1); return say(u.b, now); }   // 紧接着的那句：不等 12 秒
    if (now - E.lastStart < EGG_T.gap || now - E.lastEnd < EGG_T.rest) return null;
    if (E.queue.length) { const q = E.queue.shift(); return say(q.b, now); }   // 有事先说事
    if (now >= E.nextBlame) {
      const sv = env.servers || [], fe = env.fes || [];
      E.nextBlame = now + between(rand, EGG_T.blame);
      if (sv.length && fe.length) {
        const P = lines.pairs.blame, a = sv[Math.floor(rand() * sv.length)], b = fe[Math.floor(rand() * fe.length)];
        return pair({ who: { actor: a }, text: P[0], kind: 'blame' }, { who: { actor: b }, text: P[1], kind: 'blame2' }, now);
      }
    }
    if (now >= E.nextBanter) {
      E.nextBanter = now + between(rand, EGG_T.banter);
      const P = lines.pairs.gate;
      return pair({ who: { actor: 'gate' }, text: P[0], kind: 'banter' }, { who: 'deepseek', text: P[1], kind: 'banter2' }, now);
    }
    if (now >= E.nextTrio) {          // 三人接龙：Codex 家或 Gemini 军师一个都不在场，这次就不出（不算轮次）
      const cx = env.codexes || [], gm = env.geminis || [], T = lines.trio;
      E.nextTrio = now + between(rand, EGG_T.trio);
      if (T && T.length && cx.length && gm.length) {
        const P = T[E.trioN++ % T.length], a = cx[Math.floor(rand() * cx.length)], g = gm[Math.floor(rand() * gm.length)];
        return pair({ who: 'deepseek', text: P[0], kind: 'trio' }, { who: { actor: a }, text: P[1], kind: 'trio2' }, { who: { actor: g }, text: P[2], kind: 'trio3' }, now);
      }
    }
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
  return { E, event, chance, shippedBy, thursday, bounced, click, tap, tapText, key, hop, update, look, get bubble() { return E.bubble; } };
}
