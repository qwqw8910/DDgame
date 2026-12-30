'use strict';

// 檢查前端送來的繪圖步驟；格式見 docs/nine-grid-spec.md 第 6 節。後端只檢查、不重畫

const { GameError } = require('../../lib/gameError');
const { limits, unit, overflow } = require('../config');

const COLOR = /^#[0-9a-f]{6}$/;
const PATH = /^-?\d{1,4},-?\d{1,4}(,-?\d{1,4},-?\d{1,4})*$/;
const MAX_WIDTH = 200;
const MAX_MS = 10 * 60 * 1000;

const isTime = v => Number.isInteger(v) && v >= 0 && v <= MAX_MS;
const inRange = v => v >= -overflow && v <= unit + overflow;

function cleanOp(op) {
  const bad = !op || (op.k !== 'line' && op.k !== 'fill')
    || typeof op.c !== 'string' || !COLOR.test(op.c) || !isTime(op.t)
    || typeof op.p !== 'string' || op.p.length > limits.pathChars || !PATH.test(op.p)
    || !op.p.split(',').every(n => inRange(Number(n)));
  if (bad) return null;
  if (op.k === 'fill') return op.p.split(',').length === 2 ? { k: 'fill', c: op.c, t: op.t, p: op.p } : null;
  if (!Number.isInteger(op.w) || op.w < 1 || op.w > MAX_WIDTH || !isTime(op.d)) return null;
  return { k: 'line', c: op.c, w: op.w, t: op.t, d: op.d, p: op.p };
}

function cleanOps(ops) {
  const list = Array.isArray(ops) ? ops.map(cleanOp) : [null];
  const ok = list.every(Boolean) && list.length <= limits.ops
    && list.filter(op => op.k === 'fill').length <= limits.fills
    && JSON.stringify(list).length <= limits.bytes;
  if (!ok) throw new GameError('BAD_DRAWING', '這張圖的資料有問題，沒有收下');
  return list;
}

module.exports = { cleanOps };
