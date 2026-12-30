'use strict';

// ================================================================
//  房間裡的照片：誰帶了哪些照片進來、房主挑照片、開局時決定題目
//  隨機抽只用「目前在房裡的玩家」上傳的；房主自己挑時，可以挑伺服器上所有人上傳的。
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
const isSample = id => samples.some(s => s.id === id);
const samplesIn = ids => ids.filter(isSample).map(id => ({ type: 'sample', id }));
// 隨機抽 n 張內建圖片，跳過 used 裡已經有的
const drawSamples = (n, used = []) => samplesIn(shuffle(samples.map(s => s.id))).filter(s => !used.some(t => t.id === s.id)).slice(0, n);

function createGallery(kit, store) {
  // 圖庫 → 暱稱；同一個人開兩個分頁只算一次
  function ownersIn(roomId) {
    const owners = new Map();
    for (const s of kit.socketsInRoom(roomId)) {
      if (!s.data.isSpectator && s.data.ngOwner) owners.set(s.data.ngOwner, kit.roomPlayers(roomId).find(p => p.id === s.data.playerId)?.nickname ?? '');
    }
    return owners;
  }

  // 房主的照片清單，新的在前；scope = 'server' 是所有人上傳的，其他是房內玩家的；before = 接著載入更舊的
  async function page(roomId, { scope, before }) {
    const owners = ownersIn(roomId);
    const older = timeOf(before);
    const everyone = scope === 'server';
    const rows = everyone || owners.size ? await store.list({ owners: everyone ? undefined : [...owners.keys()], before: older }) : [];
    const urls = await store.signed(rows, 'thumb_path');
    return {
      scope: everyone ? 'server' : 'room',
      mode: older ? 'older' : 'first',
      more: rows.length === LIMITS.pageSize,
      items: rows.map((r, i) => ({ id: r.id, thumb: urls[i], owner: owners.get(r.owner_id), at: r.created_at, played: !!r.played_at })),
    };
  }

  // 開局的題目：房主挑的 → 從房內玩家的照片隨機補（自己挑的模式也補）→ 不夠的由呼叫端補內建圖片
  async function pickTopics(roomId, { mode, photoIds }, n) {
    const owners = ownersIn(roomId);
    const wanted = mode === 'pick' ? photoIds : [];
    const found = await store.byIds(wanted.filter(id => !isSample(id)));
    const chosen = shuffle([...samplesIn(wanted), ...found]).slice(0, n);
    const photos = chosen.filter(t => t.type !== 'sample');
    if (chosen.length < n && owners.size) {
      const all = await store.list({ owners: [...owners.keys()], limit: maxPlayers * LIMITS.perOwner });
      photos.push(...drawRandom(all.filter(p => !photos.some(q => q.id === p.id)), n - chosen.length));
    }
    const urls = await store.signed(photos, 'path');
    return [
      ...photos.map((p, i) => ({ type: 'photo', photoId: p.id, url: urls[i], owner: owners.get(p.owner_id) })),
      ...chosen.filter(t => t.type === 'sample'),
    ];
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
    page, pickTopics, announce,
    remember(socket, key) { socket.data.ngOwner = ownerIdOf(key); },
  };
}

module.exports = { createGallery, drawRandom, drawSamples, isSample, samplesIn };
