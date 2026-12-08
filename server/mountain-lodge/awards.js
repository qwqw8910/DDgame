'use strict';

// ================================================================
//  山中別館 — 結算趣味獎項（純函式）
//  只在 resolveGame 呼叫：用到的角色牌、投票、傳牌紀錄在結算時本來就全部公開。
//  沒有人符合條件的獎項不頒。
// ================================================================

const SCAPEGOAT_MIN_VOTES = 2; // 只被投 1 票通常是各投各的，不算替罪羊

const award = (id, icon, title, desc, playerIds) => ({ id, icon, title, desc, playerIds });

// result：resolveGame 算出的 voteCounts / votes / boilerIds / detective
function computeAwards(game, result, { killerTeam, lodgeRoomId }) {
  const { voteCounts, votes, boilerIds, detective } = result;
  const kindOf = id => (id === lodgeRoomId ? game.lodgeRoomCard : game.kept[id])?.kind;
  const isKillerTeam = id => killerTeam.includes(kindOf(id));
  const awards = [];
  const voted = Object.keys(votes).length > 0 && !detective; // 偵探直接結算時沒有開票

  // 最佳演員：沒被送進鍋爐室的殺人魔 / 共犯中，得票最少者
  if (voted) {
    const free = game.order.filter(id => isKillerTeam(id) && !boilerIds.includes(id));
    if (free.length) {
      const min = Math.min(...free.map(id => voteCounts[id]));
      awards.push(award('best-actor', '🎭', '最佳演員',
        min === 0 ? '身在殺人魔陣營，一票都沒被投' : `身在殺人魔陣營，只被投了 ${min} 票`,
        free.filter(id => voteCounts[id] === min)));
    }
  }

  // 神探：投中（或以偵探能力指中）殺人魔所在地點的非殺人魔陣營玩家
  const sleuths = game.order.filter(id => {
    if (isKillerTeam(id)) return false;
    const target = detective ? (detective.playerId === id ? detective.targetId : null) : votes[id];
    return !!target && kindOf(target) === 'killer';
  });
  if (sleuths.length) {
    awards.push(award('sleuth', '🕵️', '神探', '一眼看穿殺人魔藏在哪裡', sleuths));
  }

  // 替罪羊：好人（非殺人魔陣營、非炸彈客）卻拿到全場最高票
  if (voted) {
    const max = Math.max(0, ...Object.values(voteCounts));
    const goats = game.order.filter(id => voteCounts[id] === max && !isKillerTeam(id) && kindOf(id) !== 'bomber');
    if (max >= SCAPEGOAT_MIN_VOTES && goats.length) {
      awards.push(award('scapegoat', '🐑', '替罪羊', `明明是好人，卻吃下最多的 ${max} 票`, goats));
    }
  }

  // 燙手山芋：拿過殺人魔牌又把它傳出去（每人固定經手 2 張牌，所以看傳了什麼而不是傳了幾張）
  const passers = game.history.filter(h => h.passed.kind === 'killer').map(h => h.playerId);
  if (passers.length) {
    awards.push(award('hot-potato', '🔥', '燙手山芋', '摸到殺人魔牌，轉手就丟出去', passers));
  }

  return awards;
}

module.exports = { computeAwards };
