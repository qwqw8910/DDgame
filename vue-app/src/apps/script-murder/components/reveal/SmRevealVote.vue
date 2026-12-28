<template>
    <!-- 開票：一張一張開，開完才能往下。只說誰被指認，不說對不對：兇手留到短片最後才揭曉 -->
    <section :class="tile" aria-live="polite" :aria-labelledby="titleId">
        <p class="m-0 text-base text-ink-muted">{{ v.script.title }}</p>
        <h2 :id="titleId" class="m-0 mt-1 font-display text-3xl font-normal text-ink">開票</h2>
        <ul class="m-0 mt-4 grid list-none grid-cols-1 gap-3 p-0 lg:grid-cols-4">
            <li v-for="r in suspects" :key="r.id"
                :class="['flex flex-col rounded-inset p-3 lg:p-4 transition-[background-color,box-shadow] duration-500', counted && r.id === res.accused ? 'bg-brand-soft shadow-[inset_0_0_0_2px_var(--color-brand)]' : 'bg-fill']">
                <div class="flex items-center justify-between gap-2 lg:flex-col lg:items-start">
                    <SmPortrait :role-id="r.id" :size="2.75" class="lg:hidden" />
                    <SmPortrait shape="card" :role-id="r.id" :size="5" class="max-lg:hidden" />
                    <span class="min-w-0 flex-1">
                        <span :class="[storyText, 'text-xl']"><SmText :text="r.name" /></span>
                        <span class="block text-sm text-ink-muted">{{ r.title }}</span>
                    </span>
                    <span class="shrink-0 font-text text-2xl font-medium tabular-nums text-ink lg:mt-3 lg:text-5xl">{{ shownTally[r.id] ?? 0 }}<span class="ml-0.5 text-sm text-ink-muted">票</span></span>
                </div>
                <span class="mt-2 block h-2 rounded-full bg-raised">
                    <span class="block h-full rounded-full bg-brand transition-[width] duration-500 ease-out" :style="{ width: `${barPct(r.id)}%` }" />
                </span>
                <!-- 誰投給他：一張一張落下 -->
                <div class="mt-2 flex min-h-7 flex-wrap gap-1.5">
                    <span v-for="b in shownBallots.filter(x => x.roleId === r.id)" :key="b.playerId"
                        class="sm-ballot inline-flex items-center gap-1 rounded-full bg-raised px-2.5 py-0.5 text-sm text-ink">
                        <SmText :text="name(b.voterRoleId)" :nick="false" />
                        <span class="text-ink-muted">{{ nickOf(b.playerId) }}</span>
                        <b v-if="b.weight > 1" class="text-brand-ink">×{{ b.weight }}</b>
                    </span>
                </div>
            </li>
        </ul>
        <p v-if="counted" class="sm-verdict m-0 mt-4 text-center text-lg text-ink">
            <template v-if="res.accused">被指認的是 <SmText :text="name(res.accused)" /></template>
            <template v-else-if="res.tie">最高票平手，沒有人被指認</template>
            <template v-else>沒有人投票</template>
        </p>
        <div class="mt-4 flex flex-wrap justify-end gap-2">
            <button v-if="!counted" type="button" :class="ghostBtn" @click="finishCount">直接看票數</button>
            <button v-else type="button" :class="primaryBtn" @click="emit('next')">看案發經過</button>
        </div>
    </section>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, useId } from 'vue'
import SmText from '../common/SmText.vue'
import SmPortrait from '../common/SmPortrait.vue'
import { tile, storyText, primaryBtn, ghostBtn } from '../../data/ui.js'
import { findRole, roleName, suspectsOf } from '../../data/view.js'
import { useSmSound } from '../../composables/useSmSound.js'

const props = defineProps({
    view: { type: Object, required: true },
    myId: { type: String, default: '' },
})
const emit = defineEmits(['next'])
const { play } = useSmSound()

const titleId = useId()
const v = computed(() => props.view)
const res = computed(() => v.value.reveal)
const name = id => roleName(v.value, id)
const suspects = computed(() => suspectsOf(v.value))
// 投票人：自己顯示「你」，電腦不顯示暱稱（角色名旁邊已經夠清楚）
const nickOf = (pid) => {
    if (pid === props.myId) return '你'
    return v.value.seats?.find(s => s.playerId === pid)?.bot ? '' : v.value.names?.[pid] ?? ''
}

const BALLOT_MS = 650
const ballots = computed(() => {
    const seatOrder = (v.value.seats ?? []).map(s => s.playerId)
    return Object.entries(res.value.votes ?? {})
        .map(([playerId, roleId]) => {
            const voterRoleId = v.value.seats?.find(s => s.playerId === playerId)?.roleId
            return { playerId, roleId, voterRoleId, weight: findRole(v.value, voterRoleId)?.voteWeight ?? 1 }
        })
        .sort((a, b) => seatOrder.indexOf(a.playerId) - seatOrder.indexOf(b.playerId))
})
const opened = ref(0)
const shownBallots = computed(() => ballots.value.slice(0, opened.value))
const counted = computed(() => opened.value >= ballots.value.length)
const shownTally = computed(() => {
    const t = {}
    for (const b of shownBallots.value) t[b.roleId] = (t[b.roleId] ?? 0) + b.weight
    return t
})
const maxTally = computed(() => Math.max(1, ...Object.values(res.value.tally ?? {})))
const barPct = id => Math.round(((shownTally.value[id] ?? 0) / maxTally.value) * 100)

let countTimer = null
function startCount() {
    clearInterval(countTimer)
    opened.value = 0
    if (!ballots.value.length) return
    countTimer = setInterval(() => {
        opened.value++
        play('ballot')
        if (counted.value) clearInterval(countTimer)
    }, BALLOT_MS)
}
function finishCount() {
    clearInterval(countTimer)
    opened.value = ballots.value.length
}
onMounted(startCount)
onUnmounted(() => clearInterval(countTimer))
</script>

<style scoped>
/* 開票：票從上面落下 */
.sm-ballot { animation: sm-ballot-in 420ms cubic-bezier(0.3, 1.4, 0.5, 1) both; }
@keyframes sm-ballot-in {
    from { opacity: 0; transform: translateY(-14px) scale(0.9); }
    to { opacity: 1; transform: none; }
}
.sm-verdict { animation: sm-fade-up 600ms ease-out both; }

@media (prefers-reduced-motion: reduce) {
    .sm-ballot, .sm-verdict { animation: none; }
}
</style>
