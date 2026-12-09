<template>
    <!-- 幽靈頻道：出局者（遺言／開槍結束後）之間的文字聊天。只有幽靈收得到，活人與觀戰者完全看不到。 -->
    <section aria-label="幽靈頻道" class="flex shrink-0 flex-col gap-2 rounded-tile bg-raised p-3 shadow-(--shadow-tile)">
        <h3 class="m-0 flex items-baseline justify-between gap-2 font-display text-lg font-normal text-ink">
            <span>👻 幽靈頻道</span>
            <span class="text-base text-ink-faint">只有出局的人看得到</span>
        </h3>
        <p class="m-0 text-base text-ink-muted">夜晚你不用閉眼：看得到誰睜眼、選了誰（不含查驗結果）。不要在語音裡透露給活著的人。</p>

        <ul class="m-0 flex list-none flex-wrap gap-x-3 gap-y-1 p-0 text-base text-ink-muted" aria-label="夜視圖例">
            <li v-for="l in GHOST_LEGEND" :key="l.label"><span aria-hidden="true">{{ l.icon }}</span> {{ l.label }}</li>
        </ul>

        <ul ref="listEl" class="m-0 flex max-h-40 min-h-12 list-none flex-col gap-1 overflow-y-auto overscroll-contain rounded-inset bg-fill p-2" aria-live="polite" aria-label="幽靈頻道訊息">
            <li v-if="!log.length" class="text-base text-ink-faint">還沒有訊息。</li>
            <li v-for="m in log" :key="m.n" class="text-base text-ink">
                <span class="font-medium text-brand-ink">{{ nameOf(m.from) }}</span>：{{ m.text }}
            </li>
        </ul>

        <form class="flex gap-2" @submit.prevent="submit">
            <input v-model="text" type="text" maxlength="100" :class="inputClass" placeholder="對其他幽靈說話…" aria-label="幽靈頻道訊息" autocomplete="off" />
            <button type="submit" :class="[ghostBtnClass, 'shrink-0']" :disabled="!text.trim()">送出</button>
        </form>
    </section>
</template>

<script setup>
import { ref, watch, nextTick } from 'vue'
import { inputClass, ghostBtnClass } from '../data/ui.js'
import { GHOST_LEGEND } from '../data/play.js'

const props = defineProps({
    log: { type: Array, required: true },            // [{ n, from, text }]
    nameOf: { type: Function, required: true },       // (playerId) => 「3 號 暱稱」
})
const emit = defineEmits(['send'])
const text = ref('')
const listEl = ref(null)

function submit() {
    const t = text.value.trim()
    if (!t) return
    emit('send', t)
    text.value = ''
}
watch(() => props.log.length, async () => { await nextTick(); if (listEl.value) listEl.value.scrollTop = listEl.value.scrollHeight })
</script>
