// 甜點守衛戰「擺盤模式」規則的對外入口（純邏輯，不碰畫面）。前端以 @gt-plates/index.mjs 讀取
export * from './config.mjs';
export { CARDS, UNLOCKS, takeCard } from './cards.mjs';
export { WALL, idx, inside, pathLen, currentRoute } from './grid.mjs';
export { towerById, makeRng } from './state.mjs';
export { rotate, cellsAt, check } from './plates.mjs';
export { create, canPlace, place, snack, reroll, spoon, skill, goEndless, step } from './game.mjs';
