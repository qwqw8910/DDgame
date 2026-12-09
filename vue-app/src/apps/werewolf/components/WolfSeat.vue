<template>
    <!--
      單一座位：號碼是主角（Discord 語音裡最常喊「3 號」），暱稱次之。
      可點選時整格都是按鈕（觸控區 ≥ 44px）；不依賴 hover。
    -->
    <button type="button"
        class="@container relative flex h-full min-h-0 w-full min-w-0 flex-col items-center justify-center gap-0.5 overflow-hidden rounded-tile border-0 p-1 text-ink transition-[background-color,box-shadow,opacity,scale] duration-200 ease-soft motion-reduce:transition-none"
        :class="[
            seat.alive ? 'bg-raised' : 'bg-raised/40 opacity-60',
            'cursor-pointer hover:bg-fill active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
            ring,
            acting && !selected ? 'ww-actor-pulse' : '',
        ]"
        :aria-label="label" :aria-pressed="selectable ? selected : undefined">
        <!-- 左上：我 / 狼同伴 -->
        <span v-if="isMe" class="absolute left-1 top-1 rounded-full bg-brand px-2 text-base font-medium leading-6 text-on-brand">我</span>
        <span v-else-if="mate" class="absolute left-1 top-1" title="狼人同伴"><WwIcon kind="role" id="wolf" :size="20" /></span>
        <!-- 右上：狀態 -->
        <span class="absolute right-1 top-1 flex items-center gap-0.5">
            <WwIcon v-if="seat.bot" kind="icon" id="bot" :size="18" />
            <WwIcon v-if="speaking" kind="icon" id="speaking" :size="22" class="animate-pulse" />
            <span v-if="voted" class="text-base text-success-text" aria-label="已投票">✓</span>
        </span>

        <!-- 結算：身份依座位順序翻開（出局的人也亮身份） -->
        <span v-if="revealing" class="ww-reveal flex" :style="revealStyle"><WwIcon kind="role" :id="seat.role" :size="32" /></span>
        <WwIcon v-else-if="!seat.alive" kind="icon" id="dead" :size="32" />
        <WwIcon v-else-if="seat.role" kind="role" :id="seat.role" :size="32" />
        <WwIcon v-else-if="check" kind="role" :id="check.isWolf ? 'wolf' : 'villager'" :size="32" />
        <img v-else-if="avatarSrc" :src="avatarSrc" alt="" width="36" height="36" draggable="false"
            class="size-9 shrink-0 rounded-full object-cover" />
        <span v-else class="text-[28px] leading-none opacity-70" aria-hidden="true">{{ avatar }}</span>

        <span class="text-2xl font-bold leading-none tabular-nums @max-[90px]:text-xl">{{ seat.seatNo }}<span class="text-base font-normal"> 號</span></span>
        <span class="w-full truncate text-center text-base leading-tight text-ink-muted">{{ seat.nickname }}</span>

        <!-- 狀態列（單行，超出就截斷；細節在 aria-label 與操作區） -->
        <span v-if="statusText" class="w-full truncate text-center text-base leading-tight" :class="[statusClass, revealing ? 'ww-reveal' : '']" :style="revealing ? revealStyle : undefined">{{ statusText }}</span>

        <!-- 收到的互動（2D 也看得到）：動作圖示、被丟中的東西飄在座位上；番茄汁留 10 秒 -->
        <span v-for="f in floats" :key="f.n" class="ww-float pointer-events-none absolute left-1/2 top-1/3 z-10 text-3xl leading-none" aria-hidden="true">{{ f.icon }}</span>
        <span v-if="stained" class="absolute bottom-1 left-1/2 -translate-x-1/2 text-base leading-none" title="被番茄砸中" aria-hidden="true">🍅</span>

        <!-- 票數 / 狼人提名數徽章 -->
        <span v-if="count" class="absolute bottom-1 right-1 grid min-w-6 place-items-center rounded-full bg-brand px-1.5 text-base font-bold leading-6 text-on-brand">{{ count }}</span>

        <!-- 自己貼的快速標記（只有我看得到）：左下角；格子很小時只顯示第一張 -->
        <span v-if="tagEmojis.length" class="absolute bottom-1 left-1 flex items-center gap-0.5 rounded-full bg-black/55 px-1 text-base leading-6" :title="'我的標記'">
            <span v-for="(e, i) in tagEmojis" :key="i" :class="i > 0 ? '@max-[90px]:hidden' : ''">{{ e }}</span>
        </span>
    </button>
</template>

<script setup>
import { computed } from 'vue'
import WwIcon from './WwIcon.vue'
import { CAUSE_LABELS, ROLES } from '../data/constants.js'
import { avatarImg } from '../data/assets.js'
import { emojiOfTag } from '../composables/useWwTags.js'

