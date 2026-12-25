// 食譜卡：內容、發牌、拿牌。img 是 public/gem-td/ 底下的素材；kind = 這張是誰的變身鑰匙；locked = 玩過幾局後解鎖
import { dealPlates } from './plates.mjs';
import { has, emit, pickWeighted, rand } from './state.mjs';
import { evolveReady } from './towers.mjs';

export const CARDS = {
  mint: { name: '薄荷巧克力', kind: 'G', img: 'towers/mintchoc', text: '薄荷糖攻速 +25%', max: 3 },
  lava: { name: '熔岩巧克力', kind: 'R', img: 'towers/crimson', text: '草莓塔爆炸範圍 +25%、傷害 +20%', max: 3 },
  ice: { name: '汽水冰棒', kind: 'B', img: 'towers/paraiba', text: '藍莓果凍傷害 +30%，被緩速的蟲多受 15% 傷害', max: 3 },
  sprinkle: { name: '彩虹糖針', kind: 'Q', img: 'towers/rainbow', text: '檸檬軟糖多打 1 個目標、傷害 +10%', max: 3 },
  goldleaf: { name: '金箔松露', kind: 'D', img: 'towers/gold', text: '方糖爆擊率 +15%、爆擊傷害 +50%', max: 3 },
  whisk: { name: '主廚打蛋器', kind: 'O', img: 'builder/chef-whisk', text: '棉花糖的鼓舞效果 +30%', max: 3 },
  layers: { name: '千層酥皮', img: 'towers/peacock', text: '塔的上下左右每有 1 塊餅乾，傷害 +8%', max: 3 },
  detour: { name: '繞遠路', img: 'map/checkpoint', text: '路線每 10 步，全部的塔傷害 +10%', max: 3 },
  buddies: { name: '好麻吉', img: 'towers/malachite', text: '旁邊有同款甜點的塔，傷害 +35%', max: 3 },
  platter: { name: '綜合拼盤', img: 'towers/starsilver', text: '場上每有 1 種甜點，傷害 +6%', max: 3 },
  pop: { name: '爆漿', img: 'towers/bloodstone', text: '蟲子被打倒時爆開，波及旁邊的蟲', max: 3, locked: 1 },
  rush: { name: '糖癮發作', img: 'builder/chef-pin', text: '連擊每 10 下，全部的塔攻速 +8%（最多 +40%）', max: 2, locked: 2 },
  piggy: { name: '存錢筒', img: 'towers/silver', text: '手上每 10 金，傷害 +6%（最多 +48%）', max: 2, locked: 3 },
  double: { name: '手滑多加', img: 'builder/chef-bag', text: '合成時 35% 機率多升 1 級', max: 2, locked: 4 },
  tray: { name: '加大托盤', img: 'builder/chef-spatula', text: '以後每次有 4 盤可以挑', max: 1, locked: 5 },
  tips: { name: '小費罐', img: 'builder/chef-spoon', text: '打倒蟲子的金幣 +50%', max: 2 },
  cream: { name: '補一層奶油', img: 'map/cake', text: '蛋糕立刻回復 3 層', max: 9 },
};
/** 要解鎖的卡，依解鎖順序 */
export const UNLOCKS = Object.keys(CARDS).filter(id => CARDS[id].locked).sort((a, b) => CARDS[a].locked - CARDS[b].locked);

/** 升級時三選一；場上已有的甜點，它的變身卡更容易出現 */
export function offerCards(S) {
  const open = Object.keys(CARDS).filter(id => has(S, id) < CARDS[id].max && (CARDS[id].locked ?? 0) <= S.unlocked && !(id === 'cream' && S.lives >= S.maxLives));
  const weight = (id) => {
    const { kind } = CARDS[id];
    if (!kind) return id === 'cream' && S.lives <= 4 ? 3 : 1;
    if (!S.towers.some(t => t.kind === kind)) return 0.4;
    return has(S, id) ? 1.2 : 2.6;
  };
  const pick = [];
  while (pick.length < 3 && pick.length < open.length) {
    pick.push(pickWeighted(() => rand(S), open.filter(id => !pick.includes(id)).map(id => ({ id, w: weight(id) }))).id);
  }
  S.offer = pick;
  emit(S, 'offer', { cards: pick });
}

export function takeCard(S, id) {
  if (!S.offer?.includes(id)) return false;
  S.offer = null;
  S.cards[id] = has(S, id) + 1;
  if (id === 'cream') S.lives = Math.min(S.maxLives, S.lives + 3);
  if (id === 'tray') dealPlates(S);
  emit(S, 'card', { id });
  evolveReady(S);
  return true;
}
