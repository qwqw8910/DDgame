'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const lb = require('../../../gem-td/leaderboard');

// 計算 from().select().order().limit() 被呼叫幾次的假 DB
function makeDb() {
  const db = {
    selects: 0,
    inserts: [],
    from() {
      return {
        select: () => ({
          order: () => ({
            limit: async () => { db.selects += 1; return { data: [], error: null }; },
          }),
        }),
        insert: async (rows) => { db.inserts.push(rows); return { error: null }; },
      };
    },
  };
  return db;
}

test('排行榜快取：60 秒內第二次不打 DB，過期後重撈', async () => {
  lb.clearCache();
  const db = makeDb();
  await lb.cachedBoard('single', lb.fetchBoard, db, 1000);
  await lb.cachedBoard('single', lb.fetchBoard, db, 30000);
  assert.equal(db.selects, 1);
  await lb.cachedBoard('single', lb.fetchBoard, db, 62000);
  assert.equal(db.selects, 2);
});

test('排行榜快取：一般榜與接力榜各自快取；saveRecords 寫入後對應快取失效', async () => {
  lb.clearCache();
  const db = makeDb();
  await lb.cachedBoard('single', lb.fetchBoard, db, 0);
  await lb.cachedBoard('relay', lb.fetchRelayBoard, db, 0);
  assert.equal(db.selects, 2);

  const rec = { playerId: 'a', waves: 15, difficulty: 'easy', livesMode: 'team', playerCount: 1, reachedWave: 3, cleared: false, clearSeconds: null, finalDamage: 0, finalKilled: 0, damageRatio: 0 };
  await lb.saveRecords(db, 'GT1', [rec], { a: '小明' });
  await lb.cachedBoard('relay', lb.fetchRelayBoard, db, 1000);
  assert.equal(db.selects, 2, '接力榜沒被作廢');
  await lb.cachedBoard('single', lb.fetchBoard, db, 1000);
  assert.equal(db.selects, 3, '一般榜被作廢後重撈');
});
