// 页面交互：顶栏、说明卡、验收单、导览、概念卡、旅程条、镜头。
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let SIM, speed = 1, paused = false, tourI = -1, camTarget = null, cardHTML = '';

function initUI() {
  const u = C.ui;
  document.title = C.meta.title;
  $('title').textContent = C.meta.title; $('subtitle').textContent = C.meta.subtitle;
  $('bS').textContent = u.btnS; $('bM').textContent = u.btnM; $('bL').textContent = u.btnL;
  $('bTour').textContent = u.tour; $('bConcepts').textContent = u.concepts; $('speedLbl').textContent = u.speed;
  $('hint').textContent = u.hint; $('credits').textContent = C.meta.credits;
  $('quotaLbl').textContent = C.quota.title; $('effortLbl').textContent = C.effort.title; $('pitch').textContent = C.meta.pitch;
  $('effortBtns').innerHTML = EFFORTS.map(k => `<button class="sbtn" data-act="effort:${k}">${esc(C.effort[k].name)}</button>`).join('');
  for (const z of ['S', 'M', 'L']) $('b' + z).onclick = () => SIM.spawn(z);
  $('bAuto').onclick = () => { SIM.S.auto = !SIM.S.auto; if (SIM.S.auto) SIM.S.lastAuto = SIM.S.t - SIM.S.pace.every + 1; syncTop(); };
  $('bHuman').onclick = () => { SIM.setHuman(!SIM.S.humanOn); syncTop(); };
  $('bPause').onclick = () => { paused = !paused; syncTop(); };
  document.querySelectorAll('[data-speed]').forEach(b => b.onclick = () => { speed = +b.dataset.speed; syncTop(); });
  $('bTour').onclick = () => tourGo(0);
  $('bConcepts').onclick = () => openConcepts();
  $('cardX').onclick = () => select(null);
  document.body.addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const [act, arg, arg2] = el.dataset.act.split(':');
    if (act === 'decide') {
      const o = findItem(arg, arg2);
      if (!SIM.S.humanOn) return toast(C.ui.offDuty);
      SIM.decide(o, el.dataset.ch); refreshCard(true); if ($('report').classList.contains('show')) closeReport();
    } else if (act === 'follow') follow(+arg);
    else if (act === 'unfollow') follow(null);
    else if (act === 'concept') openConcepts(arg);
    else if (act === 'see') { closeConcepts(); focusZoneKey(arg); select({ kind: 'zone', id: zoneRoom(arg) }); }
    else if (act === 'tour') tourGo(tourI + +arg);
    else if (act === 'tourExit') tourEnd();
    else if (act === 'closeConcepts') closeConcepts();
    else if (act === 'report') openReport(+arg);
    else if (act === 'closeReport') closeReport();
    else if (act === 'effort') { SIM.setEffort(arg); syncTop(); syncDash(true); select({ kind: 'effort' }); }
    else if (act === 'reset') { SIM.resetQuota(arg); syncDash(true); }
    else if (act === 'quota') select({ kind: 'quota', id: arg });
    else if (act === 'meter') select({ kind: arg });
    else if (act === 'reroll') { rerollHuman(); refreshCard(true); }
    else if (act === 'summary') select({ kind: 'summary', id: +arg });
    else if (act === 'calendar') select({ kind: 'station', id: 'calendar' });
  });
  syncTop();
}
function findItem(kind, id) { const S = SIM.S; return kind === 'b' ? S.bundles.find(b => b.id === +id) : kind === 'e' ? S.reqs.find(r => r.id === id) : S.tickets.find(t => t.id === +id); }
function syncTop() {
  const S = SIM.S, u = C.ui;
  $('bAuto').textContent = u.auto + (S.auto ? ' ✓' : ''); $('bAuto').classList.toggle('on', S.auto);
  $('bHuman').textContent = S.humanOn ? u.humanOn : u.humanOff; $('bHuman').classList.toggle('off', !S.humanOn);
  $('bPause').textContent = paused ? u.resume : u.pause;
  document.querySelectorAll('[data-speed]').forEach(b => b.classList.toggle('on', +b.dataset.speed === speed));
  document.querySelectorAll('.sbtn').forEach(b => b.classList.toggle('on', b.dataset.act === 'effort:' + S.effort));
  const pace = S.pace.paused ? C.pace.paused : C.pace.every.replace('{n}', Math.round(S.pace.every));
  if ($('pace').textContent !== pace) $('pace').textContent = pace; $('pace').classList.toggle('warn', S.pace.paused);
  const wd = S.weekday === 3 ? u.thursday : u.weekdays[S.weekday];         // 今天周几，周四高亮（第几周放在悬停提示里）
  $('weekday').title = u.weekN.replace('{n}', S.week);
  if ($('weekday').textContent !== wd) $('weekday').textContent = wd; $('weekday').classList.toggle('thu', S.weekday === 3);
}
// 额度条、三个仪表、今日 token
const fmtTok = v => v >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(0) + 'k' : String(Math.round(v));
const barCol = f => f <= 0 ? '#9a9a9a' : f < 0.2 ? '#ff6b6b' : f < 0.5 ? '#ffc94a' : '#5fd18a';
let dashHTML = '', lastEmpty = {};
function syncDash(force) {
  const S = SIM.S, Q = S.quota, st = SIM.stats(), tt = SIM.tokenTotals(), u = C.ui, CS = C.stats;
  const bars = CHANNELS.map(ch => {
    const c = Q.ch[ch], f = Math.max(0, c.left / c.cap), empty = c.emptyAt !== null;
    const models = Object.entries(FAMILY_OF).filter(([, f2]) => f2 === ch).map(([m]) => Q.model[m]);
    const mf = Math.min(...models.map(m => m.left / m.cap));
    return `<div class="qbar ${empty ? 'empty' : ''}" data-act="quota:${ch}"><span class="qn">${esc(C.quota.channels[ch].name)}</span><span class="qtrack"><i style="width:${(f * 100).toFixed(1)}%;background:${barCol(empty ? 0 : f)}"></i><i class="qm" style="width:${(Math.max(0, mf) * 100).toFixed(1)}%"></i></span><button class="reset ${empty ? 'blink' : ''}" data-act="reset:${ch}"${EGG.on ? ` data-egg="${esc(C.eggs.firstCharge)}"` : ''}>${esc(C.quota.resetCard)}</button></div>`;
  }).join('');
  const meters = [['stats', CS.output, String(st.output), CS.outputHint], ['stats', CS.quality, meterVal(st.quality, st), CS.qualityHint], ['stats', CS.rework, meterVal(st.rework, st), CS.reworkHint], ['tokens', C.tokens.title, fmtTok(tt.total), C.tokens.title]]
    .map(([k, n, v, hint]) => `<span class="meter" data-act="meter:${k}" title="${esc(hint)}"><b class="${v === CS.warming ? 'warm' : ''}">${esc(v)}</b>${esc(n)}</span>`).join('');
  const html = bars + '|' + meters;
  if (html !== dashHTML || force) { dashHTML = html; $('quotaBars').innerHTML = bars; $('meters').innerHTML = meters; }
  for (const ch of CHANNELS) {                                               // 见底提示、自动用卡提示
    const empty = Q.ch[ch].emptyAt !== null;
    if (empty && !lastEmpty[ch]) {
      const chName = C.quota.channels[ch].name;
      // 渠道还有额度、是下面某个模型先见底：提示里说清是哪个模型
      const m = Q.ch[ch].left > 0 ? Object.keys(FAMILY_OF).find(k => FAMILY_OF[k] === ch && Q.model[k].left <= 0) : null;
      toast(m ? C.quota.modelEmpty.replace('{model}', C.quota.models[m].name).replace('{name}', chName) : C.quota.empty.replace('{name}', chName));
    }
    lastEmpty[ch] = empty;
  }
  if (S.toast && S.toast.k === 'autoUsed' && S.t - S.toast.t < 0.5) { toast(C.quota.autoUsed); S.toast = null; }
}
// 质量、打回两个仪表：样本不足 3 个时为空；换过挡的显示「刚换挡」（R21）
const EFFORTS = ['normal', 'hard', 'grind'];
function meterVal(v, st) { return v !== null ? Math.round(v * 100) + '%' : st.switched ? C.stats.warming : '—'; }
// 人每次打开随机一套造型
function rerollHuman() { const r = n => Math.floor(Math.random() * n); const old = JSON.stringify(HUMAN_LOOK); do { HUMAN_LOOK = { hair: r(6), glasses: r(4), shirt: r(5) }; } while (JSON.stringify(HUMAN_LOOK) === old); artRerollHuman(); }
// 「换一个造型」有没有得换：程序画法总有；贴图模式下要有两套以上的造型（现在只有 human 一套，human_b、human_c 到了自动有）
function canReroll() { const n = artHumanSets(); return !n || n > 1; }
function syncStats() {
  const S = SIM.S, u = C.ui;
  const inflight = S.tickets.filter(t => t.status !== 'done').length, human = Object.values(S.trays).reduce((s, v) => s + v.length, 0);
  const html = [[u.statInFlight, inflight], [u.statHuman, human], [u.statQueued, S.queue.length], [u.statDone, S.doneCount]].map(([k, v]) => `<span><b>${v}</b>${esc(k)}</span>`).join('');
  if ($('stats').innerHTML !== html) $('stats').innerHTML = html;
}
function toast(s) { const t = $('toast'); t.textContent = s; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2200); }

