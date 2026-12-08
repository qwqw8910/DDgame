'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../../mountain-lodge/gameLogic');

const ids = n => Array.from({ length: n }, (_, i) => `p${i + 1}`);

// 一路隨機打完傳牌階段
function playPassing(game) {
  while (game.actorId) L.autoPlay(game);
  L.beginDiscussion(game);
  L.beginVoting(game);
}

test('牌數 = 玩家數 + 1，Level 1 = 殺人魔 + 全客人', () => {
  for (let n = 3; n <= 4; n++) {
    const deck = L.buildDeck(1, n);
    assert.equal(deck.length, n + 1);
    assert.equal(deck.filter(c => c.kind === 'killer').length, 1);
    assert.equal(deck.filter(c => c.kind === 'guest').length, n);
    assert.equal(new Set(deck.map(c => c.id)).size, n + 1);
  }
});

test('Level 2 加入 1 位共犯', () => {
  const deck = L.buildDeck(2, 4);
  assert.equal(deck.length, 5);
  assert.equal(deck.filter(c => c.kind === 'accomplice').length, 1);
  assert.equal(deck.filter(c => c.kind === 'guest').length, 3);
});

test('客人牌只有黃 2、藍 1、紅 1，各 Level 的客人都有顏色', () => {
  const colors = L.buildDeck(1, 4).filter(c => c.kind === 'guest').map(c => c.color).sort();
  assert.deepEqual(colors, ['blue', 'red', 'yellow', 'yellow']);
  for (const level of L.LEVELS) {
    for (let n = L.LEVEL_PLAYERS[level][0]; n <= L.LEVEL_PLAYERS[level][1]; n++) {
      const { deck, aside, removed } = L.buildSetup(level, n);
      const guests = [...deck, ...aside, ...removed].filter(c => c.kind === 'guest');
      assert.ok(guests.every(c => L.GUEST_CARDS.includes(c.color)));
      assert.ok(guests.filter(c => c.color === 'yellow').length <= 2);
    }
  }
});

test('開局：地點不重複且不含客房/鍋爐室；首位抽 2 張', () => {
  const g = L.createLobby({ level: 3 });
  L.startGame(g, ids(5));
  assert.equal(g.phase, 'passing');
  assert.equal(new Set(Object.values(g.locations)).size, 5);
  assert.ok(Object.values(g.locations).every(l => L.PLAYER_LOCATIONS.includes(l)));
  assert.equal(g.hand.length, 2);
  assert.equal(g.deck.length, 6 - 2);
});

test('人數不足 / 過多 / 重複開始會被拒絕', () => {
  assert.throws(() => L.startGame(L.createLobby(), ids(L.MIN_PLAYERS - 1)), { code: 'NOT_ENOUGH' });
  assert.throws(() => L.startGame(L.createLobby(), ids(7)), { code: 'TOO_MANY' });
  const g = L.createLobby();
  L.startGame(g, ids(3));
  assert.throws(() => L.startGame(g, ids(3)), { code: 'GAME_IN_PROGRESS' });
});

test('傳牌：每人恰好留 1 張，最後一張進客房，所有牌守恆', () => {
  for (const level of L.LEVELS) {
    for (let n = L.LEVEL_PLAYERS[level][0]; n <= L.LEVEL_PLAYERS[level][1]; n++) {
      const g = L.createLobby({ level });
      L.startGame(g, ids(n));
      const all = [...g.deck, ...g.hand.map(h => h.card)].map(c => c.id).sort();
      playPassing(g);
      assert.equal(Object.keys(g.kept).length, n);
      assert.ok(g.lodgeRoomCard);
      const after = [...Object.values(g.kept), g.lodgeRoomCard].map(c => c.id).sort();
      assert.deepEqual(after, all);
      assert.equal(g.deck.length, 0);
      assert.equal(g.history.length, n);
    }
  }
});

