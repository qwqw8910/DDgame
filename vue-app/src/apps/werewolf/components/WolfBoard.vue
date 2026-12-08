<template>
    <section aria-label="座位盤面" class="relative min-h-0 min-w-0">
        <div class="grid h-full w-full gap-[clamp(4px,1vw,10px)] transition-opacity duration-700"
            :class="isNight && !pick ? 'opacity-60' : ''" :style="boardStyle">
            <WolfSeat v-for="(s, i) in view.seats" :key="s.id" :seat="s" :is-me="s.id === myId"
                :mate="mateIds.includes(s.id)" :avatar-index="s.seatNo - 1"
                :speaking="isSpeaker(s.id)" :acting="isActing(s.id)"
                :reveal-delay="phase === 'finished' ? i * 0.25 : null" :voted="votedIds.includes(s.id)"
                :selectable="!!pick && pick.ok(s.id)" :selected="chosenId === s.id"
                :count="seatCount(s.id)" :check="checkOf(s.id)" :tags="tags[s.id] ?? []" @click="emit('seat-click', s)" />
        </div>

        <!-- 入夜前緩衝倒數：請大家把語音麥克風關掉（全員同步） -->
        <Transition name="phase-fade">
            <div v-if="inPrelude" class="pointer-events-none absolute inset-0 z-10 grid place-items-center p-3" role="status">
                <div class="flex max-w-[90%] flex-col items-center gap-1 rounded-tile bg-black/80 px-6 py-4 text-center text-white shadow-lg backdrop-blur-sm">
                    <WwIcon id="mute" :size="40" />
                    <p class="m-0 text-2xl font-bold">請準備關閉麥克風</p>
                    <p class="m-0 font-mono text-5xl font-bold tabular-nums">{{ Math.max(1, remaining) }}</p>
                </div>
            </div>
        </Transition>

        <!-- 公告：天亮 / 放逐結果 -->
        <Transition name="phase-fade">
            <div v-if="announce" class="pointer-events-none absolute inset-0 grid place-items-center p-3">
                <div class="max-w-[90%] rounded-tile bg-black/80 px-5 py-4 text-center text-white shadow-lg backdrop-blur-sm">
                    <p class="m-0 text-2xl font-bold">{{ announce.title }}</p>
                    <p v-if="announce.body" class="m-0 mt-1 text-lg">{{ announce.body }}</p>
                </div>
            </div>
        </Transition>
    </section>
</template>

<script setup>
import { computed } from 'vue'
import WolfSeat from './WolfSeat.vue'
import WwIcon from './WwIcon.vue'

const props = defineProps({
    view: { type: Object, required: true },
    phase: { type: String, required: true },
    me: { type: Object, default: null },
    myId: { type: String, default: null },
    isNight: Boolean,
    mateIds: { type: Array, required: true },
    votedIds: { type: Array, required: true },
    seatById: { type: Object, required: true },
    isSpeaker: { type: Function, required: true },
    pick: { type: Object, default: null },
    chosenId: { type: String, default: null },
    tags: { type: Object, required: true },
    inPrelude: Boolean,
    remaining: { type: Number, required: true },
    announce: { type: Object, default: null },
})
const emit = defineEmits(['seat-click'])

// 座位發光只依公開資訊（發言 / 遺言 / 開槍）；夜晚行動者不發光，避免洩漏身份
const isActing = id => props.isSpeaker(id) || ((props.phase === 'lastwords' || props.phase === 'hunter') && props.view?.actorId === id)

// 盤面欄數：6 人 3×2、9 人 3×3、12 人 4×3
const boardStyle = computed(() => {
    const n = props.view?.seats.length || 6
    const cols = n <= 9 ? 3 : 4
    const rows = Math.ceil(n / cols)
    return { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }
})

// 座位上的數字徽章：狼人提名數（夜晚）、得票數（放逐結果）
function seatCount(id) {
    if (props.phase === 'night' && props.me?.prompt?.step === 'wolves') {
        return Object.values(props.me.wolfMarks ?? {}).filter(t => t === id).length
    }
    if (props.phase === 'exile') return props.view.lastVote?.counts?.[id] ?? 0
    return 0
}

// 預言家查驗結果掛在座位上
function checkOf(id) {
    const log = props.me?.seerLog
    if (!log || !props.seatById[id]?.alive || props.seatById[id].role) return null
    return [...log].reverse().find(r => r.targetId === id) ?? null
}
</script>
