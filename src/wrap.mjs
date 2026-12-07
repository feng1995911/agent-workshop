// 折行（纯函数，所有气泡共用：正式气泡、点人第二下、Bugbot 回群、彩蛋）。量宽度的函数从外面传进来，node --test 里用等宽假函数测。
// 规则：
//   1. 行首禁则：WRAP_HEAD 里的标点不放在行首，挂回上一行末尾（允许超出 maxW 一个字；画的时候框按实际最宽那行算）。
//      连着两个这样的标点（……、——、！」）挂不下第二个时，把上一行最后一个字带下来，和标点一起起头。
//   2. 优先在标点后断：一行放不下时往回找最多 WRAP_BACK 个字，那里有 WRAP_AFTER 里的标点，就断在它后面。
//      这样断反而多出一行时，退回只按第 1 条折。
export const WRAP_HEAD = '。，、！？；：）」』】》”’…—';
export const WRAP_AFTER = '，。！？；：、';
export const WRAP_BACK = 6;

function wrapPass(s, maxW, measure, prefer) {
  const head = ch => WRAP_HEAD.includes(ch);
  const out = []; let cur = [], hung = false;
  for (const ch of s) {
    if (!cur.length || measure(cur.join('') + ch) <= maxW) { cur.push(ch); continue; }
    if (head(ch) && !hung) { cur.push(ch); hung = true; continue; }          // 挂回上一行末尾
    let j = -1;
    if (prefer) {                                                            // 往回找标点，断在它后面（新行不能以标点起头）
      for (let k = cur.length; k >= Math.max(1, cur.length - WRAP_BACK); k--)
        if (WRAP_AFTER.includes(cur[k - 1]) && !head(k < cur.length ? cur[k] : ch)) { j = k; break; }
    }
    if (j < 0 && head(ch)) for (let k = cur.length - 1; k >= 1; k--) if (!head(cur[k])) { j = k; break; }   // 带一个字下来
    if (j > 0 && j < cur.length) { out.push(cur.slice(0, j).join('')); cur = cur.slice(j); } else { out.push(cur.join('')); cur = []; }
    cur.push(ch); hung = false;
  }
  if (cur.length) out.push(cur.join(''));
  return out;
}

export function wrapText(s, maxW, measure) {
  const a = wrapPass(String(s), maxW, measure, true), b = wrapPass(String(s), maxW, measure, false);
  return a.length > b.length ? b : a;
}