// ---------- 说明卡 ----------
function select(sel) { VIEW.sel = sel; cardHTML = ''; refreshCard(true); }
function sec(label, body) { return body ? `<div class="sec">${label ? `<h4>${esc(label)}</h4>` : ''}<p>${esc(body)}</p></div>` : ''; }
function conceptBtn(id) { const c = C.concepts.find(x => x.id === id); return c ? `<button class="chip" data-act="concept:${id}">${esc(C.ui.cardConcept)} · ${esc(c.term)}</button>` : ''; }
const stationKey = id => String(id).split(':')[0];
function placeName(at) {
  if (!at) return '';
  if (at.startsWith('shelf:')) return (C.shelves[at.slice(6)] || {}).name || '';
  return (C.stations[at] || {}).name || '';
}
function nowOf(a) {
  if (!a) return '';
  if (a.role === 'human' && !SIM.S.humanOn) return C.humanMoods.off;
  if (a.down) return C.quota.down;
  if (a.stuck) return C.acts.stuck;
  const tk = a.tk ? (String(a.tk).startsWith('e') ? '' : ' · #' + a.tk) : '', at = placeName(a.at);
  if (a.act) return (at ? at + ' · ' : '') + actLabel(a.act) + tk;
  const carry = SIM.S.tickets.find(t => t.loc.k === 'actor' && t.loc.a === a.id);
  if (a.moving) return (a.role === 'mika' || a.role === 'dog' || a.role === 'cat' ? C.acts.patrol : C.ui.walking) + (carry ? ` · ${C.ui.carrying} #${carry.id}` : '');
  return a.busy ? C.ui.walking : C.acts.idle;
}
function zoneRoom(zone) { return (ROOMS.find(r => r.zone === zone) || {}).id || zone; }
function roomTitle(r) { const z = C.zones[r.zone]; return r.zone === 'slot' ? `${z.name} · ${C.ui.slot} ${r.slot + 1}` : r.zone === 'feishu' ? `${C.ui.group} ${groupLetter(r.group)}` : z.name; }
function usersOf(at) { return SIM.S.actors.filter(a => a.act && (a.at === at || (a.at && a.at.startsWith(at + ':')) || (at === 'client_gm' && a.role === 'play' && a.act === 'playing'))).map(a => `${actorName(a)} · ${actLabel(a.act)}${a.tk && !String(a.tk).startsWith('e') ? ' #' + a.tk : ''}`); }
function cardFor(sel) {
  const S = SIM.S, u = C.ui;
  if (sel.kind === 'zone') {
    const room = ROOM[sel.id] || ROOM[zoneRoom(sel.id)], z = C.zones[room.zone];
    let dyn = '';
    if (room.zone === 'slot') { const t = S.slots[room.slot]; dyn = t ? `${u.occupant} #${t.id} ${t.size}` : u.free; }
    if (room.zone === 'queue') dyn = [[u.laneS, S.qS], [u.laneML, S.qML]].map(([n, q]) => `${n}：${q.length} ${u.count}` + (q.length ? '（' + q.map(t => '#' + t.id + t.size).join(' ') + '）' : '')).join('|');
    if (room.zone === 'human') dyn = C.humanMoods[humanMood()];
    if (room.zone === 'dock') dyn = `${u.shelf} · ${S.shelf}` + (S.bundle ? ` · ${u.bundle}${S.bundle.round ? ' ' + u.round.replace('{n}', S.bundle.round) : ''}` : '');
    if (room.zone === 'master') dyn = u.masterCount.replace('{n}', S.master);
    if (room.zone === 'feishu') { const n = S.tickets.filter(t => t.group === room.group && t.loc.k === 'col').length; dyn = n ? `${u.inQueue} ${n} ${u.count}` : ''; }
    let extra = '';
    if (room.zone === 'archive') {
      const done = S.tickets.filter(t => t.status === 'done').slice(-12).reverse();
      dyn = `${u.statDone} ${S.doneCount}`;
      extra = `<ul class="items">${done.map(t => `<li><span class="tk ${t.size}">#${t.id} ${t.size}</span>${esc(askOf(t).ask)}<div class="row"><button class="ghost" data-act="report:${t.id}">${esc(u.openReport)}</button></div></li>`).join('')}</ul>`;
    }
    return `<h3>${esc(roomTitle(room))}</h3>${dyn ? `<div class="now">${esc(dyn).split('|').join('<br>')}</div>` : ''}${extra}${sec(u.cardWhat, z.what)}${sec(u.cardRule, z.rule)}${sec(u.cardWhy, z.why)}${sec(u.cardTry, z.try)}${z.concept ? conceptBtn(z.concept) : ''}`;
  }
  if (sel.kind === 'shelf') {
    const s = C.shelves[sel.id], users = usersOf('shelf:' + sel.id);
    return `<h3>${esc(s.name)} <span class="tag">${esc(u.shelfTag)}</span></h3><div class="sub">${esc(C.zones.data.name)}</div>${users.length ? `<div class="now">${users.map(esc).join('<br>')}</div>` : ''}<p>${esc(s.text)}</p><p class="who">${s.who.map(r => esc(C.roles[r].name)).join('、')}</p>${conceptBtn('context')}`;
  }
  if (sel.kind === 'station') {
    const key = stationKey(sel.id), s = C.stations[key], users = usersOf(key);
    const dyn = stationNow(key), extra = key === 'aireview' && S.bundle ? `<button class="chip" data-act="summary:${S.bundle.id}">${esc(u.openSummary)}</button>` : '';
    return `<h3>${esc(s.name)} <span class="tag">${esc(u.stationTag)}</span></h3><div class="sub">${esc(C.zones[s.where].name)}</div>${dyn || users.length ? `<div class="now">${[dyn, ...users].filter(Boolean).map(esc).join('<br>')}</div>` : ''}${extra}${sec(u.cardWhat, s.what)}${sec(u.cardRule, s.rule)}${conceptBtn(s.where === 'lab' ? 'harness' : 'loop')}`;
  }
  if (sel.kind === 'actor') {
    const a = SIM.A[sel.id] || VIEW.lastActor; if (!a) return '';
    VIEW.lastActor = a;
    const r = roleInfo(a), fam = C.families[r.family] || {};
    const swap = (a.role === 'lead' || a.role === 'bench') ? C.families.swap : '';
    let extra = '';
    if (COL_ROLES.includes(a.role) && a.checkId) extra = `<button class="chip" data-act="report:${a.checkId}">${esc(u.openReport)} #${a.checkId}</button>`;
    if (a.role === 'human' && canReroll()) extra = `<button class="chip" data-act="reroll">${esc(u.reroll)}</button>`;
    if (a.model) { const m = C.quota.models[a.model]; extra += `<div class="sub">${esc(C.quota.title)} · ${esc(m.name)}</div>`; }
    return `<h3>${esc(actorName(a))}${a.clone ? ` <span class="tag">${esc(u.cloneTag)}</span>` : ''}${r.tier ? ` <span class="tag p2">${esc(u.p2)}</span>` : ''}</h3><div class="sub">${esc(r.title)} · ${esc(fam.name)}</div>
      <blockquote>${esc(r.say)}</blockquote>${a.decor ? '' : `<div class="now"><b>${esc(u.cardNow)}</b> ${esc(nowOf(a))}</div>`}${extra}
      ${sec(u.cardDoes, r.does)}${sec(u.cardWhy, r.why)}${sec(u.cardNote, r.note || swap)}${sec(u.cardFamily + ' · ' + fam.name, fam.note)}
      ${a.role === 'human' ? conceptBtn('hitl') : a.role === 'lead' ? conceptBtn('orchestrator') : a.role.startsWith('scout') ? conceptBtn('context') : a.role === 'dog' || a.role === 'cat' || a.role === 'gate' ? conceptBtn('guardrail') : conceptBtn('loop')}`;
  }
  if (sel.kind === 'tray' || sel.kind === 'req') {
    const k = sel.kind === 'req' ? 'env' : sel.id, tr = C.trays[k], items = S.trays[k];
    const btns = o => {
      if (k === 'confirm') return `<button data-act="decide:t:${o.id}" data-ch="approve">${esc(u.approve)}</button><button class="ghost" data-act="decide:t:${o.id}" data-ch="reject">${esc(u.reject)}</button>`;
      if (k === 'review') return `<button class="ghost" data-act="report:${o.id}">${esc(u.openReport)}</button><button data-act="decide:t:${o.id}" data-ch="accept">${esc(u.accept)}</button>${SIM.canRevise(o) ? `<button class="ghost" data-act="decide:t:${o.id}" data-ch="revise">${esc(u.revise)}</button>` : ''}`;
      if (k === 'env') return `<button data-act="decide:e:${o.id}" data-ch="approveEnv">${esc(u.approveEnv)}</button><button class="ghost" data-act="decide:e:${o.id}" data-ch="rejectEnv">${esc(u.rejectEnv)}</button>`;
      return `<button class="ghost" data-act="summary:${o.id}">${esc(u.openSummary)}</button>${mergeBtns(o)}`;
    };
    const label = o => o.bundle ? `<span class="tk B">MR</span>${esc(u.bundle)} · ${esc(u.weekN.replace('{n}', o.week))} · ${o.n}` : o.env ? `<span class="tk E">#${o.ticket}</span>${esc(tr.name)}` : `<span class="tk ${o.size}">#${o.id} ${o.size}</span>${esc(askOf(o).ask)}${o.planRejects + o.revises ? ` <span class="tag">${esc(u.bounced.replace('{n}', o.planRejects + o.revises))}</span>` : ''}${o.expert ? ` <span class="tag">⭐ ${esc(u.expertTag)}</span>` : ''}`;
    const list = items.map(o => `<li>${label(o)}<div class="row">${btns(o)}</div></li>`).join('');
    return `<h3>${esc(tr.name)} <span class="tag">${items.length}</span></h3><p>${esc(tr.text)}</p>${S.humanOn ? '' : `<div class="now warn">${esc(u.offDuty)}</div>`}<ul class="items">${list || `<li class="empty">${esc(u.trayEmpty)}</li>`}</ul>${conceptBtn('hitl')}`;
  }
  if (sel.kind === 'quota') {
    const q = C.quota, ch = sel.id, Q = SIM.S.quota;
    const rows = Object.entries(FAMILY_OF).filter(([, f]) => f === ch).map(([m]) => { const b = Q.model[m], f = Math.max(0, b.left / b.cap); return `<tr><td>${esc(q.models[m].name)}</td><td class="who">${esc(q.models[m].who)}</td><td><span class="qtrack small"><i style="width:${(f * 100).toFixed(0)}%;background:${barCol(f)}"></i></span></td></tr>`; }).join('');
    const c = Q.ch[ch];
    return `<h3>${esc(q.channels[ch].name)}</h3><div class="now">${esc(q.left)} ${Math.round(Math.max(0, c.left / c.cap) * 100)}%</div><table>${rows}</table>${sec(u.cardWhat, q.what)}${sec(u.cardRule, q.rule)}${sec(u.cardWhy, q.why)}${sec(u.cardTry, q.try)}<button class="chip" data-act="reset:${ch}">${esc(q.resetCard)}</button>`;
  }
  if (sel.kind === 'stats') {
    const st = SIM.stats(), CS = C.stats;
    return `<h3>${esc(CS.title)}</h3><table><tr><td>${esc(CS.output)}</td><td class="who">${esc(CS.outputHint)}</td><td>${st.output}</td></tr><tr><td>${esc(CS.quality)}</td><td class="who">${esc(CS.qualityHint)}</td><td>${esc(meterVal(st.quality, st))}</td></tr><tr><td>${esc(CS.rework)}</td><td class="who">${esc(CS.reworkHint)}</td><td>${esc(meterVal(st.rework, st))}</td></tr></table>${sec(u.cardWhat, CS.what)}${sec(u.cardWhy, CS.why)}<button class="chip" data-act="meter:effort">${esc(C.effort.title)}</button>${conceptBtn('triangle')}`;
  }
  if (sel.kind === 'effort') {
    const X = C.effort, cur = SIM.S.effort;
    return `<h3>${esc(X.title)}</h3>${sec(u.cardWhat, X.what)}<ul class="items">${EFFORTS.map(k => `<li class="${k === cur ? 'cur' : ''}"><b>${esc(X[k].name)}</b> ${esc(X[k].text)}</li>`).join('')}</ul>${sec(u.cardWhy, X.why)}${conceptBtn('triangle')}`;
  }
  if (sel.kind === 'tokens') {
    const T = C.tokens, tt = SIM.tokenTotals(), q = C.quota;
    const fam = CHANNELS.map(f => {
      const ms = Object.entries(FAMILY_OF).filter(([, x]) => x === f).map(([m]) => `<tr><td>${esc(q.models[m].name)}</td><td>${fmtTok(tt.model[m])}</td><td>${tt.total ? Math.round(tt.model[m] / tt.total * 100) : 0}%</td></tr>`).join('');
      return `<tr class="fam"><td>${esc(C.families[f].name)} · ${esc(T.sub)}</td><td>${fmtTok(tt.family[f] || 0)}</td><td>${tt.total ? Math.round((tt.family[f] || 0) / tt.total * 100) : 0}%</td></tr>${ms}`;
    }).join('');
    return `<h3>${esc(T.title)}</h3><div class="now"><b>${esc(T.total)}</b> ${fmtTok(tt.total)}</div><table><tr class="fam"><td></td><td></td><td>${esc(T.share)}</td></tr>${fam}</table><p class="who">${esc(T.note)}</p>`;
  }
  if (sel.kind === 'board') {
    const z = C.zones.board;
    const rows = C.statuses.map(s => `<tr><td>${esc(s.name)}</td><td>${esc(s.owner)}</td><td>${s.key === 'done' ? S.doneCount : S.tickets.filter(t => t.status === s.key).length}</td></tr>`).join('');
    return `<h3>${esc(z.name)}</h3>${sec(u.cardWhat, z.what)}${sec(u.cardRule, z.rule)}${sec(u.cardWhy, z.why)}<table>${rows}</table>${conceptBtn('harness')}`;
  }
  if (sel.kind === 'ticket') {
    const t = S.tickets.find(x => x.id === sel.id); if (!t) return '';
    const sz = C.sizes[t.size], st = C.statuses.find(s => s.key === t.status);
    return `<h3>#${t.id} · ${t.sized ? esc(sz.name) : esc(u.unsized)}</h3><blockquote>${esc(askOf(t).ask)}</blockquote>
      <div class="now"><b>${esc(u.status)}</b> ${st ? esc(st.name) : esc(u.notIssued)}${st ? ' — ' + esc(st.text) : ''}</div>
      ${t.sized ? sec(u.size, sz.what) + sec('', sz.path) : ''}
      ${tagsOf(t)}${iterHTML(t)}
      ${t.report ? `<button class="chip" data-act="report:${t.id}">${esc(u.openReport)}</button>` : ''}
      <button class="chip" data-act="${VIEW.follow === t.id ? 'unfollow' : 'follow:' + t.id}">${esc(VIEW.follow === t.id ? u.followOff : u.follow)}</button>${conceptBtn('routing')}`;
  }
  if (sel.kind === 'egg') return eggCard(sel.id);
  if (sel.kind === 'bundle' || sel.kind === 'summary') return summaryHTML(S.bundles.find(x => x.id === +sel.id));
  return '';
}
// 台子上「现在」那一行：周历写今天周几，审核台写第几轮和三个筐，货架写件数
function stationNow(key) {
  const S = SIM.S, u = C.ui, b = S.bundle;
  if (key === 'calendar') return `${u.weekN.replace('{n}', S.week)} · ${u.weekdays[S.weekday]}${S.weekday === 3 ? ' · ' + u.thursday : ''}`;
  if (key === 'devshelf') return `${C.stations.devshelf.name} · ${S.shelf}`;
  if (key === 'aireview' && b) return `${u.bundle} · ${u.weekN.replace('{n}', b.week)} · ${b.n}${b.round ? ' · ' + u.aiRound.replace('{n}', b.round) : ''} · ${u.binFix} ${b.bins.fix} / ${u.binSkip} ${b.skipped} / ${u.binLeft} ${b.leftN}`;
  if (key === 'worktree') return SIM.S.wt.filter(Boolean).map(t => `#${t.id} ${t.size}`).join('　');
  return '';
}
// 周四合并请求的汇总单（mergeReport）：两个按钮，点合并 / 这几条也改掉
function mergeBtns(b) {
  const u = C.ui, more = SIM.canMore(b) && SIM.S.trays.merge.includes(b);
  return SIM.S.trays.merge.includes(b) ? `<button data-act="decide:b:${b.id}" data-ch="mergeBtn">${esc(u.mergeBtn)}</button><button class="ghost" data-act="decide:b:${b.id}" data-ch="mergeMore" ${more ? '' : 'disabled'}>${esc(u.mergeMore)}</button>` : '';
}
function summaryHTML(b) {
  if (!b) return '';
  const M = C.mergeReport, u = C.ui, left = b.leftIdx.map(i => M.leftItems[i % M.leftItems.length]);
  return `<h3>${esc(M.title)} <span class="tag">${esc(u.bundle)}</span></h3><div class="sub">${esc(M.week.replace('{n}', b.week).replace('{k}', b.n))}</div>
    <table><tr><td>${esc(M.rounds.replace('{n}', b.round))}</td></tr><tr><td>${esc(M.fixed.replace('{n}', b.fixed))}</td></tr><tr><td>${esc(M.skipped.replace('{n}', b.skipped))}</td></tr><tr><td><b>${esc(M.left.replace('{n}', b.leftN))}</b></td></tr></table>
    ${b.leftN ? `<p class="who">${esc(M.leftHint)}</p><ul class="items">${left.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${b.sendBacks ? `<div class="now">${esc(M.again.replace('{n}', b.sendBacks))}</div>` : ''}${b.paused ? `<div class="now warn">${esc(M.paused.replace('{n}', b.round))}</div>` : ''}
    ${b.inMaster ? `<div class="now">${esc(u.masterCount.replace('{n}', SIM.S.master))}</div>` : ''}<div class="row">${mergeBtns(b)}</div>${conceptBtn('loop')}`;
}
// 单子身上的小牌：专家评过、先写代码、代码写好了等工位、第几轮验收
function tagsOf(t) {
  const u = C.ui, out = [];
  if (t.expert) out.push('⭐ ' + u.expertTag);
  if (t.wtActive && t.status === 'in_progress') out.push(u.worktreeTag);
  if (t.codeReady && t.status !== 'done') out.push(u.codeReady);
  if (t.revises) out.push(u.iterRound.replace('{n}', t.revises));
  return out.length ? `<p>${out.map(x => `<span class="tag">${esc(x)}</span>`).join(' ')}</p>` : '';
}
// 验收列表：每一条改没改
function iterHTML(t) {
  if (!t.iterList || !t.iterList.length) return '';
  const N = C.iterNotes, cur = t.iterList.filter(x => x.round === t.revises);
  return `<div class="sec"><h4>${esc(C.ui.iterList.replace('{n}', cur.length))}</h4><ul class="items">${cur.map(x => `<li>${x.done ? '✅' : '⬜'} <span class="tk">${esc(C.roles[x.role].name)}</span>${esc((N.items[x.role] || [])[x.i] || '')}</li>`).join('')}</ul><p class="who">${esc(N.hint)}</p></div>`;
}
function askOf(t) { const arr = C.asks[t.size]; return arr[t.ask % arr.length]; }
function refreshCard(force) {
  const el = $('card');
  if (!VIEW.sel) { el.classList.remove('show'); return; }
  const html = cardFor(VIEW.sel);
  if (!html) { el.classList.remove('show'); return; }
  if (html !== cardHTML || force) { cardHTML = html; $('cardBody').innerHTML = html; }
  el.classList.add('show');
}

// ---------- 验收单 ----------
function thumb(m, i, id) { // 素材小图：竖屏手机框里几块色块、圈出一处；录屏带播放三角和时长
  const cv = document.createElement('canvas'), dpr = window.devicePixelRatio || 1; cv.width = 74 * dpr; cv.height = 120 * dpr; cv.style.width = '74px'; cv.style.height = '120px';
  const g = cv.getContext('2d'); g.scale(dpr, dpr);
  g.fillStyle = '#2b2b36'; g.beginPath(); g.roundRect(4, 2, 66, 116, 10); g.fill();
  g.fillStyle = '#f4efe6'; g.fillRect(9, 10, 56, 98);
  const pal = ['#ffd95a', '#8fb7ff', '#7bd389', '#ff9f6b', '#c49bff'], s = (id * 7 + i * 13) % 5;
  g.fillStyle = pal[s]; g.fillRect(12, 14, 50, 14);
  for (let r = 0; r < 3; r++) { g.fillStyle = pal[(s + r + 1) % 5]; g.fillRect(12, 34 + r * 20, 22, 14); g.fillStyle = '#ddd5c8'; g.fillRect(38, 36 + r * 20, 24, 4); g.fillRect(38, 43 + r * 20, 16, 4); }
  g.strokeStyle = '#e74c3c'; g.lineWidth = 2.5; g.beginPath(); g.ellipse(48, 45 + (i % 3) * 20, 16, 10, 0, 0, 7); g.stroke();
  if (m.type === 'video') { g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.arc(37, 60, 14, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(33, 52); g.lineTo(45, 60); g.lineTo(33, 68); g.fill(); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(40, 96, 24, 11); g.fillStyle = '#fff'; g.font = '700 9px system-ui'; g.fillText('0:' + String(10 + (id * 7 + i * 11) % 40), 43, 105); }
  return cv;
}
function openReport(id) {
  const t = SIM.S.tickets.find(x => x.id === id); if (!t || !t.report) return;
  const R = C.report, a = askOf(t), rep = t.report, u = C.ui;
  const test = rep.previewOnly ? R.previewOnly : R.testLine.replace('{pass}', rep.pass).replace('{fail}', rep.fail).replace('{skip}', rep.skip);
  const inReview = SIM.S.trays.review.includes(t);
  const media = rep.previewOnly ? [{ type: 'shot', cap: R.previewOnly }] : (a.media || rep.media);
  $('reportBody').innerHTML = `<div class="rh"><b>${esc(R.title)}</b> <span class="tk ${t.size}">#${t.id} ${t.size}</span><button class="ghost" data-act="closeReport">${esc(u.close)}</button></div>
    <blockquote>${esc(a.ask)}</blockquote><p class="done">✅ ${esc(a.done)}</p>
    ${sec(R.secChanged, a.changed)}${sec(R.secWhere, a.where)}${sec(R.secHow, a.how)}
    <div class="sec"><h4>${esc(R.secMedia)}</h4><div class="media" id="mediaRow"></div></div>
    <div class="sec"><h4>${esc(R.secTest)}</h4><p>${esc(test)}</p>${rep.bounced ? `<p>${esc(R.bounced.replace('{n}', rep.bounced))}</p>` : ''}</div>
    ${rep.expert ? `<p>⭐ ${esc(R.expertLine)}</p>` : ''}${rep.worktree ? `<p>💻 ${esc(R.worktreeLine)}</p>` : ''}${rep.iterRounds ? `<p>🔁 ${esc(R.iterLine.replace('{n}', rep.iterRounds).replace('{k}', rep.iterItems))}</p>` : ''}
    ${t.planRejects + t.revises || t.flawed ? `<p>${t.planRejects + t.revises ? `<span class="tag">${esc(u.bounced.replace('{n}', t.planRejects + t.revises))}</span> ` : ''}${t.flawed ? `<span class="tag flaw">${esc(u.flawTag)}</span>` : ''}</p>` : ''}
    <p class="note">${esc(R.note)}</p>
    ${inReview ? `<div class="row"><button data-act="decide:t:${t.id}" data-ch="accept">${esc(u.accept)}</button>${SIM.canRevise(t) ? `<button class="ghost" data-act="decide:t:${t.id}" data-ch="revise">${esc(u.revise)}</button>` : ''}</div>` : ''}`;
  const row = $('mediaRow');
  media.forEach((m, i) => { const f = document.createElement('figure'); f.appendChild(thumb(m, i, t.id)); const c = document.createElement('figcaption'); c.textContent = (m.type === 'video' ? R.video : R.shot) + (m.cap && !rep.previewOnly ? ' · ' + m.cap : ''); f.appendChild(c); row.appendChild(f); });
  $('report').classList.add('show');
}
function closeReport() { $('report').classList.remove('show'); }

// ---------- 跟随单子、旅程条 ----------
function follow(id) { VIEW.follow = id; if (id) { camTarget = { follow: id, k: Math.max(cam.k, 38) }; select({ kind: 'ticket', id }); } else camTarget = null; refreshCard(true); renderJourney(); }
function whereOf(t) {
  const l = t.loc;
  if (t.status === 'done' && l.k === 'archive') return C.zones.archive.name;
  if (l.k === 'actor' || l.k === 'col') { const a = SIM.A[l.a]; return a ? roleInfo(a).name : ''; }
  if (l.k === 'queue') return C.zones.queue.name;
  if (l.k === 'inbox') return C.zones.plan.name;
  if (l.k === 'slot') return C.ui.slot + ' ' + (l.i + 1);
  if (l.k === 'tray') return C.trays[l.tray].name;
  const r = roomAt(t.x, t.y); return r ? roomTitle(r) : '';
}
let journeyHTML = '';
function renderJourney() {
  const el = $('journey'), t = VIEW.follow && SIM.S.tickets.find(x => x.id === VIEW.follow);
  if (!t) { el.classList.remove('show'); journeyHTML = ''; return; }
  const cols = C.statuses.map(s => `<span class="st ${t.status === s.key ? 'cur' : t.hist.includes(s.key) ? 'past' : ''}">${esc(s.name)}</span>`).join('');
  const by = t.by.map(r => (C.roles[r] || {}).name).filter(Boolean).join('、');
  const html = `<div class="jt"><b>#${t.id} ${t.size}</b> · ${esc(C.ui.journey)}<button class="ghost" data-act="unfollow">${esc(C.ui.followOff)}</button></div><div class="cols">${cols}</div><div class="meta">${esc(C.ui.ticketNow)}：${esc(whereOf(t))}　${esc(C.ui.ticketBy)}：${esc(by)}</div>`;
  if (html !== journeyHTML) { journeyHTML = html; el.innerHTML = html; }
  el.classList.add('show');
}

// ---------- 导览 ----------
function focusRect(key) {
  const [k, id] = key.split(':');
  if (k === 'zone') { const rs = ROOMS.filter(r => r.zone === id); return { x0: Math.min(...rs.map(r => r.x0)), y0: Math.min(...rs.map(r => r.y0)), x1: Math.max(...rs.map(r => r.x1)), y1: Math.max(...rs.map(r => r.y1)) }; }
  if (k === 'role') { const a = SIM.A[id === 'bugbot' ? 'bot1' : id]; return { x0: a.x - 3, y0: a.y - 3, x1: a.x + 3, y1: a.y + 2, actor: a.id }; }
  if (k === 'tray') { const p = L.human.trays[id]; return { x0: p.x - 1.4, y0: p.y - 1.6, x1: p.x + 1.4, y1: p.y + 1.3 }; }
  if (k === 'hud') return { hud: true };
  // 台子：先框它所在的房间（画面细化时改成框这张台子）
  if (k === 'station') { const r = stationRect(id); if (r) return r; const s = C.stations[id]; return s ? focusRect('zone:' + s.where) : fullRect(); }
  // 验收迭代：单子在人的工位和工位列之间来回，两头一起框住
  if (k === 'flow' && id === 'iterate') { const a = focusRect('zone:slot'), p = L.human.pen; return { x0: Math.min(a.x0, p.x0), y0: Math.min(a.y0, p.y0), x1: Math.max(a.x1, p.x1), y1: Math.max(a.y1, p.y1) }; }
  return fullRect();                                                         // 不认得的种类：退回全楼，不让导览断掉
}
// 导览讲到某张台子时框住这张台子（带一圈余量）
function stationRect(id) {
  const pad = (o, m = 1.2) => ({ x0: o.x0 - m, y0: o.y0 - m, x1: o.x1 + m, y1: o.y1 + m });
  const wt = L.queue.wt.map(w => w.desk), pt = (p, m) => ({ x0: p.x - m, y0: p.y - m, x1: p.x + m, y1: p.y + m });
  const R0 = { worktree: { x0: Math.min(...wt.map(d => d.x0)), y0: wt[0].y0, x1: Math.max(...wt.map(d => d.x1), ART.on ? ART_WT_EXTRA[1].x : 0), y1: wt[0].y1 + 1.2 },   // 第二版：长桌右端外侧还站着多出来的人 picktable: L.plan.picktable, devshelf: L.dock.shelf, build: L.dock.build,
    calendar: { x0: L.dock.calendar.x0, y0: 20, x1: L.dock.calendar.x1, y1: 21 }, aireview: { x0: L.dock.ai.x0, y0: L.dock.ai.y0, x1: L.dock.bins.left.x + 0.4, y1: L.dock.aiFix.y },
    desk: L.slots[0].desk, headset: pt(L.slots[0].pad, 1) };
  if (R0[id]) return pad(R0[id]);
  if (L.lab.stations[id]) return pad(L.lab.stations[id]);
  return null;
}
function fullRect() { return { x0: BOUNDS.x0, y0: BOUNDS.y0, x1: BOUNDS.x1, y1: BOUNDS.y1 }; }
function camFor(r, pad = 2) { const w = r.x1 - r.x0 + pad * 2, h = (r.y1 - r.y0 + pad * 2) * YS + 2; const k = Math.min(W / w, (H - 140) / h, 46); return { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 * YS - 0.7, k }; }
function focusZoneKey(zone) { camTarget = camFor(focusRect('zone:' + zone)); }
function tourGo(i) {
  const n = C.tour.length; if (i < 0 || i >= n) return;
  tourI = i; const s = C.tour[i]; VIEW.focus = focusRect(s.focus); VIEW.iterHL = s.focus === 'flow:iterate';
  follow(null);
  $('dash').classList.toggle('focus', !!VIEW.focus.hud);
  camTarget = VIEW.focus.hud ? fitAll() : camFor(VIEW.focus, s.focus.startsWith('zone') ? 1.5 : 3);
  const dots = C.tour.map((_, j) => `<i class="${j === i ? 'on' : j < i ? 'past' : ''}"></i>`).join('');
  $('tour').innerHTML = `<button class="ghost" data-act="tour:-1" ${i ? '' : 'disabled'}>◀ ${esc(C.ui.prev)}</button><div class="tmain"><div class="tt">${esc(C.ui.tourStep.replace('{i}', i + 1).replace('{n}', n))} · <b>${esc(s.title)}</b><span class="dots">${dots}</span></div><p>${esc(s.text)}</p>${s.try ? `<p class="try">💡 ${esc(C.ui.cardTry)}：${esc(s.try)}</p>` : ''}</div><button data-act="tour:1" ${i < n - 1 ? '' : 'disabled'}>${esc(C.ui.next)} ▶</button><button class="ghost" data-act="tourExit">${esc(C.ui.tourExit)}</button>`;
  $('tour').classList.add('show');
}
function tourEnd() { tourI = -1; VIEW.focus = null; VIEW.iterHL = false; $('dash').classList.remove('focus'); $('tour').classList.remove('show'); camTarget = fitAll(); }

// ---------- 概念卡 ----------
function openConcepts(id) {
  const html = C.concepts.map(c => `<div class="concept ${c.id === id ? 'hl' : ''}" id="cc-${c.id}"><h3>${esc(c.term)}</h3><p>${esc(c.plain)}</p><p class="here"><b>${esc(C.ui.conceptHere)}</b> ${esc(c.here)}</p><div>${c.see.map(z => `<button class="chip" data-act="see:${z}">${esc(C.ui.seeWhere)} · ${esc(C.zones[z].name)}</button>`).join('')}</div></div>`).join('');
  const simp = `<div class="concept simp"><h3>${esc(C.ui.simplified)}</h3><p>${esc(C.meta.timeNote)}</p><ul>${C.meta.simplified.map(s => `<li>${esc(s)}</li>`).join('')}</ul><p class="cr">${esc(C.meta.credits)}</p></div>`;
  $('conceptsBody').innerHTML = `<div class="ch"><b>${esc(C.ui.concepts)}</b><button class="ghost" data-act="closeConcepts">${esc(C.ui.close)}</button></div><div class="grid">${html}${simp}</div>`;
  $('concepts').classList.add('show');
  if (id) setTimeout(() => { const e = $('cc-' + id); if (e) e.scrollIntoView({ block: 'nearest' }); }, 30);
}
function closeConcepts() { $('concepts').classList.remove('show'); }

// ---------- 镜头 ----------
function fitAll() { return fitView(W, H); }
function updateCam() {
  if (!camTarget) return;
  let tx = camTarget.x, ty = camTarget.y;
  if (camTarget.follow) { const t = SIM.S.tickets.find(x => x.id === camTarget.follow); if (!t) { camTarget = null; return; } tx = t.x; ty = t.y * YS - t.z * ZS; }
  cam.x += (tx - cam.x) * 0.12; cam.y += (ty - cam.y) * 0.12; cam.k += (camTarget.k - cam.k) * 0.12;
  if (!camTarget.follow && Math.abs(tx - cam.x) < 0.01 && Math.abs(ty - cam.y) < 0.01 && Math.abs(camTarget.k - cam.k) < 0.05) { Object.assign(cam, { x: tx, y: ty, k: camTarget.k }); camTarget = null; }
}
function pickAt(sx, sy) {
  let best = null;
  for (let i = HITS.length - 1; i >= 0; i--) { const h = HITS[i], [x, y, w, hh] = h.r; if (sx >= Math.min(x, x + w) && sx <= Math.max(x, x + w) && sy >= y && sy <= y + hh && (!best || h.pri > best.pri)) best = h; }
  return best;
}
function onPick(h) {
  if (!h) return select(null);
  if (h.kind === 'ticket') return follow(h.id);
  if (h.kind === 'egg') eggPick(h.id);                                     // 彩蛋：点鲸娘抽一句
  if (h.kind === 'actor') eggTapActor(h.id);                               // 彩蛋：接着再点同一个人，选中气泡换成他的梗
  if (h.kind === 'check') { select({ kind: 'actor', id: h.id }); const a = SIM.A[h.id]; if (a && a.checkId) openReport(a.checkId); return; }
  select({ kind: h.kind, id: h.id });
}
function initInput(cv) {
  let drag = null;
  cv.addEventListener('mousedown', e => { drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false }; });
  window.addEventListener('mousemove', e => {
    if (!drag) { if (e.target === cv) { const h = pickAt(e.offsetX, e.offsetY); cv.style.cursor = h && h.pri > 0 ? 'pointer' : 'grab'; } return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) { drag.moved = true; camTarget = null; }
    if (drag.moved) { cam.x = drag.cx - dx / cam.k; cam.y = drag.cy - dy / cam.k; }
  });
  window.addEventListener('mouseup', e => { if (drag && !drag.moved && e.target === cv && !(window.__FT && window.__FT.noPick)) onPick(pickAt(e.offsetX, e.offsetY)); drag = null; });
  cv.addEventListener('wheel', e => {
    e.preventDefault(); if (camTarget && !camTarget.follow) camTarget = null;
    const wx = (e.offsetX - W / 2) / cam.k + cam.x, wy = (e.offsetY - H / 2) / cam.k + cam.y;
    const k = Math.max(fitAll().k * 0.8, Math.min(90, cam.k * Math.exp(-e.deltaY * 0.0015)));
    cam.x = wx - (e.offsetX - W / 2) / k; cam.y = wy - (e.offsetY - H / 2) / k; cam.k = k;
    if (camTarget && camTarget.follow) camTarget.k = k;
  }, { passive: false });
  cv.addEventListener('dblclick', e => { if (window.__FT && window.__FT.noPick) return; const [x, y] = unproject(e.offsetX, e.offsetY); const r = roomAt(x, y); if (r) camTarget = camFor(r, 1); });
  window.addEventListener('keydown', e => {
    if (e.key === '0') { follow(null); camTarget = fitAll(); }
    if (e.key === 'Escape') { follow(null); select(null); closeConcepts(); closeReport(); }
  });
}
function drawFocus() {
  const f = VIEW.focus; if (!f) return;
  if (f.hud) { ctx.save(); ctx.fillStyle = 'rgba(40,32,50,.32)'; ctx.fillRect(0, 0, W, H); ctx.restore(); return; }
  const a = f.actor ? SIM.A[f.actor] : null;
  const r = a ? { x0: a.x - 1.2, y0: a.y - 0.6, x1: a.x + 1.2, y1: a.y + 0.6 } : f;
  const p0 = project(r.x0, r.y0, a ? 2.8 : 2.4), p1 = project(r.x1, r.y1, 0), hole = [p0[0], p0[1], p1[0] - p0[0], p1[1] - p0[1]];
  ctx.save(); ctx.fillStyle = 'rgba(40,32,50,.32)'; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.roundRect(hole[0], hole[1], hole[2], hole[3], 12); ctx.fill('evenodd');
  ctx.strokeStyle = '#ffd95a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(hole[0], hole[1], hole[2], hole[3], 12); ctx.stroke(); ctx.restore();
}
function drawSelBubble() {
  const s = VIEW.sel; if (!s || s.kind !== 'actor') return;
  const a = SIM.A[s.id]; if (!a || (a.role === 'human' && !SIM.S.humanOn)) return;
  const r = roleInfo(a), q = actorXY(a), [sx, sy] = project(q.x, q.y, headTop(a) + 0.7);
  bubble(sx, sy, actorName(a) + ' · ' + nowOf(a), eggTapBody(a.id) || r.say);   // 彩蛋：第二下起换成梗（彩蛋关着恒为 null）
}
function drawTourBubble() {
  if (tourI < 0 || !VIEW.focus || !VIEW.focus.actor) return;
  const a = SIM.A[VIEW.focus.actor]; const r = roleInfo(a), [sx, sy] = project(a.x, a.y, headTop(a) + 0.7);
  bubble(sx, sy, r.name, r.say);
}

