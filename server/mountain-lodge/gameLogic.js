'use strict';

// ================================================================
//  山中別館殺人事件 — 純遊戲邏輯（不碰 socket / DB，方便單元測試）
//
//  規則來源：docs/design/game-background.md
//  規則重點（改規則只需改這裡的常數）：
//    - 殺人魔 / 共犯開局互不相識
//    - 每人 1 票，可投自己的地點，也可以投客房；鍋爐室不可投
//    - 平票：所有同票最高的地點（含客房），其角色牌一併進鍋爐室
//    - Level 配置見 LEVEL_ROLES（不足的牌補客人），人數範圍見 LEVEL_PLAYERS（皆來自 protocol/mountain-lodge.json）
//    - 客人牌共 4 張（黃 2、藍 1、紅 1），每局隨機抽需要的張數
//    - 討論階段能力：偵探指定一處直接進鍋爐室並結算；管家查看 2 張離場角色但失去投票權
//    - 開票階段能力：律師公開 → 律師投的那個地點主人，其 1 票作廢；富商公開 → 自己的票算 2 票
//    - 所有能力皆為自願公開，不公開則沒有能力
//    - 勝負：炸彈客在鍋爐室 → 炸彈客單獨獲勝（優先），否則看殺人魔
// ================================================================

const { computeAwards } = require('./awards');

// 前後端共用的規則常數集中在 server/protocol/mountain-lodge.json（前端以 @protocol 讀取同一份）
const SHARED = require('../protocol/mountain-lodge.json');

// 單人試玩模式：只在環境變數 LODGE_SOLO_TEST=1 時開啟（預設關閉）；每次呼叫都讀取，方便測試切換。
// 前端不持有這個旗標，人數範圍一律來自 buildView 的 minPlayers / maxPlayers。
const isSoloTest = () => process.env.LODGE_SOLO_TEST === '1';
const MIN_PLAYERS = SHARED.minPlayers;
const MAX_PLAYERS = SHARED.maxPlayers;
const LEVELS = SHARED.levels;
// 各 Level 的特殊角色（不足的牌補客人）
const LEVEL_ROLES = Object.fromEntries(Object.entries(SHARED.levelRoles).map(([k, v]) => [Number(k), v]));
// 各 Level 的人數範圍 [最少, 最多]
const LEVEL_PLAYERS = Object.fromEntries(Object.entries(SHARED.levelPlayers).map(([k, v]) => [Number(k), v]));
const BUTLER_ASIDE = 2;               // 有管家的局：開局蓋在鍋爐室旁的牌數
const LEVEL_REMOVED = { 8: 2 };       // 額外祕密移出遊戲的牌數
const REVEAL_SECONDS = SHARED.revealSeconds; // 開票階段固定時長（不提前結束，避免從時間差推測誰有能力）
const rolesByPhase = phase => Object.keys(SHARED.abilityPhase).filter(k => SHARED.abilityPhase[k] === phase);
const DISCUSSION_ROLES = rolesByPhase('discussion'); // 討論階段發動
const REVEAL_ROLES = rolesByPhase('reveal');         // 開票階段發動
// 傳牌閱牌時間：牌一發到手就開始倒數，期間不能確認傳牌（endsAt 在 passing 階段即為解鎖時間，全員可見）
// 以可變物件匯出，讓整合測試可以調成 0 / 縮短
const config = {
  passLockSeconds: SHARED.passLockSeconds,
  votingSeconds: SHARED.votingSeconds,   // 投票階段時限
  afkSeconds: SHARED.afkSeconds,         // 傳牌者離線後自動代傳的等待秒數
};
const PASS_LOCK_TOLERANCE_MS = 500; // 容許網路 / 時鐘微小誤差
const KILLER_TEAM = ['killer', 'accomplice'];
const DISCUSSION_CHOICES = SHARED.discussionChoices;
const DEFAULT_DISCUSSION_SECONDS = SHARED.defaultDiscussionSeconds;

// 玩家可分配的地點（客房、鍋爐室固定在中央，不在此列）
const PLAYER_LOCATIONS = ['lounge', 'gallery', 'billiards', 'study', 'entrance', 'dining'];

// 客房的投票目標 id（最後一位玩家多出的牌放在這裡；可被投票，但不是玩家）
const LODGE_ROOM_ID = 'lodge-room';

