<template>
    <section :class="[tile, 'flex flex-col gap-3']" aria-label="目前進度">
        <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="min-w-0">
                <p class="m-0 text-sm text-ink-muted">{{ eyebrow }}</p>
                <h2 class="m-0 font-display text-2xl font-normal text-ink">{{ title }}</h2>
            </div>
            <p v-if="remaining !== null" class="m-0 font-display text-3xl tabular-nums" :class="remaining <= 30 ? 'text-brand' : 'text-ink'"
                role="timer" :aria-label="`剩餘 ${remainingText}`">{{ remainingText }}</p>
        </div>

        <p v-if="hint" class="m-0 text-base leading-relaxed text-ink-muted">{{ hint }}</p>

        <div v-if="showReady || isHost" class="flex flex-wrap items-center gap-2">
            <button v-if="showReady" type="button" :class="meReady ? ghostBtn : primaryBtn" :aria-pressed="meReady"
                @click="emit('ready', !meReady)">
                {{ meReady ? '取消準備' : readyLabel }}
            </button>
            <span v-if="showReady" class="text-base text-ink-muted">{{ readyCount }} / {{ onlineCount }} 人準備好</span>
            <span class="flex-1" />
            <template v-if="isHost">
                <button v-if="canExtend" type="button" :class="smallBtn + ' bg-fill text-ink hover:bg-hairline'" @click="emit('extend')">
                    +{{ EXTEND_MIN }} 分鐘
                </button>
                <button type="button" :class="smallBtn + ' bg-fill text-ink hover:bg-hairline'" @click="emit('next')">
                    {{ nextLabel }}
                </button>
            </template>
        </div>
    </section>
</template>

<script setup>
import { computed } from 'vue'
import { STEP_LABELS, EXTEND_MIN } from '../data/constants.js'
import { tile, primaryBtn, ghostBtn, smallBtn } from '../data/ui.js'

const props = defineProps({
    view: { type: Object, required: true },
    now: { type: Number, required: true },
    isHost: { type: Boolean, default: false },
})
const emit = defineEmits(['ready', 'next', 'extend'])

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

const HINTS = {
    brief: '聽完旁白後，依序說出你這一幕的「必說」。大家都說完就按準備。',
    search: '用搜證點翻開線索卡。翻到的卡只有你看得到，你可以決定要不要公開。',
    discuss: '自由討論，質問可疑的人。時間到或全員準備就進下一步。',
    poll: '看看大家目前懷疑誰。只公布票數，不會公開誰投誰，也不影響勝負。',
}
const hint = computed(() => {
    if (v.value.phase === 'reading') return '慢慢讀，記住你這天做了什麼。讀完按準備，全員準備就開始。'
    if (v.value.phase === 'act') return HINTS[v.value.step] ?? ''
    if (v.value.phase === 'vote') return '投給你認為的兇手。偵探有 2 票。全員投完就公布真相。'
    return ''
})

const remaining = computed(() => (v.value.endsAt ? Math.max(0, Math.ceil((v.value.endsAt - props.now) / 1000)) : null))
const remainingText = computed(() => {
    const s = remaining.value ?? 0
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
})

const showReady = computed(() => isPlayer.value && (v.value.phase === 'reading' || (v.value.phase === 'act' && v.value.step !== 'poll')))
const meReady = computed(() => !!v.value.me?.ready)
const readyLabel = computed(() => (v.value.phase === 'reading' ? '讀完了' : v.value.step === 'brief' ? '我說完了' : '準備好了'))
const onlineCount = computed(() => (v.value.seats ?? []).filter(s => s.online).length)
const readyCount = computed(() => (v.value.seats ?? []).filter(s => s.online && s.ready).length)
const canExtend = computed(() => v.value.phase === 'act' && ['search', 'discuss'].includes(v.value.step))
const nextLabel = computed(() => (v.value.phase === 'vote' ? '結束投票' : '下一步'))
</script>