test('傳牌驗證：非本人回合、傳給已有角色者、傳給自己、拿不在手上的牌', () => {
  const g = L.createLobby();
  L.startGame(g, ids(4));
  const actor = g.actorId;
  const other = ids(4).find(p => p !== actor);
  const [c1] = g.hand;
  assert.throws(() => L.keepCard(g, other, c1.card.id, actor), { code: 'NOT_YOUR_TURN' });
  assert.throws(() => L.keepCard(g, actor, 'nope', other), { code: 'BAD_CARD' });
  assert.throws(() => L.keepCard(g, actor, c1.card.id, actor), { code: 'BAD_TARGET' });
  assert.throws(() => L.keepCard(g, actor, c1.card.id, null), { code: 'BAD_TARGET' });

  L.keepCard(g, actor, c1.card.id, other);
  // actor 已留牌，不能再被傳牌
  const next = g.actorId;
  const keepNext = g.hand[0].card.id;
  assert.throws(() => L.keepCard(g, next, keepNext, actor), { code: 'BAD_TARGET' });
});

test('第二位起手上 = 收到的牌 + 抽 1 張', () => {
  const g = L.createLobby();
  L.startGame(g, ids(4));
  const actor = g.actorId;
  const target = ids(4).find(p => p !== actor);
  L.keepCard(g, actor, g.hand[0].card.id, target);
  assert.equal(g.actorId, target);
  assert.deepEqual(g.hand.map(h => h.from), ['passed', 'deck']);
  const me = L.buildView(g, target).me;
  assert.equal(me.hand[0].fromPlayerId, actor);
  assert.equal(me.hand[1].fromPlayerId, null);
});

test('投票：只能投玩家地點或客房；結算取最高票；平票全進鍋爐室', () => {
  const g = L.createLobby();
  L.startGame(g, ids(4));
  playPassing(g);
  assert.throws(() => L.castVote(g, 'p1', 'zzz'), { code: 'BAD_TARGET' });
  assert.throws(() => L.castVote(g, 'ghost', 'p1'), { code: 'FORBIDDEN' });
  L.castVote(g, 'p1', 'p2');
  L.castVote(g, 'p2', 'p2');
  L.castVote(g, 'p3', 'p3');
  L.castVote(g, 'p4', 'p3');
  const r = L.resolveGame(g);
  assert.deepEqual(r.boilerIds.sort(), ['p2', 'p3']);
  assert.equal(g.phase, 'result');
});

test('客房也可以被投票；得票最高時客房的牌進鍋爐室', () => {
  const g = L.createLobby();
  L.startGame(g, ids(4));
  playPassing(g);
  for (const v of g.order) L.castVote(g, v, L.LODGE_ROOM_ID);
  const r = L.resolveGame(g);
  assert.deepEqual(r.boilerIds, [L.LODGE_ROOM_ID]);
  assert.equal(r.voteCounts[L.LODGE_ROOM_ID], 4);
  assert.equal(r.winner, g.lodgeRoomCard.kind === 'killer' ? 'good' : 'killer');
});

test('勝負：殺人魔進鍋爐室 → 好人贏；否則殺人魔陣營贏', () => {
  const g = L.createLobby({ level: 2 });
  L.startGame(g, ids(4));
  playPassing(g);
  const killerId = g.order.find(id => g.kept[id].kind === 'killer');

  if (killerId) {
    for (const v of g.order) L.castVote(g, v, killerId);
    const r = L.resolveGame(g);
    assert.equal(r.winner, 'good');
    assert.ok(r.winnerIds.every(id => g.kept[id].kind === 'guest'));
  }

  // 重新開一局：送客人進鍋爐室
  const g2 = L.createLobby({ level: 2 });
  L.startGame(g2, ids(4));
  playPassing(g2);
  const guest2 = g2.order.find(id => g2.kept[id].kind === 'guest');
  for (const v of g2.order) L.castVote(g2, v, guest2);
  assert.equal(L.resolveGame(g2).winner, 'killer');

});

