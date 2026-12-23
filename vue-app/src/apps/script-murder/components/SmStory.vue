<template>
    <div class="flex flex-col gap-3">
        <!-- 劇情與必說的流程：旁白 → 逐一公布道具 → 依序發言 -->
        <section v-if="brief" :class="tile" :aria-labelledby="flowId">
            <h3 :id="flowId" :class="sectionTitle">本段流程</h3>
            <ol class="m-0 flex list-none flex-col gap-1 p-0">
                <li v-for="(it, i) in brief.items" :key="i" :aria-current="i === brief.idx ? 'step' : undefined"
                    :class="['flex items-center gap-2 rounded-inset px-3 py-1.5 text-base transition-colors duration-200',
                        i === brief.idx ? 'bg-brand-soft font-medium text-ink' : i < brief.idx ? 'text-ink-faint' : 'text-ink-muted']">
                    <RoomIcon :name="i < brief.idx ? 'check' : ICONS[it.kind]" />
                    <span class="min-w-0 flex-1"><SmText :text="itemLabel(it)" /></span>
                    <span v-if="i === brief.idx" class="shrink-0 text-sm text-brand">進行中</span>
                </li>
            </ol>
        </section>

        <!-- 正在公布的道具 -->
        <section v-if="currentClue" :class="tile + ' shadow-[inset_0_0_0_2px_var(--color-brand)]'" :aria-labelledby="clueId" aria-live="polite">
            <h3 :id="clueId" :class="sectionTitle">公布道具</h3>
            <SmClueCard :clue="currentClue" :script-id="v.script.id" :my-id="myId" :names="v.names ?? {}" />
        </section>

        <!-- 本幕劇情 -->
        <section v-if="v.narration?.length" :class="tile" :aria-labelledby="narrId">
            <h3 :id="narrId" :class="sectionTitle">本幕劇情</h3>
            <!-- 以 ①②③… 開頭的行排成編號清單 -->
            <template v-for="(block, i) in narrationBlocks" :key="i">
                <ol v-if="block.list" class="m-0 mb-3 flex list-none flex-col gap-1.5 rounded-inset bg-fill p-3 last:mb-0">
                    <li v-for="(item, j) in block.items" :key="j" class="flex gap-2 text-lg leading-relaxed text-ink">
                        <span class="shrink-0 font-medium text-brand">{{ item.mark }}</span><span><SmText :text="item.text" /></span>
                    </li>
                </ol>
                <p v-else class="m-0 mb-2 text-lg leading-relaxed text-ink last:mb-0"><SmText :text="block.text" /></p>
            </template>
        </section>

        <!-- 本幕必說 -->
        <section v-if="showMustSay && myMustSay.length" :class="tile + ' shadow-[inset_0_0_0_2px_var(--color-brand)]'" :aria-labelledby="mustId">
            <div class="mb-2 flex items-center justify-between gap-2">
                <h3 :id="mustId" class="m-0 font-display text-xl font-normal text-ink">你這一幕必說</h3>
                <span v-if="myTurn" class="rounded-full bg-brand px-2.5 py-0.5 text-sm font-medium text-on-brand">輪到你了</span>
            </div>
            <ul class="m-0 flex list-none flex-col gap-2 p-0">
                <li v-for="(line, i) in myMustSay" :key="i" class="text-lg leading-relaxed text-ink"><SmText :text="line" /></li>
            </ul>
        </section>

        <!-- 階段投票 -->
        <SmVote v-if="showPoll && v.phase === 'act' && v.step === 'poll'" :view="v" mode="poll" @choose="id => emit('poll', id)" />

        <!-- 歷次階段投票結果 -->
        <section v-if="v.pollHistory?.length" :class="tile" :aria-labelledby="histId">
            <h3 :id="histId" :class="sectionTitle">風向紀錄</h3>
            <div v-for="p in v.pollHistory" :key="p.actIndex" class="mb-3 last:mb-0">
                <p class="m-0 mb-1 text-base text-ink-muted">{{ v.script.acts[p.actIndex]?.title }}（{{ p.voters }} 人投票）</p>
                <div v-for="r in suspects" :key="r.id" class="flex items-center gap-2 py-0.5">
                    <span class="w-16 shrink-0 text-base text-ink"><SmText :text="r.name" /></span>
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
                        <span class="block text-base text-ink"><SmText :text="roleName(s.roleId)" /><template v-if="s.playerId === myId">（你）</template></span>
                        <span class="block truncate text-sm text-ink-muted">{{ roleTitle(s.roleId) }}・{{ v.names?.[s.playerId] ?? '' }}</span>
                    </span>
                </li>
            </ul>
        </section>
    </div>
