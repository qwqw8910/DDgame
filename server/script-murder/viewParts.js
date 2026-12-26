'use strict';

// 劇本殺 — 視圖的零件：一張線索卡、一本手冊要送哪些欄位（玩家視圖 view.js 與主持人 gmPanel.js 共用）

// kind：文件種類（決定前端用哪種版型），head／rows／hand：版型用的結構化內容（見 docs/script-murder-spec.md 第 3 節）
function clueCard(c) {
  return {
    id: c.id, title: c.title, kind: c.kind ?? 'object', head: c.head ?? null, text: c.text,
    rows: c.rows ?? null, hand: c.hand ?? null, image: c.image ?? null, location: c.location ?? null, deepOf: c.deepOf ?? null,
  };
}

/** @param {number} upToAct 必說解鎖到第幾幕 */
function bookFor(role, upToAct) {
  const b = role.book;
  const mustSay = {};
  for (const [k, lines] of Object.entries(b.mustSay ?? {})) if (Number(k) <= upToAct) mustSay[k] = lines;
  return {
    intro: b.intro, secret: b.secret ?? [], knowledge: b.knowledge ?? [], ability: b.ability ?? [], memory: b.memory ?? [],
    advice: b.advice ?? [], goal: [].concat(b.goal ?? []), dig: b.dig ?? [], smear: b.smear ?? [], mustSay, // goal 一律給陣列，一個元素一段
    hints: b.hints ?? {}, // 手冊各段註解覆寫（見前端 data/bookHints.js）
  };
}

module.exports = { clueCard, bookFor };
