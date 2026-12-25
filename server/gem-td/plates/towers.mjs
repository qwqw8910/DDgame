// 塔：合成、變身、數值、開火；以及蟲子受傷與被打倒
import { KINDS, MAX_LEVEL, EVOLVED, LEVEL_MULT, PLUS_STEP, COMBO_WINDOW, SKILL_NEED } from './config.mjs';
import { DIRS, WALL, idx, inside, within, pathLen } from './grid.mjs';
import { emit, has, rand, towerById } from './state.mjs';

export function mergeInto(S, t, levels) {
  let up = levels + (rand(S) < 0.35 * has(S, 'double') ? 1 : 0);
  S.stats.merges++;
  while (up-- > 0) {
    if (t.level < MAX_LEVEL) t.level++;
    else t.plus++;
  }
}
/** 滿級＋對應食譜卡 = 變身 */
export function evolveReady(S) {
  for (const t of S.towers) {
    if (t.level === MAX_LEVEL && has(S, KINDS[t.kind].key)) {
      t.level = EVOLVED;
      S.stats.evolves++;
      emit(S, 'evolve', { id: t.id, x: t.x, y: t.y, kind: t.kind });
    }
  }
  S.dirty = true;
}

const near = (a, b, reach) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= reach;
/** 開波、放盤、拿卡時重算每座塔的數值；連擊與存款加成在開火時再乘 */
export function refresh(S) {
  S.dirty = false;
  const kinds = new Set(S.towers.map(t => t.kind)).size;
  const all = 1 + 0.1 * has(S, 'detour') * Math.floor(pathLen(S) / 10) + 0.06 * has(S, 'platter') * kinds;
  for (const t of S.towers) {
    const k = KINDS[t.kind], evo = t.level === EVOLVED, own = has(S, k.key);
    const walls = DIRS.filter(([dx, dy]) => inside(S.map, t.x + dx, t.y + dy) && S.grid[idx(S.map, t.x + dx, t.y + dy)] === WALL).length;
    let dmg = k.dmg * LEVEL_MULT[t.level - 1] * (1 + PLUS_STEP * t.plus) * all;
    dmg *= 1 + 0.08 * has(S, 'layers') * walls;
    if (S.towers.some(o => o !== t && o.kind === t.kind && near(o, t, 1))) dmg *= 1 + 0.35 * has(S, 'buddies');
    let haste = 0;
    for (const o of S.towers) {
      if (o === t || o.kind !== 'O' || !near(o, t, o.level === EVOLVED ? 2 : 1)) continue;
      haste += (KINDS.O.aura[o.level - 1] + 0.12 * o.plus) * (1 + 0.3 * has(S, 'whisk'));
    }
    const st = { dmg, cd: k.cd / (1 + haste), range: k.range + (evo ? 0.6 : 0) + 0.1 * (t.level - 1), haste };
    if (t.kind === 'G') st.cd /= 1 + 0.25 * own;
    if (t.kind === 'R') { st.splash = k.splash * (1 + 0.25 * own) * (evo ? 1.4 : 1); st.dmg *= 1 + 0.2 * own; st.burn = evo; }
    if (t.kind === 'B') { st.slow = Math.min(0.7, k.slow + 0.06 * (t.level - 1)); st.dmg *= 1 + 0.3 * own; st.splash = evo ? 1.1 : 0; }
    if (t.kind === 'Q') { st.targets = k.targets + own + (evo ? 3 : 0); st.dmg *= 1 + 0.1 * own; }
    if (t.kind === 'D') { st.crit = k.crit + 0.15 * own; st.critMult = 2.5 + 0.5 * own + (evo ? 1 : 0); }
    t.st = st;
  }
}

