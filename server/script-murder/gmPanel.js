'use strict';

// ================================================================
//  劇本殺 — 主持人視角（view.gm）：所有手冊、線索、真相與每個人的進度
//
//  只能由 view.js 在「看的人就是主持人」時放進視圖，內容等於整本劇本。
//  階段投票、最終投票只給「投了沒」，不給投給誰：畫面上答應過玩家不公開。
// ================================================================

const E = require('./engine');
const { clueCard, bookFor } = require('./viewParts');

// 這個人在目前的投票步驟投了沒；不是投票時是 null
function votedState(game, pid) {
  if (game.phase === 'vote') return !!game.votes[pid];
  if (game.phase === 'act' && game.step === 'poll') return !!game.polls[game.actIndex]?.[pid];
  return null;
}

// 線索最早在第幾幕出現（地點比較晚開放時以地點為準）
function openActOf(script, c) {
  const loc = (script.locations ?? []).find(l => l.id === c.location);
  return Math.max(c.act, loc?.fromAct ?? 0);
}

function buildGmPanel(game) {
  const script = E.scriptOf(game);
  return {
    hiddenKiller: !!script.hiddenKiller, // 兇手一開始不知道自己是兇手
    roles: script.roles.map((r) => {
      const pid = game.playerOf[r.id];
      return {
        roleId: r.id, playerId: pid, faction: r.faction, book: bookFor(r, Infinity),
        points: game.points[pid] ?? 0, pointsMax: E.pointsMax(game, pid), voted: votedState(game, pid),
      };
    }),
    // owner／out：誰拿著、是否已經出現；prop：主持公布的道具；privateTo：直接發給哪個角色
    clues: script.clues.map((c) => {
      const st = game.clues[c.id];
      return {
        ...clueCard(c), act: openActOf(script, c), prop: !!c.public, privateTo: c.privateTo ?? null,
        out: !!st, owner: st?.owner ?? null, public: !!st?.public,
      };
    }),
    truth: { narration: script.truth?.narration ?? [], notes: script.truth?.notes ?? [], timeline: script.truth?.timeline ?? [] },
  };
}

module.exports = { buildGmPanel };