// ---------- 主循环 ----------
function resize(cv) {
  const dpr = window.devicePixelRatio || 1, top = $('top').getBoundingClientRect().height;
  W = document.documentElement.clientWidth; H = Math.max(200, window.innerHeight - top);
  cv.style.width = W + 'px'; cv.style.height = H + 'px'; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function main() {
  const cv = $('cv'); ctx = cv.getContext('2d');
  SIM = createSim({ seed: (Date.now() % 100000) + 1, auto: true, firstAuto: 4, content: C, logCap: 3000, keepDone: 60, ...(ART.on ? { params: { drone: DRONE } } : {}) });   // 第二版：远距离的单子由无人机送（第一版、?art=off 不给）   // 页面可能挂很久：日志只留最近 3000 条
  rerollHuman();
  if (/[?&]debug=1/.test(location.search)) window.__FT = { SIM, HITS, VIEW, onPick, tourGo, tourEnd, cam, openReport, fitAll, drawWorld, props, refreshCard, ART, DR, EGG };
  initUI(); resize(cv); Object.assign(cam, fitAll()); initInput(cv);
  NOW = performance.now() / 1000; eggInit();                               // 彩蛋层（?egg=off、第一版、?art=off 都不开）
  let full = true;
  window.addEventListener('resize', () => { full = !camTarget && Math.abs(cam.k - fitAll().k) < 0.6; resize(cv); if (full) Object.assign(cam, fitAll()); });
  SIM.spawn('S', 0); SIM.spawn('M', 2);
  let last = performance.now(), tCard = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now; NOW = now / 1000;
    if (!paused) SIM.step(dt * speed, dt);                                     // 第二个数是真实秒数：自动用重置卡不随倍速变
    updateCam(); eggTick();
    drawWorld(); drawFocus(); drawSelBubble(); drawTourBubble();
    if (now - tCard > 300) { tCard = now; $('hint').style.display = (tourI >= 0 || VIEW.follow) ? 'none' : ''; refreshCard(false); syncStats(); renderJourney(); syncTop(); syncDash(); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
window.addEventListener('DOMContentLoaded', () => artLoad(main));           // 第二版先等贴图到齐（第一版没有贴图，直接开跑）
