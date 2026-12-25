// 甜點守衛戰「擺盤模式」— 數值表。純 ESM、零依賴，前端以 @gt-plates 讀取同一份
// 規格與平衡數字：docs/gem-td-plates-spec.md；改完數值跑 node gem-td/plates/balance.mjs

// 桌子大小（直向的欄×列；寬螢幕會轉成橫向）。桌子越大，開場先擺越多盤、每波也放越多盤，迷宮才蓋得起來
// opening = 第 1 波前先擺幾盤；perWave = 之後每波擺幾盤；mobs = 蟲子數量倍率；hp、grow = 血量倍率與每波成長
export const MAPS = {
  s: { name: '小桌', note: '約 6 分鐘', cols: 7, rows: 9, opening: 1, perWave: 1, mobs: 1, hp: 1, grow: 1.32 },
  m: { name: '中桌', note: '約 8 分鐘', cols: 9, rows: 12, opening: 4, perWave: 2, mobs: 1.4, hp: 1.6, grow: 1.36 },
  l: { name: '大桌', note: '約 11 分鐘', cols: 11, rows: 14, opening: 6, perWave: 3, mobs: 1.8, hp: 2, grow: 1.36 },
};
export const DEFAULT_MAP = 'm';
export const WAVES = 20;
export const LIVES = 10;

// 六種甜點，各一個清楚的角色。evo = 第 4 級「變身」後的塔，key = 變身需要的食譜卡
export const KINDS = {
  G: { name: '薄荷糖', role: '連射', dmg: 6, cd: 0.36, range: 2.1, color: '#2FB5A6', evo: 'mintking', evoName: '薄荷聖代', key: 'mint' },
  R: { name: '草莓塔', role: '爆炸', dmg: 13, cd: 1.15, range: 2.2, splash: 1.0, color: '#E23B3B', evo: 'souffle', evoName: '火焰舒芙蕾', key: 'lava' },
  B: { name: '藍莓果凍', role: '緩速', dmg: 8, cd: 0.8, range: 2.3, slow: 0.35, color: '#3B6FD8', evo: 'aurora', evoName: '極光芭菲', key: 'ice' },
  Q: { name: '檸檬軟糖', role: '多目標', dmg: 8, cd: 0.95, range: 2.6, targets: 3, color: '#D9A800', evo: 'galaxy', evoName: '銀河慕斯', key: 'sprinkle' },
  D: { name: '方糖', role: '重擊', dmg: 36, cd: 1.6, range: 3.4, crit: 0.2, color: '#7D93B3', evo: 'emperor', evoName: '帝王金箔蛋糕', key: 'goldleaf' },
  O: { name: '棉花糖', role: '鼓舞', dmg: 0, cd: 1, range: 1.5, aura: [0.3, 0.5, 0.8, 1.3], color: '#E77FAB', evo: 'prism', evoName: '彩虹千層酥', key: 'whisk' },
};
export const MAX_LEVEL = 3;
export const EVOLVED = 4; // 變身後的等級
export const LEVEL_MULT = [1, 2.3, 5, 12]; // 第 4 格是變身
export const PLUS_STEP = 0.3; // 滿級後再疊同款：每次 +30%

// 餅乾牆形狀（第一格是甜點，其餘是餅乾）；w = 出現權重
export const SHAPES = [
  { w: 2, cells: [[0, 0]] },
  { w: 5, cells: [[0, 0], [1, 0]] },
  { w: 5, cells: [[0, 0], [1, 0], [2, 0]] },
  { w: 4, cells: [[1, 0], [0, 0], [2, 0]] },
  { w: 4, cells: [[0, 0], [1, 0], [1, 1]] },
  { w: 3, cells: [[0, 0], [1, 0], [0, 1]] },
  { w: 2, cells: [[0, 0], [1, 0], [2, 0], [3, 0]] },
  { w: 2, cells: [[1, 0], [0, 0], [2, 0], [1, 1]] },
  { w: 2, cells: [[0, 0], [1, 0], [2, 0], [2, 1]] },
];

