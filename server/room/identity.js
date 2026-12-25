'use strict';

// ================================================================
//  玩家身分：公開的 playerId 與只有本人知道的 secret
//
//  playerId 會廣播給全房（玩家清單、座位），不能拿來證明「我是這個人」，
//  否則任何人都能帶別人的 id 進房，看到對方的角色與手牌。
//  secret 由瀏覽器產生、只在進房時送給伺服器；playerId = secret 的雜湊，
//  所以伺服器不必儲存任何東西就能核對，重啟後也一樣有效。
//
//  算出來的 id 是 UUID v8；瀏覽器自己產生的舊 id 是 v4、分帳的成員 id 是 v5，用版本號就能分辨。
//  還沒更新的舊版頁面不會帶 secret：照舊用它自己的 id，但不能冒用 v8 的 id。
// ================================================================

const crypto = require('crypto');

const SECRET_MIN = 16;
const SECRET_MAX = 100;
const PROTECTED_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const isProtectedId = id => PROTECTED_ID.test(id);

// 沒帶（舊版頁面）也算合格
const validSecret = secret => secret === undefined || secret === null
  || (typeof secret === 'string' && secret.length >= SECRET_MIN && secret.length <= SECRET_MAX);

function playerIdFromSecret(secret) {
  const hex = crypto.createHash('sha256').update(`player\n${secret}`).digest('hex').slice(0, 32).split('');
  hex[12] = '8';                                // version
  hex[16] = '89ab'[parseInt(hex[16], 16) % 4];  // variant
  const s = hex.join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}

/**
 * 這個人實際使用的 playerId；證明不了身分時回傳 null。
 * @param {{ playerId: string, secret?: string }} claim  client 送來的
 * @param {{ id: string }[]} [players]  房裡現有的玩家：更新前就用舊 id 入座的人，換成新版頁面後仍接回原座位
 */
function claimPlayerId({ playerId, secret }, players = []) {
  const legacy = !isProtectedId(playerId);
  if (!secret) return legacy ? playerId : null;
  if (legacy && players.some(p => p.id === playerId)) return playerId;
  return playerIdFromSecret(secret);
}

module.exports = { claimPlayerId, playerIdFromSecret, validSecret };