/** t 是出手的塔；糖霜冰凍沒有塔，傳 null */
export function hurt(S, t, m, dmg, crit = false) {
  if (m.dead) return;
  if (S.time < m.slowUntil) dmg *= 1 + 0.15 * has(S, 'ice');
  dmg = Math.max(dmg * 0.3, dmg - m.armor); // 護甲：每一下固定擋掉一些，連射吃虧、重擊划算
  m.hp -= dmg;
  if (t) t.dealt += dmg;
  emit(S, 'hit', { id: m.id, x: m.x, y: m.y, dmg, crit: !!crit });
  if (m.hp <= 0) kill(S, m, t);
}
export function kill(S, m, t) {
  m.dead = true;
  S.kills++;
  S.combo = S.time - S.comboAt <= COMBO_WINDOW ? S.combo + 1 : 1;
  S.comboAt = S.time;
  S.bestCombo = Math.max(S.bestCombo, S.combo);
  const mult = 1 + Math.floor(S.combo / 10) * 0.5;
  const pts = Math.round((m.boss ? 300 : m.type === 'swarm' ? 6 : 14) * (1 + S.wave * 0.15) * mult);
  S.score += pts;
  S.coins += m.coin * (1 + 0.5 * has(S, 'tips'));
  S.charge = Math.min(SKILL_NEED, S.charge + (m.boss ? 8 : 1 / S.map.mobs));
  S.xp += m.boss ? 6 : m.type === 'swarm' ? 0.5 : 1;
  emit(S, 'kill', { x: m.x, y: m.y, type: m.type, boss: m.boss, combo: S.combo, pts });
  if (!has(S, 'pop')) return;
  const dmg = m.maxHp * 0.18 * has(S, 'pop');
  emit(S, 'pop', { x: m.x, y: m.y });
  for (const o of S.mobs) if (!o.dead && within(o.x, o.y, m.x, m.y, 1.1)) hurt(S, t, o, dmg);
}

export function fire(S, t, dt) {
  if (t.kind === 'O') return;
  t.wait -= dt;
  if (t.wait > 0) return;
  const { st } = t;
  // 先打離蛋糕最近的
  const inRange = S.mobs.filter(m => !m.dead && m.x > -0.6 && m.y > -0.6 && within(m.x, m.y, t.x, t.y, st.range)).sort((a, b) => a.left - b.left);
  if (!inRange.length) { t.wait = 0; return; }
  const rush = 1 + Math.min(0.4, 0.08 * Math.floor(S.combo / 10)) * has(S, 'rush');
  const purse = 1 + Math.min(0.48, 0.06 * Math.floor(S.coins / 10)) * has(S, 'piggy');
  t.wait += st.cd / rush;
  const targets = inRange.slice(0, st.targets ?? 1);
  emit(S, 'shot', { id: t.id, kind: t.kind, level: t.level, x: t.x, y: t.y, to: targets.map(m => [m.x, m.y]), splash: st.splash });
  for (const m of targets) {
    const crit = !!st.crit && rand(S) < st.crit;
    const dmg = st.dmg * purse * (crit ? st.critMult : 1);
    const victims = st.splash ? S.mobs.filter(o => !o.dead && within(o.x, o.y, m.x, m.y, st.splash)) : [m];
    for (const o of victims) {
      if (st.slow) { o.slow = Math.max(S.time < o.slowUntil ? o.slow : 0, st.slow); o.slowUntil = S.time + 1.6; }
      if (st.burn) { o.burn = dmg * 0.35; o.burnUntil = S.time + 2; o.burnBy = t.id; }
      hurt(S, t, o, o === m ? dmg : dmg * 0.7, crit);
    }
  }
}
/** 變身草莓塔的燃燒：每秒扣血，不受護甲影響 */
export function burn(S, m, dt) {
  if (!m.burn || S.time >= m.burnUntil || m.dead) return;
  const t = towerById(S, m.burnBy);
  m.hp -= m.burn * dt;
  if (t) t.dealt += m.burn * dt;
  if (m.hp <= 0) kill(S, m, t);
}
