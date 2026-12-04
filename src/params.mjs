// 演示参数表（1× 速度，单位：秒）。规则编号对应规格里的 R1～R28。
export const PARAMS = {
  // 来单到开工
  ask: [2.5, 4],                // R1 Bugbot 记笔记 + 查原因
  botCap: 3,                    // R1 每个群的 Bugbot 最多几个（含本体）同时忙
  gate: 0.6,                    // R2 门卫每张验权限、建单
  gateBatch: 6,                 // R2 门卫一趟最多拿几张
  size: 1,                      // R3 主程定规模
  plan: { S: 2, M: 5, L: 8 },   // R4/R5 写方案
  scoutP: { S: 0, M: 0.5, L: 1 },        // R5 要派侦察兵的概率
  scoutN: { S: [0, 0], M: [1, 2], L: [2, 3] }, // R5 派几个
  scoutShelves: [1, 2],         // R5 每个侦察兵翻几处货架
  scoutT: [2, 3],               // R5 每处货架
  advise: 2,                    // R5 L 单请方案军师对照
  expertCallP: 0.5, expertT: 4, // R28 人在班时 L 单有一半被人点名请专家-Fable 评方案；专家评 4 秒
  expertHalve: 0.5,             // R28 评过的单，方案带隐患的概率乘这个数
  overflowWait: 40,             // R6 小单专线队首等满几秒才溢出（真实是 1 小时）
  slots: 4,                     // R7
  wtP: { S: 0, M: 0.6, L: 0.4 }, wtN: 3, compile: 1.5, // R6a 能先写的概率、工作树小桌几张、搬进工位编译
  switchBranch: 1.2,            // R6b 切分支
  // 工位里
  build: { S: 5, M: 10, L: 16 },// R8 施工
  crew: { S: 1, M: 2, L: 3 },   // R8 施工人数
  review: [3, 4],               // R9 审查
  failP: { S: 0, M: 0.25, L: 0.35 }, // R9 第 1 轮不过的概率
  maxReview: 2,                 // R9 最多审 2 轮
  reworkF: 0.4,                 // R9/R10 返工 = 施工 × 0.4
  clone: 1.5, gm: 2, prepGm: 1, refresh: 2.5, refreshP: 0.3, // R10 克隆、造条件、备调试指令、刷新配置（三成）
  test: { S: 3, M: 4, L: 6 },   // R10 实测
  probeP: 0.2, probe: 2,        // R10 两成要去查证
  bounceP: { S: 0.15, M: 0.25, L: 0.3 }, // R10 实测不通过的概率
  maxBounce: 2,                 // R10 最多打回 2 次
  envP: { S: 0, M: 0.1, L: 0.3 },// R11 要改压测服配置表的概率
  envChange: 2, envRestore: 2,  // R11 改表、还原
  proofreadP: 0.3, proofread: 1.5, // R12 M、L 三成请文案军师冷读
  iterF: 0.3,                   // R16 验收打回后小改 = 施工 × 0.3（小改，比返工轻）
  iterN: [2, 4], splitList: 1, readList: 1.5, // R16 验收列表几条、主程拆意见、采集-Haiku 读列表
  // 人
  human: { confirm: { S: 5, M: 5, L: 9 }, review: { S: 7, M: 7, L: 12 }, merge: 3, mergePer: 0.8, env: 2.5 }, // R14 努力程度为普通时的耗时；待合并 = 3 秒 + 每条留给人的意见 0.8 秒
  idleUp: 3, watchT: [2, 3.5],  // R14 没件满 3 秒起身转一圈；每处站 2～3.5 秒
  effort: {                     // R15 努力程度：耗时倍数、拦住隐患的概率、没毛病也打回的概率
    normal: { time: 1, catch: 0.6, falseRej: 0.05 },
    hard: { time: 1.3, catch: 0.8, falseRej: 0.08 },
    grind: { time: 1.7, catch: 0.95, falseRej: 0.15 },
  },
  planFlaw: { S: 0, M: 0.2, L: 0.4 },        // R16 方案隐患
  delivFlaw: { S: 0.06, M: 0.2, L: 0.35 },   // R16 交付隐患
  planEscapeAdd: 0.15,          // R16 方案隐患没被拦住，交付隐患再加 15 个百分点
  // 质量仪表只算过了人的单（中单、大单）：小单不经过人，和努力程度无关
  maxHumanBounce: 2,            // R16 同一环节最多打回几次
  reworkHalve: 0.5,             // R16 重做一次，隐患概率乘这个数（减半）
  // 出楼
  mergeT: 2,                    // R19 合进开发分支；R20 点了合并后核对收尾
  day: 30,                      // R20 一天多少秒（一周 5 天，150 秒）。合并请求周四发，走完 AI 审核、人看汇总、收尾要一天多：一天太短的话，进主干会拖到下周一二三，看不出「周四统一进主干」
  mergeFirst: true,             // R14 人先看「待合并」（进主干是一周的头等事），其余先到先得
  openMR: 1.5,                  // R20 主程把货架打成一个合并请求
  aiItems: [3, 6],              // R20 AI 审核每轮挑出几条
  bin0: { fix: 0.5, skip: 0.3, left: 0.2 }, // R20 第 1 轮分筐；之后每轮「要改」减半，减下来的按比例分给另两筐
  aiRev: 1.2, recheck: 0.2, aiFix: 0.3, summarize: 1, // R20 机器审一轮、复核每条、改每条、写汇总
  maxAiRounds: 3,               // R20 最多几轮（真实是每满 8 轮停下来等人）
  callP: { normal: 0.1, hard: 0.2, grind: 0.35 }, // R20 人点名「这条也改掉」的概率（普通档约两成的合并请求被送回一次）
  maxSendBack: 2,               // R20 同一个合并请求最多被人送回几次
  report: 1.2,                  // R18 回群说一句
  // 全楼
  burn: { fable: 30000, opus: 18000, sonnet: 8000, haiku: 3000, astra: 14000, sol: 9000, terra: 7000, luna: 4000, bugbot: 6000, gemini: 5000 }, // R22 每秒烧多少
  quotaCh: { claude: 10e6, codex: 12.5e6, gemini: 3.6e6 },  // R22 渠道额度（放着不管：Claude、Codex 都在 5～8 分钟见底一次，Gemini 20 分钟以上）
  quotaModelShare: 0.75,        // R22 每个模型条的大小 = 渠道额度 × 这个比例（一般渠道先见底，偶尔某个模型先见底）
  autoReset: 45,                // R22 见底多少秒没人点就自动用重置卡（按真实时间算，不随倍速变）
  pace: { base: 8, per: 1.5, over: 3, max: 30, pauseAt: 20, resumeAt: 16, jitter: 0.15 }, // R24 来单节奏
  autoLCap: 3,                  // R24 自动来单时在途的大单最多几张（再来大单就改成中单；手动点的不受限）
  mix: { S: 5, M: 4, L: 1 },    // 自动来单 S:M:L（中单多一点，人才是瓶颈）
  idleToLounge: 40,             // R25 空闲多少秒才去休息角
  stuckP: 0.025,                // R26 每一步卡住的概率
  stuckMax: 12,                 // R26 兜底自醒
  dogLoop: 10,                  // R26 巡检狗一圈
  dogDash: 2.5,                 // R26 狗冲过去叫人时是巡逻速度的几倍
  catLoop: 15,                  // R26 巡检猫一圈
  catWait: 30,                  // R26 托盘里的件等满几秒，猫去叫人
  catDash: 2.5,                 // R26 猫去叫人时比巡逻跑得快几倍
  meterN: 20,                   // R21 仪表最多看最近几个
  meterMin: 3,                  // R21 少于几个样本显示「刚换挡」
  followUpP: 0.5,               // R27（P1）带问题的单回群后，提单同事要后续单的概率
  walk: 10,                     // 走路速度（格/秒）：小人快步走，有活在身时路上的时间不超过三成
  handoff: 0.6,                 // 交接停顿
  // 分身上限（含本体，同一时间最多几个在干活）
  caps: {
    lead: 4, play: 4, review: 4, merge: 4, scout_haiku: 4,
    expert: 2, fe_opus: 3, logic_astra: 3, senior_astra: 3, fix_sol: 3, fe_sonnet: 3, scout_luna: 3, scout_sonnet: 3,
  },
};
// 第二版：单子、包裹、申请条远距离由小无人机送（P.drone，默认不给，第一版和 ?art=off 都不给）。
// 飞行距离不到 min 格的照旧走小抛物线；min 格以上的：pick 秒无人机赶到、抓起（东西原地不动）→ 一秒 speed 格载着飞
// （先升到 z 高、平着飞、再降到目的地）→ drop 秒放下。
export const DRONE = { min: 3, pick: 0.25, speed: 12, drop: 0.15, z: 2.8 };
// 角色用哪个模型（烧哪条额度）；脚本、人、同事不烧
export const MODEL_OF = {
  lead: 'opus', mika: 'opus', fe_opus: 'opus', fe_sonnet: 'sonnet', scout_sonnet: 'sonnet', scout_haiku: 'haiku', expert: 'fable',
  logic_astra: 'astra', senior_astra: 'astra', fix_sol: 'sol', review: 'sol', merge: 'sol', play: 'terra', scout_luna: 'luna',
  bugbot: 'bugbot', advisor_plan: 'gemini', advisor_copy: 'gemini',
};
export const FAMILY_OF = { fable: 'claude', opus: 'claude', sonnet: 'claude', haiku: 'claude', astra: 'codex', sol: 'codex', terra: 'codex', luna: 'codex', bugbot: 'codex', gemini: 'gemini' };
