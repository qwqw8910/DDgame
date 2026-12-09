'use strict';

// gem-td 遊戲邏輯：保留 / 合成 / 配方、商店

const C = require('../config');
const { GameError, keyOf, playerStat, rollGems, boardOf, isCoop, refreshPath, isTestWave, playerOf, requireActiveBuild, towerById, freshOf, isGem, toStone, spend } = require('./util');

// ── 保留 / 同級合成 ─────────────────────────────────────────────
function requireChoosing(game, playerId) {
  requireActiveBuild(game);
  const p = playerOf(game, playerId);
  if (p.resolved) throw new GameError('ALREADY_RESOLVED', '這回合已經選好了');
  if (p.pending.length) throw new GameError('NOT_PLACED', '請先放完所有甜點');
  return p;
}

function freshTower(p, towerId) {
  const t = towerById(p, towerId);
  if (!t || !t.fresh) throw new GameError('BAD_TOWER', '只能選擇本回合放下的甜點');
  return t;
}

function finishRound(p) {
  for (const t of freshOf(p)) toStone(t);
  p.resolved = true;
}

function keepGem(game, playerId, towerId) {
  const p = requireChoosing(game, playerId);
  const t = freshTower(p, towerId);
  t.fresh = false;
  finishRound(p);
}

// 本回合有幾顆同種同級 → 可升幾級（2 顆 +1、4 顆 +2）
function mergeGain(p, t) {
  const same = freshOf(p).filter(o => o.kind === t.kind && o.level === t.level).length;
  const gain = same >= 4 ? 2 : same >= 2 ? 1 : 0;
  return Math.min(gain, C.MAX_LEVEL - t.level);
}

function mergeGem(game, playerId, towerId) {
  const p = requireChoosing(game, playerId);
  const t = freshTower(p, towerId);
  const gain = mergeGain(p, t);
  if (gain <= 0) throw new GameError('CANNOT_MERGE', '需要 2 個同種同級的甜點才能合成');
  t.level += gain;
  t.fresh = false;
  finishRound(p);
}

// ── 特殊塔配方 ──────────────────────────────────────────────────
// 材料 = 自己場上保留的寶石 + 已放完的本回合寶石。
// 門檻高的材料先配，且優先用本回合的（反正會變石頭）與低等的，保住高等塔。
function matchRecipe(p, recipe) {
  const pool = p.towers.filter(t => isGem(t) && (!t.fresh || !p.pending.length));
  const score = t => (t.fresh ? 0 : 100) + t.level;
  pool.sort((a, b) => score(a) - score(b));

  const used = [];
  const strictFirst = [...recipe.ingredients].sort((a, b) => (b.minLevel ?? 0) - (a.minLevel ?? 0));
  for (const need of strictFirst) {
    const found = pool.find(t => !used.includes(t) && t.kind === need.kind && t.level >= (need.minLevel ?? 0));
    if (!found) return null;
    used.push(found);
  }
  return used;
}

function availableRecipes(game, playerId) {
  const p = game.players[playerId];
  return C.RECIPES.flatMap((recipe) => {
    const used = matchRecipe(p, recipe);
    return used ? [{ id: recipe.id, towerIds: used.map(t => t.id) }] : [];
  });
}

function combine(game, playerId, recipeId, atTowerId) {
  requireActiveBuild(game);
  const p = playerOf(game, playerId);
  const recipe = C.RECIPES.find(r => r.id === recipeId);
  if (!recipe) throw new GameError('BAD_RECIPE', '沒有這個配方');
  const used = matchRecipe(p, recipe);
  if (!used) throw new GameError('MISSING_INGREDIENTS', '材料不足');

  // 特殊塔出現在指定的材料位置；升級時留在原本的特殊塔上
  const base = used.find(t => t.id === atTowerId)
    ?? used.find(t => C.SPECIALS[t.kind])
    ?? used[0];
  const usedFresh = used.some(t => t.fresh);

  // 擊殺數與總傷由所有材料繼承，熟練度不會因為合成歸零
  base.kills = used.reduce((n, t) => n + t.kills, 0);
  base.damage = used.reduce((n, t) => n + t.damage, 0);
  for (const t of used) if (t !== base) toStone(t);
  base.kind = recipe.result;
  base.level = C.SPECIALS[recipe.result].tier;
  base.fresh = false;

  if (usedFresh) finishRound(p);
  return base;
}

// 合成公告：第二階以上才公告，避免洗版
function combineNotice(game, playerId, tower) {
  const def = C.SPECIALS[tower.kind];
  if (!def || def.tier < 2) return null;
  const name = game.names?.[playerId] ?? '玩家';
  if (def.tier >= 4) return `${name} 合成了隱藏塔「${def.name}」！`;
  return `${name} 合成了${def.tier >= 3 ? '最高階的' : ''}${def.name}`;
}

// 傷害測試首領倒下的公告；每張 sim 只公告一次
function bossDownNotices(game) {
  if (!isTestWave(game)) return [];
  const out = [];
  for (const id of game.playerIds) {
    const sim = boardOf(game, game.players[id]).sim;
    if (!sim || sim.bossDownAt === null || sim.bossAnnounced) continue;
    sim.bossAnnounced = true;
    out.push(`${game.names?.[id] ?? '玩家'} 打倒了${C.MONSTERS?.titan?.name ?? '甜點巨獸'}，用了 ${Math.round(sim.bossDownAt * 10) / 10} 秒`);
  }
  return out;
}

