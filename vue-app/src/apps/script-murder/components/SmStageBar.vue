<template>
    <!--
      layout：
        tile    手機／平板：一張卡片，資訊＋按鈕
        info    電腦版：放進頂列左上角的一行資訊（劇本・階段、提示、倒數）
        actions 電腦版：浮在畫面下方正中央的按鈕列
    -->
    <section v-if="layout === 'tile'" :class="[tile, 'flex flex-col gap-3']" aria-label="目前進度">
        <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="min-w-0">
                <p class="m-0 text-sm text-ink-muted">{{ eyebrow }}</p>
                <h2 :class="['m-0 text-2xl text-ink', titleFont]">{{ title }}</h2>
            </div>
            <p v-if="remaining !== null" class="m-0 font-text text-3xl font-medium tabular-nums" :class="remaining <= 30 ? 'text-brand' : 'text-ink'"
                role="timer" :aria-label="`剩餘 ${remainingText}`">{{ remainingText }}</p>
        </div>
        <p v-if="hint" class="m-0 text-base leading-relaxed text-ink-muted" aria-live="polite"><SmText :text="hint" /></p>
        <div v-if="hasActions" class="flex flex-wrap items-center gap-2">
            <template v-for="b in buttons" :key="b.key">
                <span v-if="b.key === 'gap'" class="flex-1" />
                <span v-else-if="b.text" class="text-base text-ink-muted">{{ b.text }}</span>
                <button v-else type="button" :class="b.cls" :aria-pressed="b.pressed" @click="b.run">{{ b.label }}</button>
            </template>
        </div>
    </section>

    <div v-else-if="layout === 'info'" class="flex min-w-0 flex-1 items-center gap-4" aria-label="目前進度">
        <div class="min-w-0 flex-1">
            <p class="m-0 truncate leading-snug">
                <span :class="['text-lg text-ink', titleFont]">{{ title }}</span>
                <span class="ml-2 text-base text-ink-muted">{{ eyebrow }}</span>
            </p>
            <p v-if="hint" class="m-0 truncate text-base leading-snug text-ink-muted" :title="hint" aria-live="polite"><SmText :text="hint" /></p>
        </div>
        <p v-if="remaining !== null" class="m-0 shrink-0 font-text text-2xl font-medium tabular-nums" :class="remaining <= 30 ? 'text-brand' : 'text-ink'"
            role="timer" :aria-label="`剩餘 ${remainingText}`">{{ remainingText }}</p>
    </div>

    <div v-else-if="layout === 'actions' && hasActions" role="toolbar" aria-label="進度操作"
        class="fixed bottom-6 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-raised/95 py-2 pr-2 pl-4 shadow-[0_8px_30px_rgb(0_0_0/0.18)] ring-1 ring-hairline backdrop-blur-md">
        <template v-for="b in buttons" :key="b.key">
            <span v-if="b.key === 'gap'" class="mx-1 h-6 w-px bg-hairline" aria-hidden="true" />
            <span v-else-if="b.text" class="whitespace-nowrap text-base text-ink-muted">{{ b.text }}</span>
            <button v-else type="button" :class="[b.cls, 'whitespace-nowrap']" :aria-pressed="b.pressed" @click="b.run">{{ b.label }}</button>
        </template>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import SmText from './SmText.vue'
import { STEP_LABELS, EXTEND_MIN } from '../data/constants.js'
import { tile, primaryBtn, ghostBtn, smallBtn } from '../data/ui.js'

const props = defineProps({
    view: { type: Object, required: true },
    now: { type: Number, required: true },
    isHost: { type: Boolean, default: false },
    myId: { type: String, default: '' },
    layout: { type: String, default: 'tile' }, // tile | info | actions（見上方說明）
})
const emit = defineEmits(['ready', 'next', 'briefNext', 'extend'])

const v = computed(() => props.view)
const act = computed(() => v.value.script.acts[v.value.actIndex] ?? null)
const isPlayer = computed(() => !!v.value.me)

const eyebrow = computed(() => {
    if (v.value.phase === 'reading') return v.value.script.title
    if (v.value.phase === 'act') return `${v.value.script.title}・${STEP_LABELS[v.value.step] ?? ''}`
    if (v.value.phase === 'vote') return '最後一步'
    return '遊戲結束'
})
const title = computed(() => {
    if (v.value.phase === 'reading') return '閱讀你的角色手冊'
    if (v.value.phase === 'act') return act.value?.title ?? ''
    if (v.value.phase === 'vote') return '最終指認'
    return '真相'
})

// 幕名是故事（襯線字）；「閱讀你的角色手冊」「最終指認」是系統指示（無襯線字）
const titleFont = computed(() => (v.value.phase === 'act' ? 'font-display font-normal' : 'font-text font-semibold'))

