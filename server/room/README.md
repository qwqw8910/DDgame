# 統一房間模組 (`server/room/`)

提供所有遊戲共用的房間管理功能。每個遊戲的 namespace 只需呼叫 `registerRoomHandlers()` 並實作自己的 hooks，即可獲得完整的房間進出、踢人、房主轉移、斷線重連、觀戰等能力。

---

## 快速上手

```javascript
const { registerRoomHandlers } = require('../room');

const { roomCache, broadcast } = registerRoomHandlers(namespace, db, {
  minPlayers: 4,                // 最低玩家人數（決定踢人下限）

  canJoinAsPlayer(roomId) {
    // 遊戲進行中是否允許加入？
    const game = myGameCache[roomId];
    return game?.roundPhase === 'waiting' || game?.roundPhase === 'finished';
  },

  spectatorCanUpgrade(roomId) {
    // 觀戰者目前可以升格為玩家嗎？
    const game = myGameCache[roomId];
    return game?.roundPhase === 'revealing';
  },

  buildGameState(roomId) {
    // 提供給 room:join-ack 的遊戲狀態（回傳 null = 無遊戲資料）
    const game = myGameCache[roomId];
    if (!game) return null;
    return {
      roundPhase: game.roundPhase,
      timerRemaining: game.timerRemaining,
      // ...任何前端重連時需要的資料
    };
  },

  async onPlayerJoined(socket, roomId, playerId, isReconnect) {
    if (!isReconnect) return;
    // 重連時補發遊戲特定資料（角色、計時器等）
    const game = myGameCache[roomId];
    if (game?.myRole?.[playerId]) {
      socket.emit('my-game:role-assigned', { role: game.myRole[playerId] });
    }
  },

  async onPlayerLeft(roomId, playerId, reason) {
    // 'kick' | 'leave' | 'disconnect'
    // 根據遊戲規則處理玩家消失（跳回合、重算分數等）
    const game = myGameCache[roomId];
    if (!game) return;
    if (game.subjectPlayerId === playerId) {
      advanceToNextRound(roomId);
    }
  },

  async onSpectatorUpgraded(socket, roomId, playerId) {
    // 觀戰者升格為玩家後，初始化其遊戲狀態
  },
});
```

---

## 回傳值

```javascript
const { roomCache, broadcast, socketsInRoom } = registerRoomHandlers(...);
```

