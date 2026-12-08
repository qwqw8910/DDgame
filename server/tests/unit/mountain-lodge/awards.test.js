'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../../mountain-lodge/gameLogic');

const ROOM = L.LODGE_ROOM_ID;

// 直接擺好一局的結尾：kinds = p1.. 手上的角色，passes = [傳出者, 傳出的角色]
function mk(kinds, { votes = {}, room = 'guest', passes = [], reveals = [] } = {}) {
  const g = L.createLobby();
  g.order = kinds.map((_, i) => `p${i + 1}`);
  kinds.forEach((kind, i) => { g.kept[`p${i + 1}`] = { id: `c${i}`, kind }; });
  g.lodgeRoomCard = { id: 'room', kind: room };
  g.history = passes.map(([playerId, kind]) => ({ playerId, passed: { kind } }));
  g.votes = votes;
  g.reveals = reveals;
  g.phase = 'voting';
  return g;
}
const awardsOf = g => Object.fromEntries(L.resolveGame(g).awards.map(a => [a.id, a.playerIds]));

test('殺人魔逃掉：最佳演員、神探、替罪羊、燙手山芋', () => {
  const g = mk(['killer', 'guest', 'guest', 'accomplice'], {
    votes: { p1: 'p2', p2: 'p1', p3: 'p2', p4: 'p2' },
    passes: [['p3', 'killer'], ['p2', 'guest']],
  });
  assert.deepEqual(awardsOf(g), {
    'best-actor': ['p4'],
    sleuth: ['p2'],
    scapegoat: ['p2'],
    'hot-potato': ['p3'],
  });
});

test('殺人魔被抓：不頒最佳演員與替罪羊', () => {
  const g = mk(['killer', 'guest', 'guest'], { votes: { p1: 'p2', p2: 'p1', p3: 'p1' } });
  assert.deepEqual(awardsOf(g), { sleuth: ['p2', 'p3'] });
});

test('炸彈客拿最高票不算替罪羊；每人 1 票也不算', () => {
  const bomber = mk(['bomber', 'guest', 'guest'], { room: 'killer', votes: { p2: 'p1', p3: 'p1' } });
  assert.equal(awardsOf(bomber).scapegoat, undefined);
  const spread = mk(['guest', 'guest', 'guest'], { room: 'killer', votes: { p1: 'p2', p2: 'p3', p3: 'p1' } });
  assert.deepEqual(awardsOf(spread), {});
});

test('投中客房裡的殺人魔也算神探', () => {
  const g = mk(['guest', 'guest', 'guest'], { room: 'killer', votes: { p1: ROOM, p2: 'p1', p3: 'p1' } });
  assert.deepEqual(awardsOf(g).sleuth, ['p1']);
});

test('偵探直接結算：只看偵探指的地點，不頒投票類獎項', () => {
  const g = mk(['detective', 'killer', 'accomplice'], {
    reveals: [{ playerId: 'p1', kind: 'detective', targetId: 'p2' }],
  });
  assert.deepEqual(awardsOf(g), { sleuth: ['p1'] });
});

test('結算前的視圖不含獎項', () => {
  const g = mk(['killer', 'guest', 'guest']);
  assert.equal(L.buildView(g, 'p1').result, null);
});