</template>

<script setup>
import { computed, useId } from 'vue'
import SmText from './SmText.vue'
import SmVote from './SmVote.vue'
import SmClueCard from './SmClueCard.vue'
import RoomIcon from '@/shared/components/room/RoomIcon.vue'
import { tile, sectionTitle } from '../data/ui.js'

const props = defineProps({
    view: { type: Object, required: true },
    myId: { type: String, default: '' },
    showMustSay: { type: Boolean, default: true }, // 電腦版三欄時必說放在右欄手冊，這裡不重複
    showPoll: { type: Boolean, default: true },    // 電腦版三欄時投票放在中間欄
})
const emit = defineEmits(['poll'])

const flowId = useId(); const clueId = useId(); const narrId = useId(); const mustId = useId(); const histId = useId(); const castId = useId()

const v = computed(() => props.view)
const roles = computed(() => Object.fromEntries(v.value.script.roles.map(r => [r.id, r])))
const roleName = id => roles.value[id]?.name ?? ''
const roleTitle = id => roles.value[id]?.title ?? ''
// 劇情與必說
const ICONS = { narration: 'book', clue: 'search', speak: 'chat' }
const brief = computed(() => v.value.brief ?? null)
const briefItem = computed(() => brief.value?.items?.[brief.value.idx] ?? null)
const speakerId = computed(() => (briefItem.value?.kind === 'speak' ? briefItem.value.playerId : ''))
const myTurn = computed(() => !!speakerId.value && speakerId.value === props.myId)
const currentClue = computed(() => (briefItem.value?.kind === 'clue'
    ? (v.value.clues ?? []).find(c => c.id === briefItem.value.clueId && c.text) ?? null : null))
function itemLabel(it) {
    if (it.kind === 'narration') return '本幕劇情'
    if (it.kind === 'clue') return `公布道具：${it.title}`
    const who = `${roleName(it.roleId)}${it.playerId === props.myId ? '（你）' : it.bot ? '（電腦）' : ''}`
    return v.value.actIndex === 0 ? `${who} 自我介紹` : `${who} 說必說`
}

// 劇情文字：連續以圈號開頭的行合成一個清單
const MARK = /^([\u2460-\u2473])\s*/
const narrationBlocks = computed(() => {
    const out = []
    for (const line of v.value.narration ?? []) {
        const m = line.match(MARK)
        if (!m) { out.push({ text: line }); continue }
        const item = { mark: m[1], text: line.slice(m[0].length) }
        const last = out[out.length - 1]
        if (last?.list) last.items.push(item)
        else out.push({ list: true, items: [item] })
    }
    return out
})

const suspects = computed(() => v.value.script.roles.filter(r => r.suspect))
const myMustSay = computed(() => {
    if (v.value.phase !== 'act' || v.value.actIndex < 1) return []
    return v.value.me?.book?.mustSay?.[v.value.actIndex] ?? []
})
const barWidth = (p, roleId) => {
    const max = Math.max(1, ...Object.values(p.counts))
    return Math.round(((p.counts[roleId] ?? 0) / max) * 70)
}
</script>
