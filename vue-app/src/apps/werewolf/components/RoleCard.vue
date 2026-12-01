<template>
    <!--
      身份牌。peekable：按住才翻開、放開蓋回（螢幕分享時不會一直露出身份）。
      沒有 peekable 時固定顯示牌面（結算 / 說明用）。
    -->
    <component :is="peekable ? 'button' : 'div'" :type="peekable ? 'button' : undefined"
        class="relative flex aspect-[2/3] w-full select-none flex-col items-center justify-center gap-2 overflow-hidden rounded-tile border-0 p-3 text-center touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        :class="[faceUp ? faceClass : 'bg-linear-to-b from-[#16213a] to-[#0b1220] text-ink', peekable ? 'cursor-pointer' : '']"
        :aria-label="peekable ? (faceUp ? `你的身份：${info?.name}` : '按住翻開身份牌') : undefined"
        @pointerdown.prevent="peekable && (held = true)" @pointerup="held = false" @pointerleave="held = false"
        @pointercancel="held = false" @contextmenu.prevent
        @keydown.space.prevent="peekable && (held = true)" @keyup.space="held = false"
        @keydown.enter.prevent="peekable && (held = true)" @keyup.enter="held = false" @blur="held = false">
        <template v-if="faceUp && info">
            <WwIcon kind="role" :id="role" :size="64" />
            <span class="text-2xl font-bold">{{ info.name }}</span>
            <span class="text-base leading-snug opacity-90">{{ info.hint }}</span>
            <span class="rounded-full bg-black/25 px-3 py-0.5 text-base">{{ TEAM_NAMES[info.team] }}</span>
        </template>
        <template v-else>
            <span class="text-6xl leading-none" aria-hidden="true">🌕</span>
            <span class="text-base text-ink-muted">{{ peekable ? '按住翻開' : '身份未公開' }}</span>
        </template>
    </component>
</template>

<script setup>
import { computed, ref } from 'vue'
import WwIcon from './WwIcon.vue'
import { ROLES, TEAM_NAMES } from '../data/constants.js'

const props = defineProps({
    role: { type: String, default: null },
    peekable: { type: Boolean, default: false },
})

const held = ref(false)
const info = computed(() => (props.role ? ROLES[props.role] : null))
const faceUp = computed(() => !!props.role && (!props.peekable || held.value))
const faceClass = computed(() => (info.value?.team === 'wolf'
    ? 'bg-linear-to-b from-[#5b1020] to-[#1d0a10] text-[#ffe4e6]'
    : 'bg-linear-to-b from-[#3a2e14] to-[#17120a] text-[#fef3c7]'))
</script>
