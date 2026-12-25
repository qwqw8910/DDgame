'use strict';

// ================================================================
//  統一房間模組 — In-Memory 快取（含 Supabase DB fallback）
//
//  結構：
//    cache[roomId] = {
//      room:       { id, host_player_id, max_players, status, app_id, ... }
//      players:    [{ id, nickname, is_online, join_order, ... }]
//      spectators: [{ id, nickname }]
//      gameData:   any   ← 各遊戲自行存放的遊戲狀態
//      awaiting:   Set<playerId>   ← 伺服器重啟前在線、還沒重連回來的人（寬限時間內視為在線）
//      _archiveTimer: NodeJS.Timeout | null
//    }
// ================================================================

const ARCHIVE_TIMEOUT_MS = 30 * 60 * 1000; // 30 分鐘

class RoomCache {
  /**
   * @param {object} db
   * @param {object} [opts]
   * @param {'archive'|'evict'} [opts.idleAction='archive']
   *        全員離線逾時後的動作。'archive'：DB 標記 archived 並清快取（預設）；
   *        'evict'：只清記憶體快取，DB 不動，之後仍可用房間碼重新載入（長期保存的房間用）
   * @param {number} [opts.idleMs=30 分鐘] 全員離線多久後觸發 idleAction
   * @param {(roomId, room) => Promise<object|null>} [opts.loadSaved]
   *        從 DB 載入房間時，一併取得這個房間的存檔（見 lib/gameSnapshots.js）；沒有就回 null
   * @param {(roomId, saved) => void} [opts.onLoaded]  載入完成、其他人拿到 entry 之前呼叫（同步）
   */
  constructor(db, opts = {}) {
    this._db         = db;
    this._cache      = {};
    this._idleAction = opts.idleAction ?? 'archive';
    this._idleMs     = opts.idleMs ?? ARCHIVE_TIMEOUT_MS;
    this._loadSaved  = opts.loadSaved;
    this._onLoaded   = opts.onLoaded;
    this._loading    = {};   // roomId → 進行中的 DB 載入
  }

  // ── 初始化（建立房間時）─────────────────────────────────────
  init(roomId, { room, players = [], spectators = [] }) {
    this._clearArchiveTimer(roomId);
    this._cache[roomId] = {
      room,
      players:   [...players],
      spectators: [...spectators],
      gameData:  null,
      awaiting:  new Set(),
      _archiveTimer: null,
    };
    return this._cache[roomId];
  }

  // ── 取得（cache hit or DB 重建）─────────────────────────────
  async get(roomId) {
    if (this._cache[roomId]) return this._cache[roomId];
    // 重啟後大家會同時重連：共用同一次載入，否則後完成的會蓋掉前一個人的在線狀態
    this._loading[roomId] ??= this._load(roomId).finally(() => { delete this._loading[roomId]; });
    return this._loading[roomId];
  }

  async _load(roomId) {
    const { data: room } = await this._db
      .from('rooms')
      .select('*')
      .eq('id', roomId)
      .maybeSingle();

    if (!room) return null;
    if (room.status === 'archived') return null;

    const [players, saved] = await Promise.all([this._loadPlayers(roomId), this._loadSaved?.(roomId, room)]);
    if (this._cache[roomId]) return this._cache[roomId];

    // 這個程序裡還沒有任何人連線：DB 的 is_online 是入座當時寫的，不能當真
    this.init(roomId, { room, players: players.map(p => ({ ...p, is_online: false })) });
    if (saved) this.applySaved(roomId, saved);
    this._onLoaded?.(roomId, saved ?? null);
    return this._cache[roomId];
  }

  async _loadPlayers(roomId) {
    const { data } = await this._db
      .from('players')
      .select('*')
      .eq('room_id', roomId)
      .order('join_order');
    return data ?? [];
  }

  /**
   * 套用存檔裡的房間資訊：進度、房主，以及存檔時在線的人（他們正在重連，先視為在線）
   * @param {(playerId: string) => boolean} [isConnected]  已經連上這個伺服器的人不用等
   */
  applySaved(roomId, { status, hostId, online = [] }, isConnected = () => false) {
    const entry = this._cache[roomId];
    if (!entry) return;
    entry.room = { ...entry.room, ...(status && { status }) };
    if (entry.players.some(p => p.id === hostId)) entry.room.host_player_id = hostId;
    entry.awaiting = new Set(entry.players.map(p => p.id).filter(id => online.includes(id) && !isConnected(id)));
    entry.players = entry.players.map(p => ({ ...p, is_online: isConnected(p.id) || entry.awaiting.has(p.id) }));
    if (entry.awaiting.size) this._clearArchiveTimer(roomId);
  }

  /** 補上 DB 有、快取沒有的玩家（換版交接時，對方剛加入的人） */
  async addMissingPlayers(roomId) {
    const rows = await this._loadPlayers(roomId);
    const entry = this._cache[roomId];
    for (const p of rows) {
      if (entry && !entry.players.some(x => x.id === p.id)) entry.players.push({ ...p, is_online: false });
    }
  }