// 客人牌共 4 張：黃 2、藍 1、紅 1
const GUEST_CARDS = ['yellow', 'yellow', 'blue', 'red'];

const PHASES = ['lobby', 'passing', 'discussion', 'voting', 'reveal', 'result'];

const rolesForLevel = level => LEVEL_ROLES[level] ?? LEVEL_ROLES[1];
const minPlayers = () => (isSoloTest() ? 1 : MIN_PLAYERS);
const minPlayersForLevel = level => (isSoloTest() ? 1 : (LEVEL_PLAYERS[level]?.[0] ?? MIN_PLAYERS));
const maxPlayersForLevel = level => LEVEL_PLAYERS[level]?.[1] ?? MAX_PLAYERS;
// 只有本局有律師 / 富商時才需要開票階段
const hasRevealPhase = level => rolesForLevel(level).some(k => REVEAL_ROLES.includes(k));

function shuffle(arr, rng = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ── 設定 ────────────────────────────────────────────────────────
function normalizeSettings({ level, discussionSeconds } = {}) {
  const lv = Number(level);
  const secs = Number(discussionSeconds);
  return {
    level: LEVELS.includes(lv) ? lv : 1,
    discussionSeconds: DISCUSSION_CHOICES.includes(secs) ? secs : DEFAULT_DISCUSSION_SECONDS,
  };
}

function createLobby(settings = {}) {
  return {
    phase: 'lobby',
    ...normalizeSettings(settings),
    gameNo: 0,
    // 以下欄位於 startGame 後才有意義
    order: [],
    locations: {},
    deck: [],
    kept: {},
    lodgeRoomCard: null,
    asideCards: [],     // 管家局：事前離開的角色牌
    asideShown: false,  // 管家是否已讓所有人看
    removedCards: [],   // Level 8：移出遊戲的牌
    levelRoles: [],
    actorId: null,
    hand: [],
    remaining: [],
    history: [],
    publicLog: [],
    endsAt: null,
    afkEndsAt: null,    // 傳牌者離線代傳的截止時間（由 index.js 維護）
    votes: {},
    readyIds: [],       // 討論階段按下「想投票」的玩家（公開資訊）
    reveals: [],
    result: null,
  };
}

// ── 牌組 ────────────────────────────────────────────────────────
// 發出去的牌 = 玩家數 + 1（多出的 1 張最後進客房）。
// 有管家時另有 2 張蓋在鍋爐室旁、Level 8 再移出 2 張；殺人魔一定留在牌堆。
function buildSetup(level, playerCount, rng = Math.random) {
  const roles = rolesForLevel(level);
  const asideCount = roles.includes('butler') ? BUTLER_ASIDE : 0;
  const removedCount = LEVEL_REMOVED[level] ?? 0;
  const total = playerCount + 1 + asideCount + removedCount;
  const guests = shuffle(GUEST_CARDS, rng)
    .slice(0, Math.max(0, total - roles.length))
    .map(color => ({ kind: 'guest', color }));
  // 洗牌後才編號，避免從 id 推測角色
  const cards = shuffle([...roles.map(kind => ({ kind })), ...guests], rng)
    .map((c, i) => ({ id: `c${i}`, ...c }));
  const killer = cards.find(c => c.kind === 'killer');
  const others = cards.filter(c => c !== killer);
  const removed = others.splice(0, removedCount);
  const aside = others.splice(0, asideCount);
  // 單人試玩時特殊角色可能多於需要的張數，多的直接不用
  const deck = shuffle([killer, ...others.slice(0, playerCount)], rng);
  return { deck, aside, removed, hasGuest: guests.length > 0 };
}

const buildDeck = (level, playerCount, rng = Math.random) => buildSetup(level, playerCount, rng).deck;

// ── 開局 ────────────────────────────────────────────────────────
function startGame(game, playerIds, rng = Math.random, now = Date.now()) {
  if (game.phase !== 'lobby') throw new GameError('GAME_IN_PROGRESS', '遊戲已經開始');
  const n = playerIds.length;
  if (n < minPlayers()) throw new GameError('NOT_ENOUGH', `至少需要 ${minPlayers()} 位玩家！`);
  if (n > MAX_PLAYERS) throw new GameError('TOO_MANY', `最多 ${MAX_PLAYERS} 位玩家！`);
  const need = minPlayersForLevel(game.level);
  if (n < need) throw new GameError('NOT_ENOUGH', `Level ${game.level} 至少需要 ${need} 位玩家！`);
  const limit = maxPlayersForLevel(game.level);
  if (n > limit) throw new GameError('TOO_MANY', `Level ${game.level} 最多 ${limit} 位玩家，請改選其他難度！`);

  const order = shuffle(playerIds, rng);
  const locs = shuffle(PLAYER_LOCATIONS, rng).slice(0, n);
  const locations = {};
  playerIds.forEach((pid, i) => { locations[pid] = locs[i]; });

  const { deck, aside, removed, hasGuest } = buildSetup(game.level, n, rng);

  game.gameNo += 1;
  game.phase = 'passing';
  game.order = order;
  game.locations = locations;
  game.deck = deck;
  game.kept = {};
  game.lodgeRoomCard = null;
  game.asideCards = aside;
  game.asideShown = false;
  game.removedCards = removed;
  game.levelRoles = [...rolesForLevel(game.level), ...(hasGuest ? ['guest'] : [])];
  game.history = [];
  game.publicLog = [];
  game.votes = {};
  game.readyIds = [];
  game.reveals = [];
  game.result = null;
  game.endsAt = now + config.passLockSeconds * 1000;
  game.remaining = [...order];

  // 第一位玩家：從牌堆抽 2 張
  game.actorId = order[0];
  game.hand = [
    { card: game.deck.shift(), from: 'deck' },
    { card: game.deck.shift(), from: 'deck' },
  ];
  return game;
}

// ── 傳牌 ────────────────────────────────────────────────────────
// actor 留下 keepCardId；另一張傳給 passTo（尚無角色者），最後一位則放進客房。
function keepCard(game, playerId, keepCardId, passTo, now = Date.now()) {
  if (game.phase !== 'passing') throw new GameError('BAD_PHASE', '現在不是傳牌階段');
  if (playerId !== game.actorId) throw new GameError('NOT_YOUR_TURN', '還沒輪到你！');

  const keptEntry = game.hand.find(h => h.card.id === keepCardId);
  if (!keptEntry) throw new GameError('BAD_CARD', '選的牌不在你手上');
  const otherEntry = game.hand.find(h => h.card.id !== keepCardId);

  const isLast = game.remaining.length === 1;
  const candidates = game.remaining.filter(id => id !== playerId);
  if (!isLast) {
    if (!passTo || !candidates.includes(passTo)) {
      throw new GameError('BAD_TARGET', '只能傳給還沒有角色的玩家');
    }
  }

  const step = game.history.length + 1;
  game.kept[playerId] = keptEntry.card;
  game.remaining = game.remaining.filter(id => id !== playerId);

  const record = {
    step,
    playerId,
    hand: game.hand.map(h => ({ card: h.card, from: h.from })),
    kept: keptEntry.card,
    passed: otherEntry.card,
    passedTo: isLast ? LODGE_ROOM_ID : passTo,
  };
  game.history.push(record);
  game.publicLog.push({ step, from: playerId, to: record.passedTo });

  if (isLast) {
    game.lodgeRoomCard = otherEntry.card;
    game.actorId = null;
    game.endsAt = null;
    game.hand = [];
    return { done: true };
  }

  game.actorId = passTo;
  game.endsAt = now + config.passLockSeconds * 1000;
  game.hand = [
    { card: otherEntry.card, from: 'passed', fromPlayerId: playerId },
    { card: game.deck.shift(), from: 'deck' },
  ];
  return { done: false };
}

// 閱牌時間未到不能傳牌（由 socket 層呼叫；純規則函式 keepCard 不檢查，方便單元測試）
function assertPassUnlocked(game, now = Date.now()) {
  if (game.phase === 'passing' && game.endsAt && now < game.endsAt - PASS_LOCK_TOLERANCE_MS) {
    throw new GameError('TOO_EARLY', '請先閱牌，倒數結束才能傳牌');
  }
}

// 玩家離線時由房主（或離線計時器到期）代為決定：隨機留一張、隨機傳給候選人
function autoPlay(game, rng = Math.random) {
  if (game.phase !== 'passing' || !game.actorId) throw new GameError('BAD_PHASE', '現在不是傳牌階段');
  const keep = game.hand[Math.floor(rng() * game.hand.length)].card.id;
  const candidates = game.remaining.filter(id => id !== game.actorId);
  const target = candidates.length ? candidates[Math.floor(rng() * candidates.length)] : null;
  return keepCard(game, game.actorId, keep, target);
}

// ── 階段切換 ────────────────────────────────────────────────────
function beginDiscussion(game, now = Date.now()) {
  game.phase = 'discussion';
  game.endsAt = now + game.discussionSeconds * 1000;
}

// 投票有時限（endsAt 全員可見）；時間到未投的人視為棄票
function beginVoting(game, now = Date.now()) {
  game.phase = 'voting';
  game.endsAt = now + config.votingSeconds * 1000;
  game.votes = {};
  game.readyIds = [];
}

// 討論階段「想提早投票」的開關；回傳目前是否已按下
function toggleReady(game, playerId) {
  if (game.phase !== 'discussion') throw new GameError('BAD_PHASE', '現在不是討論階段');
  if (!game.order.includes(playerId)) throw new GameError('FORBIDDEN', '觀戰者不能操作');
  const i = game.readyIds.indexOf(playerId);
  if (i >= 0) game.readyIds.splice(i, 1); else game.readyIds.push(playerId);
  return i < 0;
}

// 連線中的玩家有過半想投票 → 可提早進入投票
function isMajorityReady(game, isOnline) {
  const online = game.order.filter(isOnline);
  if (!online.length) return false;
  const ready = online.filter(id => game.readyIds.includes(id));
  return ready.length * 2 > online.length;
}

// targetId = 被投地點的主人（地點由玩家持有，投票對象仍是「地點」），也可以是客房（LODGE_ROOM_ID）
// 規則：投票期間可改票（覆寫自己的票），直到全員投完自動開票、時間到或房主強制開票
function castVote(game, voterId, targetId) {
  if (game.phase !== 'voting') throw new GameError('BAD_PHASE', '現在不是投票階段');
  if (!game.order.includes(voterId)) throw new GameError('FORBIDDEN', '觀戰者不能投票');
  if (targetId !== LODGE_ROOM_ID && !game.order.includes(targetId)) {
    throw new GameError('BAD_TARGET', '只能投給玩家所在的地點或客房');
  }
  if (hasLostVote(game, voterId)) throw new GameError('FORBIDDEN', '管家公開身份後失去投票權');
  game.votes[voterId] = targetId;
}

// ── 角色能力 ────────────────────────────────────────────────────
const hasLostVote = (game, playerId) => game.reveals.some(r => r.kind === 'butler' && r.playerId === playerId);
const detectiveReveal = game => game.reveals.find(r => r.kind === 'detective') ?? null;

// 可否自動開票：有投票權且連線中的人都投完。有投票權的人全部離線時繼續等他們重連；
// 整局沒有任何人有投票權時直接開票。
function isVotingComplete(game, isOnline) {
  const eligible = game.order.filter(id => !hasLostVote(game, id));
  if (!eligible.length) return true;
  const online = eligible.filter(isOnline);
  return online.length > 0 && online.every(id => game.votes[id]);
}

// 目前階段中，這位玩家可否公開身份
function canReveal(game, playerId) {
  const kind = game.kept[playerId]?.kind;
  const usable = game.phase === 'discussion' ? DISCUSSION_ROLES
    : game.phase === 'reveal' ? REVEAL_ROLES : [];
  return usable.includes(kind) && !game.reveals.some(r => r.playerId === playerId);
}

// 票已全數公開；持有律師 / 富商的玩家可在期限內自願公開身份並發動能力（一次、不可撤回）。
function beginReveal(game, now = Date.now()) {
  game.phase = 'reveal';
  game.endsAt = now + REVEAL_SECONDS * 1000;
}

// 公開身份並發動能力。只有偵探需要 targetId（其他玩家的地點或客房），
// 偵探發動後應立即呼叫 resolveGame。
function revealAbility(game, playerId, targetId = null) {
  if (game.phase !== 'discussion' && game.phase !== 'reveal') {
    throw new GameError('BAD_PHASE', '現在不能發動能力');
  }
  if (detectiveReveal(game)) throw new GameError('BAD_PHASE', '偵探已指定，本局即將結算');
  if (game.reveals.some(r => r.playerId === playerId)) {
    throw new GameError('ALREADY_REVEALED', '你已經公開過身份了');
  }
  if (!canReveal(game, playerId)) throw new GameError('FORBIDDEN', '你現在沒有可發動的能力');

  const kind = game.kept[playerId].kind;
  if (kind === 'detective') {
    const valid = targetId === LODGE_ROOM_ID || (targetId !== playerId && game.order.includes(targetId));
    if (!valid) throw new GameError('BAD_TARGET', '請指定其他玩家的地點或客房');
    game.reveals.push({ playerId, kind, targetId });
  } else if (kind === 'lawyer') {
    // 作廢對象由律師自己的票決定；投客房或對方沒投票時，沒有票可作廢
    const voted = game.votes[playerId];
    game.reveals.push({ playerId, kind, targetId: voted && game.votes[voted] ? voted : null });
  } else {
    game.reveals.push({ playerId, kind });
  }
}

// 管家可以把看到的 2 張牌讓所有人看
function showAside(game, playerId) {
  if (!['discussion', 'voting', 'reveal'].includes(game.phase)) {
    throw new GameError('BAD_PHASE', '現在不能公開');
  }
  if (!hasLostVote(game, playerId)) throw new GameError('FORBIDDEN', '只有公開身份的管家可以這麼做');
  game.asideShown = true;
}

// ── 結算 ────────────────────────────────────────────────────────
// 偵探指定 → 直接進鍋爐室；否則：律師作廢 → 富商加權 → 計票。最後炸彈客優先判定 → 殺人魔判定
function resolveGame(game) {
  const detective = detectiveReveal(game);
  const voidedVoterIds = game.reveals.filter(r => r.kind === 'lawyer' && r.targetId).map(r => r.targetId);
  const weights = {};
  for (const r of game.reveals) if (r.kind === 'merchant') weights[r.playerId] = 2;

  const targets = [...game.order, LODGE_ROOM_ID];
  const voteCounts = {};
  for (const id of targets) voteCounts[id] = 0;
  for (const [voter, target] of Object.entries(game.votes)) {
    if (voidedVoterIds.includes(voter)) continue;
    voteCounts[target] += weights[voter] ?? 1;
  }

  const max = Math.max(0, ...Object.values(voteCounts));
  const boilerIds = detective ? [detective.targetId]
    : max === 0 ? [] : targets.filter(id => voteCounts[id] === max);
  const cardOf = id => (id === LODGE_ROOM_ID ? game.lodgeRoomCard : game.kept[id]);
  const boilerCards = boilerIds.map(cardOf);
  const bomberInBoiler = boilerCards.some(c => c.kind === 'bomber');
  const killerInBoiler = boilerCards.some(c => c.kind === 'killer');
  const winner = bomberInBoiler ? 'bomber' : killerInBoiler ? 'good' : 'killer';

  const winnerIds = game.order.filter(id => {
    const kind = game.kept[id].kind;
    if (winner === 'bomber') return kind === 'bomber';
    if (kind === 'bomber') return false;
    const isKillerTeam = KILLER_TEAM.includes(kind);
    return winner === 'killer' ? isKillerTeam : !isKillerTeam;
  });

  game.phase = 'result';
  game.endsAt = null;
  game.result = {
    voteCounts,
    votes: { ...game.votes },
    reveals: game.reveals.map(r => ({ ...r })),
    voidedVoterIds,
    detective: detective ? { ...detective } : null,
    boilerIds,
    winner,
    winnerIds,
    killerInLodgeRoom: game.lodgeRoomCard?.kind === 'killer',
  };
  game.result.awards = computeAwards(game, game.result, { killerTeam: KILLER_TEAM, lodgeRoomId: LODGE_ROOM_ID });
  return game.result;
}

// 回到大廳（保留設定與局數）
function resetToLobby(game) {
  const { level, discussionSeconds, gameNo } = game;
  Object.assign(game, createLobby({ level, discussionSeconds }), { gameNo });
}

// ── 依觀看者過濾 ────────────────────────────────────────────────
// 核心保證：他人角色牌（含客房）在 result 之前永遠不會出現在回傳值內。
function cardView(c) {
  return c.kind === 'guest' ? { id: c.id, kind: 'guest', color: c.color } : { id: c.id, kind: c.kind };
}

function buildView(game, viewerId = null) {
  const inGame = game.phase !== 'lobby';
  const isPlayer = inGame && game.order.includes(viewerId);

  const view = {
    phase: game.phase,
    level: game.level,
    discussionSeconds: game.discussionSeconds,
    gameNo: game.gameNo,
    order: inGame ? [...game.order] : [],
    locations: inGame ? { ...game.locations } : {},
    actorId: game.actorId,
    keptIds: Object.keys(game.kept),
    lodgeRoomFilled: !!game.lodgeRoomCard,
    minPlayers: minPlayersForLevel(game.level),
    maxPlayers: maxPlayersForLevel(game.level),
    publicLog: [...game.publicLog],
    endsAt: game.endsAt,
    // 傳牌者離線：到這個時間若仍離線，伺服器自動代傳（全員可見）
    afkActorId: game.afkEndsAt ? game.actorId : null,
    afkEndsAt: game.afkEndsAt ?? null,
    readyIds: game.phase === 'discussion' ? [...game.readyIds] : [],
    serverNow: Date.now(), // 讓前端校正與伺服器的時鐘差
    votedIds: game.phase === 'voting' ? Object.keys(game.votes) : [],
    // 開票階段：票全員可見（結算後的票在 result 內）
    votes: game.phase === 'reveal' ? { ...game.votes } : {},
    // 已公開的身份與能力是公開資訊
    reveals: inGame ? game.reveals.map(r => ({ ...r })) : [],
    lostVoteIds: inGame ? game.order.filter(id => hasLostVote(game, id)) : [],
    asideCount: inGame ? game.asideCards.length : 0,
    asideCards: inGame && game.asideShown ? game.asideCards.map(cardView) : null,
    levelRoles: inGame ? [...game.levelRoles] : [],
    deckLeft: game.deck.length,
    me: null,
    result: null,
  };

  if (isPlayer) {
    const me = { isPlayer: true, card: null, hand: [], passTargets: [], myVote: null, canReveal: false, asideCards: null };
    if (game.kept[viewerId]) me.card = cardView(game.kept[viewerId]);
    if (game.phase === 'passing' && game.actorId === viewerId) {
      me.hand = game.hand.map(h => ({ ...cardView(h.card), from: h.from, fromPlayerId: h.fromPlayerId ?? null }));
      if (game.remaining.length > 1) me.passTargets = game.remaining.filter(id => id !== viewerId);
    }
    if (game.phase === 'voting' || game.phase === 'reveal') me.myVote = game.votes[viewerId] ?? null;
    me.canReveal = canReveal(game, viewerId);
    if (hasLostVote(game, viewerId)) me.asideCards = game.asideCards.map(cardView);
    view.me = me;
  }

  if (game.phase === 'result' && game.result) {
    const cards = {};
    for (const id of game.order) cards[id] = cardView(game.kept[id]);
    view.result = {
      ...game.result,
      cards,
      lodgeRoomCard: game.lodgeRoomCard ? cardView(game.lodgeRoomCard) : null,
      asideCards: game.asideCards.map(cardView),
      removedCards: game.removedCards.map(cardView),
      // 真相回放：每次傳牌「看到什麼、留了什麼、傳給誰」
      replay: game.history.map(h => ({
        step: h.step,
        playerId: h.playerId,
        hand: h.hand.map(x => ({ ...cardView(x.card), from: x.from })),
        keptId: h.kept.id,
        passedId: h.passed.id,
        passedTo: h.passedTo,
      })),
    };
  }
  return view;
}

class GameError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

module.exports = {
  config, assertPassUnlocked,
  isSoloTest, minPlayers, MIN_PLAYERS, MAX_PLAYERS, LEVELS, LEVEL_ROLES, LEVEL_PLAYERS, REVEAL_SECONDS,
  minPlayersForLevel, maxPlayersForLevel, hasRevealPhase, hasLostVote, detectiveReveal, showAside, isVotingComplete,
  DISCUSSION_CHOICES, DEFAULT_DISCUSSION_SECONDS,
  PLAYER_LOCATIONS, GUEST_CARDS, PHASES, LODGE_ROOM_ID,
  GameError, shuffle, normalizeSettings,
  createLobby, buildSetup, buildDeck, startGame, keepCard, autoPlay,
  beginDiscussion, beginVoting, toggleReady, isMajorityReady, castVote, beginReveal, revealAbility, resolveGame, resetToLobby, buildView,
};