| 名稱 | 類型 | 說明 |
|------|------|------|
| `roomCache` | `RoomCache` | 房間/玩家快取（詳見 [RoomCache API](#roomcache-api)）|
| `broadcast` | `(roomId, event, data) => void` | 廣播到整個房間（namespace channel）|
| `socketsInRoom` | `(roomId) => Socket[]` | 這個房間的連線（讀 adapter 的房間索引，不掃整個 namespace）|

模組也直接匯出 `socketsInRoom(namespace, roomId)`，給不經過 `registerRoomHandlers` 回傳值的地方使用。

> 新遊戲建議改用 [`lib/gameNamespace.js`](../lib/gameNamespace.js)：它包住 `registerRoomHandlers`，另外提供每人視圖推送、錯誤回報、房主檢查與封存清理。

### 連線防護

每條連線在 `connection` 時自動裝上 [`lib/socketGuard.js`](../lib/socketGuard.js)（所有 `room:*` 與遊戲事件都會經過）：

- **限流**：每條連線 token bucket（容量 40、每秒補 20），超過的事件直接丟掉，回一次 `room:error`（`RATE_LIMITED`）
- **結構檢查**：第一個參數必須是物件或省略；`roomId` 必須是 ≤ 40 字的字串；字串 ≤ 2000 字、陣列 ≤ 500 筆、深度 ≤ 6、不接受 `__proto__` 等欄位。不合格回 `room:error`（`BAD_PAYLOAD`），handler 不會被呼叫
- 沒帶資料或帶 `null` 會補成 `{}`，handler 可以直接解構
- `room:create` / `room:join` 另外檢查暱稱 ≤ 24 字、playerId ≤ 64 字、secret 16–100 字

### 身分核對（`identity.js`）

`playerId` 會廣播給全房，不能當作身分證明。前端另外產生一組 `secret`（存在 localStorage），只在 `room:create`／`room:join` 送出：

- 有帶 `secret`：伺服器用它算出 `playerId`（UUID v8 格式），前端送來的 `playerId` 不採用。重連時送同一個 `secret` 就是同一個人。前端以 `room:join-ack` 的 `myPlayerId` 為準
- 沒帶 `secret`（還沒更新的舊頁面）：沿用前端的 `playerId`，但不能使用 v8 格式的 id，否則回 `FORBIDDEN`。這些舊頁面的玩家要等更新後才受保護
- 更新前就入座的人：帶著 `secret` 與原本的 `playerId` 進房，接回原座位
- 遊戲有設 `hooks.resolvePlayerId`（分帳）時以它為準，不看 `secret`

`secret` 不能寫進 DB、log、廣播或網址。

### 伺服器重啟後（`restore.js`）

有存檔的遊戲（`lib/gameNamespace.js` 的 `snapshot`）會接回同一局：

- 重啟前在線的人先當作在線，等他們重連 20 秒；時間到還沒回來才算斷線（`onPlayerLeft`、30 秒後轉移房主）
- 部署時新舊伺服器會同時運作約一分鐘：啟動後 5 分鐘內，有人進房或要存檔時，都會檢查舊的那台有沒有存下更新的進度；有就改接那一份，不會蓋掉它

### 換個遊戲（`switchGame.js`）

房間綁定一款遊戲，所以換遊戲是在目標遊戲的 namespace 開一間新房，再通知大家過去：

1. 房主送出 `room:switch-game`
2. 伺服器先開好新房間、替房主留位子（算離線），再對舊房間廣播 `room:moved`
3. 包含房主在內，每個人都用 `room:join` 進新房間，所以誰先到都可以

- **晚到的人**：舊房號之後 12 小時都指向新房間。用舊房號 `room:join` 不會收到 `room:join-ack`，而是 `room:moved`，所以斷線的人和最初的邀請連結都會被帶過去；連換好幾次就一站一站接過去
- **指向只在記憶體**：伺服器重啟或部署後就沒有了，舊房號會變回一間沒人的舊房間
- **房主沒到**：30 秒後由在場的人接手；還沒有人到就再等一輪
- **不會帶過去的**：分數、遊戲設定、準備狀態。觀戰者到新房間會先當玩家，坐不下才觀戰
- 用 `lib/gameNamespace.js` 的遊戲自動就有；分帳沒有開啟

### 改名（`rename.js`）

玩家在房裡直接換暱稱，座位、房主、分數都不變。`room:rename` 的結果用 ack 回給本人，其他人收到 `room:players-updated`。

- **什麼時候能改**：由 `hooks.canRename` 決定，沒設定就不開放。用 `lib/gameNamespace.js` 的遊戲預設隨時可以；月夜村莊、山中別館、劇本殺只在等待室開放，避免中途改名混淆身分
- **重複**：不能和房裡的玩家或觀戰者同名
- **重連**：以座位上的名字為準，client 帶舊名字進來也不會改回去
- **遊戲自己存了名字**：在 `onPlayerRenamed` 更新（字元風暴）；`game.names` 由 `pushState` 自動更新
- 分帳沒有開啟（名字就是身分），觀戰者也不能改

---

## Hooks 說明

所有 hooks 均為可選。

| Hook | 型別 | 何時呼叫 | 說明 |
|------|------|----------|------|
| `maxPlayers` | `number` | 建立房間時 | 房間人數上限的最大值，前端帶更大的值會被壓回此數；未設定則不限制 |
| `minPlayers` | `number` | 踢人時 | 遊戲開始後，踢出後若低於此數則阻止，預設 `2`；等待室不限制 |
| `isWaiting(roomId)` | `boolean` | 踢人時 | 是否還在等待室。未設定則看 `room.status === 'waiting'`；進度不寫回 `room.status` 的遊戲才需要 |
| `canJoinAsPlayer(roomId)` | `boolean` | 新玩家嘗試加入時 | `false` → 進入觀戰席 |
| `spectatorCanUpgrade(roomId)` | `boolean` | 觀戰者送出 `room:spectator-join` 時 | `false` → 拒絕升格 |
| `buildGameState(roomId)` | `object \| null` | 建構 `room:join-ack` 時 | 回傳值放入 `payload.gameState` |
| `onPlayerJoined(socket, roomId, playerId, isReconnect)` | `async fn` | 玩家加入/重連後 | 補發遊戲特定事件 |
| `onPlayerLeft(roomId, playerId, reason)` | `async fn` | 踢出 / 主動離開 / 斷線後 | 處理遊戲邏輯 |
| `onSpectatorUpgraded(socket, roomId, playerId)` | `async fn` | 觀戰者升格後 | 初始化玩家遊戲狀態 |
| `onHostChanged(roomId, newHostId)` | `fn` | 房主轉移後（主動移交 / 離開 / 斷線逾時） | 更新跟房主身分有關的遊戲設定 |
| `canRename(roomId)` | `boolean` | 玩家改名時 | 現在能不能改名；沒設定就不開放。`lib/gameNamespace.js` 預設隨時可以 |
| `onPlayerRenamed(roomId, playerId, nickname)` | `fn` | 玩家改名後 | 更新遊戲自己存的名字；`lib/gameNamespace.js` 預設推送最新視圖 |
| `canSwitchGame` | `boolean` | 註冊時 | 房主可以「換個遊戲」，別款也能搬過來；`lib/gameNamespace.js` 會打開 |
| `onRoomOpened(roomId, people)` | `fn` | 從別款搬來的新房間剛開好、還沒有人到 | 依要來的人數調整預設設定（步步為營超過 2 人就開 4 人局） |
| `loadSaved`、`loadNewer`、`onRestored` | `fn` | 房間從 DB 載入、有人進房時 | 重啟後接回進度，由 `lib/gameNamespace.js` 提供，遊戲不用自己寫 |

---

## 前端事件對照表

### Client → Server

| 事件 | Payload | 說明 |
|------|---------|------|
| `room:create` | `{ roomId, nickname, playerId, secret, maxPlayers, appId, options }` | 建立並加入房間 |
| `room:join` | `{ roomId, nickname, playerId, secret }` | 加入或重連 |
| `room:leave` | — | 主動離開 |
| `room:kick` | `{ targetPlayerId }` | 踢出玩家（僅房主）|
| `room:ready` | `{ ready: boolean }` | 切換準備狀態 |
| `room:rename` | `{ nickname }`，ack 收到 `{ ok, nickname }` 或 `{ ok: false, code, message }` | 改自己的暱稱 |
| `room:transfer-host` | `{ targetPlayerId }` | 主動轉移房主 |
| `room:spectator-join` | — | 觀戰者申請升格 |
| `room:switch-game` | `{ appId, toRoomId, maxPlayers }` | 換個遊戲：`appId` 是目標遊戲，`toRoomId` 是前端產生的新房號（僅房主）|

### Server → Client

| 事件 | Payload | 說明 |
|------|---------|------|
| `room:join-ack` | `{ type, room, players, spectators, myPlayerId, gameState }` | 加入確認（`type`: `'player'` / `'reconnect'` / `'spectator'`）|
| `room:players-updated` | `{ players }` | 玩家清單有任何變更 |
| `room:player-joined` | `{ player }` | 新玩家加入（廣播給其他人）|
| `room:player-reconnected` | `{ playerId, nickname }` | 玩家重連 |
| `room:player-offline` | `{ playerId }` | 玩家斷線（保留在名單）|
| `room:player-left` | `{ playerId, reason }` | 玩家離開（移出名單，`reason`: `'kick'`/`'leave'`）|
| `room:spectator-joined` | `{ spectator }` | 新觀戰者加入 |
| `room:spectators-updated` | `{ spectators }` | 觀戰者清單變更 |
| `room:spectator-can-join` | — | 通知觀戰者現可升格 |
| `room:host-changed` | `{ newHostId }` | 房主變動 |
| `room:kicked` | `{ reason }` | 告知被踢出的玩家 |
| `room:moved` | `{ appId, roomId }` | 房間換成別款遊戲了，請到新房間；用舊房號進房時也會收到 |
| `room:error` | `{ code, message }` | 操作失敗 |

---

## RoomCache API

```javascript
// 初始化（建立房間時）
roomCache.init(roomId, { room, players, spectators });

// 非同步取得（含 DB fallback）
const entry = await roomCache.get(roomId); // { room, players, spectators, gameData }

// 同步快速取得（僅 in-memory，不做 DB fallback）
const entry = roomCache.getEntry(roomId);

// 房間資料
roomCache.updateRoom(roomId, updates);

// 玩家
roomCache.addPlayer(roomId, player);
roomCache.updatePlayer(roomId, playerId, updates);
roomCache.removePlayer(roomId, playerId);
roomCache.setPlayerOnline(roomId, playerId, isOnline);
roomCache.getPlayers(roomId);          // [{ id, nickname, is_ready, is_online, join_order, score, ... }]

// 觀戰者
roomCache.addSpectator(roomId, spectator);
roomCache.removeSpectator(roomId, spectatorId);
roomCache.getSpectators(roomId);

// 遊戲資料（各遊戲自行管理）
roomCache.setGameData(roomId, data);
roomCache.getGameData(roomId);
```

### 封存機制

全員離線後，等待 **30 分鐘**才封存（`rooms.status = 'archived'` 並清除 cache）。只要有任何玩家上線，計時器就重置。

---

## 錯誤碼

| Code | 說明 |
|------|------|
| `ROOM_NOT_FOUND` | 找不到房間 |
| `ROOM_FULL` | 人數已滿 |
| `ROOM_ARCHIVED` | 房間已封存 |
| `NICKNAME_TAKEN` | 暱稱重複 |
| `FORBIDDEN` | 無權限（非房主操作），或進房時無法確認身分 |
| `CANNOT_KICK_SELF` | 不能踢自己 |
| `KICK_BELOW_MIN` | 遊戲進行中，踢出後低於最少人數 |
| `CREATE_FAILED` | 建立房間失敗 |
| `JOIN_FAILED` | 加入失敗 |
| `RATE_LIMITED` | 事件送太快，被連線防護丟掉 |
| `BAD_PAYLOAD` | 事件資料格式不合法 |

事件名稱與錯誤碼的唯一來源是 [`server/protocol/room.json`](../protocol/room.json)，後端 `room/events.js` 與前端 `useRoom.js` 都從這裡讀。

---

## 目前使用此模組的遊戲

| 遊戲 | Namespace | 最少玩家 | 觀戰 | 中途加入 |
|------|-----------|---------|------|---------|
| 默契字囊團 | `/character-storm` | 4 | ✅ 可升格為玩家 | 等待 / 結算階段可加入 |
| 懂我再說 | `/` (default) | 2 | ❌ | ✅ 隨時可加入 |
| 甜點守衛戰 | `/gem-td` | 1 | ✅ 可升格為玩家 | 等待 / 結算階段可加入 |