test('共犯單獨進鍋爐室，殺人魔陣營仍獲勝', () => {
  let found = false;
  for (let i = 0; i < 200 && !found; i++) {
    const g = L.createLobby({ level: 2 });
    L.startGame(g, ids(4));
    playPassing(g);
    const acc = g.order.find(id => g.kept[id].kind === 'accomplice');
    if (!acc) continue; // 共犯在客房
    found = true;
    for (const v of g.order) L.castVote(g, v, acc);
    assert.equal(L.resolveGame(g).winner, 'killer');
  }
  assert.ok(found);
});

test('無人投票 → 鍋爐室為空，殺人魔陣營獲勝', () => {
  const g = L.createLobby();
  L.startGame(g, ids(3));
  playPassing(g);
  const r = L.resolveGame(g);
  assert.deepEqual(r.boilerIds, []);
  assert.equal(r.winner, 'killer');
});

test('隱藏資訊：結算前他人視圖不含任何他人 / 客房的角色牌', () => {
  const g = L.createLobby({ level: 2 });
  L.startGame(g, ids(5));
  // 傳牌途中與結束後（討論 / 投票）都檢查
  const check = () => {
    for (const viewer of [...ids(5), null, 'spectator']) {
      const view = L.buildView(g, viewer);
      const json = JSON.stringify(view);
      const own = view.me?.card?.id;
      const handIds = (view.me?.hand ?? []).map(c => c.id);
      for (const card of [...Object.values(g.kept), g.lodgeRoomCard].filter(Boolean)) {
        if (card.id === own || handIds.includes(card.id)) continue;
        assert.ok(!json.includes(`"${card.id}"`), `${viewer} 的視圖洩漏了牌 ${card.id}`);
      }
      assert.equal(view.result, null);
    }
  };
  while (g.actorId) { check(); L.autoPlay(g); }
  check();
  L.beginDiscussion(g);
  check();
  L.beginVoting(g);
  check();
});

test('只有輪到的玩家看得到手牌與可傳對象；觀戰者沒有 me', () => {
  const g = L.createLobby();
  L.startGame(g, ids(4));
  const actor = g.actorId;
  const other = ids(4).find(p => p !== actor);
  assert.equal(L.buildView(g, actor).me.hand.length, 2);
  assert.equal(L.buildView(g, actor).me.passTargets.length, 3);
  assert.equal(L.buildView(g, other).me.hand.length, 0);
  assert.equal(L.buildView(g, 'spectator').me, null);
});

test('結算視圖：揭露所有牌與傳牌回放', () => {
  const g = L.createLobby();
  L.startGame(g, ids(4));
  playPassing(g);
  L.resolveGame(g);
  const v = L.buildView(g, 'p1');
  assert.equal(Object.keys(v.result.cards).length, 4);
  assert.ok(v.result.lodgeRoomCard);
  assert.equal(v.result.replay.length, 4);
  assert.equal(v.result.replay.at(-1).passedTo, 'lodge-room');
});

test('設定正規化與回到大廳', () => {
  assert.deepEqual(L.normalizeSettings({ level: 9, discussionSeconds: 7 }), { level: 1, discussionSeconds: 180 });
  assert.deepEqual(L.normalizeSettings({ level: 2, discussionSeconds: 300 }), { level: 2, discussionSeconds: 300 });
  const g = L.createLobby({ level: 2, discussionSeconds: 60 });
  L.startGame(g, ids(3));
  L.resetToLobby(g);
  assert.equal(g.phase, 'lobby');
  assert.equal(g.level, 2);
  assert.equal(g.discussionSeconds, 60);
  assert.equal(g.gameNo, 1);
});

