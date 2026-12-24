'use strict';

// 找出文字裡出現、但沒登記在 name / aliases 的人物稱呼（啟發式，給測試與寫劇本時檢查用，不在載入時擋）：
//   - 三字以上的名字，去掉姓的簡稱（例：「給雅雯」裡的「雅雯」）
//   - 姓＋稱謂（例：「張經理」「李太太」）
// 回傳 [{ form, person }]，form 是沒登記的稱呼，person 是猜它指的人物名（稱謂那類無法判斷時為 null）
const TITLES = ['經理', '太太', '先生', '小姐', '專員', '代表', '主任', '老闆', '總'];
function undeclaredNameForms(s) {
  const people = [...s.roles, ...(s.victim ? [s.victim] : [])];
  const declared = new Set(people.flatMap(p => [p.name, ...(p.aliases ?? [])]));
  const text = JSON.stringify(s, (k, v) => (k === 'aliases' ? undefined : v));
  const found = new Map();
  for (const p of people) {
    if (!p.name || p.name.length < 3) continue;
    const surname = p.name[0], given = p.name.slice(1);
    // 簡稱：前面沒有姓的名字
    if (!declared.has(given) && new RegExp(`(?<!${surname})${given}`).test(text)) found.set(given, p.name);
  }
  const surnames = [...new Set(people.filter(p => p.name?.length >= 2).map(p => p.name[0]))];
  for (const m of text.matchAll(new RegExp(`[${surnames.join('')}](?:${TITLES.join('|')})`, 'g'))) {
    if (!declared.has(m[0]) && !found.has(m[0])) found.set(m[0], null);
  }
  return [...found].map(([form, person]) => ({ form, person }));
}

module.exports = { undeclaredNameForms };
