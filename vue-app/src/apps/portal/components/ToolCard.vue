<template>
    <!-- 固定結構：封面 → 名稱 → 一行說明 → 小標籤。每張卡片都有封面插畫；沒有專屬封面或載入失敗時改用預設封面，
         讓同一列的卡片高度與結構一致 -->
    <component :is="tag" v-bind="linkProps"
        class="group flex h-full flex-col overflow-hidden rounded-tile bg-raised text-inherit no-underline shadow-(--shadow-tile) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        :class="isClickable
            ? 'cursor-pointer transition-[translate,box-shadow] duration-200 ease-soft hover:-translate-y-0.5 hover:shadow-(--shadow-tile-hover) active:translate-y-0 active:duration-75 motion-reduce:transition-none motion-reduce:hover:translate-y-0'
            : 'opacity-60'"
        :aria-disabled="isClickable ? undefined : 'true'">
        <div aria-hidden="true" class="aspect-[3/2] overflow-hidden bg-fill">
            <img v-if="cover" ref="img" :src="cover" alt="" width="768" height="512" :loading="eager ? 'eager' : 'lazy'" decoding="async"
                class="block size-full object-cover duration-300 ease-soft group-hover:scale-[1.03] motion-reduce:transition-none"
                :class="[waiting && 'opacity-0', slow ? 'transition-[scale,opacity]' : 'transition-[scale]']"
                @load="onCoverLoad" @error="onCoverError" />
        </div>

        <div class="flex flex-1 flex-col px-5 pt-4 pb-5">
            <div class="flex items-center gap-3">
                <h3 class="m-0 min-w-0 flex-1 font-display text-xl leading-snug font-normal text-ink">{{ tool.name }}</h3>
                <svg v-if="isClickable" aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor"
                    stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"
                    class="size-5 shrink-0 text-ink-faint transition-[translate,color] duration-200 ease-soft group-hover:translate-x-0.5 group-hover:text-ink motion-reduce:transition-none">
                    <path d="m8 5 5 5-5 5" />
                </svg>
            </div>
            <p class="mt-1.5 mb-0 text-base leading-relaxed text-ink-muted">{{ tool.tagline }}</p>

            <div class="mt-auto flex items-start gap-3 pt-4">
                <ul class="m-0 flex min-w-0 flex-1 list-none flex-wrap gap-1.5 p-0" aria-label="標籤">
                    <li v-for="t in tool.tags" :key="t"
                        class="rounded-full bg-fill px-2.5 py-0.5 text-base leading-snug text-ink-faint">{{ t }}</li>
                </ul>
                <!-- 狀態標籤：外框樣式，與分類標籤（填色）區分 -->
                <span v-if="statusLabel"
                    class="shrink-0 rounded-full px-2.5 py-0.5 text-base leading-snug text-ink-muted shadow-[inset_0_0_0_1px_var(--color-hairline)]">{{ statusLabel }}</span>
            </div>
        </div>
    </component>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { COVERS } from '@/shared/data/portalCovers.js'

const props = defineProps({
    tool: { type: Object, required: true },
    // 首屏的卡片立即載入封面，其餘延遲載入
    eager: { type: Boolean, default: false },
})

// 沒有專屬封面的用 default.webp
const DEFAULT_COVER = COVERS.default
// 載入失敗（例如離線且沒快取過）時換成預設封面；預設封面也失敗就收起圖片，只留底色
const failed = ref(new Set())
const cover = computed(() => {
    const own = COVERS[props.tool.id]
    if (own && !failed.value.has(own)) return own
    return failed.value.has(DEFAULT_COVER) ? null : DEFAULT_COVER
})
function onCoverError() {
    failed.value = new Set(failed.value).add(cover.value)
}

// 下載得慢的封面淡入出現；很快就好（快取）的直接顯示，免得每次進首頁都重淡一次
const FADE_AFTER_MS = 150
const img = ref(null)
const waiting = ref(false)
const slow = ref(false)
let mountedAt = 0
onMounted(() => {
    mountedAt = performance.now()
    waiting.value = !!img.value && !img.value.complete
})
function onCoverLoad() {
    slow.value = performance.now() - mountedAt > FADE_AFTER_MS
    waiting.value = false
}

const isClickable = computed(() =>
    props.tool.status !== 'coming-soon' &&
    !!(props.tool.route || props.tool.externalUrl)
)

const tag = computed(() => {
    if (!isClickable.value) return 'div'
    return props.tool.externalUrl ? 'a' : RouterLink
})

const statusLabel = computed(() => {
    if (props.tool.status === 'coming-soon') return '即將推出'
    if (props.tool.status === 'beta') return 'Beta'
    return ''
})

const linkProps = computed(() => {
    if (!isClickable.value) return {}
    if (props.tool.externalUrl) {
        return { href: props.tool.externalUrl, target: '_blank', rel: 'noopener noreferrer' }
    }
    return { to: props.tool.route }
})
</script>