// 蟲子：hp 為該波基準的倍率；armor = 每一下固定擋掉的比例；bite = 咬掉幾層蛋糕
export const MOBS = {
  normal: { name: '工蟻', hp: 1, speed: 1.35, size: 0.62, coin: 0.5, bite: 1 },
  fast: { name: '疾行甲蟲', hp: 0.65, speed: 2.3, size: 0.56, coin: 0.5, bite: 1 },
  swarm: { name: '碎屑蟲', hp: 0.32, speed: 1.6, size: 0.46, coin: 0.2, bite: 1 },
  armored: { name: '犀牛甲蟲', hp: 1.7, speed: 1.05, size: 0.7, coin: 1, bite: 1, armor: 0.07 },
  air: { name: '胡蜂', hp: 0.75, speed: 0.95, size: 0.62, coin: 0.6, bite: 1, flying: true },
  boss: { name: '女王蟻', hp: 13, speed: 0.75, size: 1.15, coin: 8, bite: 5, boss: true },
};
export const SPAWN_GAP = { normal: 0.55, fast: 0.45, swarm: 0.24, armored: 0.8, air: 0.7, boss: 1.2 };

const WAVE_LIST = [
  [['normal', 5]], [['normal', 8]], [['fast', 8]], [['swarm', 16]], [['normal', 4], ['boss', 1]],
  [['armored', 6]], [['air', 6]], [['fast', 8], ['normal', 6]], [['swarm', 18], ['armored', 3]], [['swarm', 8], ['boss', 1]],
  [['air', 6], ['normal', 8]], [['armored', 8], ['fast', 6]], [['normal', 20]], [['swarm', 30]], [['air', 5], ['boss', 1]],
  [['fast', 20]], [['armored', 14]], [['air', 10], ['swarm', 14]], [['armored', 8], ['fast', 10], ['normal', 8]], [['swarm', 12], ['boss', 2]],
];
// 第 20 波之後是無盡：輪替混編
const endlessWave = n => [
  ['armored', 6 + (n % 4) * 2], ['fast', 8], [n % 2 ? 'air' : 'swarm', n % 2 ? 8 : 20], ...(n % 5 === 0 ? [['boss', 2]] : []),
];
/** 第 n 波的蟲子：[[種類, 數量], …] */
export function waveOf(n, map) {
  return (WAVE_LIST[n - 1] ?? endlessWave(n)).map(([type, count]) => [type, MOBS[type].boss ? count : Math.round(count * map.mobs)]);
}

const HP_BASE = 28;
/** 第 n 波的基準血量。連乘而不用 Math.pow：各瀏覽器算出來要一模一樣，伺服器才能重算分數 */
export function hpOf(n, map) {
  let hp = HP_BASE * map.hp;
  for (let i = 1; i < n; i++) hp *= map.grow;
  return hp * Math.min(1, 0.45 + 0.55 * (n - 1) / 6); // 前 7 波是緩坡，讓新手站穩
}

const XP_STEPS = [6, 12, 17, 22, 26, 30, 34, 38, 42, 46, 50];
export const xpNeed = level => XP_STEPS[level] ?? 50 + (level - 10) * 6;
export const lv2Chance = wave => (wave < 7 ? 0 : wave < 13 ? 0.2 : 0.4); // 盤子直接給 2 級甜點的機率

export const COMBO_WINDOW = 2.2; // 秒；超過就斷
export const SKILL_NEED = 30; // 糖霜冰凍要打倒幾隻
export const SKILL_FREEZE = 3;
export const SKILL_DMG = 0.12;
export const SPOON_COST = 6; // 挖一塊餅乾
export const SNACK_COIN = 6; // 吃掉一盤
export const HOT_COIN = 3; // 趁熱上桌
export const rerollCost = times => 4 + times * 3;
