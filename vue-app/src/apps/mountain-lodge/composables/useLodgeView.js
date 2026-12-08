// 由伺服器視圖衍生的顯示資料與倒數計時（不含任何操作狀態）
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import {
    minPlayersForLevel, maxPlayersForLevel, LOCATIONS, LODGE_ROOM, LODGE_ROOM_ID, cardLabel,
} from '../data/constants.js'

export function useLodgeView({ state, roomState }) {
    const view = computed(() => state.view)
    const phase = computed(() => view.value?.phase ?? 'lobby')
    const result = computed(() => view.value?.result ?? null)
    const myId = computed(() => roomState.myPlayerId)
    const needPlayers = computed(() => minPlayersForLevel(view.value?.level ?? 1))
    const playerLimit = computed(() => Math.min(
        maxPlayersForLevel(view.value?.level ?? 1), roomState.room?.max_players ?? 6))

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
    const myPassLog = computed(() => (view.value?.publicLog ?? []).filter(l => l.from === myId.value))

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
    const ABILITY_PHASE = { detective: 'discussion', butler: 'discussion', lawyer: 'reveal', merchant: 'reveal' }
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
    function revealText(r) {
        const who = nameOf(r.playerId)
        if (r.kind === 'lawyer') return r.targetId
            ? `⚖️ ${who} 公開了律師身份，作廢 ${nameOf(r.targetId)} 的 1 票`
            : `⚖️ ${who} 公開了律師身份，沒有票可作廢`
        if (r.kind === 'merchant') return `💰 ${who} 公開了富商身份，票算 2 票`
        if (r.kind === 'detective') return `🕵️ ${who} 公開了偵探身份，指定「${targetName(r.targetId)}」`
        return `🤵 ${who} 公開了管家身份，查看事前離開的角色`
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
            case 'voting': return '投票給你認為殺人魔所在的地點（客房也可以投）'
            case 'reveal': return '票已公開：律師 / 富商可在倒數內自願公開身份'
            case 'result': return `第 ${view.value.gameNo} 局結束`
            default: return ''
        }
    })

    const resultReason = computed(() => {
        const r = result.value
        if (!r) return ''
        const killerId = view.value.order.find(id => r.cards[id].kind === 'killer')
        const where = killerId
            ? `殺人魔是 ${nameOf(killerId)}（${locationOf(killerId).name}）`
            : '殺人魔其實躲在客房裡'
        const accompliceId = view.value.order.find(id => r.cards[id].kind === 'accomplice')
        const bomberId = view.value.order.find(id => r.cards[id].kind === 'bomber')
        const acc = (accompliceId ? `；共犯是 ${nameOf(accompliceId)}` : '')
            + (bomberId ? `；炸彈客是 ${nameOf(bomberId)}（${locationOf(bomberId).name}）` : '')
        const accused = r.detective ? `偵探 ${nameOf(r.detective.playerId)} 直接指定。` : ''
        if (r.winner === 'bomber') {
            return `${accused}炸彈客被送進了鍋爐室，單獨獲勝！好人與殺人魔陣營皆落敗。${where}${acc}。`
        }
        const boiler = r.boilerIds.length
            ? `${accused}鍋爐室裡關了：${r.boilerIds.map(id => `${locationOf(id).name}的${cardLabel(cardOf(id))}`).join('、')}`
            : '沒有人投票，鍋爐室是空的'
        return `${boiler}。${where}${acc}。`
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
    onMounted(() => { _tick = setInterval(() => { now.value = Date.now() }, 250) })
    onUnmounted(() => clearInterval(_tick))

    return {
        view, phase, result, myId, needPlayers, playerLimit, nameOf, locationOf, cardOf,
        boardSlots, inGame, myPassLog, isMyTurn, myHand, isLastPlayer, actorOffline, hostControlsVisible,
        ABILITY_PHASE, abilityRole, voidedIds, merchantIds, lawyerTarget, detectiveTargets, targetName,
        revealText, cardNames, showVoteCounts, showBallots, ballots, canActNow, iWon,
        phaseLabel, phaseHint, resultReason, remaining,
    }
}
