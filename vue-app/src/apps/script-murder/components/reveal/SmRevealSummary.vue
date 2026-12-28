<template>
    <!-- 兇手與勝負 -->
    <section :class="tile + ' text-center'" :aria-labelledby="titleId">
        <p class="m-0 text-base text-ink-muted">真正的兇手是</p>
        <div class="mt-3"><SmPortrait shape="card" :role-id="res.killerRoleId" :size="6" /></div>
        <h2 :id="titleId" :class="[storyText, 'm-0 mt-3 text-4xl font-normal']"><SmText :text="killer?.name" /></h2>
        <p class="m-0 mt-4 font-display text-2xl text-ink">{{ headline }}</p>
        <p class="m-0 mt-1 text-base text-ink-muted"><SmText :text="detail" /></p>
        <SmOutcome v-if="myOutcome" :outcome="myOutcome" />
    </section>

    <SmSecrets v-if="res.truth.secrets?.length" :view="view" />

    <SmFold v-if="res.truth.timeline.length" title="案發過程" note="完整時間線">
        <ol class="m-0 flex list-none flex-col gap-2 p-0">
            <li v-for="(t, i) in res.truth.timeline" :key="i" class="grid grid-cols-[4.5rem_1fr] gap-2">
                <span class="font-medium tabular-nums text-brand-ink">{{ t.t }}</span>
                <span :class="[storyText, 'max-w-[40em] text-base']"><SmText :text="t.text" :nick="false" /></span>
            </li>
        </ol>
    </SmFold>
    <SmFold title="投票變化" note="每一幕大家懷疑誰"><SmSuspicionChart :view="view" /></SmFold>
    <SmFold v-if="res.truth.notes.length" title="記憶誤差的由來" note="手冊和真相哪裡不同">
        <ul class="m-0 flex flex-col gap-1.5 pl-5">
            <li v-for="(n, i) in res.truth.notes" :key="i" class="max-w-[40em] text-base leading-relaxed text-ink-muted"><SmText :text="n" :nick="false" /></li>
        </ul>
    </SmFold>
</template>

<script setup>
// 真相大白：兇手與勝負、大家的秘密；案發過程、投票變化、記憶誤差收起來，想看再點開
import { useId } from 'vue'
import SmText from '../common/SmText.vue'
import SmPortrait from '../common/SmPortrait.vue'
import SmOutcome from './SmOutcome.vue'
import SmSecrets from './SmSecrets.vue'
import SmFold from './SmFold.vue'
import SmSuspicionChart from './SmSuspicionChart.vue'
import { tile, storyText } from '../../data/ui.js'
import { useRevealOutcome } from '../../composables/useRevealOutcome.js'

const props = defineProps({ view: { type: Object, required: true } })
const titleId = useId()
const { res, killer, headline, detail, myOutcome } = useRevealOutcome(() => props.view)
</script>
