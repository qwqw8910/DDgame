<template>
    <!-- 互動列：動作、丟東西、添柴。2D 與 3D 共用；按鈕 ≥ 44px，冷卻中顯示倒數環。命名與樣式刻意和「搗亂者」面板分開。 -->
    <section v-if="mode !== 'none'" aria-label="互動列" class="flex shrink-0 flex-col gap-2 rounded-tile bg-raised p-2 shadow-(--shadow-tile)">
        <div v-if="aim" role="status" class="flex min-h-11 items-center justify-between gap-2 rounded-inset bg-brand-soft px-3 text-base text-ink">
            <span class="min-w-0">{{ aimText }}</span>
            <button type="button" :class="[ghostBtnClass, 'shrink-0']" @click="emit('cancel')">取消</button>
        </div>

        <div class="flex gap-2">
            <button v-for="c in cats" :key="c.id" type="button" :aria-expanded="c.menu ? open === c.id : undefined"
                :aria-label="c.cd > 0 ? `${c.label}，冷卻中，還要 ${Math.ceil(c.cd / 1000)} 秒` : c.label" :disabled="c.cd > 0 && !c.menu"
                :class="[ghostBtnClass, 'relative min-w-0 flex-1 gap-1! px-1.5!', open === c.id ? 'shadow-[0_0_0_2px_var(--color-brand)]' : '']"
                @click="onCat(c)">
                <span class="relative grid size-7 shrink-0 place-items-center" aria-hidden="true">
                    <svg v-if="c.cd > 0" viewBox="0 0 28 28" class="absolute inset-0 size-7 -rotate-90">
                        <circle cx="14" cy="14" r="12" fill="none" stroke="currentColor" stroke-opacity="0.2" stroke-width="3" />
                        <circle cx="14" cy="14" r="12" fill="none" stroke="var(--color-brand)" stroke-width="3" stroke-linecap="round"
                            :stroke-dasharray="75.4" :stroke-dashoffset="75.4 * (1 - c.cd / c.total)" />
                    </svg>
                    <!-- 冷卻中：環中間顯示剩餘秒數（省下橫向空間，手機上三顆按鈕才放得下完整文字） -->
                    <span v-if="c.cd > 0" class="text-sm font-bold leading-none tabular-nums text-ink">{{ Math.ceil(c.cd / 1000) }}</span>
                    <span v-else class="text-base leading-none">{{ c.icon }}</span>
                </span>
                <span class="truncate">{{ c.label }}</span>
            </button>
        </div>

        <div v-if="open" role="group" :aria-label="open === 'emote' ? '動作' : '丟東西'" class="flex flex-wrap gap-2">
            <button v-for="o in options" :key="o.id" type="button" :disabled="remaining(open === 'emote' ? 'emote' : 'throw') > 0"
                :class="[ghostBtnClass, 'gap-1.5']" @click="pickOption(o)">
                <span aria-hidden="true">{{ o.icon }}</span>{{ o.label }}
            </button>
        </div>
    </section>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { ghostBtnClass } from '../data/ui.js'
import { EMOTES, WOLF_EMOTES, ITEMS, COOLDOWN_MS } from '../data/play.js'

const props = defineProps({
    mode: { type: String, default: 'none' },            // full / emote / wolf / ghost / none
    canThrow: Boolean,
    canFuel: Boolean,
    aim: { type: Object, default: null },
    remaining: { type: Function, required: true },       // (kind) => 剩餘毫秒
    now: { type: Number, default: 0 },                   // 只用來讓倒數環隨時間重繪
})
const emit = defineEmits(['emote', 'throw', 'fuel', 'cancel'])

const open = ref(null)
const cd = kind => { void props.now; return props.remaining(kind) }
const emoteList = computed(() => (props.mode === 'wolf' ? WOLF_EMOTES : EMOTES))
const cats = computed(() => {
    const out = [{ id: 'emote', label: '動作', icon: '🙌', menu: true, cd: cd('emote'), total: COOLDOWN_MS.emote }]
    if (props.canThrow) out.push({ id: 'throw', label: '丟東西', icon: '🎯', menu: true, cd: cd('throw'), total: COOLDOWN_MS.throw })
    if (props.canFuel) out.push({ id: 'fuel', label: '添柴', icon: '🔥', menu: false, cd: cd('fuel'), total: COOLDOWN_MS.fuel })
    return out
})
const options = computed(() => (open.value === 'emote' ? emoteList.value : ITEMS))
const aimText = computed(() => {
    const a = props.aim
    if (!a) return ''
    if (a.kind === 'throw') return `點一個座位，丟${ITEMS.find(i => i.id === a.item)?.label ?? ''}給他`
    return '點一個座位，指向他'
})

function onCat(c) {
    if (!c.menu) { emit('fuel'); return }
    open.value = open.value === c.id ? null : c.id
}
function pickOption(o) {
    if (open.value === 'emote') emit('emote', o.id, !!o.needsTarget)
    else emit('throw', o.id)
    open.value = null
}
// 進入選目標、換模式時收起選單
watch(() => props.aim, a => { if (a) open.value = null })
watch(() => props.mode, () => { open.value = null })
</script>
