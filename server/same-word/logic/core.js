'use strict';

// 建局、設定、共用常數與工具。前端也要用的常數在 server/protocol/same-word.json

const SHARED = require('../../protocol/same-word.json');

const MIN_PLAYERS = SHARED.minPlayers;
const MAX_PLAYERS = SHARED.maxPlayers;

const WORD_MAX_LEN = SHARED.wordMaxLen;
// 中日韓統一表意文字（U+4E00–U+9FFF）+ 英文字母 + 數字；不偵測簡體，「蘋果」「苹果」是不同的詞
const WORD_PATTERN = new RegExp(SHARED.wordPattern);

const TIMER_MIN_SECONDS = 15;
const TIMER_MAX_SECONDS = 180;
const ROUNDS_MIN = 3;
const ROUNDS_MAX = 10;
const REVEAL_MIN_SECONDS = 5;
const REVEAL_MAX_SECONDS = 60;
const TOP_PAIRS = 3; // 最佳拍檔 / 頭號死對頭 最多列幾組

const ALL_SAME_BONUS = SHARED.allSameBonus; // 全員同詞：全場各加
const CONVERGE_POINTS = SHARED.convergePoints; // 終局第 1／2／3 次成功的全場得分
const CONVERGE_MAX = CONVERGE_POINTS.length;
const REACTIONS = SHARED.reactions;

const MODES = ['prompts', 'chain', 'relay'];
const CHAIN_ROUNDS = SHARED.chainRounds;

// 接句模式
const SEGMENT_LEN = SHARED.segmentLen;       // 每段剛好幾個字（標點不算）
const SEGMENT_PUNCT = SHARED.segmentPunct;   // 可以夾在字裡的標點，讓整段話有節奏

const TURN_MIN_SECONDS = 5;
const TURN_MAX_SECONDS = 30;
const LAPS_MIN = 1;
const LAPS_MAX = 5;
const TURN_GRACE_MS = 600;               // 網路延遲寬限：倒數歸零後這段時間內送達仍算數
const VOTE_SECONDS = 60;                 // 投票時間（另加每段 0.6 秒給揭曉動畫）
const VOTES = ['up', 'poop'];
const RELAY_MAX_SEGMENTS = SHARED.relayMaxSegments; // 接句總段數上限
const OFFLINE_GRACE_MS = 5000;           // 書寫中有人斷線，在線者全送出後只再等這麼久
const OFFLINE_TURN_MS = 3000;            // 接句輪到的人斷線時，這一棒只等這麼久

const DEFAULT_OPTIONS = SHARED.defaultOptions;

// 默契稱號：依兩人同詞比例（value 0–100）。tierForValue 取第一個 min <= value 者
const CHEMISTRY_TIERS = SHARED.chemistryTiers;

class GameError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

// ── 小工具 ──────────────────────────────────────────────────────
// FNV-1a：固定雜湊，讓並列排序可重現
function stableHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

function requireNow(now) {
  if (!Number.isFinite(now)) throw new GameError('BAD_ARG', '缺少時間參數 now');
}

function tierForValue(value) {
  return CHEMISTRY_TIERS.find(t => value >= t.min) ?? CHEMISTRY_TIERS[CHEMISTRY_TIERS.length - 1];
}

const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

