// ================================================================
//  分帳 — Socket.io Composable
//  連線與房間由 createGameSocket() 處理；本檔案只處理 bill:* 事件與帳務狀態。
//  金額一律為最小單位整數；分攤與「誰給誰」由後端計算，前端只顯示。
// ================================================================
import { reactive, readonly, computed } from 'vue'
import { getOrCreatePlayerId } from '@/shared/data/identity.js'
import { createGameSocket } from '@/shared/composables/createGameSocket.js'
import { watchSlowStart } from '@/shared/composables/watchSlowStart.js'
import { shareLink } from '@/shared/data/shareLink.js'
import { currencyOf } from '../data/money.js'

const bill = reactive({
  roomName: '',
  meMemberId: null,
  members: [],
  expenses: [],
  activities: [],
  baseCurrency: 'TWD',
  rates: {},          // { [currency]: { rate, source, updatedAt } }  1 外幣 = rate 結算幣別
  transfers: [],      // 誰該給誰（兩兩對沖）：{ from, to, amount, details:[{expenseId, amount}] }
  simplified: [],     // 簡化後（最少轉帳次數）：{ from, to, amount }
  balances: {},       // 每人最後淨收支：正 = 會收到、負 = 要付出（淨額 0 的不列）
  breakdown: {},      // 每人每筆支出：{ expenseId, paid, share }（已換算成結算幣別），Σ(paid − share) = balances
  missingRates: [],   // 還沒有匯率、因此未計入的幣別
  loading: false,
  loadingText: '',
  error: '',
  errorCode: '',
  kicked: false,
  roomDeleted: false,
  errorSeq: 0,    // 每次錯誤 +1，讓頁面能 watch 到相同訊息的重複錯誤
})

function upsert(list, item) {
  const i = list.findIndex(x => x.id === item.id)
  if (i === -1) list.push(item)
  else list[i] = item
}

function applyTransfers({ transfers, simplified, balances, breakdown, missingRates }) {
  bill.transfers = transfers ?? []
  bill.simplified = simplified ?? []
  bill.balances = balances ?? {}
  bill.breakdown = breakdown ?? {}
  bill.missingRates = missingRates ?? []
}

function applySettings({ baseCurrency, rates }) {
  bill.baseCurrency = baseCurrency ?? 'TWD'
  bill.rates = rates ?? {}
}

function showError(code, message) {
  bill.error = message
  bill.errorCode = code
  bill.errorSeq++
  bill.loading = false
}

function registerHandlers(socket) {
  socket.on('bill:state', (s) => {
    bill.roomName = s.roomName ?? ''
    bill.meMemberId = s.meMemberId
    bill.members = s.members ?? []
    bill.expenses = s.expenses ?? []
    bill.activities = s.activities ?? []
    applySettings(s)
    applyTransfers(s)
    bill.loading = false
  })
  socket.on('bill:room-renamed', ({ roomName }) => { bill.roomName = roomName })
  socket.on('bill:members', ({ members }) => { bill.members = members })
  socket.on('bill:expense-changed', ({ expense }) => upsert(bill.expenses, expense))
  socket.on('bill:settings', applySettings)
  socket.on('bill:transfers-updated', applyTransfers)
  socket.on('bill:activity', ({ activity }) => upsert(bill.activities, activity))
  socket.on('bill:room-deleted', () => { bill.roomDeleted = true })
  socket.on('bill:error', ({ code, message }) => showError(code, message))
}

const connection = createGameSocket({ namespace: '/split-bill', registerHandlers })
let stopWaiting = () => {}

export function useSplitBill() {
  const { socket, room, disconnect: closeSocket } = connection.use({
    onJoinAck() {
      bill.error = ''
      bill.errorCode = ''
    },
    onRoomError: showError,
    onKicked() { bill.kicked = true },
  })

  /** 進房。playerId 僅作初始值，後端會依「房號+名稱」覆寫，之後以 join-ack 的 myPlayerId 為準 */
  function connect(roomId, nickname, isCreating = false, maxPlayers = 20) {
    const playerId = getOrCreatePlayerId()
    bill.loading = true
    stopWaiting()
    stopWaiting = watchSlowStart(socket, isCreating ? '建立帳本中…' : '加入帳本中…', (text) => { bill.loadingText = text })
    bill.error = ''
    bill.errorCode = ''
    bill.kicked = false
    bill.roomDeleted = false
    if (isCreating) room.createRoom({ roomId, nickname, playerId, maxPlayers, appId: 'split-bill' })
    else room.joinRoom({ roomId, nickname, playerId })
  }

  function disconnect() {
    stopWaiting()
    closeSocket()
  }

  const emit = (event, payload = {}) => socket.emit(event, payload)

  // ── 派生資料 ────────────────────────────────────────────────
  const memberById = computed(() => Object.fromEntries(bill.members.map(m => [m.id, m])))
  const nameOf = (id) => memberById.value[id]?.name ?? '（未知）'
  const rateOf = (currency) => bill.rates[currency]?.rate ?? null
  // 只列出透過「新增幣別」設定過匯率的外幣
  const foreignCurrencies = computed(() => Object.keys(bill.rates)
    .filter(code => code !== bill.baseCurrency).sort().map(currencyOf))

  return {
    bill: readonly(bill),
    roomState: room.roomState,
    nameOf,
    rateOf,
    foreignCurrencies,
    connect,
    disconnect,
    // nickname：給虛擬成員的專屬連結，入口頁會先填好名字
    inviteLink: (nickname) => shareLink('split-bill', `/split-bill?room=${room.roomState.roomId}${nickname ? `&nickname=${encodeURIComponent(nickname)}` : ''}`),
    // 帳務操作
    addExpense:      (p) => emit('bill:expense-add', p),
    updateExpense:   (p) => emit('bill:expense-update', p),
    deleteExpense:   (expenseId) => emit('bill:expense-delete', { expenseId }),
    restoreExpense:  (expenseId) => emit('bill:expense-restore', { expenseId }),
    addVirtualMember:(name) => emit('bill:member-add-virtual', { name }),
    removeVirtualMember: (memberId) => emit('bill:member-remove-virtual', { memberId }),
    setRate:         (currency, rate) => emit('bill:rate-set', { currency, rate }),
    refreshRate:     (currency) => emit('bill:rate-refresh', { currency }),
    setBaseCurrency: (currency) => emit('bill:base-currency-set', { currency }),
    deleteRoom:      () => emit('bill:room-delete'),
    renameRoom:      (name) => emit('bill:room-rename', { name }),
    requestState:    () => emit('bill:state-request'),
    // 房間操作
    kickPlayer:   room.kickPlayer,
    transferHost: room.transferHost,
    leaveRoom:    room.leaveRoom,
  }
}
