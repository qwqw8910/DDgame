// 一局的狀態與最底層的小工具。S 只放數字、字串、陣列與物件，可以直接 JSON 存檔、重播
import { MAPS, LIVES } from './config.mjs';
import { makeMap, flow } from './grid.mjs';

const GOLDEN = 0x6D2B79F5;
function mix(s) {
  let t = Math.imul(s ^ (s >>> 15), s | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + GOLDEN) >>> 0; return mix(s); };
}
/** 這一局的亂數（爆擊、抽卡）。進度存在 S 裡，所以存檔再接回來結果一樣 */
export function rand(S) {
  S.rng = (S.rng + GOLDEN) >>> 0;
  return mix(S.rng);
}
export function pickWeighted(rng, list) {
  let r = rng() * list.reduce((n, s) => n + s.w, 0);
  return list.find(s => (r -= s.w) < 0) ?? list[0];
}

export const emit = (S, e, data) => { S.events.push({ e, ...data }); };
/** 這張食譜卡拿了幾張 */
export const has = (S, id) => S.cards[id] ?? 0;
export const towerById = (S, id) => S.towers.find(t => t.id === id);

/**
 * @param {object} o
 * @param {number} o.seed      同種子＋同操作 = 同結果
 * @param {number} o.unlocked  玩家解鎖到第幾張食譜卡
 * @param {boolean} o.fair     今日挑戰：盤子不看場上狀況調整，每個人拿到的完全一樣
 * @param {'s'|'m'|'l'} o.map
 * @param {boolean} o.wide     橫向桌面（蟻窩在左、蛋糕在右）
 */
export function newState({ seed = 1, unlocked = 0, fair = false, map = 's', wide = false } = {}) {
  const m = makeMap(MAPS[map], map, wide);
  const grid = new Array(m.cols * m.rows).fill(0);
  return {
    map: m, seed, unlocked, fair, rng: seed >>> 0,
    time: 0, wave: 0, lives: LIVES, maxLives: LIVES, coins: 0, score: 0,
    deals: 0, dealRolls: 0, rerolls: 0, toWave: m.opening, // toWave：再擺幾盤就開波
    combo: 0, bestCombo: 0, comboAt: -9, kills: 0, xp: 0, level: 0, charge: 0, freezeUntil: 0,
    grid, dist: flow(m, grid), route: null, towers: [], mobs: [], queue: [], spawnAt: 0, nextId: 1,
    plates: [], cards: {}, offer: null, events: [], over: null, endless: false, fighting: false, dirty: true,
    stats: { merges: 0, evolves: 0, hot: 0, killer: null },
  };
}