// ── 詞的正規化 ──────────────────────────────────────────────────
// 回傳可顯示的詞（去頭尾空白、全形英文與數字轉半形，保留大小寫）；不合規回傳 null
function normalizeWord(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().replace(/[Ａ-Ｚａ-ｚ０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
  if (s.length < 1 || s.length > WORD_MAX_LEN || !WORD_PATTERN.test(s)) return null;
  return s;
}

// 比對用的 key：英文不分大小寫
const wordKey = display => display.toLowerCase();

// ── 設定 ────────────────────────────────────────────────────────
function resolveOptions(input = {}) {
  const o = { ...DEFAULT_OPTIONS };
  for (const k of Object.keys(DEFAULT_OPTIONS)) if (input[k] !== undefined) o[k] = input[k];
  if (!MODES.includes(o.mode)) throw new GameError('BAD_OPTIONS', '模式不正確');
  if (!Number.isInteger(o.timerSeconds) || o.timerSeconds < TIMER_MIN_SECONDS || o.timerSeconds > TIMER_MAX_SECONDS) {
    throw new GameError('BAD_OPTIONS', `思考時間需為 ${TIMER_MIN_SECONDS}–${TIMER_MAX_SECONDS} 秒`);
  }
  if (!Number.isInteger(o.rounds) || o.rounds < ROUNDS_MIN || o.rounds > ROUNDS_MAX) {
    throw new GameError('BAD_OPTIONS', `題目輪數需為 ${ROUNDS_MIN}–${ROUNDS_MAX}`);
  }
  if (typeof o.converge !== 'boolean') throw new GameError('BAD_OPTIONS', '終局挑戰設定不正確');
  if (!Number.isInteger(o.revealSeconds) || o.revealSeconds < REVEAL_MIN_SECONDS || o.revealSeconds > REVEAL_MAX_SECONDS) {
    throw new GameError('BAD_OPTIONS', `揭曉停留需為 ${REVEAL_MIN_SECONDS}–${REVEAL_MAX_SECONDS} 秒`);
  }
  if (!Number.isInteger(o.turnSeconds) || o.turnSeconds < TURN_MIN_SECONDS || o.turnSeconds > TURN_MAX_SECONDS) {
    throw new GameError('BAD_OPTIONS', `接句時間需為 ${TURN_MIN_SECONDS}–${TURN_MAX_SECONDS} 秒`);
  }
  if (!Number.isInteger(o.laps) || o.laps < LAPS_MIN || o.laps > LAPS_MAX) {
    throw new GameError('BAD_OPTIONS', `每人接句次數需為 ${LAPS_MIN}–${LAPS_MAX}`);
  }
  return o;
}

function createGame(options = {}) {
  return {
    phase: 'waiting',
    options: resolveOptions(options),
    round: 0,          // 總輪次（含終局的每一次）
    promptIndex: 0,    // 目前是第幾個題目輪（終局時維持最後值）
    kind: null,        // 'prompt' | 'chain'（接龍第 2 輪起）| 'converge'
    prompt: null,      // 目前題目（接龍第 2 輪起與終局為 null）
    attempt: 0,        // 終局第幾次
    roundEndsAt: null,
    autoNextAt: null,  // 揭曉後自動前進的時間（index.js 排程）
    prompts: [],       // 本局題目（只存在伺服器，不下發未來的題目）
    rounds: [],        // 已揭曉的輪次
    pending: {},       // 本輪已送出內容（只存在伺服器）
    activeIds: [],     // 本局參與者（開始時鎖定）
    leftIds: [],       // 中途離開者（仍留在 activeIds，已得分數與配對保留）
    scores: {},        // playerId → 分數
    lones: {},         // playerId → 全場唯一次數
    matches: {},       // pairKey → 題目輪中同詞次數
    promptsDone: 0,    // 已揭曉的計分輪數（題目輪或接龍輪）
    allSameAt: null,   // 接龍：第幾輪全員同詞（提前結束）
    converge: null,    // null | { success, attempt }
    relay: null,       // 接句模式狀態，見 startRelay
    result: null,
  };
}

// 回到大廳重玩：保留設定
function resetGame(game) {
  Object.assign(game, createGame(game.options));
  return game;
}

// ── 查詢 ────────────────────────────────────────────────────────
const participantsOf = game => game.activeIds.filter(id => !game.leftIds.includes(id));
const isChain = game => game.options.mode === 'chain';
const isRelay = game => game.options.mode === 'relay';
const totalScoredRounds = game => (isChain(game) ? CHAIN_ROUNDS : game.options.rounds);
const allSubmitted = game => participantsOf(game).every(id => id in game.pending);

function assertPhase(game, ...phases) {
  if (!phases.includes(game.phase)) throw new GameError('BAD_PHASE', '現在不能這樣做');
}
function assertParticipant(game, playerId) {
  if (!participantsOf(game).includes(playerId)) throw new GameError('FORBIDDEN', '你不在這一局中');
}

// 次數最多者（可並列）；最多為 0 回傳 null
function topCount(counts, ids) {
  const max = Math.max(0, ...ids.map(id => counts[id] ?? 0));
  if (max === 0) return null;
  return { playerIds: ids.filter(id => (counts[id] ?? 0) === max), count: max };
}

module.exports = {
  GameError,
  MIN_PLAYERS, MAX_PLAYERS, WORD_MAX_LEN, TOP_PAIRS, ALL_SAME_BONUS, CONVERGE_POINTS, CONVERGE_MAX,
  REACTIONS, MODES, CHAIN_ROUNDS, SEGMENT_LEN, SEGMENT_PUNCT, TURN_GRACE_MS, VOTE_SECONDS, VOTES,
  RELAY_MAX_SEGMENTS, OFFLINE_GRACE_MS, OFFLINE_TURN_MS,
  DEFAULT_OPTIONS, CHEMISTRY_TIERS,
  stableHash, requireNow, tierForValue, pairKey, topCount, normalizeWord, wordKey,
  resolveOptions, createGame, resetGame,
  participantsOf, isChain, isRelay, totalScoredRounds, allSubmitted, assertPhase, assertParticipant,
};
