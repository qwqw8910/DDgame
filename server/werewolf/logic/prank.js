'use strict';

// 狼人殺遊戲邏輯：搗亂者：補台詞與表態

const { GameError } = require('../../lib/gameError');
const { PRANK_POOL } = require('./rules');
const { seatOf, currentSpeakerId } = require('./seats');

// 發牌時間到：搗亂者沒指定就隨機補一個
function ensurePrank(game, rng) {
  const p = game.seats.find(s => s.role === 'prankster');
  if (!p || game.prank) return;
  const others = game.seats.filter(s => s.id !== p.id && !s.left);
  if (!others.length) return;
  game.prank = {
    prankId: p.id,
    targetId: others[Math.floor(rng() * others.length)].id,
    text: PRANK_POOL[Math.floor(rng() * PRANK_POOL.length)],
    verdicts: [],
    verdict: null,
  };
}

// ── 搗亂者表態 ───────────────────────────────────────────────────
// 輪到被指定者發言時，搗亂者可以表態「滿意」或「不滿意」，全場會看到公告
// （「搗亂者很滿意」/「搗亂者希望你死去」）。純娛樂：不影響勝負與任何規則。
// 公告不會透露搗亂者是誰；但全場會知道目前發言的人就是被指定者（這是設計上的取捨）。
// 每個發言回合只能表態一次（公告已發出，不可撤回）；搗亂者出局後任務失效，不能再表態。
const PRANK_VERDICTS = ['happy', 'unhappy'];
const speakKey = game => `${game.round}|${game.phase}|${game.speak?.idx}`;

function prankVerdict(game, playerId, verdict) {
  if (!PRANK_VERDICTS.includes(verdict)) throw new GameError('BAD_ACTION', '請選擇滿意或不滿意');
  if (game.phase !== 'speak' && game.phase !== 'pk') throw new GameError('BAD_PHASE', '只有對方發言時才能表態');
  const pr = game.prank;
  if (!pr || pr.prankId !== playerId) throw new GameError('FORBIDDEN', '你不是搗亂者');
  const s = seatOf(game, playerId);
  if (!s || !s.alive || s.left) throw new GameError('FORBIDDEN', '你出局了，任務已經失效');
  if (currentSpeakerId(game) !== pr.targetId) throw new GameError('BAD_TARGET', '還沒輪到他發言');
  const key = speakKey(game);
  if (pr.verdict?.key === key) throw new GameError('ALREADY_ACTED', '這一輪已經表態過了');
  pr.verdict = { key, verdict, at: Date.now() };
  pr.verdicts.push({ round: game.round, phase: game.phase, verdict });
}

module.exports = {
  ensurePrank, speakKey, prankVerdict,
};
