'use strict';

// ================================================================
//  月夜村莊（狼人殺）— 純遊戲邏輯（不碰 socket / DB，方便單元測試）
//
//  規則來源：docs/werewolf-spec.md
//  由伺服器擔任「法官」：夜晚依固定順序喚醒角色、結算、計時、計票、判勝負。
//
//  狀態機（phase）：
//    lobby → dealing → night(多步驟) → dawn → [lastwords / hunter …] → speak → vote
//      → [pk → vote(第二輪)] → exile → [lastwords / hunter …] → night … → finished
//
//  所有「時間到」與「提早完成」都走同一個 advance()：呼叫端（index.js）只負責
//  依 game.endsAt 排程計時器，並在狀態變動後推送各玩家專屬的 buildView()。
//
//  暫定規則（集中於本檔頂部，可改）見 docs/werewolf-spec.md 4.6。
// ================================================================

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

const { computeAwards } = require('./awards');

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
const THROW_MODES = ['all', 'no-speaker', 'off']; // 丟東西：全開 / 不能丟正在發言的人 / 整場關閉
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

class GameError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

function shuffle(arr, rng = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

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

// ── 查詢工具 ────────────────────────────────────────────────────
const seatOf = (game, id) => game.seats.find(s => s.id === id) ?? null;
const aliveSeats = game => game.seats.filter(s => s.alive);
const roleOf = (game, id) => seatOf(game, id)?.role ?? null;
const wolfSeats = game => game.seats.filter(s => s.role === 'wolf');

function winModeFor(settings, size) {
  if (settings.winMode === 'edge' || settings.winMode === 'city') return settings.winMode;
  return size <= 6 ? 'city' : 'edge';
}

function nightStepsFor(board) {
  return NIGHT_ORDER.filter(n => (board[n.role] ?? 0) > 0);
}

// 每個步驟的固定時長；狼人步驟多給討論時間。步驟時長不看有沒有人持有該角色，全員一致
function nightStepMs(game, rng = Math.random, stepName = null) {
  const extra = stepName === 'wolves' ? config.wolfStepExtraSeconds : 0;
  return ms(game.settings.nightStepSeconds + extra) + Math.floor(rng() * config.nightJitterMs * config.timeScale);
}

// ── 開局 ────────────────────────────────────────────────────────
function startGame(game, humans, rng = Math.random, now = Date.now()) {
  if (game.phase !== 'lobby') throw new GameError('BAD_PHASE', '遊戲已經開始');
  const players = [
    ...humans.map(h => ({ id: h.id, nickname: h.nickname, bot: false })),
    ...game.bots.map(b => ({ id: b.id, nickname: b.nickname, bot: true })),
  ];
  const size = players.length;
  const board = BOARDS[size];
  if (!board) throw new GameError('BAD_COUNT', `人數需為 6～12 人（目前 ${size} 人）`);

  players.forEach((p, i) => ensureLook(game, p.id, i));
  const roles = shuffle(Object.entries(board).flatMap(([r, n]) => Array(n).fill(r)), rng);
  const order = shuffle(players, rng);

  Object.assign(game, blankGame());
  game.gameNo += 1;
  game.board = { ...board };
  game.winMode = winModeFor(game.settings, size);
  game.seats = order.map((p, i) => ({
    id: p.id, nickname: p.nickname, bot: p.bot, seatNo: i + 1, role: roles[i],
    alive: true, left: false, cause: null, diedRound: null, confirmed: p.bot,
    look: { ...game.looks[p.id] },
  }));
  game.phase = 'dealing';
  game.endsAt = now + ms(config.dealingSeconds + (board.prankster ? config.prankExtraSeconds : 0));
}

// 搗亂者在發牌階段指定對象與台詞（同時視為已確認身份）
function setPrank(game, playerId, { targetId, text } = {}, rng = Math.random, now = Date.now()) {
  if (game.phase !== 'dealing') throw new GameError('BAD_PHASE', '現在不能指定台詞');
  const s = seatOf(game, playerId);
  if (!s || s.role !== 'prankster') throw new GameError('FORBIDDEN', '你不是搗亂者');
  const t = seatOf(game, targetId);
  if (!t || t.left || t.id === playerId) throw new GameError('BAD_TARGET', '請選一位其他玩家');
  const line = String(text ?? '').trim().slice(0, PRANK_TEXT_MAX);
  if (!line) throw new GameError('BAD_TEXT', '請輸入要對方說的話');
  game.prank = { prankId: playerId, targetId: t.id, text: line, verdicts: [], verdict: null };
  confirmRole(game, playerId, rng, now);
}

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

function confirmRole(game, playerId, rng = Math.random, now = Date.now()) {
  if (game.phase !== 'dealing') return;
  const s = seatOf(game, playerId);
  if (!s) throw new GameError('NOT_PLAYER', '你不在這一局');
  if (s.role === 'prankster' && !game.prank) throw new GameError('NEED_PRANK', '請先指定對象並輸入台詞');
  s.confirmed = true;
  if (game.seats.every(x => x.confirmed || x.left)) advance(game, rng, now);
}

// ── 夜晚 ────────────────────────────────────────────────────────
function beginNight(game, rng = Math.random, now = Date.now()) {
  game.round += 1;
  const steps = nightStepsFor(game.board);
  game.night = {
    steps,                    // [{ step, role }]
    idx: 0,
    marks: {},                // 狼人提名：wolfId → targetId
    guardTarget: null,
    wolfTarget: null,
    witchSave: false,
    witchPoison: null,
    seerTarget: null,
    picks: {},                // 幽靈夜視用：actorId → { step, act, target }（只在 buildView 給幽靈）
    acted: {},                // `${step}:${playerId}` → true（鎖定已行動）
    guesses: {},              // 夜間預測：playerId → 猜今晚出局的人（只存伺服器，不廣播）
    startsAt: now + ms(config.nightPreludeSeconds), // 緩衝倒數結束 = 第一步開始
  };
  game.phase = 'night';
  game.endsAt = game.night.startsAt + nightStepMs(game, rng, steps[0]?.step);
}

const currentStep = game => (game.phase === 'night' ? game.night.steps[game.night.idx] : null);

// 是否有存活、未離開的該步驟角色持有者
const holdersOf = (game, role) => game.seats.filter(s => s.role === role && s.alive && !s.left);

function assertNightActor(game, playerId, stepName) {
  if (game.phase !== 'night') throw new GameError('BAD_PHASE', '現在不是夜晚');
  const cur = currentStep(game);
  if (!cur || cur.step !== stepName) throw new GameError('BAD_STEP', '還沒輪到你，或你的行動時間已過');
  const s = seatOf(game, playerId);
  if (!s || !s.alive || s.role !== cur.role) throw new GameError('FORBIDDEN', '你現在不能行動');
  return s;
}

function targetAlive(game, id) {
  const t = seatOf(game, id);
  if (!t || !t.alive) throw new GameError('BAD_TARGET', '目標無效');
  return t;
}

// payload：守衛 { target } / 狼人 { target }（可改、null = 取消提名）/ 預言家 { target }
//          女巫 { save:true } 或 { poison:id } 或 { skip:true }
function nightAct(game, playerId, payload = {}) {
  const cur = currentStep(game);
  const step = cur?.step;
  const night = game.night;
  if (step === 'wolves') {
    assertNightActor(game, playerId, 'wolves');
    const target = payload.target ?? null;
    if (target !== null) targetAlive(game, target);
    if (target === null) { delete night.marks[playerId]; delete night.picks[playerId]; }
    else { night.marks[playerId] = target; night.picks[playerId] = { step, act: 'kill', target }; }
    return;
  }

  const actor = assertNightActor(game, playerId, step);
  const lockKey = `${step}:${playerId}`;
  if (night.acted[lockKey]) throw new GameError('ALREADY_ACTED', '你這一晚已經行動過了');

  if (step === 'guard') {
    if (payload.skip) { night.acted[lockKey] = true; night.picks[playerId] = { step, act: 'skip', target: null }; return; }
    targetAlive(game, payload.target);
    if (payload.target === game.lastGuard) throw new GameError('GUARD_REPEAT', '不能連續兩晚守護同一個人');
    night.guardTarget = payload.target;
    night.picks[playerId] = { step, act: 'guard', target: payload.target };
  } else if (step === 'seer') {
    if (payload.skip) { night.acted[lockKey] = true; night.picks[playerId] = { step, act: 'skip', target: null }; return; }
    targetAlive(game, payload.target);
    if (payload.target === actor.id) throw new GameError('BAD_TARGET', '不能查驗自己');
    night.seerTarget = payload.target;
    night.picks[playerId] = { step, act: 'check', target: payload.target };
    const isWolf = roleOf(game, payload.target) === 'wolf';
    (game.seerLog[actor.id] ??= []).push({ round: game.round, targetId: payload.target, isWolf });
  } else if (step === 'witch') {
    if (payload.skip) { night.acted[lockKey] = true; night.picks[playerId] = { step, act: 'skip', target: null }; return; }
    if (payload.save && payload.poison) throw new GameError('ONE_POTION', '同一晚只能使用一瓶藥');
    if (payload.save) {
      if (!game.witch.antidote) throw new GameError('NO_POTION', '解藥已經用完了');
      if (!night.wolfTarget) throw new GameError('BAD_TARGET', '今晚沒有人被襲擊');
      if (night.wolfTarget === actor.id && game.round > config.witchSelfSaveRound) {
        throw new GameError('NO_SELF_SAVE', '只有第一晚可以自救');
      }
      night.witchSave = true;
      night.picks[playerId] = { step, act: 'save', target: night.wolfTarget };
    } else if (payload.poison) {
      if (!game.witch.poison) throw new GameError('NO_POTION', '毒藥已經用完了');
      targetAlive(game, payload.poison);
      if (payload.poison === actor.id) throw new GameError('BAD_TARGET', '不能毒自己');
      night.witchPoison = payload.poison;
      night.picks[playerId] = { step, act: 'poison', target: payload.poison };
    } else {
      throw new GameError('BAD_ACTION', '請選擇救人、下毒或跳過');
    }
  }
  night.acted[lockKey] = true;
}

function tallyWolfTarget(game, rng) {
  const counts = {};
  for (const [wolfId, t] of Object.entries(game.night.marks)) {
    const w = seatOf(game, wolfId);
    if (!w || !w.alive || !seatOf(game, t)?.alive) continue;
    counts[t] = (counts[t] ?? 0) + 1;
  }
  const entries = Object.entries(counts);
  if (!entries.length) return null;
  const top = Math.max(...entries.map(([, c]) => c));
  const tied = entries.filter(([, c]) => c === top).map(([id]) => id);
  return tied.length === 1 ? tied[0] : tied[Math.floor(rng() * tied.length)];
}

function endNightStep(game, rng, now) {
  const night = game.night;
  if (currentStep(game).step === 'wolves') night.wolfTarget = tallyWolfTarget(game, rng);
  night.idx += 1;
  if (night.idx < night.steps.length) {
    game.endsAt = now + nightStepMs(game, rng, night.steps[night.idx].step);
  } else {
    resolveNight(game, now);
  }
}

function kill(game, id, cause) {
  const s = seatOf(game, id);
  if (!s || !s.alive) return null;
  s.alive = false;
  s.cause = cause;
  s.diedRound = game.round;
  return s;
}

// 夜晚結算（見 docs/werewolf-spec.md 4.3）
function resolveNight(game, now) {
  const n = game.night;
  const deaths = [];
  const attacked = n.wolfTarget;
  if (attacked) {
    const guarded = n.guardTarget === attacked;
    const saved = n.witchSave;
    // 同守同救（奶穿）→ 死亡
    const dies = (guarded && saved) || (!guarded && !saved);
    if (dies) deaths.push({ id: attacked, cause: 'wolves' });
  }
  if (n.witchSave) game.witch.antidote = false;
  if (n.witchPoison) {
    game.witch.poison = false;
    const existing = deaths.find(d => d.id === n.witchPoison);
    if (existing) existing.cause = 'poison'; // 被刀又被毒：視為被毒（不能開槍）
    else deaths.push({ id: n.witchPoison, cause: 'poison' });
  }
  game.lastGuard = n.guardTarget; // 沒守人 → 重置，隔天可守任何人

  // 夜間預測計分：猜中「今晚有人出局」的名單內任一人就算中（死者名單此時尚未公布，結算後才算）
  const deadIds = new Set(deaths.map(d => d.id));
  for (const [pid, targetId] of Object.entries(n.guesses ?? {})) {
    const st = (game.guessStats[pid] ??= { hits: 0, total: 0 });
    const hit = deadIds.has(targetId);
    st.total += 1;
    if (hit) st.hits += 1;
    game.guessLast[pid] = { round: game.round, targetId, hit };
  }

  const order = new Map(game.seats.map((s, i) => [s.id, i]));
  deaths.sort((a, b) => order.get(a.id) - order.get(b.id));
  for (const d of deaths) kill(game, d.id, d.cause);

  game.log.push({
    t: 'night', round: game.round,
    guard: n.guardTarget, wolfMarks: { ...n.marks }, wolfTarget: n.wolfTarget,
    witchSave: n.witchSave, witchPoison: n.witchPoison,
    seer: n.seerTarget ? { targetId: n.seerTarget, isWolf: roleOf(game, n.seerTarget) === 'wolf' } : null,
    deaths: deaths.map(d => ({ ...d })),
  });

  game.dawn = { deaths };
  game.night = null;
  game.queue = [];
  for (const d of deaths) {
    if (game.round <= config.lastWordsNight) game.queue.push({ type: 'lastwords', id: d.id });
    if (d.cause === 'wolves' && roleOf(game, d.id) === 'hunter') game.queue.push({ type: 'hunter', id: d.id });
  }
  game.after = 'speak';
  game.phase = 'dawn';
  game.endsAt = now + ms(config.dawnSeconds);
}

// ── 事件佇列（遺言、獵人開槍）───────────────────────────────────
function runQueue(game, rng = Math.random, now = Date.now()) {
  while (game.queue.length) {
    const item = game.queue.shift();
    const s = seatOf(game, item.id);
    if (!s || s.left) continue;
    game.actorId = item.id;
    if (item.type === 'lastwords') {
      game.phase = 'lastwords';
      game.endsAt = now + ms(config.lastWordsSeconds);
    } else {
      game.phase = 'hunter';
      game.endsAt = now + ms(config.hunterSeconds);
    }
    return;
  }
  game.actorId = null;
  const win = checkWin(game);
  if (win) { finish(game, win); return; }
  if (game.after === 'night') beginNight(game, rng, now);
  else beginSpeak(game, now);
}

function endLastWords(game, playerId, rng = Math.random, now = Date.now()) {
  if (game.phase !== 'lastwords' || game.actorId !== playerId) throw new GameError('FORBIDDEN', '現在不是你的遺言時間');
  runQueue(game, rng, now);
}

function hunterShoot(game, playerId, targetId, rng = Math.random, now = Date.now()) {
  if (game.phase !== 'hunter' || game.actorId !== playerId) throw new GameError('FORBIDDEN', '現在不是你開槍的時候');
  if (targetId) {
    const t = targetAlive(game, targetId);
    if (t.id === playerId) throw new GameError('BAD_TARGET', '不能射自己');
    kill(game, t.id, 'shot');
    game.log.push({ t: 'shot', round: game.round, hunterId: playerId, targetId: t.id });
  } else {
    game.log.push({ t: 'shot', round: game.round, hunterId: playerId, targetId: null });
  }
  runQueue(game, rng, now);
}

// ── 白天發言 ────────────────────────────────────────────────────
function beginSpeak(game, now) {
  const alive = aliveSeats(game).filter(s => !s.left).map(s => s.id);
  const k = alive.length ? (game.round - 1) % alive.length : 0;
  const order = [...alive.slice(k), ...alive.slice(0, k)];
  game.speak = { kind: 'speak', order, idx: 0 };
  game.phase = 'speak';
  startSpeaker(game, now, game.settings.speakSeconds);
}

// 從 idx 起找下一位還在場的發言者；沒有就回 false
function startSpeaker(game, now, seconds) {
  const sp = game.speak;
  while (sp.idx < sp.order.length) {
    const s = seatOf(game, sp.order[sp.idx]);
    if (s && !s.left && (s.alive || sp.kind === 'pk')) {
      game.endsAt = now + ms(seconds);
      return true;
    }
    sp.idx += 1;
  }
  return false;
}

function endSpeech(game, playerId, rng = Math.random, now = Date.now()) {
  if (game.phase !== 'speak' && game.phase !== 'pk') throw new GameError('BAD_PHASE', '現在不是發言時間');
  if (currentSpeakerId(game) !== playerId) throw new GameError('FORBIDDEN', '現在不是你發言');
  advance(game, rng, now);
}

const currentSpeakerId = game => (game.speak ? game.speak.order[game.speak.idx] ?? null : null);

// ── 投票 ────────────────────────────────────────────────────────
function beginVote(game, round, candidates, now) {
  game.vote = { round, candidates, votes: {} };
  game.phase = 'vote';
  game.endsAt = now + ms(config.voteSeconds);
}

function voterIds(game) {
  const v = game.vote;
  return aliveSeats(game)
    .filter(s => !s.left && !(v?.candidates ?? []).includes(s.id))
    .map(s => s.id);
}

// targetId：玩家 id 或 'abstain'
function castVote(game, playerId, targetId, rng = Math.random, now = Date.now()) {
  if (game.phase !== 'vote') throw new GameError('BAD_PHASE', '現在不是投票時間');
  if (!voterIds(game).includes(playerId)) throw new GameError('FORBIDDEN', '你現在不能投票');
  if (targetId !== 'abstain') {
    const t = targetAlive(game, targetId);
    if (game.vote.candidates && !game.vote.candidates.includes(t.id)) {
      throw new GameError('BAD_TARGET', '只能投給 PK 的玩家');
    }
  }
  game.vote.votes[playerId] = targetId;
  if (voterIds(game).every(id => game.vote.votes[id])) advance(game, rng, now);
}

function resolveVote(game, rng, now) {
  const { round, candidates, votes } = game.vote;
  const counts = {};
  for (const t of Object.values(votes)) if (t !== 'abstain') counts[t] = (counts[t] ?? 0) + 1;
  const entries = Object.entries(counts);
  const top = entries.length ? Math.max(...entries.map(([, c]) => c)) : 0;
  const tops = entries.filter(([, c]) => c === top).map(([id]) => id);

  const base = { round, votes: { ...votes }, counts };
  if (tops.length >= 2 && round === 1) {
    // 平票 → PK 發言
    game.lastVote = { ...base, tie: true, pkIds: tops, exiledId: null };
    game.log.push({ t: 'vote', day: game.round, ...game.lastVote });
    const order = game.seats.filter(s => tops.includes(s.id)).map(s => s.id);
    game.speak = { kind: 'pk', order, idx: 0, candidates: order };
    game.phase = 'pk';
    if (!startSpeaker(game, now, config.pkSeconds)) beginVote(game, 2, order, now);
    return;
  }

  const exiledId = tops.length === 1 ? tops[0] : null;
  game.lastVote = { ...base, tie: tops.length >= 2, pkIds: [], exiledId };
  game.log.push({ t: 'vote', day: game.round, ...game.lastVote });
  game.queue = [];
  if (exiledId) {
    kill(game, exiledId, 'exile');
    game.queue.push({ type: 'lastwords', id: exiledId });
    if (roleOf(game, exiledId) === 'hunter') game.queue.push({ type: 'hunter', id: exiledId });
  }
  game.after = 'night';
  game.phase = 'exile';
  game.endsAt = now + ms(config.exileSeconds);
  game.vote = null;
}

// ── 勝負 ────────────────────────────────────────────────────────
function checkWin(game) {
  const alive = aliveSeats(game);
  const wolves = alive.filter(s => s.role === 'wolf').length;
  if (wolves === 0) return { winner: 'good', reason: 'wolves-out' };
  if (game.winMode === 'city') {
    if (alive.filter(s => s.role !== 'wolf').length === 0) return { winner: 'wolf', reason: 'all-good-out' };
    return null;
  }
  const gods = alive.filter(s => ROLES[s.role].god).length;
  const villagers = alive.filter(s => isVillagerSide(s.role)).length;
  const hasGods = Object.entries(game.board).some(([r, n]) => ROLES[r].god && n > 0);
  if (hasGods && gods === 0) return { winner: 'wolf', reason: 'gods-out' };
  if (((game.board.villager ?? 0) + (game.board.prankster ?? 0)) > 0 && villagers === 0) return { winner: 'wolf', reason: 'villagers-out' };
  return null;
}

function finish(game, { winner, reason }) {
  game.phase = 'finished';
  game.endsAt = null;
  game.actorId = null;
  game.night = null;
  game.result = { winner, reason, awards: computeAwards(game, ROLES) };
  game.winnerIds = game.seats
    .filter(s => ROLES[s.role].team === winner && !s.left && !s.bot)
    .map(s => s.id);
}

// ── 中離 ────────────────────────────────────────────────────────
// 主動離開 / 被踢：座位視為出局（不中止整局），並重新檢查勝負
function playerLeft(game, playerId, rng = Math.random, now = Date.now()) {
  if (game.phase === 'lobby' || game.phase === 'finished') return;
  const s = seatOf(game, playerId);
  if (!s || s.left) return;
  s.left = true;
  if (s.alive) { s.alive = false; s.cause = 'left'; s.diedRound = game.round; }
  if (game.night) delete game.night.marks[playerId];
  game.queue = game.queue.filter(q => q.id !== playerId);
  const win = checkWin(game);
  if (win) { finish(game, win); return; }
  // 正好輪到他：直接往下
  if (game.actorId === playerId && (game.phase === 'lastwords' || game.phase === 'hunter')) runQueue(game, rng, now);
  else if (currentSpeakerId(game) === playerId && (game.phase === 'speak' || game.phase === 'pk')) advance(game, rng, now);
  else if (game.phase === 'vote' && voterIds(game).every(id => game.vote.votes[id])) advance(game, rng, now);
}

// ── 階段推進（時間到 或 提早完成）─────────────────────────────────
function advance(game, rng = Math.random, now = Date.now()) {
  switch (game.phase) {
    case 'dealing':
      ensurePrank(game, rng);
      if (game.prank) {
        game.log.push({ t: 'prank', prankId: game.prank.prankId, targetId: game.prank.targetId, text: game.prank.text });
      }
      beginNight(game, rng, now);
      break;
    case 'night':
      endNightStep(game, rng, now);
      break;
    case 'dawn':
    case 'exile':
      runQueue(game, rng, now);
      break;
    case 'lastwords':
    case 'hunter':
      // 時間到：遺言直接結束、獵人視為放棄開槍
      if (game.phase === 'hunter') game.log.push({ t: 'shot', round: game.round, hunterId: game.actorId, targetId: null });
      runQueue(game, rng, now);
      break;
    case 'speak':
      game.speak.idx += 1;
      if (!startSpeaker(game, now, game.settings.speakSeconds)) beginVote(game, 1, null, now);
      break;
    case 'pk':
      game.speak.idx += 1;
      if (!startSpeaker(game, now, config.pkSeconds)) beginVote(game, 2, game.speak.candidates, now);
      break;
    case 'vote':
      resolveVote(game, rng, now);
      break;
    default:
      break;
  }
}

// ── 夜間預測小遊戲 ───────────────────────────────────────────────
// 所有人（含死者、沒有技能的人）都可以猜「今晚誰會出局」，純娛樂。
// target = null 表示取消。預測只存伺服器、只回給本人，不影響夜晚結算。
function nightGuess(game, playerId, target) {
  if (game.phase !== 'night') throw new GameError('BAD_PHASE', '只有夜晚能預測');
  const s = seatOf(game, playerId);
  if (!s || s.left) throw new GameError('FORBIDDEN', '你不在這一局');
  if (target === null || target === undefined) { delete game.night.guesses[playerId]; return; }
  targetAlive(game, target);
  game.night.guesses[playerId] = target;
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

// ── 狼人頻道 ────────────────────────────────────────────────────
function wolfChat(game, playerId, text, now = Date.now()) {
  if (!game.settings.wolfChat) throw new GameError('FORBIDDEN', '本局沒有開啟狼人頻道');
  if (game.phase !== 'night') throw new GameError('BAD_PHASE', '只有夜晚能使用狼人頻道');
  const s = seatOf(game, playerId);
  if (!s || s.role !== 'wolf') throw new GameError('FORBIDDEN', '你不是狼人');
  const t = String(text ?? '').trim().slice(0, WOLF_CHAT_MAX);
  if (!t) return null;
  const msg = { id: game.wolfChat.length + 1, round: game.round, from: playerId, text: t, at: now };
  game.wolfChat.push(msg);
  if (game.wolfChat.length > WOLF_CHAT_CAP) game.wolfChat.shift();
  return msg;
}

// 結算用：預測統計（只列有猜過的人）與「最神算子」（猜中最多且至少 1 次）
function guessSummary(game) {
  const stats = Object.entries(game.guessStats)
    .filter(([, st]) => st.total > 0)
    .map(([id, st]) => ({ id, hits: st.hits, total: st.total }))
    .sort((a, b) => b.hits - a.hits || a.total - b.total);
  const top = stats.length ? stats[0].hits : 0;
  return { stats, bestIds: top > 0 ? stats.filter(x => x.hits === top).map(x => x.id) : [] };
}

// 夜晚死因（狼刀 / 毒殺）在結算前不公布；放逐、獵人開槍、離開是公開事件
// 幽靈資格（docs/werewolf-3d-plan.md 4.4 規則 6）：出局、人還在、而且遺言／獵人開槍都結束了。
// 還在遺言佇列裡或正在遺言時，他仍是一般出局者視角，收不到任何幽靈頻道或夜間事件。
function isGhost(game, id) {
  const s = seatOf(game, id);
  if (!s || s.alive || s.left) return false;
  if (game.phase === 'lobby' || game.phase === 'dealing') return false;
  if ((game.phase === 'lastwords' || game.phase === 'hunter') && game.actorId === id) return false;
  return !game.queue.some(q => q.id === id);
}

const publicCause = (cause, finished) => (!finished && (cause === 'wolves' || cause === 'poison') ? 'night' : cause);

// ── 視圖：只含「該玩家有權看到」的資訊 ─────────────────────────────
function buildView(game, viewerId = null, now = Date.now()) {
  const me = viewerId ? seatOf(game, viewerId) : null;
  const finished = game.phase === 'finished';
  const seeAll = finished || (game.settings.deadSeeAll && me && !me.alive);

  const view = {
    phase: game.phase,
    gameNo: game.gameNo,
    round: game.round,
    settings: game.settings,
    winMode: game.winMode,
    endsAt: game.endsAt,
    serverNow: now,
    sizes: BOARD_SIZES,
    board: game.board,
    boardRoles: game.board ? Object.entries(game.board).map(([role, n]) => ({ role, n })) : [],
    bots: game.bots.map(b => ({ id: b.id, nickname: b.nickname })),
    seats: game.seats.map(s => ({
      id: s.id, nickname: s.nickname, seatNo: s.seatNo, alive: s.alive, left: s.left, bot: s.bot,
      cause: s.alive ? null : publicCause(s.cause, finished),
      role: seeAll ? s.role : null,
      look: s.look,
    })),
    looks: game.looks, // 大廳也要看得到彼此的角色（公開資訊）
    actorId: game.actorId,
    dawn: game.dawn ? { deaths: game.dawn.deaths.map(d => ({ id: d.id })) } : null, // 不公布死因
    lastVote: game.lastVote,
    // 搗亂者的公開公告：只在被指定者發言的那一輪有效（換人就消失）；不含搗亂者身份
    prankNotice: game.prank?.verdict && game.prank.verdict.key === speakKey(game)
      ? { verdict: game.prank.verdict.verdict, targetId: game.prank.targetId, at: game.prank.verdict.at }
      : null,
    speak: game.speak ? {
      kind: game.speak.kind, order: game.speak.order, idx: game.speak.idx, currentId: currentSpeakerId(game),
    } : null,
    vote: game.vote ? {
      round: game.vote.round, candidates: game.vote.candidates,
      votedIds: Object.keys(game.vote.votes), voterIds: voterIds(game),
    } : null,
    // 現在輪到哪個回合是公開資訊（等同法官喊話）：順序固定、只看板子，角色出局那一步照樣空等
    night: game.night ? {
      stepNo: game.night.idx + 1, stepTotal: game.night.steps.length, startsAt: game.night.startsAt,
      step: game.night.steps[game.night.idx]?.step ?? null, steps: game.night.steps.map(s => s.step),
    } : null,
    me: null,
    result: null,
  };

  if (me) {
    const r = ROLES[me.role];
    const my = {
      id: me.id, seatNo: me.seatNo, role: me.role, roleName: r.name, team: r.team, alive: me.alive,
      confirmed: me.confirmed, prompt: null, wolfMates: [], wolfMarks: null, wolfChat: null,
      witch: null, seerLog: null, myVote: null, prank: null, mission: null,
      guess: null, guessLast: null, guessStats: null, ghost: null, ghostChat: null,
    };
    // 夜間預測：只回給本人（所有人拿到的欄位結構一致，不因角色而不同）
    if (game.night) my.guess = game.night.guesses[me.id] ?? null;
    my.guessLast = game.guessLast[me.id] ?? null;
    my.guessStats = game.guessStats[me.id] ?? { hits: 0, total: 0 };
    if (me.role === 'wolf') {
      my.wolfMates = wolfSeats(game).filter(w => w.id !== me.id).map(w => w.id);
      if (game.settings.wolfChat && (game.night || game.wolfChat.length)) {
        my.wolfChat = game.wolfChat.slice(-60);
      }
    }
    // 幽靈夜視（只有具幽靈資格的人拿到；其他人一律 null）：誰在睜眼、誰選了誰，不含查驗結果
    if (isGhost(game, me.id)) {
      const cur0 = currentStep(game);
      my.ghost = {
        wake: cur0 ? { step: cur0.step, ids: holdersOf(game, cur0.role).map(h => h.id) } : null,
        picks: game.night ? { ...game.night.picks } : {},
      };
      my.ghostChat = game.ghostChat.slice(-GHOST_CHAT_CAP);
    }
    if (me.role === 'seer') my.seerLog = game.seerLog[me.id] ?? [];
    if (me.role === 'witch') my.witch = { ...game.witch };
    if (game.vote) my.myVote = game.vote.votes[me.id] ?? null;

    // 搗亂者：自己看得到指定結果；被指定者只在搗亂者還活著時看到台詞（不知道是誰指定）
    const pr = game.prank;
    if (pr) {
      const pranker = seatOf(game, pr.prankId);
      if (me.id === pr.prankId) {
        my.prank = {
          targetId: pr.targetId, text: pr.text,
          happy: pr.verdicts.filter(v => v.verdict === 'happy').length,
          unhappy: pr.verdicts.filter(v => v.verdict === 'unhappy').length,
          verdictDone: pr.verdict?.key === speakKey(game), // 這一輪是否已表態
        };
      }
      if (me.id === pr.targetId && me.alive && pranker?.alive && !pranker.left) my.mission = { text: pr.text };
    }

    // 夜晚行動提示：只有輪到我、我還活著時才有
    const cur = currentStep(game);
    if (cur && me.alive && !me.left && cur.role === me.role) {
      const done = cur.step !== 'wolves' && !!game.night.acted[`${cur.step}:${me.id}`];
      my.prompt = { step: cur.step, done };
      if (cur.step === 'wolves') my.wolfMarks = { ...game.night.marks };
      if (cur.step === 'guard') my.prompt.forbiddenId = game.lastGuard;
      if (cur.step === 'witch') {
        my.prompt.attackedId = game.night.wolfTarget;
        my.prompt.canSaveSelf = game.round <= config.witchSelfSaveRound;
      }
    }
    view.me = my;
  }

  if (finished) {
    view.result = {
      winner: game.result.winner,
      reason: game.result.reason,
      winnerIds: game.winnerIds,
      awards: game.result.awards,
      roles: Object.fromEntries(game.seats.map(s => [s.id, s.role])),
      log: game.log,
      wolfChat: game.wolfChat,
      seerLog: game.seerLog,
      prank: game.prank,
      guess: guessSummary(game),
    };
  }
  return view;
}

module.exports = {
  MIN_PLAYERS, BOARD_SIZES, BOARDS, ROLES, PRANK_TEXT_MAX, NIGHT_ORDER, SPEAK_CHOICES, NIGHT_STEP_CHOICES, WIN_MODES,
  config, GameError, shuffle, isBotId, THROW_MODES, GHOST_CHAT_CAP, isGhost,
  LOOK_ANIMALS, LOOK_COLORS, setLook, removeLook,
  normalizeSettings, createLobby, resetToLobby, setSettings, addBots, removeBots,
  seatOf, aliveSeats, holdersOf, currentStep, currentSpeakerId, voterIds, winModeFor, nightStepsFor,
  startGame, confirmRole, setPrank, beginNight, nightAct, nightGuess, prankVerdict, wolfChat, endLastWords, hunterShoot, endSpeech, castVote,
  checkWin, playerLeft, advance, buildView,
};
