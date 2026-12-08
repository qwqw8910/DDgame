'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../../werewolf/gameLogic');
const { computeAwards } = require('../../../werewolf/awards');

const seats = roles => roles.map((role, i) => ({ id: `p${i + 1}`, role, alive: true }));
const night = (round, patch = {}) => ({
  t: 'night', round, guard: null, wolfTarget: null, witchSave: false, witchPoison: null, deaths: [], ...patch,
});
const awardsOf = game => Object.fromEntries(computeAwards(game, L.ROLES).map(a => [a.id, a.playerIds]));

const ROLES_IN_PLAY = ['wolf', 'wolf', 'seer', 'guard', 'villager', 'villager'];

test('天選之人、孤狼、神預言家、冤魂', () => {
  const game = {
    seats: seats(ROLES_IN_PLAY),
    log: [
      night(1, { guard: 'p3', wolfTarget: 'p5', deaths: [{ id: 'p5', cause: 'wolves' }] }),
      night(2, { guard: 'p3', wolfTarget: 'p3' }),
    ],
    seerLog: { p3: [{ targetId: 'p1', isWolf: true }, { targetId: 'p6', isWolf: false }] },
  };
  game.seats[1].alive = false;
  assert.deepEqual(awardsOf(game), {
    'chosen-one': ['p3'],
    'lone-wolf': ['p1'],
    'true-seer': ['p3'],
    'poor-soul': ['p5'],
  });
});

test('沒有符合條件就不頒：同守同救不算守護、第一晚死的是狼不算冤魂、兩狼都在不算孤狼', () => {
  const game = {
    seats: seats(ROLES_IN_PLAY),
    log: [
      night(1, { guard: 'p5', wolfTarget: 'p5', witchSave: true, witchPoison: 'p2', deaths: [{ id: 'p2', cause: 'poison' }] }),
    ],
    seerLog: { p3: [{ targetId: 'p6', isWolf: false }] },
  };
  assert.deepEqual(awardsOf(game), {});
});

test('實際打一局：獎項只在結算後出現在 result', () => {
  const game = L.createLobby();
  L.startGame(game, Array.from({ length: 6 }, (_, i) => ({ id: `p${i + 1}`, nickname: `P${i + 1}` })));
  game.seats.forEach(s => { s.role = ['wolf', 'wolf', 'seer', 'witch', 'villager', 'villager'][Number(s.id.slice(1)) - 1]; });
  const zero = () => 0;
  L.advance(game, zero); // dealing → night
  while (game.phase === 'night') {
    const step = L.currentStep(game).step;
    if (step === 'wolves') for (const w of ['p1', 'p2']) L.nightAct(game, w, { target: 'p5' });
    if (step === 'seer') L.nightAct(game, 'p3', { target: 'p1' });
    L.advance(game, zero);
  }
  assert.equal(L.buildView(game, 'p6').result, null);
  for (const id of ['p1', 'p2']) L.playerLeft(game, id, zero); // 狼人全離場 → 好人勝
  assert.equal(game.phase, 'finished');
  assert.deepEqual(L.buildView(game, 'p6').result.awards.map(a => [a.id, a.playerIds]), [
    ['true-seer', ['p3']],
    ['poor-soul', ['p5']],
  ]);
});
