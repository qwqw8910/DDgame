<template>
    <section :class="tile + ' text-center'">
        <p class="m-0 text-base text-ink-muted">{{ view.script.title }}</p>
        <h2 class="m-0 mt-1 font-display text-3xl font-normal text-ink">{{ headline }}</h2>
        <p class="m-0 mt-2 text-base text-ink-muted"><SmText :text="detail" /></p>
        <SmOutcome v-if="myOutcome" :outcome="myOutcome" />
    </section>

    <div class="grid items-start gap-3 lg:grid-cols-2">
    <section :class="tile" :aria-labelledby="castId">
        <h3 :id="castId" :class="sectionTitle">身分公開</h3>
        <ul class="m-0 flex list-none flex-col gap-2 p-0">
            <li v-for="s in view.seats" :key="s.playerId" class="flex items-center justify-between gap-3 rounded-inset bg-fill px-3 py-2">
                <SmPortrait :role-id="s.roleId" :size="2.5" />
                <span class="min-w-0 flex-1">
                    <span class="block text-base text-ink"><SmText :text="roleName(view, s.roleId)" /></span>
                    <span class="block text-sm text-ink-muted">
                        投給：<SmText :text="roleName(view, res.votes?.[s.playerId]) || '沒有投票'" :nick="false" />・取得 {{ cluesOf(s.playerId) }} 張線索
                    </span>
                </span>
                <span :class="['shrink-0 rounded-full px-2.5 py-0.5 text-sm font-medium',
                    res.factions[s.roleId] === 'killer' ? 'bg-brand text-on-brand' : 'bg-raised text-ink']">
                    {{ FACTION_TEXT[res.factions[s.roleId]] }}
                </span>
            </li>
        </ul>
    </section>

    <div class="flex flex-col gap-3">
        <SmSuspicionChart :view="view" />

        <section v-if="res.truth.notes.length" :class="tile" :aria-labelledby="notesId">
            <h3 :id="notesId" :class="sectionTitle">記憶誤差的由來</h3>
            <ul class="m-0 flex flex-col gap-1.5 pl-5">
                <li v-for="(n, i) in res.truth.notes" :key="i" class="text-base leading-relaxed text-ink-muted"><SmText :text="n" /></li>
            </ul>
        </section>
    </div>
    </div>
</template>

<script setup>
// 結算：勝負、身分公開、風向變化、記憶誤差
import { useId } from 'vue'
import SmText from '../common/SmText.vue'
import SmPortrait from '../common/SmPortrait.vue'
import SmOutcome from './SmOutcome.vue'
import SmSuspicionChart from './SmSuspicionChart.vue'
import { FACTION_TEXT } from '../../data/constants.js'
import { tile, sectionTitle } from '../../data/ui.js'
import { roleName } from '../../data/view.js'
import { useRevealOutcome } from '../../composables/useRevealOutcome.js'

const props = defineProps({ view: { type: Object, required: true } })
const castId = useId(); const notesId = useId()
const { res, headline, detail, myOutcome } = useRevealOutcome(() => props.view)
// 直接發給本人的記憶不是搜到的線索，不算
const cluesOf = pid => (props.view.clues ?? []).filter(c => c.owner === pid && c.kind !== 'memory').length
</script>
