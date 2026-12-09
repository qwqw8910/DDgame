<template>
    <nav v-if="tabs.length > 1" class="flex shrink-0 gap-1" :class="vertical ? 'gt-tabs--vertical flex-col' : 'overflow-x-auto px-2 pb-1'"
        aria-label="切換要看的地圖">
        <button v-for="t in tabs" :key="t.id" class="gt-tab" :class="{ 'gt-tab--on': t.id === view.watching, 'gt-tab--out': t.out }"
            :aria-pressed="t.id === view.watching" @click="$emit('watch', t.id)">
            <span class="flex items-center gap-1.5">
                <span class="size-2.5 shrink-0 rounded-full" :style="{ background: t.mark }" aria-hidden="true" />
                <span class="truncate font-semibold text-(--gt-ink)">{{ t.name }}</span>
                <span v-if="t.offline" class="shrink-0 text-(--gt-faint)">離線</span>
                <span v-if="vertical && t.id === view.watching" class="ml-auto shrink-0 text-(--gt-accent-ink)">正在看</span>
            </span>
            <span class="truncate" :class="t.alert ? 'text-(--gt-accent-ink)' : 'text-(--gt-muted)'">{{ t.status }}</span>
        </button>
    </nav>
</template>

<script setup>
import { computed } from 'vue'
import { PLAYER_MARKS, buildStatusText } from '../data/gems.js'

const props = defineProps({
    view: { type: Object, required: true },
    catalog: { type: Object, required: true },
    frame: { type: Object, default: null },
    myId: { type: String, default: '' },
    vertical: { type: Boolean, default: false }, // 電腦版左欄直排
    offlineIds: { type: Object, default: () => new Set() }, // 已斷線的玩家 id（Set）
})
defineEmits(['watch'])

// 建造時顯示進度；波次中顯示這張地圖守得如何，漏怪時變色提醒，不會自動切走畫面
function statusOf(id) {
    const p = props.view.players[id]
    if (p.out) return { status: '出局', alert: false }
    if (props.view.phase === 'build') {
        const { text, alert } = buildStatusText(p, props.catalog, { online: !props.offlineIds.has(id) })
        return { status: text, alert }
    }
    const live = props.frame?.players[id]
    if (live?.leaked) return { status: `漏 ${live.leaked} 隻`, alert: true }
    return { status: live?.done ? '清完了' : '防守中', alert: false }
}

const tabs = computed(() => props.view.playerIds.map((id, i) => {
    const lives = props.frame?.players[id]?.lives ?? props.view.players[id].lives
    const { status, alert } = statusOf(id)
    const solo = props.view.options.livesMode === 'solo'
    const p = props.view.players[id]
    // 波次中本波收入還沒入帳，跟標題列一樣把即時收入加上去
    const gold = (p.gold ?? 0) + (props.frame?.players[id]?.earned ?? 0)
    const money = p.out ? '' : `💰${gold}`
    return {
        id,
        out: p.out,
        offline: props.offlineIds.has(id),
        mark: PLAYER_MARKS[i % PLAYER_MARKS.length],
        name: `${props.view.names?.[id] ?? '玩家'}${id === props.myId ? '（我）' : ''}`,
        status: [solo && !p.out ? `♥ ${lives}` : '', money, status].filter(Boolean).join('・'),
        alert,
    }
}))
</script>
