'use strict';

// ================================================================
//  房間裡的照片：誰帶了哪些照片進來、房主挑照片、開局時決定題目
//  只用「目前在房裡的玩家」上傳的照片，陌生人看不到彼此的照片。
// ================================================================

const { shuffle } = require('../lib/shuffle');
const { photo: LIMITS, maxPlayers, samples } = require('./config');
const { ownerIdOf } = require('./photos');

const ISO_TIME = /^\d{4}-\d\d-\d\dT[\d:.]+(Z|[+-]\d\d:\d\d)$/;
const timeOf = v => (typeof v === 'string' && v.length < 40 && ISO_TIME.test(v) ? v : undefined);

// 隨機抽 n 張：沒玩過的優先，盡量每人一張
function drawRandom(photos, n, rng = Math.random) {
  const byOwner = new Map();
  for (const p of shuffle(photos, rng).sort((a, b) => Boolean(a.played_at) - Boolean(b.played_at))) {
    byOwner.set(p.owner_id, [...(byOwner.get(p.owner_id) ?? []), p]);
  }
  const queues = shuffle([...byOwner.values()], rng);
  const out = [];
  while (out.length < n && queues.some(q => q.length)) {
    // 每圈每人一張；手上還有沒玩過的人先抽
    queues.sort((a, b) => Boolean(a[0]?.played_at) - Boolean(b[0]?.played_at));
    for (const q of queues) if (q.length && out.length < n) out.push(q.shift());
  }
  return out;
}

// 內建的公有領域名畫；圖檔在 vue-app/public/nine-grid/
const drawSamples = (n, rng) => shuffle(samples, rng).slice(0, n).map(({ id }) => ({ type: 'sample', id }));

function createGallery(kit, store) {
  // 圖庫 → 暱稱；同一個人開兩個分頁只算一次
  function ownersIn(roomId) {
    const owners = new Map();
    for (const s of kit.socketsInRoom(roomId)) {
      if (!s.data.isSpectator && s.data.ngOwner) owners.set(s.data.ngOwner, kit.roomPlayers(roomId).find(p => p.id === s.data.playerId)?.nickname ?? '');
    }
    return owners;
  }

  // 房主的照片清單，新的在前；before = 接著載入更舊的
  async function page(roomId, { before }) {
    const owners = ownersIn(roomId);
    const older = timeOf(before);
    const rows = owners.size ? await store.list({ owners: [...owners.keys()], before: older }) : [];
    const urls = await store.signed(rows, 'thumb_path');
    return {
      mode: older ? 'older' : 'first',
      more: rows.length === LIMITS.pageSize,
      items: rows.map((r, i) => ({ id: r.id, thumb: urls[i], owner: owners.get(r.owner_id), at: r.created_at, played: !!r.played_at })),
    };
  }

  // 開局的題目：房主挑的 → 隨機補（自己挑的模式也補）→ 不夠的由呼叫端補內建圖片
  async function pickPhotos(roomId, { mode, photoIds }, n) {
    const owners = ownersIn(roomId);
    if (!owners.size) return [];
    const chosen = mode === 'pick' ? (await store.byIds(photoIds)).filter(p => owners.has(p.owner_id)) : [];
    const picked = shuffle(chosen).slice(0, n);
    if (picked.length < n) {
      const all = await store.list({ owners: [...owners.keys()], limit: maxPlayers * LIMITS.perOwner });
      picked.push(...drawRandom(all.filter(p => !picked.some(q => q.id === p.id)), n - picked.length));
    }
    const urls = await store.signed(picked, 'path');
    return picked.map((p, i) => ({ type: 'photo', photoId: p.id, url: urls[i], owner: owners.get(p.owner_id) }));
  }

  // 有人剛上傳：告訴他所在房間的房主
  function announce(ownerId) {
    const rooms = new Set();
    for (const s of kit.ns.sockets.values()) if (s.data.ngOwner === ownerId && !s.data.isSpectator && s.data.roomId) rooms.add(s.data.roomId);
    for (const roomId of rooms) {
      for (const s of kit.socketsInRoom(roomId)) if (kit.isHost(roomId, s.data.playerId)) s.emit('ng:photo-added', {});
    }
  }

  return {
    page, pickPhotos, announce,
    remember(socket, key) { socket.data.ngOwner = ownerIdOf(key); },
  };
}

module.exports = { createGallery, drawRandom, drawSamples };
