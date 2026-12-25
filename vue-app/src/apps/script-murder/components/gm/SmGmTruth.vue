<template>
    <!-- 主持人：完整真相。玩家要到揭曉才看得到，所以預設先蓋住，免得旁邊的人瞄到 -->
    <div class="flex flex-col gap-3">
        <section v-if="!shown" :class="tile">
            <p class="m-0 text-base leading-relaxed text-ink-muted">這裡有兇手和完整案發經過。打開前，先確認旁邊的玩家看不到你的螢幕。</p>
            <button type="button" :class="primaryBtn + ' mt-4'" @click="shown = true">顯示真相</button>
        </section>
        <template v-else>
            <section :class="tile" :aria-labelledby="`${uid}-truth`">
                <div class="mb-2 flex items-center justify-between gap-2">
                    <h3 :id="`${uid}-truth`" :class="labelTitle">真相</h3>
                    <button type="button" :class="smallBtn + ' bg-fill text-ink hover:bg-hairline'" @click="shown = false">蓋住</button>
                </div>
                <p v-for="(line, i) in truth.narration" :key="i" :class="[storyText, 'm-0 mb-3 text-base last:mb-0']"><SmText :text="line" /></p>
            </section>
            <section :class="tile" :aria-labelledby="`${uid}-time`">
                <h3 :id="`${uid}-time`" :class="sectionTitle">案發時間線</h3>
                <ol class="m-0 flex list-none flex-col gap-2 p-0">
                    <li v-for="(t, i) in truth.timeline" :key="i" class="grid grid-cols-[5.5rem_1fr] gap-2">
                        <span class="font-medium tabular-nums text-brand-ink">{{ t.t }}</span>
                        <span :class="[storyText, 'text-base']"><SmText :text="t.text" /></span>
                    </li>
                </ol>
            </section>
            <section v-if="truth.notes.length" :class="tile" :aria-labelledby="`${uid}-notes`">
                <h3 :id="`${uid}-notes`" :class="sectionTitle">記憶誤差的由來</h3>
                <ul class="m-0 flex flex-col gap-1.5 pl-5">
                    <li v-for="(n, i) in truth.notes" :key="i" class="max-w-[40em] text-base leading-relaxed text-ink-muted"><SmText :text="n" /></li>
                </ul>
            </section>
        </template>
    </div>
</template>

<script setup>
import { computed, useId } from 'vue'
import SmText from '../common/SmText.vue'
import { tile, labelTitle, sectionTitle, storyText, primaryBtn, smallBtn } from '../../data/ui.js'

const props = defineProps({ view: { type: Object, required: true } })
const uid = useId()
const shown = defineModel('shown', { type: Boolean }) // 和角色清單的「兇手」標籤共用（見 SmGmDesktop／SmGmMobile）
const truth = computed(() => props.view.gm.truth)
</script>
