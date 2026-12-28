// 劇本殺 — 進度列的內容：標題、提示、有哪些按鈕（畫面在 components/room/SmStageBar.vue）
// 每個步驟的提示文字和按鈕規則都在這裡改
import { computed } from 'vue'
import { EXTEND_MIN, FACTION_TEXT } from '../data/constants.js'
import { primaryBtn, ghostBtn, smallBtn } from '../data/ui.js'
import { roleName, briefItemOf, isMyTurn, stepLabel, isPollStep, isLastDiscuss, discussLabel, hasDetective, mustVote, mustSayNow } from '../data/view.js'

/**
 * @param {object} props  view、isHost、myId（SmStageBar 的 props）
 * @param {(event: 'ready'|'next'|'briefNext'|'extend'|'abort'|'goVote', payload?: any) => void} emit
 */
export function useStageBar(props, emit) {
    const v = computed(() => props.view)
    const act = computed(() => v.value.script.acts[v.value.actIndex] ?? null)
    const isPlayer = computed(() => !!v.value.me)

    const eyebrow = computed(() => {
        if (v.value.phase === 'reading') return v.value.script.title
        if (isPollStep(v.value) || isLastDiscuss(v.value)) return act.value?.title ?? ''
        if (v.value.phase === 'act') return `${v.value.script.title}・${stepLabel(v.value)}`
        if (v.value.phase === 'vote') return '最後一步'
        return '遊戲結束'
    })
    const title = computed(() => {
        if (v.value.phase === 'reading') return v.value.gm ? '玩家閱讀手冊' : '閱讀你的角色手冊'
        if (isPollStep(v.value)) return v.value.me ? '現在投票：你最懷疑誰？' : '階段投票' // 要動手的步驟，標題直接寫要做什麼
        if (isLastDiscuss(v.value)) return v.value.me ? `${discussLabel(v.value)}：說出你的推理` : discussLabel(v.value)
        if (v.value.phase === 'act') return act.value?.title ?? ''
        if (v.value.phase === 'vote') return '最終指認'
        return '真相'
    })

    // 幕名是故事（襯線字）；「閱讀你的角色手冊」「現在投票」「最後問話」「最終指認」是系統指示（無襯線字）
    const titleFont = computed(() => (v.value.phase === 'act' && !isPollStep(v.value) && !isLastDiscuss(v.value) ? 'font-display font-normal' : 'font-text font-semibold'))

    const HINTS = {
        brief: '看完劇情後，依序說出你這一幕的「必說」。大家都說完就按準備。',
        search: '用搜證點翻開線索卡。翻到的卡只有你看得到，要不要說、說多少，等討論時自己決定。',
        discuss: '自由討論，質問可疑的人。時間到或全員按「討論完了」就進下一步。',
        poll: '點一個你最懷疑的人。只公布票數，不會公開誰投誰，也不影響勝負。',
    }
    const LAST_DISCUSS_HINT = '指認前最後一次機會：每個人說出認為誰是兇手、為什麼。時間到或全員按「可以指認了」就開始指認。'
    // 有偵探的劇本，討論由偵探主持：偵探、其他玩家、主持人看到的說法不同
    const DETECTIVE_HINTS = {
        lead: '由你問話：照手冊上這一幕的題目點名問人。時間到或全員按「討論完了」就進下一步。',
        others: '由偵探問話，也可以互相質問、拿出線索。還沒問到的事，可以說「這個之後再說」。時間到或全員按「討論完了」就進下一步。',
        gm: '由偵探問話。有人講到後面幕次的事，請他之後再說。時間到或全員準備就進下一步。',
    }
    const discussHint = computed(() => {
        if (!hasDetective(v.value)) return (v.value.gm ? GM_HINTS : HINTS).discuss
        if (v.value.gm) return DETECTIVE_HINTS.gm
        return v.value.me?.faction === 'detective' ? DETECTIVE_HINTS.lead : DETECTIVE_HINTS.others
    })
    // 主持人（沒有角色的房主）看到的說法
    const GM_HINTS = {
        reading: '玩家正在讀手冊。全員按「讀完了」，就開始自我介紹。',
        search: '玩家正在搜證。誰拿到什麼，看「線索」。',
        discuss: '玩家自由討論。時間到或全員準備就進下一步。',
        poll: '玩家正在投票。只公布票數，不會公開誰投誰，也不影響勝負。',
        vote: '玩家正在指認兇手。全員投完就公布真相。',
    }
    // 劇情與必說：目前進行到的項目（旁白／公布道具／某人發言）
    const briefItem = computed(() => briefItemOf(v.value))
    const myTurn = computed(() => isMyTurn(v.value, props.myId))
    // 劇情與必說不倒數，由房主帶著往下
    const briefHint = computed(() => {
        const it = briefItem.value
        if (!it) return ''
        const host = props.isHost
        if (it.kind === 'narration') return host ? '先看這一幕的劇情。大家看完後，按「下一個」開始公布道具。' : '先看這一幕的劇情，房主會帶大家往下。'
        if (it.kind === 'clue') return host ? `公布道具：${it.title}。大家看完後按「下一個」。` : `公布道具：${it.title}。等房主繼續。`
        if (myTurn.value) {
            return v.value.actIndex === 0 && !mustSayNow(v.value).length
                ? '輪到你了：用一句話介紹自己，以及你和死者的關係。當天的經過先不說。說完按「我說完了」。'
                : '輪到你了：說出你這一幕的「必說」（手冊裡有列出來，可以用自己的話說）。說完按「我說完了」。'
        }
        const who = roleName(v.value, it.roleId) // SmText 會補上扮演者暱稱
        if (it.bot) return host ? `輪到 ${who}。電腦不會發言，按「換下一位」繼續。` : `輪到 ${who}。電腦不會發言，等房主換下一位。`
        const doing = v.value.actIndex === 0 ? '自我介紹' : '發言'
        return host ? `輪到 ${who} ${doing}。他說完會自己按，也可以按「換下一位」。` : `輪到 ${who} ${doing}，請大家聽他說。`
    })
    // 票數比別人多的角色（劇本的 voteWeight），例如「偵探有 2 票。」
    const extraVotes = computed(() => v.value.script.roles.filter(r => r.voteWeight > 1)
        .map(r => `${r.detective ? FACTION_TEXT.detective : r.name}有 ${r.voteWeight} 票。`).join(''))
    const hint = computed(() => {
        if (isLastDiscuss(v.value)) return LAST_DISCUSS_HINT
        if (v.value.phase === 'act' && v.value.step === 'discuss') return discussHint.value
        if (v.value.gm && !briefItem.value) return GM_HINTS[v.value.phase === 'act' ? v.value.step : v.value.phase] ?? ''
        if (v.value.phase === 'reading') return '慢慢讀，記住你這天做了什麼。全員按「讀完了」，就開始自我介紹。'
        if (briefItem.value) return briefHint.value
        if (isPollStep(v.value) && v.value.me?.poll) return '你投好了，等其他人投完。這之前都可以改票。'
        if (v.value.phase === 'act') return HINTS[v.value.step] ?? ''
        if (v.value.phase === 'vote') return `投給你認為的兇手。${extraVotes.value}全員投完就公布真相。`
        return ''
    })

    // 正在等大家按準備的步驟：讀手冊、搜證、討論
    const awaitingReady = computed(() => !briefItem.value && (v.value.phase === 'reading' || (v.value.phase === 'act' && v.value.step !== 'poll')))
    const showReady = computed(() => {
        if (!isPlayer.value) return false
        return briefItem.value ? myTurn.value : awaitingReady.value // 劇情與必說：只有輪到發言的人有按鈕，其他由房主推進
    })
    const meReady = computed(() => !!v.value.me?.ready)
    const readyLabel = computed(() => {
        if (v.value.phase === 'reading') return '讀完了'
        if (briefItem.value?.kind === 'narration') return '看完了'
        if (briefItem.value?.kind === 'clue') return '看完了'
        // 討論的按鈕和搜證的「準備好了」不同字，才不會連按兩下就跳過討論
        if (isLastDiscuss(v.value)) return '可以指認了'
        if (v.value.phase === 'act' && v.value.step === 'discuss') return '討論完了'
        return '準備好了'
    })
    const onlineCount = computed(() => (v.value.seats ?? []).filter(s => s.online).length)
    const readyCount = computed(() => (v.value.seats ?? []).filter(s => s.online && s.ready).length)
    const canExtend = computed(() => v.value.phase === 'act' && ['search', 'discuss'].includes(v.value.step))
    const nextLabel = computed(() => (v.value.phase === 'vote' ? '結束投票' : isLastDiscuss(v.value) ? '開始指認' : briefItem.value ? '跳過整段' : '下一步'))

    // 按鈕列（電腦的按鈕列與手機底部列共用）：準備／我說完了、人數、房主的延長、下一個、下一步
    const buttons = computed(() => {
        const list = []
        // 手機可能捲到別的地方，按了捲回投票卡；電腦的投票卡一直在中間欄最上面，不用這顆
        if (mustVote(v.value)) list.push({ key: 'vote', label: '去投票', cls: primaryBtn, primary: true, dockOnly: true, run: () => emit('goVote') })
        if (showReady.value) {
            if (briefItem.value?.kind === 'speak') list.push({ key: 'say', label: '我說完了', cls: primaryBtn, primary: true, run: () => emit('ready', true) })
            else list.push({ key: 'ready', label: meReady.value ? '取消' : readyLabel.value, cls: meReady.value ? ghostBtn : primaryBtn, primary: true, pressed: meReady.value, run: () => emit('ready', !meReady.value) })
            if (!briefItem.value) list.push({ key: 'count', text: dockStatus.value })
        } else if (v.value.gm && !briefItem.value) list.push({ key: 'count', text: dockStatus.value })
        if (props.isHost) {
            const small = smallBtn + ' bg-fill text-ink hover:bg-hairline'
            if (canExtend.value) list.push({ key: 'extend', label: `+${EXTEND_MIN} 分鐘`, cls: small, host: true, run: () => emit('extend') })
            // 劇情與必說的主要按鈕；輪到房主自己發言時用「我說完了」就好
            if (briefItem.value && !myTurn.value) {
                list.push({ key: 'brief', label: briefItem.value.kind === 'speak' ? '換下一位' : '下一個', cls: briefItem.value.kind === 'speak' && !briefItem.value.bot ? small : primaryBtn, primary: true, host: true, run: () => emit('briefNext') })
            }
            list.push({ key: 'next', label: nextLabel.value, cls: small, host: true, run: () => emit('next') })
        }
        return list
    })
    // 電腦按鈕列：自己的一組、房主的一組，放不下時整組換行
    const buttonGroups = computed(() => [buttons.value.filter(b => !b.host && !b.dockOnly), buttons.value.filter(b => b.host)].filter(g => g.length))
    const hasActions = computed(() => buttonGroups.value.length > 0)

    // 手機底部列：主要按鈕直接放；延長、下一步、中止收進房主選單
    const primaryButtons = computed(() => buttons.value.filter(b => b.primary).map(b => ({ ...b, cls: b.cls === primaryBtn || b.cls === ghostBtn ? b.cls : ghostBtn })))
    const menuItems = computed(() => {
        if (!props.isHost) return []
        const items = buttons.value.filter(b => !b.primary && b.run)
        items.push({ key: 'abort', label: '中止這一局', danger: true, run: () => emit('abort') })
        return items
    })
    // 狀態文字（手機底部列左側、電腦按鈕旁）：準備人數或現在輪到誰
    const dockStatus = computed(() => {
        const it = briefItem.value
        if (it?.kind === 'speak') {
            if (myTurn.value) return '輪到你發言'
            const nick = it.bot ? '' : v.value.names?.[it.playerId]
            return `${roleName(v.value, it.roleId)}${nick ? `（${nick}）` : ''} 發言中`
        }
        if (it) return it.kind === 'clue' ? '公布道具' : '本幕劇情'
        if (v.value.phase === 'vote') return `已投 ${v.value.vote?.voters ?? 0} / ${v.value.vote?.total ?? 0}`
        if (v.value.phase === 'act' && v.value.step === 'poll') return `已投 ${v.value.poll?.voters ?? 0} / ${v.value.poll?.total ?? 0}`
        return `${readyCount.value} / ${onlineCount.value} 準備好`
    })

    return {
        eyebrow, title, titleFont, hint,
        buttonGroups, hasActions, primaryButtons, menuItems, dockStatus, awaitingReady,
    }
}
