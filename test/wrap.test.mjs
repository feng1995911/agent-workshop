// 折行的规矩（src/wrap.mjs）：行首禁则、优先在标点后断；所有会进气泡的句子在 12、14、16 字宽下各折一遍。node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { wrapText, WRAP_HEAD, WRAP_AFTER } from '../src/wrap.mjs';

const content = JSON.parse(readFileSync(new URL('../src/content.zh.json', import.meta.url), 'utf8'));
// 等宽假函数：汉字和全角标点一个字宽，ASCII（字母、数字、空格）半个字宽（画布上英文本来就窄一半左右）
const mono = s => [...s].reduce((w, ch) => w + (ch.charCodeAt(0) < 0x80 ? 0.5 : 1), 0);
const lead = L => L.slice(1).filter(l => WRAP_HEAD.includes([...l][0]));
const join = L => L.join('');

test('W1 行首禁则：不放行首的标点不出现在任何一行开头，挂回上一行末尾，最多超出一个字', () => {
  for (const s of ['一二三四五六七八九十。后面', '一二三四五六七八九十！」后面', '一二三四五六七八九十……后面', '一二三四五六七八九——后面', '一二三四五六七八九十，，，，后面']) {
    for (const n of [4, 5, 6, 8, 10]) {
      const L = wrapText(s, n, mono);
      assert.deepEqual(lead(L), [], `${s} 折成 ${n} 字宽：${L.join(' / ')}`);
      assert.equal(join(L), s, '折完字丢了或多了');
      for (const l of L) assert.ok(mono(l) <= n + 1, `「${l}」超出一个字以上`);
    }
  }
  // 主程那句：16 字放满一行，句号挂在行尾，不再单独一行；窄一点就断在逗号后面
  assert.deepEqual(wrapText('我每个字都很贵，能点头的绝不打字。', 16, mono), ['我每个字都很贵，能点头的绝不打字。']);
  assert.deepEqual(wrapText('我每个字都很贵，能点头的绝不打字。', 12, mono), ['我每个字都很贵，', '能点头的绝不打字。']);
});

test('W2 一行放不下时往回找最多 6 个字，有标点就断在它后面；这样断会多出一行时退回逐字折', () => {
  assert.deepEqual(wrapText('主干合不进去？如何呢，又能怎！', 13, mono), ['主干合不进去？如何呢，', '又能怎！']);
  assert.deepEqual(wrapText('下午三点，奶茶续命，班味退散！', 13, mono), ['下午三点，奶茶续命，', '班味退散！']);
  // 标点离断点超过 6 个字：不往回找，照常逐字折
  assert.deepEqual(wrapText('一，二三四五六七八九十', 9, mono), ['一，二三四五六七八', '九十']);
  // 断在标点后面会多出一行：退回
  const s = '一二三，四五六七八九十甲乙丙丁戊己庚，辛';
  assert.ok(wrapText(s, 10, mono).length <= 2);
  // 没有可断的标点、也没有禁则标点：和逐字折一样
  assert.deepEqual(wrapText('一二三四五六七八九十', 4, mono), ['一二三四', '五六七八', '九十']);
  assert.ok([...WRAP_AFTER].every(ch => WRAP_HEAD.includes(ch)), '能在后面断的标点，也都不该放行首');
});

// 会进气泡的句子：eggs 段里画在气泡里的（鲸娘、事件、梗、对口、点人第二下），加上各角色的 say。
// 说明卡、告示、控制台、标签页、署名不进气泡（说明卡由 CSS 折行），不在这里
function bubbleLines() {
  const E = content.eggs, D = E.deepseek, fill = s => s.replace('{channel}', 'Claude 渠道').replace('{n}', '12');
  const out = [];
  D.click.forEach((x, i) => out.push([`deepseek.click[${i}]`, fill(x.text)]));
  D.idle.forEach((x, i) => out.push([`deepseek.idle[${i}]`, fill(x.text)]));
  for (const [k, v] of Object.entries(D.events)) out.push([`deepseek.events.${k}`, fill(v)]);
  out.push(['deepseek.busy', D.busy]);
  for (const [k, v] of Object.entries(E.gags)) out.push([`gags.${k}`, v]);
  for (const [k, v] of Object.entries(E.pairs)) v.forEach((s, i) => out.push([`pairs.${k}[${i}]`, s]));
  E.trio.forEach((g, j) => g.forEach((s, i) => out.push([`trio[${j}][${i}]`, s])));
  for (const [k, v] of Object.entries(E.tap)) v.forEach((s, i) => out.push([`tap.${k}[${i}]`, Array.isArray(s) ? s : fill(s), k === 'haiku']));
  const says = Object.entries(content.roles).filter(([, r]) => typeof r.say === 'string').map(([k, r]) => [`roles.${k}.say`, r.say, false, true]);
  return { eggs: out, says };
}

test('W3 所有进气泡的句子在 12、14、16 字宽下各折一遍：没有一行以禁则标点开头；彩蛋句除俳句外都不超过两行', () => {
  const { eggs, says } = bubbleLines();
  for (const k of ['tap.claude[3]', 'trio[1][2]', 'tap.codex[7]', 'tap.gemini[5]', 'deepseek.idle[6]', 'deepseek.click[20]']) assert.ok(eggs.some(([n]) => n === k), `折行没覆盖到 ${k}`);
  assert.ok(eggs.length >= 60 && says.length >= 20, `句子数不对：彩蛋 ${eggs.length}，say ${says.length}`);
  for (const n of [12, 14, 16]) {
    for (const [k, s, haiku] of eggs) {
      const L = Array.isArray(s) ? s.flatMap(l => wrapText(l, n, mono)) : wrapText(s, n, mono);
      assert.deepEqual(lead(L), [], `${k} 在 ${n} 字宽下有行以标点开头：${L.join(' / ')}`);
      if (haiku) assert.equal(L.length, 3, `${k} 俳句不是三行`);
      else assert.ok(L.length <= 2, `${k} 在 ${n} 字宽下折成了 ${L.length} 行：${L.join(' / ')}`);
    }
    // 各角色的 say 是正式介绍（27–51 字），本来就是三五行：只查行首，且不比逐字折多出行
    for (const [k, s] of says) {
      const L = wrapText(s, n, mono);
      assert.deepEqual(lead(L), [], `${k} 在 ${n} 字宽下有行以标点开头：${L.join(' / ')}`);
      assert.equal(join(L), s);
      assert.ok(L.length <= Math.ceil(mono(s) / n) + 1, `${k} 在 ${n} 字宽下行数太多：${L.length}`);
    }
  }
});

test('W4 页面里只有一份折行：world.js 的 wrap 只接上画布量宽度，eggWrap 删掉了，构建把 wrap.mjs 带上', () => {
  const rd = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  const src = ['src/world.js', 'src/eggs.js', 'src/ui.js', 'src/props.js', 'src/chars.js', 'src/draw.js', 'src/art.js', 'src/drones.js'].map(rd).join('\n');
  assert.ok(!/eggWrap/.test(src), 'eggWrap 还在');
  assert.equal((src.match(/function wrap\(/g) || []).length, 1, '折行函数不止一个');
  assert.match(rd('src/world.js'), /function wrap\(s, maxW\) \{ return wrapText\(s, maxW, t => ctx\.measureText\(t\)\.width\); \}/);
  assert.match(rd('build.mjs'), /stripModule\(rd\('wrap\.mjs'\)\)/);
  assert.match(rd('src/style.css'), /#card p,#card blockquote,#card li,#card td\{text-wrap:pretty\}/);
});