// ── Level 3–5 ────────────────────────────────────────────────────
// 手動指定每人角色，直接進入投票階段
function rigged(level, kinds, votes) {
  const n = kinds.length;
  const g = L.createLobby({ level });
  L.startGame(g, ids(n));
  g.phase = 'voting';
  g.order = ids(n);
  g.kept = Object.fromEntries(kinds.map((k, i) => [`p${i + 1}`, { id: `k${i}`, kind: k }]));
  g.lodgeRoomCard = { id: 'room', kind: 'guest', color: 'red' };
  g.votes = votes;
  return g;
}

test('Level 3–8 牌組配置與牌數', () => {
  const kinds = (lv, n) => L.buildDeck(lv, n).map(c => c.kind).sort();
  assert.deepEqual(kinds(3, 4), ['accomplice', 'guest', 'guest', 'killer', 'lawyer']);
  assert.deepEqual(kinds(4, 3), ['bomber', 'guest', 'guest', 'killer']);
  assert.deepEqual(kinds(5, 4), ['bomber', 'guest', 'guest', 'killer', 'merchant']);
  assert.deepEqual(kinds(6, 4), ['bomber', 'detective', 'guest', 'guest', 'killer']);
  for (const lv of L.LEVELS) {
    for (let n = L.LEVEL_PLAYERS[lv][0]; n <= L.LEVEL_PLAYERS[lv][1]; n++) assert.equal(L.buildDeck(lv, n).length, n + 1);
  }
});

test('管家局：2 張蓋在鍋爐室旁、Level 8 另移出 2 張；殺人魔一定在牌堆；客人數符合原版', () => {
  const guests = { 7: { 4: 0, 5: 1, 6: 2 }, 8: { 4: 2, 5: 3, 6: 4 } };
  for (const level of [7, 8]) {
    for (let n = 4; n <= 6; n++) {
      for (let i = 0; i < 30; i++) {
        const { deck, aside, removed } = L.buildSetup(level, n);
        const all = [...deck, ...aside, ...removed];
        assert.equal(deck.length, n + 1);
        assert.equal(aside.length, 2);
        assert.equal(removed.length, level === 8 ? 2 : 0);
        assert.equal(all.filter(c => c.kind === 'guest').length, guests[level][n]);
        assert.equal(new Set(all.map(c => c.id)).size, all.length);
        assert.ok(deck.some(c => c.kind === 'killer'));
      }
    }
  }
});

test('各 Level 人數上限；超過時拒絕開局', () => {
  assert.throws(() => L.startGame(L.createLobby({ level: 1 }), ids(5)), { code: 'TOO_MANY' });
  assert.throws(() => L.startGame(L.createLobby({ level: 4 }), ids(6)), { code: 'TOO_MANY' });
  assert.doesNotThrow(() => L.startGame(L.createLobby({ level: 8 }), ids(6)));
});

// 單人試玩旗標只看環境變數 LODGE_SOLO_TEST=1；測試內臨時開啟
function withSolo(fn) {
  const prev = process.env.LODGE_SOLO_TEST;
  process.env.LODGE_SOLO_TEST = '1';
  try { return fn(); } finally {
    if (prev === undefined) delete process.env.LODGE_SOLO_TEST; else process.env.LODGE_SOLO_TEST = prev;
  }
}

test('預設（未設 LODGE_SOLO_TEST）1–2 人不能開局，view 帶人數範圍', () => {
  assert.equal(L.isSoloTest(), false);
  assert.throws(() => L.startGame(L.createLobby({ level: 1 }), ids(1)), { code: 'NOT_ENOUGH' });
  assert.throws(() => L.startGame(L.createLobby({ level: 4 }), ids(2)), { code: 'NOT_ENOUGH' });
  const v = L.buildView(L.createLobby({ level: 3 }), null);
  assert.equal(v.minPlayers, 4);
  assert.equal(v.maxPlayers, 6);
});