  // ── 刪除 ─────────────────────────────────────────────────────
  delete(roomId) {
    this._clearArchiveTimer(roomId);
    delete this._cache[roomId];
  }

  // ── 房間更新 ─────────────────────────────────────────────────
  updateRoom(roomId, updates) {
    const entry = this._cache[roomId];
    if (!entry) return;
    entry.room = { ...entry.room, ...updates };
  }

  // ── 正式玩家 ─────────────────────────────────────────────────
  addPlayer(roomId, player) {
    const entry = this._cache[roomId];
    if (!entry) return;
    const existing = entry.players.findIndex(p => p.id === player.id);
    if (existing >= 0) {
      entry.players[existing] = { ...entry.players[existing], ...player };
    } else {
      entry.players.push(player);
    }
    this._clearArchiveTimer(roomId);
  }

  updatePlayer(roomId, playerId, updates) {
    const entry = this._cache[roomId];
    if (!entry) return;
    const idx = entry.players.findIndex(p => p.id === playerId);
    if (idx >= 0) entry.players[idx] = { ...entry.players[idx], ...updates };
  }

  removePlayer(roomId, playerId) {
    const entry = this._cache[roomId];
    if (!entry) return;
    entry.players = entry.players.filter(p => p.id !== playerId);
    entry.awaiting.delete(playerId);
    this._checkAllOffline(roomId);
  }

  setPlayerOnline(roomId, playerId, isOnline) {
    this._cache[roomId]?.awaiting.delete(playerId); // 回來了，或確定不等了
    this.updatePlayer(roomId, playerId, { is_online: isOnline });
    if (!isOnline) this._checkAllOffline(roomId);
    else           this._clearArchiveTimer(roomId);
  }

  getPlayers(roomId) {
    return this._cache[roomId]?.players ?? [];
  }

  // ── 觀戰者 ───────────────────────────────────────────────────
  addSpectator(roomId, spectator) {
    const entry = this._cache[roomId];
    if (!entry) return;
    const existing = entry.spectators.findIndex(s => s.id === spectator.id);
    if (existing >= 0) {
      entry.spectators[existing] = spectator;
    } else {
      entry.spectators.push(spectator);
    }
    this._clearArchiveTimer(roomId);
  }

  removeSpectator(roomId, spectatorId) {
    const entry = this._cache[roomId];
    if (!entry) return;
    entry.spectators = entry.spectators.filter(s => s.id !== spectatorId);
    this._checkAllOffline(roomId);
  }

  getSpectators(roomId) {
    return this._cache[roomId]?.spectators ?? [];
  }

  // ── 同步快速讀取（適用於已入 cache 的 active 房間）──────────
  /**
   * 返回目前記憶體中的 entry（不做 DB fallback）。
   * 適合在確定房間已載入的 game handler 中使用。
   */
  getEntry(roomId) {
    return this._cache[roomId] ?? null;
  }

  // ── 遊戲資料（各遊戲自行管理）───────────────────────────────
  setGameData(roomId, data) {
    const entry = this._cache[roomId];
    if (entry) entry.gameData = data;
  }

  getGameData(roomId) {
    return this._cache[roomId]?.gameData ?? null;
  }

  // ── 封存計時器 ───────────────────────────────────────────────

  /**
   * 當所有人（玩家+觀戰）都離線，啟動 30 分鐘封存倒數
   */
  _checkAllOffline(roomId) {
    const entry = this._cache[roomId];
    if (!entry) return;

    const anyOnline =
      entry.players.some(p => p.is_online) ||
      entry.spectators.length > 0;

    if (!anyOnline && !entry._archiveTimer) {
      entry._archiveTimer = setTimeout(
        () => this._archiveRoom(roomId),
        this._idleMs
      );
      entry._archiveTimer.unref?.(); // 不讓排程中的封存撐住程序（測試結束、關機時）
      const verb = this._idleAction === 'evict' ? '釋放記憶體' : '封存';
      console.log(`[RoomCache] 房間 ${roomId} 全員離線，${this._idleMs / 60000} 分鐘後${verb}`);
    }
  }

  _clearArchiveTimer(roomId) {
    const entry = this._cache[roomId];
    if (!entry) return;
    if (entry._archiveTimer) {
      clearTimeout(entry._archiveTimer);
      entry._archiveTimer = null;
    }
  }

  async _archiveRoom(roomId) {
    if (this._idleAction === 'evict') {
      console.log(`[RoomCache] 釋放房間快取 ${roomId}（DB 資料保留）`);
      this.delete(roomId);
      return;
    }
    console.log(`[RoomCache] 封存房間 ${roomId}`);
    try {
      await this._db
        .from('rooms')
        .update({ status: 'archived', updated_at: new Date().toISOString() })
        .eq('id', roomId);
    } catch (err) {
      console.error('[RoomCache] 封存失敗：', err.message);
    } finally {
      this.delete(roomId);
    }
  }
}

module.exports = { RoomCache };
