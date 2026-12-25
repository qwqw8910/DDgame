<template>
    <!-- 「2 / 5 準備好」：點開看還在等誰 -->
    <PopoverRoot>
        <PopoverTrigger :aria-label="`${label}，看還在等誰`"
            class="flex min-h-11 min-w-0 cursor-pointer items-center gap-1 rounded-full border-0 bg-transparent px-1 [font-size:inherit] text-ink-muted transition-colors duration-150 hover:text-ink focus-visible:outline-2 focus-visible:outline-brand data-[state=open]:text-ink">
            <span class="truncate [font-size:inherit] tabular-nums">{{ label }}</span><RoomIcon name="down" class="!size-4 rotate-180" />
        </PopoverTrigger>
        <PopoverPortal>
            <PopoverContent :aria-label="heading" side="top" align="start" :side-offset="10" :collision-padding="12"
                class="z-50 max-h-(--reka-popover-content-available-height) w-[min(18rem,calc(100vw-24px))] overflow-y-auto rounded-tile bg-raised p-3 font-text text-ink shadow-[0_8px_30px_rgb(0_0_0/0.45)] ring-1 ring-hairline outline-none">
                <p class="m-0 mb-2 text-base font-semibold" aria-live="polite">{{ heading }}</p>
                <ul class="m-0 flex list-none flex-col gap-1 p-0">
                    <li v-for="r in rows" :key="r.playerId" class="flex min-h-10 items-center gap-2.5">
                        <SmPortrait :role-id="r.roleId" :size="1.75" />
                        <span class="min-w-0 flex-1 truncate text-base"><SmText :text="roleName(view, r.roleId)" /></span>
                        <span :class="['flex shrink-0 items-center gap-1 text-sm', r.state === 'waiting' ? 'font-medium text-ink' : 'text-ink-muted']">
                            <RoomIcon v-if="r.state === 'ready'" name="check" class="!size-4" />{{ STATE_TEXT[r.state] }}
                        </span>
                    </li>
                </ul>
            </PopoverContent>
        </PopoverPortal>
    </PopoverRoot>
</template>

<script setup>
import { computed } from 'vue'
import { PopoverRoot, PopoverTrigger, PopoverPortal, PopoverContent } from 'reka-ui'
import RoomIcon from '@/shared/components/room/RoomIcon.vue'
import SmPortrait from '../common/SmPortrait.vue'
import SmText from '../common/SmText.vue'
import { roleName } from '../../data/view.js'

const props = defineProps({
    view: { type: Object, required: true },
    label: { type: String, required: true }, // 「2 / 5 準備好」
})

const STATE_TEXT = { waiting: '還沒好', ready: '準備好了', offline: '離線，不用等' }
const ORDER = Object.keys(STATE_TEXT)
// 電腦不用按準備，不列出來
const rows = computed(() => (props.view.seats ?? []).filter(s => !s.bot)
    .map(s => ({ playerId: s.playerId, roleId: s.roleId, state: !s.online ? 'offline' : s.ready ? 'ready' : 'waiting' }))
    .sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state)))
const waiting = computed(() => rows.value.filter(r => r.state === 'waiting').length)
const heading = computed(() => (waiting.value ? `還在等 ${waiting.value} 人` : '大家都準備好了'))
</script>
