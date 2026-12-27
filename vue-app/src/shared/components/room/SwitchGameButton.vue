<template>
    <!-- 只有房主看得到；class 直接寫在元件上，會套到按鈕（沒給就用預設的膠囊按鈕） -->
    <DialogRoot v-if="sw?.available" v-model:open="open">
        <DialogTrigger as-child>
            <button type="button" v-bind="$attrs" :class="$attrs.class ? '' : defaultBtn" :disabled="sw.switching || !sw.connected">
                {{ sw.switching ? '換遊戲中…' : '換個遊戲' }}
            </button>
        </DialogTrigger>
        <DialogPortal>
            <DialogOverlay class="fixed inset-0 z-[300] bg-black/60 backdrop-blur-sm" />
            <DialogContent :data-theme="light ? 'light' : undefined"
                class="fixed top-1/2 left-1/2 z-[301] flex max-h-[calc(100dvh-32px)] w-[min(440px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-tile bg-raised font-text text-ink shadow-(--shadow-tile-hover) outline-none">
                <div class="flex shrink-0 items-start gap-3 border-b border-hairline py-4 pr-3 pl-5">
                    <div class="min-w-0 flex-1">
                        <DialogTitle class="m-0 font-display text-xl font-normal text-ink">換個遊戲</DialogTitle>
                        <DialogDescription class="m-0 mt-1 text-base leading-relaxed text-ink-muted">
                            {{ sw.people > 1 ? `房裡 ${sw.people} 個人會一起過去，不用重新發連結` : '開新房間，舊的邀請連結會自動帶朋友過來' }}
                        </DialogDescription>
                    </div>
                    <DialogClose aria-label="關閉"
                        class="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-ink-muted transition-[background-color] duration-150 hover:bg-fill focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                        <RoomIcon name="close" />
                    </DialogClose>
                </div>

                <ul class="m-0 min-h-0 flex-1 list-none overflow-y-auto overscroll-contain p-2">
                    <li v-for="g in sw.choices" :key="g.id">
                        <button type="button" :disabled="g.tooMany"
                            class="flex w-full cursor-pointer items-center gap-3 rounded-inset border-0 bg-transparent p-2 text-left text-ink transition-[background-color] duration-150 enabled:hover:bg-fill focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-45"
                            @click="pick(g)">
                            <img :src="COVERS[g.id] ?? COVERS.default" alt="" width="96" height="64" loading="lazy" decoding="async"
                                class="h-16 w-24 shrink-0 rounded-inset bg-fill object-cover" />
                            <span class="min-w-0 flex-1">
                                <span class="block truncate font-display text-lg leading-snug">{{ g.name }}</span>
                                <span class="block text-base leading-snug text-ink-muted">{{ peopleText(g) }}</span>
                            </span>
                        </button>
                    </li>
                </ul>
            </DialogContent>
        </DialogPortal>
    </DialogRoot>
</template>

<script setup>
import { inject, ref } from 'vue'
import {
    DialogRoot, DialogTrigger, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogDescription, DialogClose,
} from 'reka-ui'
import RoomIcon from './RoomIcon.vue'
import { COVERS } from '@/shared/data/portalCovers.js'
import { SWITCH_GAME } from '@/shared/composables/useSwitchGame.js'

defineOptions({ inheritAttrs: false })
defineProps({
    // 固定淺色畫面的遊戲（甜點守衛戰）用：視窗在頁面外層，不會跟著遊戲自己的配色
    light: { type: Boolean, default: false },
})

const defaultBtn = 'inline-flex h-11 cursor-pointer items-center justify-center rounded-full border-0 bg-raised px-6 text-base font-medium text-ink shadow-(--shadow-tile) transition-[background-color,scale,opacity] duration-150 ease-soft enabled:hover:bg-fill active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none'

// 沒接上 useSwitchGame 的頁面拿不到，按鈕就不出現
const sw = inject(SWITCH_GAME, null)
const open = ref(false)

function peopleText({ min, max, counts, missing, tooMany }) {
    if (tooMany) return `最多 ${max} 人，坐不下`
    const range = min === max ? `${min} 人` : counts ? `${counts.join(' 或 ')} 人` : `${min}～${max} 人`
    return missing ? `${range}，還差 ${missing} 人` : range
}

function pick(game) {
    open.value = false
    sw.switchTo(game)
}
</script>
