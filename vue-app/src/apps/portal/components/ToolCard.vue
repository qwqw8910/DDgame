<template>
    <!-- 固定結構：封面 → 名稱 → 一行說明 → 小標籤。遊戲用封面插畫；沒有封面的（生活小工具）在同位置放放大的線稿圖示，
         讓同一列的卡片高度與結構一致 -->
    <component :is="tag" v-bind="linkProps"
        class="group flex h-full flex-col overflow-hidden rounded-tile bg-raised text-inherit no-underline shadow-(--shadow-tile) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        :class="isClickable
            ? 'cursor-pointer transition-[translate,box-shadow] duration-200 ease-soft hover:-translate-y-0.5 hover:shadow-(--shadow-tile-hover) active:translate-y-0 active:duration-75 motion-reduce:transition-none motion-reduce:hover:translate-y-0'
            : 'opacity-60'"
        :aria-disabled="isClickable ? undefined : 'true'">
        <div aria-hidden="true" class="grid aspect-[3/2] place-items-center overflow-hidden bg-fill">
            <img v-if="cover" :src="cover" alt="" width="768" height="512" :loading="eager ? 'eager' : 'lazy'" decoding="async"
                class="block size-full object-cover transition-[scale] duration-300 ease-soft group-hover:scale-[1.03] motion-reduce:transition-none" />
            <span v-else class="block size-16 text-ink-faint transition-[scale,color] duration-300 ease-soft group-hover:scale-105 group-hover:text-ink-muted motion-reduce:transition-none">
                <ToolIcon :id="tool.id" />
            </span>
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
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import ToolIcon from './ToolIcon.vue'

const props = defineProps({
    tool: { type: Object, required: true },
    // 首屏的卡片立即載入封面，其餘延遲載入
    eager: { type: Boolean, default: false },
})

// 遊戲封面插畫（貼紙風，768×512 webp），檔名 = App id；沒有封面的改顯示放大的線稿圖示
const COVERS = Object.fromEntries(
    Object.entries(import.meta.glob('../../../assets/portal-covers/*.webp', { eager: true, import: 'default' }))
        .map(([path, url]) => [path.split('/').pop().replace('.webp', ''), url])
)
const cover = computed(() => COVERS[props.tool.id] ?? null)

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
