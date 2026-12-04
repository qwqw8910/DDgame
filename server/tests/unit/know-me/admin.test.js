'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanQuestion, InputError } = require('../../../know-me/admin');

test('cleanQuestion：去頭尾空白，空的 title / author 存 null', () => {
  assert.deepEqual(cleanQuestion({ topic_id: ' food ', option_a: ' 甜 ', option_b: '鹹', title: '  ', author: '' }), {
    topic_id: 'food', option_a: '甜', option_b: '鹹', title: null, author: null,
  });
});

test('cleanQuestion：缺必填或超過長度 → InputError', () => {
  assert.throws(() => cleanQuestion({ option_a: 'a', option_b: 'b' }), InputError);
  assert.throws(() => cleanQuestion({ topic_id: 't', option_a: 'a' }), InputError);
  assert.throws(() => cleanQuestion({ topic_id: 't', option_a: 'a'.repeat(201), option_b: 'b' }), InputError);
});
