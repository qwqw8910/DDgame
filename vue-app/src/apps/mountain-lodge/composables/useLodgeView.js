// 由伺服器視圖衍生的顯示資料與倒數計時（不含任何操作狀態）
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import {
    MIN_PLAYERS, MAX_PLAYERS, ABILITY_PHASE, REVEAL_EVENTS, LOCATIONS, LODGE_ROOM, LODGE_ROOM_ID, cardLabel,
} from '../data/constants.js'

export function useLodgeView({ state, roomState }) {
    const view = computed(() => state.view)
    const phase = computed(() => view.value?.phase ?? 'lobby')
    const result = computed(() => view.value?.result ?? null)
    const myId = computed(() => roomState.myPlayerId)
    // 人數範圍由伺服器依 Level 與 LODGE_SOLO_TEST 算好，前端不自行判斷
    const needPlayers = computed(() => view.value?.minPlayers ?? MIN_PLAYERS)
    const playerLimit = computed(() => Math.min(view.value?.maxPlayers ?? MAX_PLAYERS, roomState.room?.max_players ?? MAX_PLAYERS))

    const playersById = computed(() => Object.fromEntries(roomState.players.map(p => [p.id, p])))
    const nameOf = id => playersById.value[id]?.nickname ?? '（已離開）'
    const locationOf = id => id === LODGE_ROOM_ID
        ? LODGE_ROOM
        : LOCATIONS[view.value?.locations?.[id]] ?? { name: '？', emoji: '❔' }
    // 客房沒有玩家持有，牌要從 result.lodgeRoomCard 另外取
    const cardOf = id => (id === LODGE_ROOM_ID ? result.value?.lodgeRoomCard : result.value?.cards?.[id])

    // 座位：進入牌局的玩家（觀戰者看全部）
    const inGamePlayers = computed(() =>
        roomState.players.filter(p => view.value?.locations?.[p.id]))
    // 傳牌路線是公開資訊（大家都看得到你把牌遞給誰，只是看不到牌的內容）
    const passLog = computed(() => view.value?.publicLog ?? [])
    const passProgress = computed(() => ({ done: passLog.value.length, total: view.value?.order?.length ?? 0 }))
    // 第幾次傳牌時有牌傳到這個地點（盤面上標「第N手」）；沒有人傳給他（第一位）或客房還沒收到牌時為 null
    const passStepOf = id => passLog.value.find(l => l.to === id)?.step ?? null
    // 傳牌者離線時的代傳倒數
    const afkActorId = computed(() => view.value?.afkActorId ?? null)

    // 場地盤面第 1–6 格：依座位順序由左至右、由上而下，所有客戶端相同（不旋轉）；沒人的格子留空
    const BOARD_PLAYER_SLOTS = 6
    const boardSlots = computed(() =>
        Array.from({ length: BOARD_PLAYER_SLOTS }, (_, i) => inGamePlayers.value[i] ?? null))
    const inGame = computed(() => !!view.value && phase.value !== 'lobby')

    const isMyTurn = computed(() => phase.value === 'passing' && view.value?.actorId === myId.value)
    const myHand = computed(() => view.value?.me?.hand ?? [])
    const isLastPlayer = computed(() => isMyTurn.value && (view.value.me.passTargets?.length ?? 0) === 0)
    const actorOffline = computed(() => {
        const a = playersById.value[view.value?.actorId]
        return !!a && !a.is_online
    })
    const hostControlsVisible = computed(() =>
        (phase.value === 'passing' && actorOffline.value) || ['discussion', 'voting', 'reveal'].includes(phase.value))

    // 角色能力
    const abilityRole = computed(() => {
        const k = view.value?.me?.card?.kind
        return k in ABILITY_PHASE ? k : null
    })
    const voidedIds = computed(() => (view.value?.reveals ?? []).filter(r => r.kind === 'lawyer' && r.targetId).map(r => r.targetId))
    const merchantIds = computed(() => (view.value?.reveals ?? []).filter(r => r.kind === 'merchant').map(r => r.playerId))
    // 律師作廢的是「自己投的那個地點主人」的票
    const lawyerTarget = computed(() => {
        const voted = view.value?.me?.myVote
        return voted && view.value.votes[voted] ? voted : null
    })
    const detectiveTargets = computed(() =>
        [...(view.value?.order ?? []).filter(id => id !== myId.value), LODGE_ROOM_ID])
    const targetName = id => id === LODGE_ROOM_ID ? LODGE_ROOM.name : `${nameOf(id)}（${locationOf(id).name}）`
    // 列表用的「公開身份」文案；與彈窗共用 REVEAL_EVENTS
    function revealText(r) {
        const make = REVEAL_EVENTS[r.kind]
        const target = !r.targetId ? '' : r.kind === 'detective' ? targetName(r.targetId) : nameOf(r.targetId)
        return make ? make(nameOf(r.playerId), target).short : ''
    }
    const cardNames = cards => cards.map(cardLabel).join('、')

    // 偵探直接指定的局沒有投票結果
    const showVoteCounts = computed(() => !!result.value && !result.value.detective)
    const showBallots = computed(() => phase.value === 'reveal' || showVoteCounts.value)
    const ballots = computed(() => result.value?.votes ?? view.value?.votes ?? {})

    // 開票階段、我有能力且還沒發動：用於醒目提示。討論階段不做任何只有能力者才有的提示，以免洩漏身份
    const canActNow = computed(() => phase.value === 'reveal' && !!view.value?.me?.canReveal && !!abilityRole.value)

    const iWon = computed(() => !!result.value?.winnerIds.includes(myId.value))

    const phaseLabel = computed(() => ({
        passing: '📨 傳牌階段', discussion: '💬 討論時間', voting: '🗳️ 投票', reveal: '📣 開票階段', result: '⚖️ 結算',
    }[phase.value] ?? ''))
    const phaseHint = computed(() => {
        switch (phase.value) {
            case 'passing': return view.value.actorId
                ? `輪到 ${nameOf(view.value.actorId)}（${locationOf(view.value.actorId).name}）閱牌、傳牌`
                : '傳牌完成'
            case 'discussion': return '用語音自由討論：可以說謊，也可以說「我剛才騙你們」'
            case 'voting': return '投給你認為殺人魔所在的地點（客房也可以投）；全員投完前可改票'
            case 'reveal': return '票已公開：律師 / 富商可在倒數內自願公開身份'
            case 'result': return `第 ${view.value.gameNo} 局結束`
            default: return ''
        }
    })

    // 結算原因：headline = 為什麼贏；rows = 逐項列出的真相（鍋爐室、殺人魔、共犯、炸彈客）
    const resultReason = computed(() => {
        const r = result.value
        if (!r) return null
        const order = view.value.order
        const where = id => `${nameOf(id)}（${locationOf(id).name}）`
        const killerId = order.find(id => r.cards[id].kind === 'killer')
        const accompliceId = order.find(id => r.cards[id].kind === 'accomplice')
        const bomberId = order.find(id => r.cards[id].kind === 'bomber')

        let boiler
        if (r.boilerIds.length) {
            boiler = r.boilerIds.map(id => `${locationOf(id).name}的${cardLabel(cardOf(id))}`).join('、')
        } else {
            const voters = Object.keys(r.votes ?? {})
            const allVoided = voters.length > 0 && voters.every(id => r.voidedVoterIds.includes(id))
            boiler = !voters.length ? '沒有人投票，鍋爐室是空的'
                : allVoided ? '所有有效票都被作廢，鍋爐室是空的'
                    : '沒有任何地點得票，鍋爐室是空的'
        }
        const accused = r.detective ? `偵探 ${nameOf(r.detective.playerId)} 直接指定。` : ''
        const headline = r.winner === 'bomber'
            ? `${accused}炸彈客被送進了鍋爐室，單獨獲勝！好人與殺人魔陣營皆落敗。`
            : r.winner === 'good'
                ? `${accused}殺人魔被送進了鍋爐室，好人獲勝。`
                : `${accused}殺人魔逃過一劫，殺人魔陣營獲勝。`
        const rows = [
            { icon: '🔥', label: '鍋爐室', value: boiler },
            { icon: '🔪', label: '殺人魔', value: killerId ? where(killerId) : '躲在客房裡' },
        ]
        if (accompliceId) rows.push({ icon: '🎭', label: '共犯', value: nameOf(accompliceId) })
        if (bomberId) rows.push({ icon: '💣', label: '炸彈客', value: where(bomberId) })
        return { headline, rows }
    })

    // ── 倒數計時（以伺服器時間校正）────────────────────────────────────
    const now = ref(Date.now())
    let skew = 0
    let _tick = null
    watch(() => view.value?.serverNow, (sn) => { if (sn) skew = sn - Date.now() }, { immediate: true })
    const remaining = computed(() => {
        const end = view.value?.endsAt
        return end ? Math.max(0, (end - (now.value + skew)) / 1000) : 0
    })
    const afkRemaining = computed(() => {
        const end = view.value?.afkEndsAt
        return end ? Math.max(0, Math.ceil((end - (now.value + skew)) / 1000)) : 0
    })
    onMounted(() => { _tick = setInterval(() => { now.value = Date.now() }, 250) })
    onUnmounted(() => clearInterval(_tick))

    return {
        view, phase, result, myId, needPlayers, playerLimit, nameOf, locationOf, cardOf,
        boardSlots, inGame, passLog, passProgress, passStepOf, afkActorId, afkRemaining, isMyTurn, myHand, isLastPlayer, actorOffline, hostControlsVisible,
        abilityRole, voidedIds, merchantIds, lawyerTarget, detectiveTargets, targetName,
        revealText, cardNames, showVoteCounts, showBallots, ballots, canActNow, iWon,
        phaseLabel, phaseHint, resultReason, remaining,
    }
}
