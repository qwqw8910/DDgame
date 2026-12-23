'use strict';

// ================================================================
//  劇本殺 — 遊戲狀態機（純邏輯，不碰 socket）
//
//  lobby ─start─▶ reading ─▶ act[0..N]（brief → search → discuss → poll）─▶ vote ─▶ reveal
//
//  時間一律由呼叫端傳入 now（毫秒），方便測試。計時器由 index.js 依 game.endsAt 排程，
//  到點呼叫 advance()。「全員準備」的判斷只算在線玩家，由 index.js 傳入 onlineIds。
// ================================================================

const P = require('../protocol/script-murder.json');
const S = require('./scripts');

class GameError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function createGame() {
  return {
    phase: 'lobby',
    scriptId: S.DEFAULT_SCRIPT_ID,
    lobbyBots: [],     // 大廳裡已入座的電腦玩家 id（測試用），開局時跟真人一起分配角色
    gameNo: 0,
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
    ready: {},         // playerId → true（本步驟）
    points: {},        // playerId → 剩餘搜證點
    clues: {},         // clueId → { owner: playerId|null, public: bool, act }
    polls: {},         // actIndex → { playerId: roleId }
    votes: {},         // playerId → roleId（最終投票）
    result: null,      // reveal 時：{ winner, tally, accused }
  };
}

const scriptOf = game => S.getScript(game.scriptId);

function selectScript(game, scriptId) {
  if (game.phase !== 'lobby') throw new GameError('BAD_PHASE', '遊戲開始後不能換劇本');
  if (!S.getScript(scriptId)) throw new GameError('NO_SCRIPT', '找不到這本劇本');
  game.scriptId = scriptId;
}

function shuffle(arr, rng) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function startGame(game, playerIds, now = Date.now(), rng = Math.random, botIds = []) {
  if (game.phase !== 'lobby') throw new GameError('BAD_PHASE', '遊戲已經開始了');
  const script = scriptOf(game);
  const need = script.roles.length;
  if (playerIds.length + botIds.length !== need) {
    throw new GameError('PLAYER_COUNT', `這本劇本需要 ${need} 人，目前 ${playerIds.length + botIds.length} 人`);
  }
  Object.assign(game, emptyRound());
  game.bots = [...botIds];
  playerIds = [...playerIds, ...botIds];
  const roles = shuffle(script.roles.map(r => r.id), rng);
  playerIds.forEach((pid, i) => {
    game.roleOf[pid] = roles[i];
    game.playerOf[roles[i]] = pid;
  });
  game.gameNo += 1;
  game.phase = 'reading';
  game.ready = {};
  game.endsAt = null;
  void now;
}

// 大廳的電腦玩家：設成 count 位（上限 = 劇本人數 − 真人數）。id 固定 bot-1、bot-2…
function setLobbyBots(game, count, humanCount) {
  if (game.phase !== 'lobby') throw new GameError('BAD_PHASE', '遊戲開始後不能改電腦玩家');
  const max = Math.max(0, scriptOf(game).roles.length - humanCount);
  const n = Math.min(max, Math.max(0, Math.floor(Number(count)) || 0));
  game.lobbyBots = Array.from({ length: n }, (_, i) => `bot-${i + 1}`);
  return game.lobbyBots;
}

// 換劇本或有人入座後，電腦超出空位就從後面拿掉
function trimLobbyBots(game, humanCount) {
  return setLobbyBots(game, game.lobbyBots.length, humanCount);
}

const roleDef = (game, roleId) => scriptOf(game).roles.find(r => r.id === roleId) ?? null;
const roleOfPlayer = (game, pid) => roleDef(game, game.roleOf[pid]);
const isPlayer = (game, pid) => !!game.roleOf[pid];
const currentAct = game => (game.actIndex >= 0 ? scriptOf(game).acts[game.actIndex] : null);

function stepsOf(act) {
  return P.steps.filter(s => (s === 'search' ? !!act.search : s === 'poll' ? !!act.poll : true));
}

function stepDuration(act, step) {
  if (step === 'search') return act.searchSec ?? 300;
  if (step === 'discuss') return act.discussSec ?? 600;
  if (step === 'poll') return P.pollSec;
  return null;
}

function enterStep(game, step, now) {
  game.step = step;
  game.ready = {};
  const sec = stepDuration(currentAct(game), step);
  game.endsAt = sec ? now + sec * 1000 : null;
}

