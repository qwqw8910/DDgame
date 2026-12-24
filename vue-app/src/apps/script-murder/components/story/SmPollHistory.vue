<template>
    <!-- 歷次階段投票結果 -->
    <section v-if="view.pollHistory?.length" :class="tile" :aria-labelledby="histId">
        <h3 :id="histId" :class="sectionTitle">風向紀錄</h3>
        <div v-for="p in view.pollHistory" :key="p.actIndex" class="mb-3 last:mb-0">
            <p class="m-0 mb-1 text-base text-ink-muted">{{ view.script.acts[p.actIndex]?.title }}（{{ p.voters }} 人投票）</p>
            <div v-for="r in suspects" :key="r.id" class="flex items-center gap-2 py-0.5">
                <span class="w-36 shrink-0 truncate text-base text-ink max-sm:w-28"><SmText :text="r.name" /></span>
                <span class="h-3 rounded-full bg-brand" :style="{ width: `${barWidth(p, r.id)}%` }" />
                <span class="text-base tabular-nums text-ink-muted">{{ p.counts[r.id] ?? 0 }}</span>
            </div>
        </div>
    </section>
</template>

<script setup>
import { computed, useId } from 'vue'
import SmText from '../common/SmText.vue'
import { tile, sectionTitle } from '../../data/ui.js'
import { suspectsOf } from '../../data/view.js'

const props = defineProps({ view: { type: Object, required: true } })
const histId = useId()
const suspects = computed(() => suspectsOf(props.view))
const barWidth = (p, roleId) => {
    const max = Math.max(1, ...Object.values(p.counts))
    return Math.round(((p.counts[roleId] ?? 0) / max) * 70)
}
</script>
