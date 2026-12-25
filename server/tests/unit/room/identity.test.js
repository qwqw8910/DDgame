'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { claimPlayerId, playerIdFromSecret, validSecret } = require('../../../room/identity');

const OLD_ID = '3f2b8c1e-7a4d-4e21-9c55-0a1b2c3d4e5f';
const SECRET = 'secret-of-player-one';

test('同一個 secret 永遠算出同一個 id；格式是 UUID v8', () => {
  const id = playerIdFromSecret(SECRET);
  assert.equal(playerIdFromSecret(SECRET), id);
  assert.notEqual(playerIdFromSecret('secret-of-player-two'), id);
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('帶 secret：id 由 secret 決定，送別人的 id 沒有用', () => {
  const victim = playerIdFromSecret('secret-of-the-victim');
  assert.equal(claimPlayerId({ playerId: victim, secret: SECRET }, [{ id: victim }]), playerIdFromSecret(SECRET));
});

test('沒帶 secret：舊版頁面照舊；受保護的 id 不能這樣用', () => {
  assert.equal(claimPlayerId({ playerId: OLD_ID }), OLD_ID);
  assert.equal(claimPlayerId({ playerId: playerIdFromSecret(SECRET) }), null);
  assert.equal(claimPlayerId({ playerId: playerIdFromSecret(SECRET).toUpperCase() }), null);
});

test('更新前就用舊 id 入座的人，換成新版頁面後接回原座位；不在房裡就用新的 id', () => {
  assert.equal(claimPlayerId({ playerId: OLD_ID, secret: SECRET }, [{ id: OLD_ID }]), OLD_ID);
  assert.equal(claimPlayerId({ playerId: OLD_ID, secret: SECRET }, []), playerIdFromSecret(SECRET));
});

test('secret 的格式', () => {
  assert.equal(validSecret(undefined), true);
  assert.equal(validSecret(SECRET), true);
  for (const bad of ['', 'short', 'x'.repeat(101), 123, {}]) assert.equal(validSecret(bad), false, String(bad));
});
