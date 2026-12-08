<template>
    <!-- 天亮 / 遺言 / 獵人 / 發言的操作區內容（多個根節點） -->
    <template v-if="phase === 'dawn'">
        <p class="m-0 text-lg font-semibold"><WwIcon id="day" :size="22" /> 天亮了</p>
        <p class="m-0 text-base text-ink-muted">{{ dawnText }}</p>
        <p v-if="guessResult" class="m-0 text-base" :class="guessResult.hit ? 'text-success-text' : 'text-ink-muted'">
            🔮 {{ guessResult.hit ? '你猜中了！' : '這次沒猜中。' }}（你猜 {{ seatLabel(guessResult.targetId) }}）
        </p>
    </template>
    <template v-else-if="phase === 'lastwords'">
        <p class="m-0 text-lg font-semibold"><WwIcon id="lastwords" :size="22" /> {{ seatLabel(view.actorId) }} 的遺言</p>
        <template v-if="view.actorId === myId">
            <p class="m-0 text-base text-ink-muted">請在 Discord 留下遺言，說完按下面的按鈕。</p>
            <button type="button" :class="primaryBtnClass" @click="emit('end-last-words')">遺言說完了</button>
        </template>
        <p v-else class="m-0 text-base text-ink-muted">請安靜聆聽。</p>
    </template>
    <template v-else-if="phase === 'hunter'">
        <p class="m-0 text-lg font-semibold"><WwIcon id="hunterShot" :size="22" /> {{ seatLabel(view.actorId) }} 要開槍</p>
        <template v-if="view.actorId === myId">
            <p class="m-0 text-base text-ink-muted">在左邊選一個座位帶走，或放棄開槍。</p>
            <button type="button" :class="primaryBtnClass" :disabled="!picked" @click="emit('hunter-shoot', picked)">
                {{ picked ? `帶走 ${seatLabel(picked)}` : '先選一個座位' }}
            </button>
            <button type="button" :class="ghostBtnClass" @click="emit('hunter-shoot', null)">放棄開槍</button>
        </template>
        <p v-else class="m-0 text-base text-ink-muted">等待獵人決定…</p>
    </template>
    <template v-else-if="phase === 'speak' || phase === 'pk'">
        <p v-if="me?.mission" :key="view.speak.currentId" class="animate-pop-in m-0 rounded-inset border border-brand px-3 py-2 text-base"
            :class="view.speak.currentId === myId ? 'bg-brand/15 font-semibold' : 'text-ink-muted'">
            {{ view.speak.currentId === myId ? '輪到你了，請自然地說出：' : '你的發言任務：' }}「{{ me.mission.text }}」
        </p>
        <p class="m-0 text-lg font-semibold"><WwIcon id="speaking" :size="22" /> {{ phase === 'pk' ? 'PK 發言' : '輪流發言' }}</p>
        <p class="m-0 text-base">
            輪到 <b>{{ seatLabel(view.speak.currentId) }}</b>
            <span class="text-ink-muted">（第 {{ view.speak.idx + 1 }} / {{ view.speak.order.length }} 位）</span>
        </p>
        <button v-if="view.speak.currentId === myId" type="button" :class="primaryBtnClass" @click="emit('end-speech')">我說完了</button>
        <p v-else class="m-0 text-base text-ink-muted">用 Discord 語音聽他說，之後輪到你。</p>
    </template>
</template>

<script setup>
import { computed } from 'vue'
import WwIcon from './WwIcon.vue'
import { ghostBtnClass, primaryBtnClass } from '../data/ui.js'

const props = defineProps({
    view: { type: Object, required: true },
    phase: { type: String, required: true },
    me: { type: Object, default: null },
    myId: { type: String, default: null },
    picked: { type: String, default: null },
    dawnText: { type: String, required: true },
    seatLabel: { type: Function, required: true },
})
const emit = defineEmits(['end-last-words', 'hunter-shoot', 'end-speech'])

const guessResult = computed(() => {
    const g = props.me?.guessLast
    return g && g.round === props.view?.round && props.phase === 'dawn' ? g : null
})
</script>
