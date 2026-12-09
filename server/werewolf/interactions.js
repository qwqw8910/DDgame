'use strict';

// ================================================================
//  月夜村莊 3D 營火 — 互動轉發（轉頭、動作、丟東西、添柴、幽靈頻道）
//  規格：docs/werewolf-3d-plan.md 第 4 節。純函式，不碰 socket，方便單元測試。
//
//  這些事件「不存狀態、不走 pushState」：index.js 依這裡算出的收件人，對每個 socket 個別發送。
//  防洩密（4.4）都集中在 interactionAudience：
//    1 發牌階段全部丟棄          2 夜晚只有目前步驟的行動者（狼人步驟的狼 → 狼與幽靈）；入夜倒數丟棄
//    5 出局者的互動只給幽靈      6 幽靈資格要等遺言／開槍結束（見 gameLogic.isGhost）
//    7 遺言／獵人階段的發言者可做動作、不能丟東西      8 觀戰者一律丟棄（呼叫端只傳入玩家 id）
//    9 冷卻與頻率由這裡記時間
// ================================================================

const L = require('./gameLogic');

const EMOTES = ['raise', 'point', 'slam', 'shrug', 'laugh', 'nod', 'shake'];
const THROW_ITEMS = ['tomato', 'slipper', 'flower'];
const KINDS = ['head', 'emote', 'throw', 'fuel', 'ghost-chat'];
const GHOST_CHAT_MAX = 100;

// 冷卻（毫秒）：head 每秒最多 4 次；emote 2 秒；throw 每人 5 秒；fuel 10 秒
const COOLDOWN_MS = { head: 250, emote: 2000, throw: 5000, fuel: 10000, 'ghost-chat': 600 };
const TARGET_HIT_MS = 2000; // 同一目標 2 秒內只能被砸一次

const uniq = ids => [...new Set(ids)];

// 目前是不是在「發言」（輪流發言、PK、遺言、獵人開槍）
function isSpeaking(game, id) {
  if ((game.phase === 'speak' || game.phase === 'pk') && L.currentSpeakerId(game) === id) return true;
  return (game.phase === 'lastwords' || game.phase === 'hunter') && game.actorId === id;
}

// 收件人 id 清單（空陣列 = 丟棄）。recipientIds：房內「玩家」（不含觀戰者）目前連線的 id。
// opts：{ now, target }（target：丟東西的目標 id）
function interactionAudience(game, senderId, kind, recipientIds, opts = {}) {
  const now = opts.now ?? Date.now();
  if (!KINDS.includes(kind) || !recipientIds.includes(senderId)) return [];
  const everyone = uniq(recipientIds);
  const ghosts = everyone.filter(id => L.isGhost(game, id));

  if (kind === 'ghost-chat') return L.isGhost(game, senderId) ? ghosts : [];

  // 大廳是遊樂場：還沒發牌，沒有可洩漏的資訊，只受冷卻限制（但不能丟自己）
  if (game.phase === 'lobby') return kind === 'throw' && opts.target === senderId ? [] : everyone;

  const seat = L.seatOf(game, senderId);
  if (!seat || seat.left) return [];
  if (game.phase === 'dealing') return []; // 規則 1
  if (game.phase === 'finished') return everyone; // 身份都攤開了

  if (!seat.alive) {
    // 規則 7：遺言／獵人階段的發言者等同活人，可以做動作，但不能丟東西、添柴
    const standing = (game.phase === 'lastwords' || game.phase === 'hunter') && game.actorId === senderId;
    if (standing) return kind === 'head' || kind === 'emote' ? everyone : [];
    // 規則 5、6：其餘出局者只有在具幽靈資格後，才能做動作，而且只給幽靈
    if (!L.isGhost(game, senderId)) return [];
    return kind === 'head' || kind === 'emote' ? ghosts : [];
  }

  // 規則 2：夜晚（含入夜倒數）
  if (game.phase === 'night') {
    if (game.night?.startsAt > now) return [];
    if (kind !== 'head' && kind !== 'emote') return [];
    const cur = L.currentStep(game);
    if (cur?.step !== 'wolves' || seat.role !== 'wolf') return [];
    const wolves = everyone.filter((id) => { const s = L.seatOf(game, id); return s && s.alive && !s.left && s.role === 'wolf'; });
    return uniq([...wolves, ...ghosts]);
  }

  // 白天
  if (kind === 'throw') {
    const mode = game.settings?.throwMode ?? 'all';
    if (mode === 'off') return [];
    const t = L.seatOf(game, opts.target);
    const targetStanding = t && !t.alive && (game.phase === 'lastwords' || game.phase === 'hunter') && game.actorId === t.id;
    if (!t || t.left || (!t.alive && !targetStanding) || t.id === senderId) return [];
    if (mode === 'no-speaker' && isSpeaking(game, t.id)) return [];
  }
  return everyone;
}

// 冷卻狀態存在 game._ix（index.js 的 newGame 不需要預先建立）
function cooldownOk(game, senderId, kind, now, target) {
  const st = (game._ix ??= { last: {}, hit: {} });
  const key = `${senderId}|${kind === 'ghost-chat' ? 'ghost-chat' : kind}`;
  if (now - (st.last[key] ?? -Infinity) < COOLDOWN_MS[kind]) return false;
  if (kind === 'throw' && now - (st.hit[target] ?? -Infinity) < TARGET_HIT_MS) return false;
  st.last[key] = now;
  if (kind === 'throw') st.hit[target] = now;
  return true;
}

const knownSeat = (game, id, recipientIds) => typeof id === 'string' && (game.phase === 'lobby' ? recipientIds.includes(id) : !!L.seatOf(game, id));

// 驗證 payload、算收件人、記冷卻。回傳 null（丟棄）或 { to: [playerId], event }
function dispatch(game, senderId, kind, payload = {}, recipientIds = [], now = Date.now()) {
  const p = payload ?? {};
  const event = { kind, from: senderId, at: now };
  let target = null;

  if (kind === 'head') {
    target = p.target == null ? null : p.target;
    if (target !== null && !knownSeat(game, target, recipientIds)) return null;
    event.target = target;
  } else if (kind === 'emote') {
    if (!EMOTES.includes(p.name)) return null;
    target = p.target == null ? null : p.target;
    if (target !== null && !knownSeat(game, target, recipientIds)) return null;
    event.name = p.name; event.target = target;
  } else if (kind === 'throw') {
    if (!THROW_ITEMS.includes(p.item) || !knownSeat(game, p.target, recipientIds)) return null;
    target = p.target; event.item = p.item; event.target = target;
  } else if (kind === 'ghost-chat') {
    const text = typeof p.text === 'string' ? p.text.trim().slice(0, GHOST_CHAT_MAX) : '';
    if (!text) return null;
    event.text = text;
  } else if (kind !== 'fuel') return null;

  const to = interactionAudience(game, senderId, kind, recipientIds, { now, target });
  if (!to.length) return null;
  if (!cooldownOk(game, senderId, kind, now, target)) return null;
  // 轉頭不用回送給自己
  return { to: kind === 'head' ? to.filter(id => id !== senderId) : to, event };
}

module.exports = {
  EMOTES, THROW_ITEMS, KINDS, COOLDOWN_MS, TARGET_HIT_MS, GHOST_CHAT_MAX,
  isSpeaking, interactionAudience, cooldownOk, dispatch,
};