// ── 商店 ────────────────────────────────────────────────────────
function upgradeQuality(game, playerId) {
  requireActiveBuild(game);
  const p = playerOf(game, playerId);
  if (p.quality >= C.QUALITY_RATES.length) throw new GameError('MAX_QUALITY', '品質已達上限');
  spend(p, C.QUALITY_COSTS[p.quality - 1]);
  p.quality += 1;
}

// 重骰：五個甜點都還在手上時才能骰，一次把五格全部換新（拿來賭湊出合成），只收一次錢
function rerollGems(game, playerId, { rng = Math.random } = {}) {
  requireActiveBuild(game);
  const p = playerOf(game, playerId);
  if (p.pending.length !== C.GEMS_PER_ROUND) throw new GameError('ALREADY_PLACED', '已經放下甜點，這回合不能再骰');
  spend(p, C.rerollCost(p.quality, p.rerolls ?? 0));
  p.rerolls = (p.rerolls ?? 0) + 1;
  p.undo = []; // 重骰是不可逆的隨機結果
  // 全部重抽，slot 沿用原本的
  const fresh = rollGems(p.quality, rng);
  p.pending = p.pending.map((g, i) => ({ slot: g.slot, kind: fresh[i].kind, level: fresh[i].level }));
}

// 許願池：預訂下一回合的抽卡風向。下一次 enterBuild 抽牌時套用並清掉
// stacks：要許到第幾層（1～3），一次付清中間每一層的錢；沒給就是再許一層
function makeWish(game, playerId, { category, stacks } = {}) {
  requireActiveBuild(game);
  const p = playerOf(game, playerId);
  if (!Object.hasOwn(C.GEM_CATEGORIES, category)) throw new GameError('BAD_ARG', '沒有這種甜點');
  const w = p.wish;
  if (w && w.category !== category) throw new GameError('WISHED', '這回合已經許了別種甜點，只能繼續許同一種的願');
  const from = w?.stacks ?? 0;
  if (from >= C.WISH_MAX_STACKS) throw new GameError('WISH_MAX', '這回合許願次數已達上限');
  const to = stacks === undefined ? from + 1 : Number(stacks);
  if (!Number.isInteger(to) || to <= from || to > C.WISH_MAX_STACKS) throw new GameError('BAD_ARG', '許願層數不對');
  let cost = 0;
  for (let s = from; s < to; s++) cost += C.wishCost(game.wave, s);
  spend(p, cost);
  p.wish = { category, stacks: to };
}

function upgradeResearch(game, playerId, track) {
  requireActiveBuild(game);
  const p = playerOf(game, playerId);
  if (!Object.hasOwn(C.RESEARCH, track)) throw new GameError('BAD_ARG', '沒有這項研究');
  const level = p.research[track];
  if (level >= C.RESEARCH_COSTS.length) throw new GameError('MAX_RESEARCH', '這項研究已達上限');
  spend(p, C.RESEARCH_COSTS[level]);
  p.research[track] = level + 1;
}

// actorId：實際動手拆的人（建造者拆別人的牆時與擁有者不同）；只用來記試玩統計
function removeStone(game, playerId, towerId, actorId = playerId) {
  requireActiveBuild(game);
  const p = playerOf(game, playerId);
  const t = towerById(p, towerId);
  if (!t || t.kind !== 'stone') throw new GameError('BAD_TOWER', '只能拆除自己地圖上的餅乾牆');
  spend(p, C.REMOVE_STONE_COST);
  p.towers = p.towers.filter(o => o !== t);
  boardOf(game, p).grid.delete(keyOf(t.x, t.y));
  refreshPath(game, p);
  if (isCoop(game)) {
    game.shared.stats.demolishes += 1;
    playerStat(game, actorId)[playerId === actorId ? 'demolishOwn' : 'demolishOthers'] += 1;
  }
}

// 把自己的塔跟一顆石頭對調位置（路線不受影響：兩格都還是障礙物）
function swapWithStone(game, playerId, towerId, stoneId) {
  requireActiveBuild(game);
  const p = playerOf(game, playerId);
  const t = towerById(p, towerId);
  const stone = towerById(p, stoneId);
  if (!t || !isGem(t) || t.fresh) throw new GameError('BAD_TOWER', '只能移動自己保留的塔');
  if (!stone || stone.kind !== 'stone') throw new GameError('BAD_TOWER', '只能跟餅乾牆交換位置');
  spend(p, C.SWAP_COST);
  [t.x, stone.x] = [stone.x, t.x];
  [t.y, stone.y] = [stone.y, t.y];
  const b = boardOf(game, p);
  b.grid.set(keyOf(t.x, t.y), t);
  b.grid.set(keyOf(stone.x, stone.y), stone);
}

module.exports = {
  keepGem, mergeGain, mergeGem, availableRecipes, combine, combineNotice, bossDownNotices, upgradeQuality, rerollGems, makeWish, upgradeResearch, removeStone, swapWithStone,
};
