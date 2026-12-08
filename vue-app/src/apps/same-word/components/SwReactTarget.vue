<!-- 揭曉時的一個表情對象（單張卡，或群組卡裡的一個名字）：可貼就是按鈕＋選單，否則只顯示內容 -->
<template>
    <DropdownMenuRoot v-if="canReact" :modal="false">
        <DropdownMenuTrigger v-bind="$attrs" :class="[box, 'cursor-pointer transition-transform active:scale-[0.97] data-[state=open]:ring-2 data-[state=open]:ring-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none']"
            :aria-label="`${label}${summary}，貼表情`">
            <slot />
            <span v-if="received.length" aria-hidden="true" :class="[badges, badgeClass]">
                <span v-for="r in received" :key="r.emoji" :class="[pill, r.emoji === mine && 'ring-1 ring-brand']">{{ r.emoji }}<b class="ml-0.5 tabular-nums">{{ r.count }}</b></span>
            </span>
        </DropdownMenuTrigger>
        <DropdownMenuPortal>
            <DropdownMenuContent :side-offset="6" :collision-padding="8" aria-orientation="horizontal"
                class="z-[60] flex items-center gap-1 rounded-full border border-border-glow bg-card-solid p-1 shadow-(--shadow-tile-hover)"
                @keydown="onArrow">
                <DropdownMenuRadioGroup class="contents" :model-value="mine ?? ''" @update:model-value="e => emit('react', e)">
                    <DropdownMenuRadioItem v-for="e in REACTIONS" :key="e" :value="e" :aria-label="`貼 ${e}`"
                        :class="[item, 'size-11 text-2xl data-[state=checked]:bg-brand-soft data-[state=checked]:ring-1 data-[state=checked]:ring-brand']">{{ e }}</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
                <DropdownMenuItem :disabled="!mine" :class="[item, 'h-11 px-3 text-sm text-body data-[disabled]:cursor-default data-[disabled]:opacity-40']"
                    @select="emit('react', null)">收回</DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenuPortal>
    </DropdownMenuRoot>
    <div v-else v-bind="$attrs" :class="box" role="group" :aria-label="`${label}${summary}`">
        <slot />
        <span v-if="received.length" aria-hidden="true" :class="[badges, badgeClass]">
            <span v-for="r in received" :key="r.emoji" :class="pill">{{ r.emoji }}<b class="ml-0.5 tabular-nums">{{ r.count }}</b></span>
        </span>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import {
    DropdownMenuRoot, DropdownMenuTrigger, DropdownMenuPortal, DropdownMenuContent,
    DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuItem,
} from 'reka-ui'
import { REACTIONS } from '../data/constants.js'

// 版面 class 要落在看得到的按鈕／區塊上（DropdownMenuRoot 本身不渲染元素）
defineOptions({ inheritAttrs: false })

const props = defineProps({
    label: { type: String, required: true },
    canReact: { type: Boolean, default: false },
    counts: { type: Object, default: () => ({}) },  // { '🤣': 2 }
    mine: { type: String, default: null },           // 我貼在這個對象上的表情
    badgeClass: { type: String, default: '' },       // 已收到表情的角落位置
})
const emit = defineEmits(['react'])

const box = 'relative w-full border-0 font-[inherit] text-inherit'
const badges = 'pointer-events-none absolute flex gap-0.5'
const pill = 'rounded-full border border-border bg-card-solid px-1 text-xs leading-5 text-heading'
const item = 'grid cursor-pointer place-items-center rounded-full outline-none select-none data-[highlighted]:bg-brand-soft'

const received = computed(() => REACTIONS.map(emoji => ({ emoji, count: props.counts[emoji] ?? 0 })).filter(r => r.count))
const summary = computed(() => (received.value.length ? `，收到 ${received.value.map(r => `${r.emoji} ${r.count}`).join('、')}` : ''))

// 選單是橫排，補上左右鍵（上下鍵 reka-ui 本來就支援）
function onArrow(e) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const items = [...e.currentTarget.querySelectorAll('[role^="menuitem"]:not([data-disabled])')]
    const from = items.indexOf(document.activeElement)
    items[from < 0 ? 0 : (from + step + items.length) % items.length]?.focus()
}
</script>
