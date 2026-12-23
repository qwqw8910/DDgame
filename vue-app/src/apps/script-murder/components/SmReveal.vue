<template>
    <div class="flex flex-col gap-3">
        <section :class="tile + ' text-center'" aria-live="polite">
            <p class="m-0 text-base text-ink-muted">{{ v.script.title }}</p>
            <h2 class="m-0 mt-1 font-display text-3xl font-normal text-ink">{{ headline }}</h2>
            <p class="m-0 mt-2 text-base text-ink-muted">{{ detail }}</p>
            <p v-if="myOutcome" class="m-0 mt-3 text-xl font-medium" :class="myOutcome === '你贏了' ? 'text-brand' : 'text-ink'">{{ myOutcome }}</p>
        </section>

        <section :class="tile" :aria-labelledby="castId">
            <h3 :id="castId" :class="sectionTitle">身分公開</h3>
            <ul class="m-0 flex list-none flex-col gap-2 p-0">
                <li v-for="s in v.seats" :key="s.playerId" class="flex items-center justify-between gap-2 rounded-inset bg-fill px-3 py-2">
                    <span class="min-w-0">
                        <span class="block text-base text-ink">{{ role(s.roleId)?.name }}・{{ v.names?.[s.playerId] ?? '' }}</span>
                        <span class="block text-sm text-ink-muted">投給：{{ role(r.votes?.[s.playerId])?.name ?? '沒有投票' }}</span>
                    </span>
                    <span :class="['shrink-0 rounded-full px-2.5 py-0.5 text-sm font-medium',
                        r.factions[s.roleId] === 'killer' ? 'bg-brand text-on-brand' : 'bg-raised text-ink']">
                        {{ FACTION_TEXT[r.factions[s.roleId]] }}
                    </span>
                </li>
            </ul>
        </section>

        <section :class="tile" :aria-labelledby="truthId">
            <div class="mb-2 flex items-center justify-between gap-2">
                <h3 :id="truthId" class="m-0 font-display text-xl font-normal text-ink">真相</h3>
                <button v-if="voiceSupported" type="button" :class="smallBtn + ' bg-fill text-ink hover:bg-hairline'"
                    @click="speaking ? stop() : emit('replay')">{{ speaking ? '停止' : '重播' }}</button>
            </div>
            <p v-for="(line, i) in v.narration" :key="i"
                :class="['m-0 mb-2 text-lg leading-relaxed last:mb-0', speakingKey === `n${i}` ? 'text-brand' : 'text-ink']">{{ line }}</p>
        </section>

        <section :class="tile" :aria-labelledby="tlId">
            <h3 :id="tlId" :class="sectionTitle">時間線</h3>
            <ol class="m-0 flex list-none flex-col p-0">
                <li v-for="(t, i) in r.truth.timeline" :key="i" class="grid grid-cols-[5.5rem_1fr] gap-2 border-l-2 border-hairline py-1.5 pl-3">
                    <span class="font-medium tabular-nums text-brand">{{ t.t }}</span>
                    <span class="text-base leading-relaxed text-ink">{{ t.text }}</span>
                </li>
            </ol>
        </section>

        <section v-if="r.truth.notes.length" :class="tile" :aria-labelledby="notesId">
            <h3 :id="notesId" :class="sectionTitle">記憶誤差的由來</h3>
            <ul class="m-0 flex flex-col gap-1.5 pl-5">
                <li v-for="(n, i) in r.truth.notes" :key="i" class="text-base leading-relaxed text-ink-muted">{{ n }}</li>
            </ul>
        </section>

        <div class="flex justify-center">
            <button v-if="isHost" type="button" :class="primaryBtn" @click="emit('restart')">回大廳</button>
            <p v-else class="m-0 text-base text-ink-muted">等房主回大廳…</p>
        </div>
    </div>
</template>

<script setup>
import { computed, useId } from 'vue'
import { useScriptVoice } from '../composables/useScriptVoice.js'
import { FACTION_TEXT } from '../data/constants.js'
import { tile, sectionTitle, smallBtn, primaryBtn } from '../data/ui.js'

const props = defineProps({
    view: { type: Object, required: true },
    isHost: { type: Boolean, default: false },
})
const emit = defineEmits(['replay', 'restart'])

const { voiceSupported, speaking, speakingKey, stop } = useScriptVoice()
const castId = useId(); const truthId = useId(); const tlId = useId(); const notesId = useId()

const v = computed(() => props.view)
const r = computed(() => v.value.reveal)
const role = id => v.value.script.roles.find(x => x.id === id)
const killer = computed(() => role(r.value.killerRoleId))

const headline = computed(() => (r.value.winner === 'good' ? '好人獲勝' : '兇手獲勝'))
const detail = computed(() => {
    const k = killer.value?.name ?? ''
    if (r.value.winner === 'good') return `大家指認了 ${k}，他就是兇手。`
    if (r.value.tie) return `最高票平手，兇手 ${k} 逃過一劫。`
    if (!r.value.accused) return `沒有人被指認，兇手 ${k} 逃過一劫。`
    return `大家指認了 ${role(r.value.accused)?.name ?? ''}，但真正的兇手是 ${k}。`
})
const myOutcome = computed(() => {
    const me = v.value.me
    if (!me) return ''
    const iAmKiller = me.faction === 'killer'
    return (r.value.winner === 'killer') === iAmKiller ? '你贏了' : '你輸了'
})
</script>