test('Level 3、5–8 至少 4 人（solo 模式不限）', () => {
  for (const level of [3, 5, 6, 7, 8]) {
    assert.throws(() => L.startGame(L.createLobby({ level }), ids(3)), { code: 'NOT_ENOUGH' });
  }
  assert.doesNotThrow(() => L.startGame(L.createLobby({ level: 4 }), ids(3)));
});

test('律師公開：自己投的地點主人，其 1 票作廢；不能重複公開', () => {
  const g = rigged(3, ['lawyer', 'killer', 'guest', 'guest'], { p1: 'p2', p2: 'p3', p3: 'p2', p4: 'p3' });
  L.beginReveal(g);
  assert.throws(() => L.revealAbility(g, 'p2'), { code: 'FORBIDDEN' });
  L.revealAbility(g, 'p1', 'p3'); // 律師投 p2 → 作廢 p2 的票，前端帶的對象無效
  assert.throws(() => L.revealAbility(g, 'p1'), { code: 'ALREADY_REVEALED' });
  const r = L.resolveGame(g);
  assert.deepEqual(r.voidedVoterIds, ['p2']);
  assert.equal(r.voteCounts.p3, 1);
  assert.equal(r.voteCounts.p2, 2);
});

test('律師投客房或對方沒投票：可公開，但沒有票作廢', () => {
  for (const votes of [{ p1: L.LODGE_ROOM_ID, p2: 'p3' }, { p1: 'p4', p2: 'p3' }]) {
    const g = rigged(3, ['lawyer', 'killer', 'guest', 'guest'], votes);
    L.beginReveal(g);
    L.revealAbility(g, 'p1');
    const r = L.resolveGame(g);
    assert.deepEqual(r.voidedVoterIds, []);
    assert.equal(r.voteCounts.p3, 1);
  }
});

test('富商公開後票算 2 票；不公開算 1 票', () => {
  const votes = { p1: 'p2', p2: 'p3', p3: 'p3', p4: 'p2' };
  const g1 = rigged(5, ['merchant', 'killer', 'guest', 'bomber'], votes);
  L.beginReveal(g1);
  L.revealAbility(g1, 'p1');
  assert.equal(L.resolveGame(g1).voteCounts.p2, 3);

  const g2 = rigged(5, ['merchant', 'killer', 'guest', 'bomber'], votes);
  L.beginReveal(g2);
  const r = L.resolveGame(g2);
  assert.equal(r.voteCounts.p2, 2);
  assert.equal(r.voteCounts.p3, 2);
});

test('律師可作廢已公開的富商的票（先作廢、後加權）', () => {
  const g = rigged(5, ['merchant', 'killer', 'guest', 'bomber'], { p1: 'p2', p3: 'p1' });
  g.kept.p3 = { id: 'x', kind: 'lawyer' };
  L.beginReveal(g);
  L.revealAbility(g, 'p1');
  L.revealAbility(g, 'p3'); // 律師投富商 p1
  assert.equal(L.resolveGame(g).voteCounts.p2, 0);
});

test('炸彈客進鍋爐室 → 單獨獲勝，即使殺人魔同時進鍋爐室', () => {
  const g = rigged(4, ['bomber', 'killer', 'guest', 'guest'], { p1: 'p1', p2: 'p2', p3: 'p1', p4: 'p2' });
  const r = L.resolveGame(g);
  assert.equal(r.winner, 'bomber');
  assert.deepEqual(r.winnerIds, ['p1']);
});

test('炸彈客沒進鍋爐室：照殺人魔勝負判定，炸彈客不算贏', () => {
  const good = rigged(4, ['bomber', 'killer', 'guest', 'guest'], { p1: 'p2', p2: 'p2', p3: 'p2', p4: 'p2' });
  const r1 = L.resolveGame(good);
  assert.equal(r1.winner, 'good');
  assert.deepEqual(r1.winnerIds, ['p3', 'p4']);

  const bad = rigged(4, ['bomber', 'killer', 'guest', 'guest'], { p1: 'p3', p2: 'p3', p3: 'p3', p4: 'p3' });
  const r2 = L.resolveGame(bad);
  assert.equal(r2.winner, 'killer');
  assert.deepEqual(r2.winnerIds, ['p2']);
});

