<template>
    <div class="flex flex-col gap-3">
        <SmSpotlight :view="v" :my-id="myId" />
        <SmMemory :view="v" :my-id="myId" />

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
            <SmClueCard :key="currentClue.id" :clue="currentClue" :script-id="v.script.id" :my-id="myId" :names="v.names ?? {}" animate-in />
        </section>

        <SmNarration :view="v" />

        <!-- 本幕必說 -->
        <section v-if="showMustSay && (myMustSay.length || myCues.length) && !myTurn" :class="tile + ' shadow-[inset_0_0_0_2px_var(--color-brand)]'" :aria-labelledby="mustId">
            <div class="mb-2 flex items-center justify-between gap-2">
                <h3 :id="mustId" :class="labelTitle">你這一幕必說</h3>
            </div>
            <ul class="m-0 flex list-none flex-col gap-2 p-0">
                <li v-for="(line, i) in myMustSay" :key="i" :class="[storyText, 'text-lg']"><SmText :text="line" /></li>
            </ul>
            <SmCues class="mt-3" :lines="myCues" />
        </section>

        <!-- 階段投票的進度：只有主持人在這裡看，玩家的投票卡放在更顯眼的位置 -->
        <SmVote v-if="showPoll && v.phase === 'act' && v.step === 'poll'" :view="v" mode="poll" />

        <SmPollHistory :view="v" />
        <SmCast :view="v" />
    </div>
</template>

<script setup>
// 劇情分頁：發言聚光燈、想起來的事、本段流程、公布道具、本幕劇情、必說、階段投票與風向、人物表
import { computed, useId } from 'vue'
import SmText from '../common/SmText.vue'
import SmVote from './SmVote.vue'
import SmCast from './SmCast.vue'
import SmCues from './SmCues.vue'
import SmSpotlight from './SmSpotlight.vue'
import SmMemory from './SmMemory.vue'
import SmNarration from './SmNarration.vue'
import SmPollHistory from './SmPollHistory.vue'
import SmClueCard from '../clues/SmClueCard.vue'
import RoomIcon from '@/shared/components/room/RoomIcon.vue'
import { tile, sectionTitle, labelTitle, storyText } from '../../data/ui.js'
import { roleName, findRole, briefItemOf, isMyTurn, mustSayNow, cuesNow } from '../../data/view.js'

const props = defineProps({
    view: { type: Object, required: true },
    myId: { type: String, default: '' },
    showMustSay: { type: Boolean, default: true }, // 電腦版三欄時必說放在右欄手冊，這裡不重複
    showPoll: { type: Boolean, default: true },    // 玩家的投票卡：電腦在中間欄、手機在分頁上方
})

const flowId = useId(); const clueId = useId(); const mustId = useId()

const v = computed(() => props.view)
const ICONS = { narration: 'book', clue: 'search', speak: 'chat' }
const brief = computed(() => v.value.brief ?? null)
const briefItem = computed(() => briefItemOf(v.value))
const myTurn = computed(() => isMyTurn(v.value, props.myId))
const myMustSay = computed(() => mustSayNow(v.value))
const myCues = computed(() => cuesNow(v.value))
const currentClue = computed(() => (briefItem.value?.kind === 'clue'
    ? (v.value.clues ?? []).find(c => c.id === briefItem.value.clueId && c.text) ?? null : null))
function itemLabel(it) {
    if (it.kind === 'narration') return '本幕劇情'
    if (it.kind === 'clue') return `公布道具：${it.title}`
    const who = roleName(v.value, it.roleId) // SmText 會補上扮演者（你／暱稱／電腦 N）
    if (v.value.actIndex === 0) return `${who} 自我介紹`
    return findRole(v.value, it.roleId)?.detective ? `${who} 開場` : `${who} 說必說`
}
</script>