const HINTS = {
    brief: '看完劇情後，依序說出你這一幕的「必說」。大家都說完就按準備。',
    search: '用搜證點翻開線索卡。翻到的卡只有你看得到，要不要說、說多少，等討論時自己決定。',
    discuss: '自由討論，質問可疑的人。時間到或全員準備就進下一步。',
    poll: '看看大家目前懷疑誰。只公布票數，不會公開誰投誰，也不影響勝負。',
}
// 劇情與必說：目前進行到的項目（旁白／公布道具／某人發言）
const briefItem = computed(() => v.value.brief?.items?.[v.value.brief.idx] ?? null)
const myTurn = computed(() => briefItem.value?.kind === 'speak' && briefItem.value.playerId === props.myId)
const roleName = id => v.value.script.roles.find(r => r.id === id)?.name ?? ''
// 劇情與必說不倒數，由房主帶著往下
const briefHint = computed(() => {
    const it = briefItem.value
    if (!it) return ''
    const host = props.isHost
    if (it.kind === 'narration') return host ? '先看這一幕的劇情。大家看完後，按「下一個」開始公布道具。' : '先看這一幕的劇情，房主會帶大家往下。'
    if (it.kind === 'clue') return host ? `公布道具：${it.title}。大家看完後按「下一個」。` : `公布道具：${it.title}。等房主繼續。`
    if (myTurn.value) {
        return v.value.actIndex === 0
            ? '輪到你了：用一句話介紹自己，以及你和死者的關係。說完按「我說完了」。'
            : '輪到你了：說出你這一幕的「必說」（手冊裡有列出來，可以用自己的話說）。說完按「我說完了」。'
    }
    const who = roleName(it.roleId) // SmText 會補上扮演者暱稱
    if (it.bot) return host ? `輪到 ${who}。電腦不會發言，按「換下一位」繼續。` : `輪到 ${who}。電腦不會發言，等房主換下一位。`
    return host ? `輪到 ${who} 發言。他說完會自己按，也可以按「換下一位」。` : `輪到 ${who} 發言，請大家聽他說。`
})
const hint = computed(() => {
    if (v.value.phase === 'reading') return '慢慢讀，記住你這天做了什麼。讀完按準備，全員準備就開始。'
    if (briefItem.value) return briefHint.value
    if (v.value.phase === 'act') return HINTS[v.value.step] ?? ''
    if (v.value.phase === 'vote') return '投給你認為的兇手。偵探有 2 票。全員投完就公布真相。'
    return ''
})

const remaining = computed(() => (v.value.endsAt ? Math.max(0, Math.ceil((v.value.endsAt - props.now) / 1000)) : null))
const remainingText = computed(() => {
    const s = remaining.value ?? 0
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
})

const showReady = computed(() => {
    if (!isPlayer.value) return false
    if (briefItem.value) return myTurn.value // 劇情與必說：只有輪到發言的人有按鈕，其他由房主推進
    return v.value.phase === 'reading' || (v.value.phase === 'act' && v.value.step !== 'poll')
})
const meReady = computed(() => !!v.value.me?.ready)
const readyLabel = computed(() => {
    if (v.value.phase === 'reading') return '讀完了'
    if (briefItem.value?.kind === 'narration') return '看完了'
    if (briefItem.value?.kind === 'clue') return '看完了'
    return '準備好了'
})
const onlineCount = computed(() => (v.value.seats ?? []).filter(s => s.online).length)
const readyCount = computed(() => (v.value.seats ?? []).filter(s => s.online && s.ready).length)
const canExtend = computed(() => v.value.phase === 'act' && ['search', 'discuss'].includes(v.value.step))
const nextLabel = computed(() => (v.value.phase === 'vote' ? '結束投票' : briefItem.value ? '跳過整段' : '下一步'))

// 按鈕列（卡片與浮動列共用）：準備／我說完了、人數、房主的延長、下一個、下一步
const buttons = computed(() => {
    const list = []
    if (showReady.value) {
        if (briefItem.value?.kind === 'speak') list.push({ key: 'say', label: '我說完了', cls: primaryBtn, run: () => emit('ready', true) })
        else list.push({ key: 'ready', label: meReady.value ? '取消' : readyLabel.value, cls: meReady.value ? ghostBtn : primaryBtn, pressed: meReady.value, run: () => emit('ready', !meReady.value) })
        if (!briefItem.value) list.push({ key: 'count', text: `${readyCount.value} / ${onlineCount.value} 人準備好` })
    }
    if (props.isHost) {
        if (list.length) list.push({ key: 'gap' })
        const small = smallBtn + ' bg-fill text-ink hover:bg-hairline'
        if (canExtend.value) list.push({ key: 'extend', label: `+${EXTEND_MIN} 分鐘`, cls: small, run: () => emit('extend') })
        // 劇情與必說的主要按鈕；輪到房主自己發言時用「我說完了」就好
        if (briefItem.value && !myTurn.value) {
            list.push({ key: 'brief', label: briefItem.value.kind === 'speak' ? '換下一位' : '下一個', cls: briefItem.value.kind === 'speak' && !briefItem.value.bot ? small : primaryBtn, run: () => emit('briefNext') })
        }
        list.push({ key: 'next', label: nextLabel.value, cls: small, run: () => emit('next') })
    }
    return list
})
const hasActions = computed(() => buttons.value.length > 0)
</script>
