<template>
    <div class="cs-hint-bar">
        <div class="cs-compose">
            <p class="cs-watch__label">{{ guesserName }} {{ draft ? '正在打…' : '還沒打字…' }}</p>
            <div class="cs-compose__row">
                <span class="cs-time-pill" :class="{ 'cs-time-pill--danger': timer <= 10 }">{{ timer }}s</span>
                <div class="cs-compose__slots cs-compose__slots--fit" style="flex:1; min-width:0">
                    <span v-for="(t, i) in tiles" :key="`${i}-${t.char}`" :class="previewTileClass(t)">{{ t.char
                        }}</span>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// 默契字囊團 — 提示者在作答階段看猜題者即時打字（打了什麼、刪了什麼都看得到）
import { computed } from 'vue'
import { previewTileClass } from '../data/compose.js'

const props = defineProps({
    draft: { type: String, default: '' },
    guesserName: { type: String, default: '' },
    wordLength: { type: Number, default: 0 },
    timer: { type: Number, default: 0 },
})

// 依題目字數留空位；注音組字中會暫時超過字數，照樣顯示
const tiles = computed(() => {
    const chars = [...props.draft]
    return Array.from({ length: Math.max(props.wordLength, chars.length) }, (_, i) => ({ char: chars[i] ?? '' }))
})
</script>

<style scoped>
.cs-watch__label {
    margin: 0;
    text-align: center;
    font-size: 14px;
    font-weight: 700;
    color: var(--label);
}
</style>
