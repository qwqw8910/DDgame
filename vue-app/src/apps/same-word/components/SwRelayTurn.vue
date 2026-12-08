<template>
    <section :class="tile" aria-labelledby="relay-theme">
        <!-- 主題卡：大家都看得到 -->
        <div class="flex items-baseline justify-between gap-3">
            <p class="m-0 text-base font-medium text-brand-ink">主題</p>
            <p class="m-0 text-base tabular-nums text-ink-faint">第 {{ Math.min(relay.done + 1, relay.total) }} / {{ relay.total }} 段</p>
        </div>
        <h2 id="relay-theme" class="mt-1 mb-0 font-display text-3xl leading-snug font-normal text-ink max-sm:text-2xl">{{ relay.theme }}</h2>

        <!-- 進度：每一段一格；卡住的是空心 -->
        <ol class="m-0 mt-5 flex list-none flex-wrap gap-1.5 p-0" aria-label="接句進度">
            <li v-for="i in relay.total" :key="i" class="h-2 min-w-3 flex-1 rounded-full"
                :class="dotClass(i - 1)">
                <span class="sr-only">{{ dotLabel(i - 1) }}</span>
            </li>
        </ol>

        <hr class="my-6 h-px border-0 bg-hairline" />

        <!-- 倒數條：滴答只給正在寫的人，其他人等待時不吵 -->
        <SwTimer :ends-at="relay.turnEndsAt" :total="turnSeconds" :now="now" variant="bar" :tick="isMine" />
        <p v-if="stuckNotice" class="m-0 mt-3 text-base text-warning-ink" role="status">時間到，這段算卡住</p>

        <!-- 輪到我 -->
        <div v-if="isMine" class="mt-6">
            <p class="m-0 font-display text-2xl text-ink">輪到你了！</p>
            <div class="mt-3 rounded-inset bg-fill px-5 py-4">
                <template v-if="relay.prev">
                    <p class="m-0 text-base text-ink-faint">上一段只有這三個字，接下去：</p>
                    <p class="m-0 mt-1 font-display text-[clamp(36px,8vw,56px)] leading-tight text-ink">{{ relay.prev }}</p>
                </template>
                <p v-else class="m-0 text-lg leading-relaxed text-ink-muted">
                    {{ relay.done === 0 ? '你是第一棒，照主題起個頭。' : '前面都卡住了，你重新起個頭。' }}
                </p>
            </div>

            <form class="mt-4 flex gap-3 max-sm:flex-col" @submit.prevent="send">
                <label class="sr-only" for="relay-input">接三個字</label>
                <input id="relay-input" ref="inputRef" :value="draft" @input="draft = $event.target.value" type="text" maxlength="8" autocomplete="off" autocapitalize="off"
                    enterkeyhint="send" placeholder="三個字"
                    class="h-14 min-w-0 flex-1 max-sm:flex-none rounded-inset border-0 bg-fill px-4 text-center font-display text-3xl text-ink shadow-[inset_0_0_0_1px_var(--color-hairline)] placeholder:text-ink-faint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                    @keydown.enter="e => { if (e.isComposing) e.preventDefault() }" />
                <button type="submit" :class="[primaryBtn, '!h-14 !px-8']" :disabled="count !== SEGMENT_LEN">送出</button>
            </form>
            <p class="m-0 mt-2 text-base" :class="hint || serverError ? 'text-danger-ink' : 'text-ink-faint'" aria-live="polite">
                {{ hint || serverError || `${count} / ${SEGMENT_LEN} 字（可以加標點，不算字數）` }}
            </p>
        </div>

        <!-- 等別人 -->
        <div v-else class="mt-6">
            <p class="m-0 font-display text-2xl text-ink">
                <span class="text-brand-ink">{{ names[relay.writerId] ?? '?' }}</span> 正在接…
                <span v-if="online[relay.writerId] === false" class="text-base text-ink-faint">（斷線中，3 秒後跳過）</span>
            </p>
            <p class="m-0 mt-2 text-base leading-relaxed text-ink-muted">
                <template v-if="!canWrite">你正在觀戰，最後會一起揭曉整段話。</template>
                <template v-else-if="relay.turnsUntilMe === 1">下一棒就是你，準備好！</template>
                <template v-else-if="relay.turnsUntilMe > 1">再 {{ relay.turnsUntilMe }} 棒輪到你。</template>
                <template v-else>你的部分寫完了，等揭曉。</template>
            </p>
            <div v-if="relay.mySegments?.length" class="mt-4">
                <p class="m-0 text-base text-ink-faint">你寫過的</p>
                <ul class="m-0 mt-2 flex list-none flex-wrap gap-2 p-0">
                    <li v-for="(t, i) in relay.mySegments" :key="i" class="rounded-full bg-fill px-3 py-1 text-base text-ink">{{ t }}</li>
                </ul>
            </div>
        </div>
    </section>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { SEGMENT_LEN, readSegment, checkSegment } from '../data/constants.js'
