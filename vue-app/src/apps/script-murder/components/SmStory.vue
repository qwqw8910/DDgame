<template>
    <div class="flex flex-col gap-3">
        <!-- 旁白 -->
        <section v-if="v.narration?.length" :class="tile" :aria-labelledby="narrId">
            <div class="mb-2 flex items-center justify-between gap-2">
                <h3 :id="narrId" class="m-0 font-display text-xl font-normal text-ink">旁白</h3>
                <button v-if="voiceSupported" type="button" :class="smallBtn + ' bg-fill text-ink hover:bg-hairline'"
                    @click="speaking ? stop() : emit('replay')">
                    {{ speaking ? '停止' : '重播' }}
                </button>
            </div>
            <p v-for="(line, i) in v.narration" :key="i"
                :class="['m-0 mb-2 text-lg leading-relaxed transition-colors duration-200 last:mb-0',
                    speakingKey === `n${i}` ? 'text-brand' : 'text-ink']">{{ line }}</p>
        </section>

        <!-- 本幕必說 -->
        <section v-if="myMustSay.length" :class="tile + ' shadow-[inset_0_0_0_2px_var(--color-brand)]'" :aria-labelledby="mustId">
            <h3 :id="mustId" :class="sectionTitle">你這一幕必說</h3>
            <ul class="m-0 flex list-none flex-col gap-2 p-0">
                <li v-for="(line, i) in myMustSay" :key="i" class="text-lg leading-relaxed text-ink">{{ line }}</li>
            </ul>
        </section>

        <!-- 斷線者代念 -->
        <section v-if="v.offlineMustSay?.length" :class="tile" :aria-labelledby="offId">
            <h3 :id="offId" :class="sectionTitle">{{ offlineTitle }}</h3>
            <div v-for="o in v.offlineMustSay" :key="o.playerId" class="mb-3 last:mb-0">
                <p class="m-0 mb-1 text-base font-medium text-ink">{{ roleName(o.roleId) }}（{{ v.names?.[o.playerId] ?? '' }}{{ o.bot ? '' : '・離線' }}）</p>
                <ul class="m-0 flex list-disc flex-col gap-1 pl-5">
                    <li v-for="(line, i) in o.lines" :key="i" class="text-base leading-relaxed text-ink-muted">{{ line }}</li>
                </ul>
            </div>
        </section>

        <!-- 階段投票 -->
        <SmVote v-if="v.phase === 'act' && v.step === 'poll'" :view="v" mode="poll" @choose="id => emit('poll', id)" />

        <!-- 歷次階段投票結果 -->
        <section v-if="v.pollHistory?.length" :class="tile" :aria-labelledby="histId">
            <h3 :id="histId" :class="sectionTitle">風向紀錄</h3>
            <div v-for="p in v.pollHistory" :key="p.actIndex" class="mb-3 last:mb-0">
                <p class="m-0 mb-1 text-base text-ink-muted">{{ v.script.acts[p.actIndex]?.title }}（{{ p.voters }} 人投票）</p>
                <div v-for="r in suspects" :key="r.id" class="flex items-center gap-2 py-0.5">
                    <span class="w-16 shrink-0 text-base text-ink">{{ r.name }}</span>
                    <span class="h-3 rounded-full bg-brand" :style="{ width: `${barWidth(p, r.id)}%` }" />
                    <span class="text-base tabular-nums text-ink-muted">{{ p.counts[r.id] ?? 0 }}</span>
                </div>
            </div>
        </section>

        <!-- 人物表 -->
        <section :class="tile" :aria-labelledby="castId">
            <h3 :id="castId" :class="sectionTitle">人物</h3>
            <ul class="m-0 grid list-none grid-cols-2 gap-2 p-0 max-sm:grid-cols-1">
                <li v-for="s in v.seats" :key="s.playerId" class="flex items-center gap-2 rounded-inset bg-fill px-3 py-2">
                    <span v-if="s.bot" class="shrink-0 rounded-full bg-raised px-1.5 text-xs text-ink-muted">電腦</span>
                    <span v-else :class="['size-2.5 shrink-0 rounded-full', s.online ? 'bg-success' : 'bg-ink-faint']" :aria-label="s.online ? '在線' : '離線'" />
                    <span class="min-w-0">
                        <span class="block text-base text-ink">{{ roleName(s.roleId) }}<template v-if="s.playerId === myId">（你）</template></span>
                        <span class="block truncate text-sm text-ink-muted">{{ roleTitle(s.roleId) }}・{{ v.names?.[s.playerId] ?? '' }}</span>
                    </span>
                </li>
            </ul>
        </section>
    </div>
</template>

<script setup>
import { computed, useId } from 'vue'
import SmVote from './SmVote.vue'
import { useScriptVoice } from '../composables/useScriptVoice.js'
import { tile, sectionTitle, smallBtn } from '../data/ui.js'

const props = defineProps({
    view: { type: Object, required: true },
    myId: { type: String, default: '' },
})
const emit = defineEmits(['replay', 'poll'])

const { voiceSupported, speaking, speakingKey, stop } = useScriptVoice()
const narrId = useId(); const mustId = useId(); const offId = useId(); const histId = useId(); const castId = useId()

const v = computed(() => props.view)
const roles = computed(() => Object.fromEntries(v.value.script.roles.map(r => [r.id, r])))
const roleName = id => roles.value[id]?.name ?? ''
const roleTitle = id => roles.value[id]?.title ?? ''
const suspects = computed(() => v.value.script.roles.filter(r => r.suspect))
const myMustSay = computed(() => {
    if (v.value.phase !== 'act' || v.value.actIndex < 1) return []
    return v.value.me?.book?.mustSay?.[v.value.actIndex] ?? []
})
const offlineTitle = computed(() => {
    const list = v.value.offlineMustSay ?? []
    if (list.every(o => o.bot)) return '電腦玩家的必說（系統代為公開）'
    if (list.some(o => o.bot)) return '電腦與離線玩家的必說（系統代為公開）'
    return '離線玩家的必說（系統代為公開）'
})
const barWidth = (p, roleId) => {
    const max = Math.max(1, ...Object.values(p.counts))
    return Math.round(((p.counts[roleId] ?? 0) / max) * 70)
}
</script>