test('開票階段視圖：能力資格只給持有者；票與公開能力全員可見', () => {
  const g = rigged(3, ['lawyer', 'killer', 'accomplice', 'guest'], { p1: 'p2', p2: 'p3', p3: 'p2' });
  L.beginReveal(g);
  assert.equal(L.buildView(g, 'p1').me.canReveal, true);
  assert.equal(L.buildView(g, 'p2').me.canReveal, false);
  assert.equal(L.buildView(g, null).votes.p1, 'p2');
  L.revealAbility(g, 'p1');
  assert.equal(L.buildView(g, 'p1').me.canReveal, false);
  assert.deepEqual(L.buildView(g, 'p3').reveals, [{ playerId: 'p1', kind: 'lawyer', targetId: 'p2' }]);
  assert.equal(JSON.stringify(L.buildView(g, 'p3')).includes('"kind":"killer"'), false);
});

test('單人試玩（LODGE_SOLO_TEST=1）：1 人可完整跑完傳牌 → 投票 → 結算', () => withSolo(() => {
  for (const level of L.LEVELS) {
    const g = L.createLobby({ level });
    L.startGame(g, ['p1']);
    const { done } = L.keepCard(g, 'p1', g.hand[0].card.id, null);
    assert.equal(done, true);
    L.beginDiscussion(g);
    L.beginVoting(g);
    L.castVote(g, 'p1', 'p1');
    L.beginReveal(g);
    const r = L.resolveGame(g);
    assert.equal(r.boilerIds[0], 'p1');
  }
}));

test('閱牌倒數：發牌時設定解鎖時間，時間未到不能傳牌，傳牌後下一位重新倒數', () => {
  const g = L.createLobby({ level: 1 });
  const t0 = 1_000_000;
  L.startGame(g, ['p1', 'p2', 'p3'], Math.random, t0);
  assert.equal(g.endsAt, t0 + L.config.passLockSeconds * 1000);
  assert.throws(() => L.assertPassUnlocked(g, t0 + 3000), { code: 'TOO_EARLY' });
  assert.doesNotThrow(() => L.assertPassUnlocked(g, g.endsAt));
  const actor = g.actorId;
  const target = g.remaining.find(id => id !== actor);
  L.keepCard(g, actor, g.hand[0].card.id, target, t0 + 20_000);
  assert.equal(g.endsAt, t0 + 20_000 + L.config.passLockSeconds * 1000);
});

// ── 偵探 / 管家 ──────────────────────────────────────────────────
function discussing(level, kinds) {
  const g = rigged(level, kinds, {});
  g.phase = 'discussion';
  return g;
}

test('偵探：討論時指定一處直接進鍋爐室結算，不看票', () => {
  const cases = [['p2', 'good'], ['p3', 'bomber'], ['p4', 'killer'], [L.LODGE_ROOM_ID, 'killer']];
  for (const [target, winner] of cases) {
    const g = discussing(6, ['detective', 'killer', 'bomber', 'guest']);
    assert.throws(() => L.revealAbility(g, 'p1', 'p1'), { code: 'BAD_TARGET' });
    assert.throws(() => L.revealAbility(g, 'p1', 'zzz'), { code: 'BAD_TARGET' });
    L.revealAbility(g, 'p1', target);
    const r = L.resolveGame(g);
    assert.deepEqual(r.boilerIds, [target]);
    assert.equal(r.winner, winner);
    assert.deepEqual(r.detective, { playerId: 'p1', kind: 'detective', targetId: target });
  }
});

