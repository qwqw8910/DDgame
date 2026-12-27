'use strict';
// 前端的玩家身分（vue-app/src/shared/data/identity.js）：瀏覽器禁止儲存時也要能玩（前端 ESM 用動態 import 載入）
const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');

let I;
const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const useStorage = descriptor => Object.defineProperty(globalThis, 'localStorage', { configurable: true, ...descriptor });

function makeStorage() {
  const data = new Map();
  return {
    data,
    getItem: k => data.get(k) ?? null,
    setItem: (k, v) => { data.set(k, String(v)); },
    removeItem: k => { data.delete(k); },
  };
}

before(async () => {
  I = await import(pathToFileURL(path.join(__dirname, '../../../../vue-app/src/shared/data/identity.js')).href);
});
beforeEach(() => {
  useStorage({ value: makeStorage() });
  I.resetPlayerId();
  I.saveNickname('');
});
after(() => {
  if (original) Object.defineProperty(globalThis, 'localStorage', original);
  else delete globalThis.localStorage;
});

test('可以儲存時：id、secret、暱稱都寫進 localStorage', () => {
  const id = I.getOrCreatePlayerId();
  const secret = I.getOrCreatePlayerSecret();
  I.saveNickname('小明');
  assert.equal(localStorage.getItem('udc_player_id'), id);
  assert.equal(localStorage.getItem('udc_player_secret'), secret);
  assert.equal(localStorage.getItem('udc_nickname'), '小明');
  assert.notEqual(id, secret);
});

test('別的分頁換掉 localStorage 的身分時，讀到的是新的那份', () => {
  I.getOrCreatePlayerSecret();
  localStorage.setItem('udc_player_secret', 'from-other-tab');
  assert.equal(I.getOrCreatePlayerSecret(), 'from-other-tab');
});

test('一碰 localStorage 就丟錯：不會壞掉，同一次開啟期間身分與暱稱不變', () => {
  useStorage({ get() { throw new Error('SecurityError'); } });
  assert.equal(I.getSavedNickname(), '');
  const secret = I.getOrCreatePlayerSecret();
  assert.match(secret, /^[0-9a-f-]{36}$/);
  assert.equal(I.getOrCreatePlayerSecret(), secret);
  I.saveNickname('小明');
  assert.equal(I.getSavedNickname(), '小明');
  I.resetPlayerId();
  assert.notEqual(I.getOrCreatePlayerSecret(), secret);
});

test('讀得到但寫不進去（例：空間已滿）：改用這次的值，不會每次都換新身分', () => {
  const storage = makeStorage();
  storage.setItem = () => { throw new Error('QuotaExceededError'); };
  useStorage({ value: storage });
  const secret = I.getOrCreatePlayerSecret();
  assert.equal(I.getOrCreatePlayerSecret(), secret);
  I.saveNickname('小華');
  assert.equal(I.getSavedNickname(), '小華');
});
