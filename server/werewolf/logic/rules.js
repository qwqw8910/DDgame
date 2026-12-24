'use strict';

// 狼人殺遊戲邏輯：板子、角色、可調時間與常數

const MIN_PLAYERS = 1; // 房間層級的最低人數（用於踢人下限）；實際開局人數須符合 BOARDS
const BOARD_SIZES = [6, 7, 8, 9, 10, 11, 12];

// 依人數自動配置的板子（不開放自訂）：角色 → 張數。人數 6～12 皆可開局
const BOARDS = {
  6:  { wolf: 2, seer: 1, witch: 1, villager: 2 },
  7:  { wolf: 2, seer: 1, witch: 1, hunter: 1, villager: 2 },
  8:  { wolf: 3, seer: 1, witch: 1, hunter: 1, villager: 2 },
  9:  { wolf: 3, seer: 1, witch: 1, hunter: 1, prankster: 1, villager: 2 },
  10: { wolf: 3, seer: 1, witch: 1, hunter: 1, guard: 1, prankster: 1, villager: 2 },
  11: { wolf: 4, seer: 1, witch: 1, hunter: 1, guard: 1, prankster: 1, villager: 2 },
  12: { wolf: 4, seer: 1, witch: 1, hunter: 1, guard: 1, prankster: 1, villager: 3 },
};

const ROLES = {
  wolf:     { name: '狼人',   team: 'wolf', god: false },
  villager: { name: '平民',   team: 'good', god: false },
  seer:     { name: '預言家', team: 'good', god: true },
  witch:    { name: '女巫',   team: 'good', god: true },
  hunter:   { name: '獵人',   team: 'good', god: true },
  guard:    { name: '守衛',   team: 'good', god: true },
  // 搗亂者：好人陣營、非神職；屠邊時算在「平民邊」。能力只有發牌時指定一人必須說的台詞
  prankster: { name: '搗亂者', team: 'good', god: false },
};

const PRANK_TEXT_MAX = 20;
// 逾時沒輸入時系統補的台詞（日常、無害，免得被指定的人看起來像狼）
const PRANK_POOL = ['說到一半先喝口水', '其實我覺得這很合理', '我昨晚睡得很好', '這題我超有把握', '剛剛我差點笑出來', '我真的是個好人'];
const isVillagerSide = role => role === 'villager' || role === 'prankster';

// 夜晚喚醒順序（板子裡沒有的角色整步跳過；這是公開資訊）
const NIGHT_ORDER = [
  { step: 'guard',  role: 'guard' },
  { step: 'wolves', role: 'wolf' },
  { step: 'witch',  role: 'witch' },
  { step: 'seer',   role: 'seer' },
];

const SPEAK_CHOICES = [30, 60, 90, 120, 180];
const NIGHT_STEP_CHOICES = [15, 20, 30];
const WIN_MODES = ['auto', 'edge', 'city']; // auto：6 人屠城、其餘屠邊
const THROW_MODES = ['all', 'off']; // 丟東西：全開 / 整場關閉（舊的 no-speaker 會自動退回 all）
const WOLF_CHAT_MAX = 200;
const WOLF_CHAT_CAP = 200;
const GHOST_CHAT_CAP = 60;

// 以可變物件匯出，讓測試可以把時間調成 0
const config = {
  dealingSeconds: 45,        // 要夠新手讀完任務卡；全員確認就提早入夜
  dawnSeconds: 6,
  exileSeconds: 8,
  lastWordsSeconds: 60,
  hunterSeconds: 25,
  prankExtraSeconds: 30, // 板子有搗亂者時，發牌階段多給他輸入台詞的時間
  voteSeconds: 60,
  pkSeconds: 60,
  nightJitterMs: 1500,   // 每個夜晚步驟固定時長 + 0~此值的隨機抖動
  nightPreludeSeconds: 3,   // 入夜前的緩衝倒數（讓語音裡還在說話的人有時間關麥）
  wolfStepExtraSeconds: 10, // 狼人要討論，這一步比其他步驟多給幾秒（公開資訊，全員節奏一致）
  witchSelfSaveRound: 1, // 女巫僅此夜（含）以前可自救
  lastWordsNight: 1,     // 此夜死亡的玩家可留遺言
  timeScale: 1,          // 所有計時的倍率（整合測試調小以加速）
};

// 秒 → 毫秒（套用 timeScale）
const ms = seconds => Math.round(seconds * 1000 * config.timeScale);

module.exports = {
  MIN_PLAYERS, BOARD_SIZES, BOARDS, ROLES, PRANK_TEXT_MAX, PRANK_POOL, isVillagerSide, NIGHT_ORDER, SPEAK_CHOICES,
  NIGHT_STEP_CHOICES, WIN_MODES, THROW_MODES, WOLF_CHAT_MAX, WOLF_CHAT_CAP, GHOST_CHAT_CAP, config, ms,
};