const props = defineProps({
    seat: { type: Object, required: true },
    isMe: { type: Boolean, default: false },
    mate: { type: Boolean, default: false },     // 我是狼人時，這位是我的同伴
    speaking: { type: Boolean, default: false },
    acting: { type: Boolean, default: false },    // 輪到這位行動（發言 / 遺言 / 開槍）
    revealDelay: { type: Number, default: null }, // 結算翻牌延遲秒數；null = 非結算
    voted: { type: Boolean, default: false },
    selectable: { type: Boolean, default: false },
    selected: { type: Boolean, default: false },
    count: { type: Number, default: 0 },          // 得票數 / 狼人提名數
    check: { type: Object, default: null },       // 預言家查驗結果 { isWolf }
    avatarIndex: { type: Number, default: 0 },
    tags: { type: Array, default: () => [] },     // 我貼在這個座位的標記 id（見 useWwTags）
    floats: { type: Array, default: () => [] },   // 收到的互動小圖示 [{ n, icon }]
    stained: { type: Boolean, default: false },   // 被番茄砸中（臉上有汁）
})

const AVATARS = ['🧑‍🌾', '👩‍🌾', '🧓', '👨‍🍳', '👩‍🔧', '🧑‍🏫', '👨‍🎤', '👩‍⚕️', '🧑‍🚒', '👨‍🌾', '👩‍🍳', '🧑‍🎨']
const avatar = computed(() => AVATARS[props.avatarIndex % AVATARS.length])

const avatarSrc = computed(() => avatarImg(props.avatarIndex))
const tagEmojis = computed(() => props.tags.map(emojiOfTag).filter(Boolean))

const revealing = computed(() => props.revealDelay !== null && !!props.seat.role)
const revealStyle = computed(() => ({ animationDelay: `${props.revealDelay}s` }))

const ring = computed(() => {
    if (props.selected) return 'shadow-[0_0_0_3px_var(--color-brand)]'
    if (props.speaking || props.acting) return 'shadow-[0_0_0_3px_var(--color-lemon)]'
    if (props.isMe) return 'shadow-[0_0_0_2px_var(--color-ink-faint)]'
    return 'shadow-(--shadow-tile)'
})

const statusText = computed(() => {
    const s = props.seat
    if (revealing.value) {
        const name = ROLES[s.role]?.name ?? ''
        return s.alive ? name : `${name}・${s.left ? '離開' : (CAUSE_LABELS[s.cause] ?? '出局')}`
    }
    if (!s.alive) return s.left ? '已離開' : (CAUSE_LABELS[s.cause] ?? '出局')
    if (props.speaking) return '發言中'
    if (props.check) return props.check.isWolf ? '查驗：狼人' : '查驗：好人'
    return ''
})
const statusClass = computed(() => {
    if (props.check) return props.check.isWolf ? 'text-ruby' : 'text-success-text'
    if (props.speaking) return 'text-lemon'
    return 'text-ink-faint'
})

const label = computed(() => {
    const s = props.seat
    return `${s.seatNo} 號 ${s.nickname}${props.isMe ? '（我）' : ''}${statusText.value ? `，${statusText.value}` : ''}${props.selected ? '，已選取' : ''}${tagEmojis.value.length ? `，我的標記 ${tagEmojis.value.join('')}` : ''}`
})
</script>

<style scoped>
.ww-actor-pulse { animation: ww-actor-pulse 1.4s ease-in-out infinite; }
.ww-reveal { animation: card-flip 0.5s ease both; }
.ww-float { animation: ww-float-up 2.2s ease-out both; }
@keyframes ww-float-up {
    0% { opacity: 0; transform: translate(-50%, 8px) scale(0.6); }
    15% { opacity: 1; transform: translate(-50%, 0) scale(1.15); }
    70% { opacity: 1; transform: translate(-50%, -14px) scale(1); }
    100% { opacity: 0; transform: translate(-50%, -22px) scale(1); }
}
@keyframes ww-actor-pulse {
    0%, 100% { box-shadow: 0 0 0 3px var(--color-lemon); }
    50% { box-shadow: 0 0 0 3px var(--color-lemon), 0 0 18px 4px var(--color-lemon); }
}
@media (prefers-reduced-motion: reduce) {
    .ww-actor-pulse, .ww-reveal { animation: none; }
    .ww-float { animation: ww-float-fade 2.2s linear both; }
    @keyframes ww-float-fade { 0%, 100% { opacity: 0; transform: translate(-50%, 0); } 15%, 80% { opacity: 1; transform: translate(-50%, 0); } }
}
</style>
