'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { installProcessGuard } = require('../../../lib/processGuard');

function setup(flush, timeoutMs) {
  const proc = new EventEmitter();
  const exits = [];
  const exited = new Promise((resolve) => {
    installProcessGuard({ flush, timeoutMs, proc, exit: (code) => { exits.push(code); resolve(); } });
  });
  return { proc, exits, exited };
}

test('SIGTERM：存完檔才結束，重複收到只處理一次', async () => {
  let saved = 0;
  const { proc, exits, exited } = setup(async () => { await new Promise(r => setTimeout(r, 20)); saved++; });
  proc.emit('SIGTERM');
  proc.emit('SIGTERM');
  assert.deepEqual(exits, []);
  await exited;
  assert.equal(saved, 1);
  assert.deepEqual(exits, [0]);
});

test('存檔失敗或太久：照樣結束，不會卡住', async () => {
  const failed = setup(async () => { throw new Error('db down'); });
  failed.proc.emit('SIGTERM');
  await failed.exited;
  const stuck = setup(() => new Promise(() => {}), 20);
  stuck.proc.emit('SIGTERM');
  await stuck.exited;
});

test('漏接的錯誤只記錄，不結束程序', () => {
  const { proc, exits } = setup(async () => {});
  proc.emit('uncaughtException', new Error('timer bug'));
  proc.emit('unhandledRejection', new Error('async bug'));
  assert.deepEqual(exits, []);
});