test('偵探只能在討論階段發動；不發動就照常投票', () => {
  const g = rigged(6, ['detective', 'killer', 'bomber', 'guest'], { p1: 'p2', p3: 'p2' });
  assert.throws(() => L.revealAbility(g, 'p1', 'p2'), { code: 'BAD_PHASE' });
  assert.equal(L.resolveGame(g).detective, null);
});

test('管家：公開後看得到離場的 2 張牌、失去投票權；其他人要等管家公開給大家看', () => {
  const g = discussing(7, ['butler', 'killer', 'guest', 'guest']);
  g.asideCards = [{ id: 'a1', kind: 'lawyer' }, { id: 'a2', kind: 'bomber' }];
  assert.equal(L.buildView(g, 'p1').me.asideCards, null);
  assert.throws(() => L.showAside(g, 'p1'), { code: 'FORBIDDEN' });

  L.revealAbility(g, 'p1');
  assert.deepEqual(L.buildView(g, 'p1').me.asideCards.map(c => c.id), ['a1', 'a2']);
  for (const viewer of ['p2', null]) {
    const json = JSON.stringify(L.buildView(g, viewer));
    assert.ok(!json.includes('"a1"') && !json.includes('"a2"'));
  }
  L.showAside(g, 'p1');
  assert.equal(L.buildView(g, 'p2').asideCards.length, 2);

  L.beginVoting(g);
  assert.throws(() => L.castVote(g, 'p1', 'p2'), { code: 'FORBIDDEN' });
  L.castVote(g, 'p3', 'p2');
  L.beginReveal(g);
  assert.deepEqual(L.buildView(g, 'p2').lostVoteIds, ['p1'], '進開票階段不能清掉管家的公開紀錄');
});

test('自動開票：有投票權的人離線時要等；全員都沒有投票權才直接開票', () => {
  const g = discussing(7, ['butler', 'killer', 'guest', 'guest']);
  L.revealAbility(g, 'p1');
  L.beginVoting(g);
  const only = (...online) => id => online.includes(id);
  assert.equal(L.isVotingComplete(g, only('p1')), false, '只剩管家在線，不能跳過投票');
  assert.equal(L.isVotingComplete(g, only()), false);
  L.castVote(g, 'p2', 'p3');
  assert.equal(L.isVotingComplete(g, only('p1', 'p2')), true);
  assert.equal(L.isVotingComplete(g, only('p1', 'p2', 'p3')), false);

  const solo = withSolo(() => discussing(7, ['butler']));
  L.revealAbility(solo, 'p1');
  L.beginVoting(solo);
  assert.equal(L.isVotingComplete(solo, only('p1')), true);
});

test('沒有律師 / 富商的 Level 不需要開票階段', () => {
  assert.deepEqual(L.LEVELS.filter(L.hasRevealPhase), [3, 5, 7, 8]);
});

test('投票有時限；可改票；ready-to-vote 過半才算', () => {
  const g = discussing(1, ['killer', 'guest', 'guest']);
  const t0 = 1_000_000;
  L.beginVoting(g, t0);
  assert.equal(g.endsAt, t0 + L.config.votingSeconds * 1000);
  L.castVote(g, 'p1', 'p2');
  L.castVote(g, 'p1', 'p3');
  assert.equal(g.votes.p1, 'p3');
});

test('ready-to-vote：連線玩家過半才提早投票', () => {
  const g = discussing(1, ['killer', 'guest', 'guest', 'guest']);
  const online = () => true;
  assert.equal(L.toggleReady(g, 'p1'), true);
  assert.equal(L.isMajorityReady(g, online), false);
  L.toggleReady(g, 'p2');
  assert.equal(L.isMajorityReady(g, online), false); // 2/4 不算過半
  L.toggleReady(g, 'p3');
  assert.equal(L.isMajorityReady(g, online), true);
  assert.equal(L.toggleReady(g, 'p3'), false); // 再按一次取消
  assert.deepEqual(L.buildView(g, 'p4').readyIds.sort(), ['p1', 'p2']);
});
