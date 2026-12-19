'use strict';

// 重力跑者測試共用：載入 ESM 模擬核心、協定 JSON，以及可解性搜尋 bot。
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const SIM_DIR = path.join(__dirname, '../../../gravity-run/sim');
const config = require('../../../protocol/gravity-run.json');
const chunks = require('../../../protocol/gravity-run-chunks.json');

let simPromise = null;
function loadSim() {
  if (!simPromise) simPromise = import(pathToFileURL(path.join(SIM_DIR, 'index.mjs')).href);
  return simPromise;
}

/**
 * 搜尋 bot：在指定的區塊序列（各自帶速度）上，從第 0 區塊起點出發，
 * 窮舉每個 tick「翻 / 不翻」（深度優先 + 每 tick 狀態去重），找一條能跑到序列末端的路。
 * 嚴格模式：撞牆停住也算失敗（真實遊戲裡停住不一定會死，所以這比實際更嚴格＝保守）。
 * @returns {number[]|null} 找到時回傳翻轉 tick 序列，否則 null
 */
function solve(sim, seq, onCeiling, { maxStates = 400000, startX = 0, goal = null, deadlineX = Infinity } = {}) {
  const P = sim.physicsParams(config);
  const level = sim.createFixedLevel(config, seq);
  const endX = seq.length * level.chunkFp;
  const reached = goal ?? (c => c.x >= endX);
  const start = sim.makeChar(P, onCeiling, startX);
  const visited = new Set();
  // 堆疊元素：[char, tick, parentIndex, flipped]
  const nodes = [[start, 0, -1, false]];
  const stack = [0];
  while (stack.length) {
    const idx = stack.pop();
    const [c, t] = nodes[idx];
    if (reached(c)) {
      const flips = [];
      for (let k = idx; k > 0; k = nodes[k][2]) if (nodes[k][3]) flips.push(nodes[k][1]);
      return flips.reverse();
    }
    // 先推「翻」再推「不翻」→ 先探索不翻
    for (const flip of [true, false]) {
      const n = { ...c };
      const ev = sim.stepChar(n, flip, level, P, t + 1);
      if (flip && !(ev & sim.EV_FLIP)) continue; // 冷卻中，翻不了（和不翻同結果）
      if (!n.alive || (ev & sim.EV_BLOCKED) || n.x >= deadlineX) continue;
      const key = `${t + 1}|${n.y}|${n.vy}|${n.g}|${n.cd}`;
      if (visited.has(key)) continue;
      visited.add(key);
      if (visited.size > maxStates) return null;
      nodes.push([n, t + 1, idx, flip]);
      stack.push(nodes.length - 1);
    }
  }
  return null;
}

/**
 * 「標準狀態」：站穩在地板或天花板（vy=0）、翻轉冷卻已結束，且位在第 chunkIndex 區塊的「右側」銜接欄內。
 * 銜接欄是平地，站穩後不翻轉就會一直站穩，所以從這裡可以原樣跑進下一塊的任何一個位置。
 * 歸納法：若每個模板都能從「前一塊右側銜接欄內任一位置的標準狀態」走到「自己右側銜接欄內的標準狀態」，
 * 則任意區塊串接都一定走得完（不需要窮舉三塊、四塊的組合，也涵蓋空中、冷卻中離開上一塊的情況）。
 */
function standardGoal(chunkIndex) {
  const tileFp = config.tile * config.fp;
  const x1 = (chunkIndex + 1) * config.chunkCols * tileFp;
  const x0 = x1 - config.seamCols * tileFp;
  return { goal: c => c.grounded === 1 && c.cd === 0 && c.vy === 0 && c.x >= x0 && c.x < x1, deadlineX: x1 };
}

module.exports = { config, chunks, loadSim, solve, standardGoal };