function enterAct(game, index, now) {
  const script = scriptOf(game);
  game.phase = 'act';
  game.actIndex = index;
  const act = script.acts[index];
  // 搜證點每幕重置
  for (const pid of Object.keys(game.roleOf)) {
    game.points[pid] = act.search ? (act.searchPoints ?? 2) + (roleOfPlayer(game, pid).searchBonus ?? 0) : 0;
  }
  // 本幕直接公開、直接私發的線索
  for (const c of script.clues) {
    if (c.act !== index || game.clues[c.id]) continue;
    if (c.public) game.clues[c.id] = { owner: null, public: true, act: index };
    else if (c.privateTo) game.clues[c.id] = { owner: game.playerOf[c.privateTo] ?? null, public: false, act: index };
  }
  enterStep(game, 'brief', now);
}

function enterVote(game, now) {
  game.phase = 'vote';
  game.step = null;
  game.ready = {};
  game.votes = {};
  game.endsAt = now + P.voteSec * 1000;
}

// 結算：加權計票；最高票唯一且是兇手 → 好人勝，其餘（含平票）依 finalVote.tie
function finish(game) {
  const script = scriptOf(game);
  const tally = {};
  for (const [pid, roleId] of Object.entries(game.votes)) {
    const w = roleOfPlayer(game, pid)?.voteWeight ?? 1;
    tally[roleId] = (tally[roleId] ?? 0) + w;
  }
  const max = Math.max(0, ...Object.values(tally));
  const top = Object.keys(tally).filter(r => tally[r] === max && max > 0);
  const killer = script.roles.find(r => r.faction === 'killer');
  const accused = top.length === 1 ? top[0] : null;
  const goodWins = accused === killer.id;
  game.phase = 'reveal';
  game.step = null;
  game.endsAt = null;
  game.ready = {};
  game.result = {
    winner: goodWins ? 'good' : 'killer',
    tally,
    accused,
    tie: top.length > 1,
    killerRoleId: killer.id,
  };
}

function winnerIds(game) {
  if (!game.result) return [];
  const wantKiller = game.result.winner === 'killer';
  return Object.entries(game.roleOf)
    .filter(([pid]) => (roleOfPlayer(game, pid).faction === 'killer') === wantKiller)
    .map(([pid]) => pid);
}

// 進到下一步（計時到、全員準備、房主強制）
function advance(game, now = Date.now()) {
  const script = scriptOf(game);
  if (game.phase === 'reading') return enterAct(game, 0, now);
  if (game.phase === 'act') {
    const steps = stepsOf(currentAct(game));
    const i = steps.indexOf(game.step);
    if (i >= 0 && i < steps.length - 1) return enterStep(game, steps[i + 1], now);
    if (game.actIndex < script.acts.length - 1) return enterAct(game, game.actIndex + 1, now);
    return enterVote(game, now);
  }
  if (game.phase === 'vote') return finish(game);
  throw new GameError('BAD_PHASE', '現在不能進到下一步');
}

function extend(game, now = Date.now()) {
  if (game.phase !== 'act' || !['search', 'discuss'].includes(game.step) || !game.endsAt) {
    throw new GameError('BAD_PHASE', '現在不能延長時間');
  }
  game.endsAt = Math.max(game.endsAt, now) + P.extendSec * 1000;
}

function setReady(game, pid, ready) {
  if (!isPlayer(game, pid)) throw new GameError('NOT_PLAYER', '只有玩家可以這樣做');
  if (!['reading', 'act'].includes(game.phase)) throw new GameError('BAD_PHASE', '現在不用按準備');
  if (ready) game.ready[pid] = true;
  else delete game.ready[pid];
}

// 在線玩家都準備好了嗎？（沒有在線玩家時不算）
function allReady(game, onlineIds) {
  const online = onlineIds.filter(id => isPlayer(game, id));
  return online.length > 0 && online.every(id => game.ready[id]);
}

// ── 搜證 ─────────────────────────────────────────────────────
function requireSearch(game, pid) {
  if (!isPlayer(game, pid)) throw new GameError('NOT_PLAYER', '只有玩家可以搜證');
  if (game.phase !== 'act' || game.step !== 'search') throw new GameError('BAD_PHASE', '現在不是搜證時間');
  if ((game.points[pid] ?? 0) <= 0) throw new GameError('NO_POINTS', '這一幕的搜證點數用完了');
}

