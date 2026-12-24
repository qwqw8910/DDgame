'use strict';

// 劇本殺引擎 — 狀態的形狀與查詢（其他引擎檔都只依賴這一支）

const { GameError } = require('../../lib/gameError');
const S = require('../scripts');

function createGame() {
  return {
    phase: 'lobby',
    scriptId: S.DEFAULT_SCRIPT_ID,
    lobbyBots: [],     // 大廳裡已入座的電腦玩家 id（測試用），開局時跟真人一起分配角色
    gameNo: 0,
    gmId: null,        // 主持人（房主選擇不參加時）的 playerId：不佔座位、沒有角色；換局保留
    ...emptyRound(),
  };
}

function emptyRound() {
  return {
    bots: [],          // 電腦玩家的 playerId（沒有連線，不算在「全員準備」裡）
    roleOf: {},        // playerId → roleId
    playerOf: {},      // roleId → playerId
    actIndex: -1,
    step: null,
    endsAt: null,
    brief: [],         // 本幕 brief 的項目：{ kind: 'narration' } | { kind: 'clue', clueId } | { kind: 'speak', playerId, roleId }
    briefIdx: -1,      // 目前進行到第幾項
    ready: {},         // playerId → true（本步驟）
    points: {},        // playerId → 剩餘搜證點
    clues: {},         // clueId → { owner: playerId|null, public: bool, act }
    polls: {},         // actIndex → { playerId: roleId }
    votes: {},         // playerId → roleId（最終投票）
    result: null,      // reveal 時：{ winner, tally, accused }
  };
}

const scriptOf = game => S.getScript(game.scriptId);

const roleDef = (game, roleId) => scriptOf(game).roles.find(r => r.id === roleId) ?? null;
const roleOfPlayer = (game, pid) => roleDef(game, game.roleOf[pid]);
const isPlayer = (game, pid) => !!game.roleOf[pid];
const currentAct = game => (game.actIndex >= 0 ? scriptOf(game).acts[game.actIndex] : null);

// 這一幕的搜證點上限（每幕重置成這個數）
function pointsMax(game, pid) {
  const act = currentAct(game);
  return act?.search ? (act.searchPoints ?? 2) + (roleOfPlayer(game, pid)?.searchBonus ?? 0) : 0;
}

const briefItem = game => (game.phase === 'act' && game.step === 'brief' ? game.brief[game.briefIdx] ?? null : null);

const clueDef = (game, id) => scriptOf(game).clues.find(c => c.id === id) ?? null;
const locationDef = (game, id) => (scriptOf(game).locations ?? []).find(l => l.id === id) ?? null;

module.exports = {
  GameError, createGame, emptyRound, scriptOf, roleDef, roleOfPlayer, isPlayer, currentAct,
  pointsMax, briefItem, clueDef, locationDef,
};
