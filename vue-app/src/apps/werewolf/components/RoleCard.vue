<template>
    <!--
      身份牌。peekable：按住才翻開、放開蓋回（螢幕分享時不會一直露出身份）。
      沒有 peekable 時固定顯示牌面（結算 / 說明用）。
    -->
    <component :is="peekable ? 'button' : 'div'" :type="peekable ? 'button' : undefined"
        class="relative block aspect-[2/3] w-full select-none rounded-tile border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        :class="peekable ? 'cursor-pointer touch-none [-webkit-touch-callout:none]' : ''"
        :aria-label="peekable ? (faceUp ? `你的身份：${info?.name}` : '按住翻開身份牌') : undefined"
        @pointerdown.prevent="peekable && (held = true)" @pointerup="held = false" @pointerleave="held = false"
        @pointercancel="held = false" @contextmenu.prevent
        @keydown.space.prevent="peekable && (held = true)" @keyup.space="held = false"
        @keydown.enter.prevent="peekable && (held = true)" @keyup.enter="held = false" @blur="held = false">
        <!-- 翻牌動畫只能放在內層：若轉動接收事件的按鈕本身，起始寬度為 0 會觸發 pointerleave，牌立刻蓋回去 -->
        <span class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 overflow-hidden rounded-tile p-3 text-center"
            :class="[faceUp ? faceClass : 'bg-linear-to-b from-[#16213a] to-[#0b1220] text-ink', flipping ? 'animate-card-flip' : '']"
            @animationend="flipping = false">
            <template v-if="faceUp && info">
                <img v-if="art" :src="art" alt="" draggable="false" class="absolute inset-0 h-full w-full object-cover" />
                <WwIcon v-else kind="role" :id="role" :size="64" />
                <div :class="art ? ['absolute inset-x-0 bottom-0 flex flex-col items-center gap-1 bg-linear-to-t from-black/90 via-black/70 to-transparent', peekable ? 'px-1 pb-2 pt-6' : 'px-3 pb-3 pt-10'] : 'contents'">
                    <span class="font-bold" :class="peekable ? 'text-xl' : 'text-2xl'">{{ info.name }}</span>
                    <!-- 按住翻看的小牌放不下說明，會把身份名稱擠出牌面；說明看「規則說明」 -->
                    <span v-if="!peekable" class="text-base leading-snug opacity-90">{{ info.hint }}</span>
                    <span class="whitespace-nowrap rounded-full bg-black/25 py-0.5" :class="peekable ? 'px-2 text-sm' : 'px-3 text-base'">{{ TEAM_NAMES[info.team] }}</span>
                </div>
            </template>
            <template v-else>
                <img v-if="CARD_BACK.img" :src="CARD_BACK.src" alt="" draggable="false" class="absolute inset-0 h-full w-full object-cover" />
                <span v-else class="text-6xl leading-none" aria-hidden="true">{{ CARD_BACK.icon }}</span>
                <span class="text-base text-ink-muted" :class="CARD_BACK.img ? 'absolute inset-x-0 bottom-0 bg-linear-to-t from-black/85 to-transparent px-3 pb-3 pt-8 text-ink' : ''">{{ peekable ? '按住翻開' : '身份未公開' }}</span>
            </template>
        </span>
    </component>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import WwIcon from './WwIcon.vue'
import { ROLES, TEAM_NAMES } from '../data/constants.js'
import { CARD_BACK, roleArt } from '../data/assets.js'

const props = defineProps({
    role: { type: String, default: null },
    peekable: { type: Boolean, default: false },
})

const held = ref(false)
const info = computed(() => (props.role ? ROLES[props.role] : null))
const art = computed(() => (props.role ? roleArt(props.role) : null))
const flipping = ref(false)
const faceUp = computed(() => !!props.role && (!props.peekable || held.value))
// 翻牌動畫：正反面切換時播一次（prefers-reduced-motion 由全域樣式關閉）
watch(faceUp, () => { flipping.value = false; requestAnimationFrame(() => { flipping.value = true }) })
const faceClass = computed(() => (info.value?.team === 'wolf'
    ? 'bg-linear-to-b from-[#5b1020] to-[#1d0a10] text-[#ffe4e6]'
    : 'bg-linear-to-b from-[#3a2e14] to-[#17120a] text-[#fef3c7]'))
</script>