const clueDef = (game, id) => scriptOf(game).clues.find(c => c.id === id) ?? null;
const locationDef = (game, id) => (scriptOf(game).locations ?? []).find(l => l.id === id) ?? null;

// 卡片在這一幕能不能被翻（地點開放、幕次到了、不是深入卡、還沒被拿走）
function isSearchable(game, c) {
  if (!c.location || c.deepOf || c.public || c.privateTo) return false;
  if (c.act > game.actIndex) return false;
  const loc = locationDef(game, c.location);
  return (loc?.fromAct ?? 0) <= game.actIndex;
}

function searchClue(game, pid, clueId) {
  requireSearch(game, pid);
  const c = clueDef(game, clueId);
  if (!c || !isSearchable(game, c)) throw new GameError('NO_CLUE', '這裡現在查不到東西');
  if (game.clues[c.id]) throw new GameError('TAKEN', '這張線索已經被別人拿走了');
  game.clues[c.id] = { owner: pid, public: false, act: game.actIndex };
  game.points[pid] -= 1;
  return c.id;
}

const canSee = (game, pid, clueId) => {
  const st = game.clues[clueId];
  return !!st && (st.public || st.owner === pid);
};

function deepClue(game, pid, parentId) {
  requireSearch(game, pid);
  if (!canSee(game, pid, parentId)) throw new GameError('NO_CLUE', '要先拿到這張線索，或等它被公開，才能深入調查');
  const child = scriptOf(game).clues.find(c => c.deepOf === parentId);
  if (!child) throw new GameError('NO_DEEP', '這裡沒有更多可以查的了');
  if (game.clues[child.id]) throw new GameError('TAKEN', '已經有人深入調查過了');
  if (child.act > game.actIndex) throw new GameError('TOO_EARLY', '現在還查不出更多東西，之後的幕次再試試');
  game.clues[child.id] = { owner: pid, public: false, act: game.actIndex };
  game.points[pid] -= 1;
  return child.id;
}

function revealClue(game, pid, clueId) {
  const st = game.clues[clueId];
  if (!st || st.owner !== pid) throw new GameError('NOT_OWNER', '只有持有者可以公開這張線索');
  if (st.public) throw new GameError('ALREADY_PUBLIC', '這張線索已經公開了');
  if (!['act', 'vote'].includes(game.phase)) throw new GameError('BAD_PHASE', '現在不能公開線索');
  st.public = true;
}

// ── 投票 ─────────────────────────────────────────────────────
function requireSuspect(game, roleId) {
  const r = roleDef(game, roleId);
  if (!r || !r.suspect) throw new GameError('BAD_TARGET', '只能投給嫌疑人');
}

function castPoll(game, pid, roleId) {
  if (!isPlayer(game, pid)) throw new GameError('NOT_PLAYER', '只有玩家可以投票');
  if (game.phase !== 'act' || game.step !== 'poll') throw new GameError('BAD_PHASE', '現在不是階段投票');
  requireSuspect(game, roleId);
  (game.polls[game.actIndex] ??= {})[pid] = roleId;
}

function castVote(game, pid, roleId) {
  if (!isPlayer(game, pid)) throw new GameError('NOT_PLAYER', '只有玩家可以投票');
  if (game.phase !== 'vote') throw new GameError('BAD_PHASE', '現在不是最終投票');
  requireSuspect(game, roleId);
  game.votes[pid] = roleId;
}

// 階段投票／最終投票：在線玩家都投了嗎？
function allVoted(game, onlineIds, ballots) {
  const online = onlineIds.filter(id => isPlayer(game, id));
  return online.length > 0 && online.every(id => ballots?.[id]);
}

function resetToLobby(game) {
  Object.assign(game, { phase: 'lobby' }, emptyRound());
}

module.exports = {
  GameError, createGame, selectScript, startGame, advance, extend, setReady, allReady,
  searchClue, deepClue, revealClue, castPoll, castVote, allVoted, finish, winnerIds,
  resetToLobby, setLobbyBots, trimLobbyBots, scriptOf, roleDef, roleOfPlayer, isPlayer, currentAct, stepsOf, isSearchable, canSee,
};