import { useSameWordSfx } from '../composables/useSameWordSfx.js'
import { primaryBtn, tile } from '../data/ui.js'
import SwTimer from './SwTimer.vue'

const props = defineProps({
    relay: { type: Object, required: true },
    names: { type: Object, required: true },
    myId: { type: String, default: '' },
    canWrite: { type: Boolean, default: false },
    participants: { type: Array, required: true },
    turnSeconds: { type: Number, required: true },
    online: { type: Object, default: () => ({}) },   // playerId → 是否在線
    serverError: { type: String, default: '' },      // 伺服器退回的錯誤（時間到、還沒輪到你…）
    now: { type: Number, required: true },
})
const emit = defineEmits(['submit', 'clear-error'])

const isMine = computed(() => props.canWrite && props.relay.writerId === props.myId)
const { playSfx, haptic } = useSameWordSfx()

// 自己上一棒卡住了：顯示 3 秒提示並播 miss
const stuckNotice = ref(false)
let stuckTimer = null
watch(() => props.relay.done, (done, old) => {
    const t = props.relay.turns[done - 1]
    if (done <= old || !props.canWrite || !t?.timeout || t.by !== props.myId) return
    stuckNotice.value = true
    playSfx('miss')
    clearTimeout(stuckTimer)
    stuckTimer = setTimeout(() => { stuckNotice.value = false }, 3000)
})
onUnmounted(() => clearTimeout(stuckTimer))
function announceTurn() {
    playSfx('turn')
    haptic(40)
}

function dotClass(i) {
    const t = props.relay.turns[i]
    if (t) return t.timeout ? 'shadow-[inset_0_0_0_1.5px_var(--color-ink-faint)]' : 'bg-ink-muted'
    return i === props.relay.done ? 'bg-brand' : 'bg-fill'
}
function dotLabel(i) {
    const t = props.relay.turns[i]
    if (t) return `第 ${i + 1} 段：${props.names[t.by] ?? '?'}${t.timeout ? '（卡住）' : ''}`
    return i === props.relay.done ? `第 ${i + 1} 段：進行中` : `第 ${i + 1} 段：還沒輪到`
}

// ── 輸入 ─────────────────────────────────────────────────────────
const draft = ref('')
const hint = ref('')
const inputRef = ref(null)
const count = computed(() => readSegment(draft.value).count)
watch(draft, () => { hint.value = ''; sent = false; emit('clear-error') }) // 改了字就允許再送

// 輪到我：清空、聚焦、提示音與震動。以 done 當重置依據，同一人連續接兩棒也會重置
// 用多來源陣列逐項比對；寫成 () => [...] 會因每次推送都換新的 relay 物件而每次觸發
watch([isMine, () => props.relay.done], async ([mine]) => {
    sent = false
    if (!mine) return
    draft.value = ''
    hint.value = ''
    announceTurn()
    await nextTick()
    inputRef.value?.focus()
})
onMounted(() => {
    if (!isMine.value) return
    announceTurn() // 第一棒：元件掛上時就輪到我
    inputRef.value?.focus()
})

function send() {
    const raw = inputRef.value?.value ?? draft.value // 以輸入框實際內容為準
    const err = checkSegment(raw)
    if (err) { hint.value = err; return }
    if (sent) return // 連按 Enter 只送一次，等換棒
    sent = true
    emit('submit', readSegment(raw).text)
}
let sent = false
</script>
