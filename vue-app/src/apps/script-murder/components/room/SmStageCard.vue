<template>
    <!-- 手機／平板的進度卡：一行寫現在到哪，點開看這一步要做什麼。
         收起來時提示仍留給螢幕閱讀器（換步驟、換人發言時會唸出來） -->
    <section :class="[tile, 'relative !p-0']" aria-label="目前進度">
        <h2 class="m-0">
            <button type="button" :aria-expanded="open" :aria-controls="hintId"
                class="flex min-h-12 w-full cursor-pointer items-center gap-2 rounded-tile border-0 bg-transparent px-4 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
                @click="toggle">
                <span :class="['min-w-0 flex-1 truncate text-lg text-ink', titleFont]">{{ title }}</span>
                <span class="shrink-0 font-text text-sm font-normal text-ink-muted">{{ step }}</span>
                <RoomIcon name="down" :class="['text-ink-muted transition-transform duration-150 motion-reduce:transition-none', open && 'rotate-180']" />
            </button>
        </h2>
        <p :id="hintId" :class="open ? 'm-0 px-4 pb-3 text-base leading-relaxed text-ink-muted' : 'sr-only'" aria-live="polite"><SmText :text="hint" /></p>
    </section>
</template>

<script setup>
import { computed, useId } from 'vue'
import RoomIcon from '@/shared/components/room/RoomIcon.vue'
import SmText from '../common/SmText.vue'
import { useStageBar } from '../../composables/useStageBar.js'
import { useSmHint } from '../../composables/useSmHint.js'
import { tile } from '../../data/ui.js'
import { stepLabel, actShortTitle, isPollStep, isLastDiscuss } from '../../data/view.js'

const props = defineProps({
    view: { type: Object, required: true },
    isHost: { type: Boolean, default: false },
    myId: { type: String, default: '' },
})
const hintId = useId()
const { eyebrow, title, titleFont, hint } = useStageBar(props, () => {}) // 只用文字，按鈕在底部操作列
// 投票、最後討論時標題已經寫要做什麼，右邊改放第幾幕
const step = computed(() => {
    if (isPollStep(props.view) || isLastDiscuss(props.view)) return actShortTitle(props.view, props.view.actIndex)
    return props.view.phase === 'act' ? stepLabel(props.view) : eyebrow.value
})
const { open, toggle } = useSmHint(() => props.view)
</script>
