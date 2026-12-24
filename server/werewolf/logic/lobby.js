'use strict';

// 狼人殺遊戲邏輯：大廳：設定、重置、角色外觀、測試機器人

const { GameError } = require('../../lib/gameError');
const { BOARD_SIZES, SPEAK_CHOICES, NIGHT_STEP_CHOICES, WIN_MODES, THROW_MODES } = require('./rules');

// ── 設定 / 大廳 ─────────────────────────────────────────────────
function normalizeSettings(s = {}) {
  return {
    winMode: WIN_MODES.includes(s.winMode) ? s.winMode : 'auto',
    speakSeconds: SPEAK_CHOICES.includes(Number(s.speakSeconds)) ? Number(s.speakSeconds) : 90,
    nightStepSeconds: NIGHT_STEP_CHOICES.includes(Number(s.nightStepSeconds)) ? Number(s.nightStepSeconds) : 15,
    deadSeeAll: !!s.deadSeeAll,
    // 傳統狼人殺沒有文字頻道，狼人只靠提名標記（與 3D 手勢）協調；房主可開啟
    wolfChat: !!s.wolfChat,
    // 3D 營火的「丟東西」：房主可整場關閉，或只禁止丟正在發言的人（大廳不受限）
    throwMode: THROW_MODES.includes(s.throwMode) ? s.throwMode : 'all',
  };
}

function createLobby(settings = {}) {
  return {
    phase: 'lobby',
    settings: normalizeSettings(settings),
    gameNo: 0,
    bots: [],          // 測試用機器人（只存在大廳，開局時併入 seats）
    looks: {},         // playerId → { animal, color }：角色外觀；不在 blankGame，所以 resetToLobby 後保留
    ...blankGame(),
  };
}

function blankGame() {
  return {
    seats: [],         // [{ id, nickname, seatNo, role, alive, left, bot, cause, diedRound, confirmed }]
    board: null,
    winMode: 'edge',
    round: 0,          // 第幾夜 / 第幾天（入夜時 +1）
    endsAt: null,
    night: null,
    actorId: null,     // lastwords / hunter 的行動者
    speak: null,       // { kind:'speak'|'pk', order:[ids], idx }
    vote: null,        // { round:1|2, candidates:null|[ids], votes:{voterId:targetId|'abstain'} }
    dawn: null,        // { deaths:[{ id, cause }] }
    lastVote: null,    // 最近一次開票結果（公開）
    queue: [],         // 待處理事件：{ type:'lastwords'|'hunter', id }
    after: null,       // 事件佇列清空後的去向：'speak' | 'night'
    witch: { antidote: true, poison: true },
    lastGuard: null,
    seerLog: {},       // seerId → [{ round, targetId, isWolf }]
    wolfChat: [],
    ghostChat: [],     // 幽靈頻道最近 60 則（只放進具幽靈資格者的 buildView，重連才不會漏）
    guessStats: {},    // playerId → { hits, total }：夜間預測小遊戲（只供娛樂，不影響遊戲）
    guessLast: {},     // playerId → { round, targetId, hit }：最近一夜的預測結果（只回給本人）
    prank: null,       // { prankId, targetId, text }：搗亂者指定的發言台詞（整局有效，搗亂者死亡即失效）
    log: [],           // 真相回放
    result: null,      // { winner:'good'|'wolf', reason }
    winnerIds: [],
  };
}

function resetToLobby(game) {
  const settings = game.settings;
  const bots = game.bots;
  const gameNo = game.gameNo;
  Object.assign(game, { phase: 'lobby', ...blankGame(), settings, bots, gameNo });
}

function setSettings(game, patch) {
  if (game.phase !== 'lobby') throw new GameError('BAD_PHASE', '遊戲進行中無法調整設定');
  game.settings = normalizeSettings({ ...game.settings, ...patch });
}

// ── 角色外觀 ────────────────────────────────────────────────────
// 角色外觀白名單（3D 營火用）；前端 vue-app/src/apps/werewolf/data/looks.js 要保持同一份清單
const LOOK_ANIMALS = ['fox', 'cat', 'bear', 'rabbit', 'panda', 'shiba'];
const LOOK_COLORS = ['amber', 'cream', 'ash', 'cocoa', 'rose', 'sky', 'mint', 'lilac'];
const isLook = look => !!look && LOOK_ANIMALS.includes(look.animal) && LOOK_COLORS.includes(look.color);

// 已被別人用掉的組合；撞到時後到的人（呼叫端）換顏色，同動物沒色了才換動物
function resolveLook(game, playerId, want) {
  const taken = new Set(Object.entries(game.looks).filter(([id]) => id !== playerId).map(([, l]) => `${l.animal}|${l.color}`));
  const a0 = LOOK_ANIMALS.indexOf(want.animal);
  const c0 = LOOK_COLORS.indexOf(want.color);
  for (let da = 0; da < LOOK_ANIMALS.length; da++) {
    const animal = LOOK_ANIMALS[(a0 + da) % LOOK_ANIMALS.length];
    for (let dc = 0; dc < LOOK_COLORS.length; dc++) {
      const color = LOOK_COLORS[(c0 + dc) % LOOK_COLORS.length];
      if (!taken.has(`${animal}|${color}`)) return { animal, color };
    }
  }
  return { animal: want.animal, color: want.color }; // 48 種組合用完（不可能：最多 12 人）
}

function setLook(game, playerId, look) {
  if (game.phase !== 'lobby') throw new GameError('BAD_PHASE', '遊戲進行中無法更換角色');
  if (!isLook(look)) throw new GameError('BAD_LOOK', '沒有這個角色或顏色');
  game.looks[playerId] = resolveLook(game, playerId, look);
}

function removeLook(game, playerId) { delete game.looks[playerId]; }

// 沒選過的人（含機器人）自動分配：依序輪流不同動物
function ensureLook(game, playerId, index) {
  if (isLook(game.looks[playerId])) return;
  game.looks[playerId] = resolveLook(game, playerId, {
    animal: LOOK_ANIMALS[index % LOOK_ANIMALS.length],
    color: LOOK_COLORS[Math.floor(index / LOOK_ANIMALS.length) % LOOK_COLORS.length],
  });
}

// ── 測試機器人 ──────────────────────────────────────────────────
function addBots(game, targetSize, humanCount) {
  if (game.phase !== 'lobby') throw new GameError('BAD_PHASE', '遊戲進行中無法調整機器人');
  if (!BOARD_SIZES.includes(targetSize)) throw new GameError('BAD_COUNT', '人數需為 6～12 人');
  const need = targetSize - humanCount;
  if (need < 0) throw new GameError('BAD_COUNT', '真人已超過該人數');
  game.bots.forEach(b => removeLook(game, b.id));
  game.bots = Array.from({ length: need }, (_, i) => ({ id: `bot-${i + 1}`, nickname: `機器人${i + 1}` }));
  game.bots.forEach((b, i) => ensureLook(game, b.id, humanCount + i));
}

function removeBots(game) {
  if (game.phase !== 'lobby') throw new GameError('BAD_PHASE', '遊戲進行中無法調整機器人');
  game.bots.forEach(b => removeLook(game, b.id));
  game.bots = [];
}

const isBotId = id => typeof id === 'string' && id.startsWith('bot-');

module.exports = {
  normalizeSettings, createLobby, blankGame, resetToLobby, setSettings, LOOK_ANIMALS, LOOK_COLORS, setLook,
  removeLook, ensureLook, addBots, removeBots, isBotId,
};
