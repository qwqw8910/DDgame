<template>
    <div :class="[tile, 'text-center']">
        <!-- 題目輪 -->
        <template v-if="kind === 'prompt'">
            <p v-if="chainStart || promptIndex === 1" class="m-0 mb-1 text-base text-ink-faint">
                <template v-if="chainStart">🔗 接龍 · 起始題目，下一輪起沒有題目</template>
                <template v-if="promptIndex === 1">{{ chainStart ? '，' : '' }}寫下第一個想到的詞，越多人跟你一樣越高分</template>
            </p>
            <p class="m-0 font-display text-3xl leading-snug text-ink sm:text-4xl">{{ prompt }}</p>
        </template>
        <!-- 接龍：第 2 輪起沒有題目，看上一輪的詞寫一個新詞 -->
        <template v-else-if="kind === 'chain'">
            <p class="m-0 mb-1 text-base text-ink-faint">🔗 接龍 · 寫一個和這些詞都有關的新詞，越多人一樣越高分</p>
            <p class="m-0 mb-3 text-base text-ink-muted">前面出現過的詞不能再寫；全員同詞就提早通關</p>
            <SwClueChips :chips="chips" :fallback-prompt="fallbackPrompt" :clue-note="clueNote" />
            <p v-if="usedWords.length" class="m-0 mt-3 text-base text-ink-faint">
                已用過：<span v-for="w in usedWords" :key="w" class="mx-1 inline-block text-ink-muted">{{ w }}</span>
            </p>
        </template>
        <!-- 終局：看上一輪的詞往中間靠攏 -->
        <template v-else>
            <p class="m-0 mb-1 text-base text-ink-faint">🎯 終局挑戰 · 全員合作，一起寫出同一個詞</p>
            <p class="m-0 mb-3 text-base text-ink-muted">看看大家上一輪寫了什麼，往中間靠攏。第 {{ attempt }} 次成功全場 +{{ points }} 分，失敗不扣分</p>
            <SwClueChips :chips="chips" :fallback-prompt="fallbackPrompt" :clue-note="clueNote" />
        </template>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import { CONVERGE_POINTS } from '../data/constants.js'
import { tile } from '../data/ui.js'
import SwClueChips from './SwClueChips.vue'

const props = defineProps({
    kind: { type: String, required: true },          // 'prompt' | 'chain' | 'converge'
    prompt: { type: String, default: null },
    promptIndex: { type: Number, default: 0 },
    attempt: { type: Number, default: 0 },
    chainStart: { type: Boolean, default: false },   // 接龍模式的第 1 輪
    usedWords: { type: Array, default: () => [] },   // 接龍：前面出現過的詞
    prevWords: { type: Object, default: () => ({}) }, // 線索輪揭曉的 { playerId: word }
    clueNote: { type: String, default: '' },          // 線索不是上一輪時的說明
    fallbackPrompt: { type: String, default: null },  // 完全沒有詞時退回的題目
    names: { type: Object, required: true },
    myId: { type: String, default: '' },
})

const points = computed(() => CONVERGE_POINTS[props.attempt - 1] ?? 0)

const chips = computed(() => {
    const m = new Map()
    for (const [id, word] of Object.entries(props.prevWords)) {
        if (!word) continue
        const k = word.toLowerCase()
        if (!m.has(k)) m.set(k, { key: k, word, authors: [] })
        m.get(k).authors.push(id === props.myId ? '你' : (props.names[id] ?? '?'))
    }
    return [...m.values()].map(c => ({ ...c, authors: c.authors.join('、') }))
})
</script>
