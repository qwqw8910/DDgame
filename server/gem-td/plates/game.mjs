// 一局的流程：開局、玩家的動作、每一步的推進
import { WAVES, SNACK_COIN, SPOON_COST, HOT_COIN, SKILL_NEED, SKILL_FREEZE, SKILL_DMG, COMBO_WINDOW, rerollCost, xpNeed } from './config.mjs';
import { WALL, idx, inside, reroute } from './grid.mjs';
import { newState, emit } from './state.mjs';
import { dealPlates, check, cellsAt } from './plates.mjs';
import { mergeInto, evolveReady, refresh, hurt, fire, burn } from './towers.mjs';
import { queueWave, spawn, moveMob } from './mobs.mjs';
import { offerCards } from './cards.mjs';

export function create(options) {
  const S = newState(options);
  dealPlates(S);
  return S;
}

// ── 玩家的動作 ───────────────────────────────────────────
/**
 * 會開波的那一盤要等蟲子出完；前面幾盤可以邊打邊擺。最後一波放完就不能再放，等打完結算。
 * 等選卡時（S.offer）時間停住，但手上那盤仍然可以放：拖到一半升級，不該把盤子打掉
 */
export const canPlace = S => !S.over && (!S.queue.length || S.toWave > 1) && (S.endless || S.wave < WAVES);

/** 把第 i 盤的甜點放在 (x, y)；疊在同款上就是合成 */
export function place(S, i, x, y) {
  const plate = S.plates[i];
  if (!plate || !canPlace(S)) return { ok: false, reason: '等這波蟲子出完' };
  const r = check(S, plate, x, y);
  if (!r.ok) return r;
  if (r.merge) {
    const crumbs = (plate.cells.length - 1) * 2; // 合成時用不到的餅乾換成金幣，不浪費
    mergeInto(S, r.merge, plate.level);
    S.coins += crumbs;
    emit(S, 'merge', { id: r.merge.id, x, y, level: r.merge.level, plus: r.merge.plus, coins: crumbs });
  } else {
    const t = { id: S.nextId++, kind: plate.kind, level: plate.level, plus: 0, x, y, wait: 0.2, dealt: 0, st: null };
    const cells = cellsAt(plate, x, y);
    S.towers.push(t);
    cells.forEach(([a, b], n) => { S.grid[idx(S.map, a, b)] = n ? WALL : t.id; });
    reroute(S);
    emit(S, 'place', { id: t.id, x, y, cells, gain: r.gain });
  }
  evolveReady(S);
  advance(S);
  return r;
}
/** 三盤都放不下時的出路：吃掉一盤換金幣，照樣算擺了一盤 */
export function snack(S, i) {
  if (!canPlace(S) || !S.plates[i]) return false;
  S.coins += SNACK_COIN;
  advance(S);
  return true;
}
export function reroll(S) {
  const cost = rerollCost(S.rerolls);
  if (S.offer || S.over || S.coins < cost) return false;
  S.coins -= cost;
  S.rerolls++;
  S.dealRolls++;
  dealPlates(S);
  return true;
}
/** 湯匙：挖掉一塊餅乾，改迷宮用（塔不能挖） */
export function spoon(S, x, y) {
  if (S.offer || S.over || S.coins < SPOON_COST || !inside(S.map, x, y) || S.grid[idx(S.map, x, y)] !== WALL) return false;
  S.coins -= SPOON_COST;
  S.grid[idx(S.map, x, y)] = 0;
  reroute(S);
  emit(S, 'dig', { x, y });
  return true;
}
/** 糖霜冰凍：全場凍住並扣血 */
export function skill(S) {
  if (S.offer || S.over || S.charge < SKILL_NEED || !S.mobs.length) return false;
  S.charge = 0;
  S.freezeUntil = S.time + SKILL_FREEZE;
  S.comboAt = S.freezeUntil; // 冰凍期間連擊不會斷
  emit(S, 'freeze');
  for (const m of [...S.mobs]) hurt(S, null, m, m.armor + m.maxHp * (m.boss ? SKILL_DMG / 2 : SKILL_DMG));
  return true;
}
/** 通關後繼續打無盡 */
export function goEndless(S) {
  if (S.over !== 'win') return false;
  S.over = null;
  S.endless = true;
  return true;
}

// ── 波次與時間 ───────────────────────────────────────────
// 擺完一盤：還沒湊滿就再發三盤，湊滿就開波
function advance(S) {
  S.deals++;
  S.dealRolls = 0;
  if (--S.toWave > 0) { dealPlates(S); emit(S, 'deal', { left: S.toWave }); return; }
  S.toWave = S.map.perWave;
  if (S.mobs.length) { // 上一波還沒清完就開下一波：趁熱獎勵
    S.stats.hot++;
    S.coins += HOT_COIN;
    emit(S, 'hot', { coins: HOT_COIN });
  }
  S.wave++;
  S.fighting = true;
  S.rerolls = 0;
  S.dirty = true;
  emit(S, 'wave', { n: S.wave, groups: queueWave(S) });
  dealPlates(S);
}

/** 前進 dt 秒（固定步長才能重播）。選卡時整場暫停 */
export function step(S, dt) {
  if (S.over || S.offer) return;
  if (S.dirty) refresh(S);
  S.time += dt;
  if (S.queue.length && S.time >= S.spawnAt) spawn(S);
  for (const m of S.mobs) {
    burn(S, m, dt);
    if (!m.dead) moveMob(S, m, dt);
    if (S.over) return;
  }
  for (const t of S.towers) fire(S, t, dt);
  S.mobs = S.mobs.filter(m => !m.dead);
  if (S.combo && S.time - S.comboAt > COMBO_WINDOW) S.combo = 0;
  // 清場要比發卡先判定，否則最後一擊升級時會漏掉通關
  if (S.fighting && !S.mobs.length && !S.queue.length) {
    S.fighting = false;
    if (S.wave === WAVES && !S.endless) {
      S.over = 'win';
      S.score += S.lives * 500;
      emit(S, 'over', { win: true });
      return;
    }
  }
  const need = xpNeed(S.level) * S.map.mobs;
  if (S.xp >= need) { S.xp -= need; S.level++; offerCards(S); }
}
