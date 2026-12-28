'use strict';

// 劇本殺引擎 — 劇情與必說（brief）的項目：旁白 → 逐一公布道具 → 輪流發言（每一幕都由偵探先開場，其他人依角色順序）
// 這裡只管「有哪些項目、進到第幾項」；項目走完要換步驟由 flow.js 處理。

const { scriptOf } = require('./state');

function buildBrief(game, act, index) {
  const script = scriptOf(game);
  const items = [];
  // 序幕旁白在讀手冊前就看過了（見 publicScript 的 opening），這裡從公布道具（有的話）和自我介紹開始
  if (index > 0 && act.narration?.length) items.push({ kind: 'narration' });
  for (const c of script.clues) {
    if (c.act === index && c.public && !game.clues[c.id]) items.push({ kind: 'clue', clueId: c.id });
  }
  // 偵探主持問話：序幕先介紹自己再請大家介紹，之後每一幕先說出題目，所以都排第一個
  const isDetective = r => r.faction === 'detective';
  for (const r of [...script.roles.filter(isDetective), ...script.roles.filter(r => !isDetective(r))]) {
    const pid = game.playerOf[r.id];
    if (pid) items.push({ kind: 'speak', playerId: pid, roleId: r.id });
  }
  return items;
}

function enterBriefItem(game, i, now) {
  game.briefIdx = i;
  game.ready = {};
  const it = game.brief[i];
  if (it.kind === 'clue') game.clues[it.clueId] = { owner: null, public: true, act: game.actIndex };
  game.endsAt = null; // 房主控制，不倒數
  void now;
}

// brief 結束前，把還沒公布的道具補公開（房主跳過時也不會漏）
function flushBriefClues(game) {
  for (const it of game.brief) {
    if (it.kind === 'clue' && !game.clues[it.clueId]) game.clues[it.clueId] = { owner: null, public: true, act: game.actIndex };
  }
}

module.exports = { buildBrief, enterBriefItem, flushBriefClues };
