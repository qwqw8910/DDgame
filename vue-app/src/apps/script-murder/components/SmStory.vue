<template>
    <div class="flex flex-col gap-3">
        <!-- 輪到我：提詞卡。必說直接放大放在最上面，不用切去手冊找 -->
        <section v-if="myTurn" class="sm-spot rounded-tile p-5" :style="{ '--spot': myColor }" aria-live="assertive" :aria-labelledby="spotId">
            <div class="flex items-center justify-between gap-2">
                <h3 :id="spotId" class="m-0 font-text text-base font-semibold tracking-wider text-brand-ink">輪到你發言</h3>
                <span class="sm-spot-mic" aria-hidden="true"><RoomIcon name="chat" /></span>
            </div>
            <template v-if="v.actIndex === 0">
                <p class="m-0 mt-2 text-base text-ink-muted">用一句話介紹自己，以及你和死者的關係：</p>
                <p :class="[storyText, 'm-0 mt-3 text-2xl max-sm:text-xl']"><SmText :text="myRole?.name" :nick="false" /><span class="ml-2 text-lg text-ink-muted">{{ myRole?.title }}</span></p>
            </template>
            <template v-else>
                <p class="m-0 mt-2 text-base text-ink-muted">照著說就好，可以用自己的話：</p>
                <ol class="m-0 mt-3 flex list-none flex-col gap-3 p-0">
                    <li v-for="(line, i) in myMustSay" :key="i" :class="[storyText, 'flex gap-3 text-xl max-sm:text-lg']">
                        <span class="shrink-0 font-text text-base font-semibold text-brand-ink tabular-nums">{{ i + 1 }}</span>
                        <span><SmText :text="line" /></span>
                    </li>
                </ol>
            </template>
            <p class="m-0 mt-4 text-sm text-ink-muted">說完按下方的「我說完了」。</p>
        </section>

        <!-- 輪到別人：聚光燈，大家看同一個人 -->
        <section v-else-if="speaker" class="sm-spot flex items-center gap-4 rounded-tile p-5" :style="{ '--spot': speakerColor }" aria-live="polite" :aria-label="`${roleName(speaker.roleId)} 發言中`">
            <SmPortrait class="sm-spot-avatar" :role-id="speaker.roleId" :size="4.5" />
            <div class="min-w-0 flex-1">
                <p class="m-0 font-text text-sm font-semibold tracking-wider text-ink-muted">
                    {{ speaker.bot ? '輪到電腦（不會發言）' : '發言中・請大家聽他說' }}
                </p>
                <p :class="[storyText, 'm-0 mt-1 text-2xl max-sm:text-xl']"><SmText :text="roleName(speaker.roleId)" :nick="false" /></p>
                <p class="m-0 truncate text-base text-ink-muted">
                    {{ roleTitle(speaker.roleId) }}<template v-if="speakerNick">・{{ speakerNick }} 扮演</template>
                </p>
            </div>
            <span v-if="!speaker.bot" class="sm-spot-mic" aria-hidden="true"><RoomIcon name="chat" /></span>
        </section>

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

        <!-- 本幕劇情 -->
        <section v-if="v.narration?.length" :class="[tile, 'overflow-hidden']" :aria-labelledby="narrId">
            <img v-if="v.actImage" :src="assetUrl(v.script.id, v.actImage)" alt="" class="sm-act-image -mx-4 -mt-4 mb-3 block aspect-[2/1] w-[calc(100%+2rem)] max-w-none object-cover" />
            <h3 :id="narrId" :class="sectionTitle">本幕劇情</h3>
            <!-- 以 ①②③… 開頭的行排成編號清單 -->
            <template v-for="(block, i) in narrationBlocks" :key="i">
                <ol v-if="block.list" class="m-0 mb-3 flex list-none flex-col gap-1.5 rounded-inset bg-fill p-3 last:mb-0">
                    <li v-for="(item, j) in block.items" :key="j" :class="[storyText, 'flex gap-2 text-lg']">
                        <span class="shrink-0 font-medium text-brand">{{ item.mark }}</span><span><SmText :text="item.text" /></span>
                    </li>
                </ol>
                <p v-else :class="[storyText, 'm-0 mb-3 text-lg last:mb-0']"><SmText :text="block.text" /></p>
            </template>
        </section>

        <!-- 本幕必說 -->
        <section v-if="showMustSay && myMustSay.length && !myTurn" :class="tile + ' shadow-[inset_0_0_0_2px_var(--color-brand)]'" :aria-labelledby="mustId">
            <div class="mb-2 flex items-center justify-between gap-2">
                <h3 :id="mustId" :class="labelTitle">你這一幕必說</h3>
                <span v-if="myTurn" class="rounded-full bg-brand px-2.5 py-0.5 text-sm font-medium text-on-brand">輪到你了</span>
            </div>
            <ul class="m-0 flex list-none flex-col gap-2 p-0">
                <li v-for="(line, i) in myMustSay" :key="i" :class="[storyText, 'text-lg']"><SmText :text="line" /></li>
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
                    <span class="w-36 shrink-0 truncate text-base text-ink max-sm:w-28"><SmText :text="r.name" /></span>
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
                    <SmPortrait :role-id="s.roleId" :size="2.25" />
                    <span class="min-w-0">
                        <span class="block text-base text-ink"><SmText :text="roleName(s.roleId)" /></span>
                        <span class="block truncate text-sm text-ink-muted">{{ roleTitle(s.roleId) }}</span>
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
import SmPortrait from './SmPortrait.vue'
import RoomIcon from '@/shared/components/room/RoomIcon.vue'
import { tile, sectionTitle, labelTitle, storyText } from '../data/ui.js'
import { roleColorVar } from '../data/roleColors.js'
import { assetUrl } from '../data/constants.js'

const props = defineProps({
    view: { type: Object, required: true },
    myId: { type: String, default: '' },
    showMustSay: { type: Boolean, default: true }, // 電腦版三欄時必說放在右欄手冊，這裡不重複
    showPoll: { type: Boolean, default: true },    // 電腦版三欄時投票放在中間欄
})
const emit = defineEmits(['poll'])

const spotId = useId(); const flowId = useId(); const clueId = useId(); const narrId = useId(); const mustId = useId(); const histId = useId(); const castId = useId()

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
// 聚光燈：正在發言的人（不是我）、角色顏色、扮演者
const speaker = computed(() => (briefItem.value?.kind === 'speak' && !myTurn.value ? briefItem.value : null))
const speakerColor = computed(() => (speaker.value ? roleColorVar(v.value.script, speaker.value.roleId) : null))
const speakerNick = computed(() => (speaker.value && !speaker.value.bot ? v.value.names?.[speaker.value.playerId] ?? '' : ''))
const myRole = computed(() => roles.value[v.value.me?.roleId] ?? null)
const myColor = computed(() => roleColorVar(v.value.script, v.value.me?.roleId) ?? 'var(--color-brand)')
const currentClue = computed(() => (briefItem.value?.kind === 'clue'
    ? (v.value.clues ?? []).find(c => c.id === briefItem.value.clueId && c.text) ?? null : null))
function itemLabel(it) {
    if (it.kind === 'narration') return '本幕劇情'
    if (it.kind === 'clue') return `公布道具：${it.title}`
    const who = roleName(it.roleId) // SmText 會補上扮演者（你／暱稱／電腦 N）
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

<style scoped>
/* 本幕主視覺：底部淡出，接到下面的文字 */
.sm-act-image { mask-image: linear-gradient(black 65%, transparent); }
/* 聚光燈卡：角色色的光暈從左上打下來，外框用角色色 */
.sm-spot {
    --spot: var(--color-brand);
    background:
        radial-gradient(ellipse at 15% 0%, color-mix(in srgb, var(--spot) 22%, transparent), transparent 65%),
        var(--color-raised);
    box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--spot) 70%, transparent), 0 10px 30px rgb(0 0 0 / 0.35);
    animation: sm-spot-in 500ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
}
/* 頭像本體是 SmPortrait；這裡只加說話中的波紋 */
.sm-spot-avatar { animation: sm-spot-ring 1.8s ease-out infinite; }
.sm-spot-mic {
    display: grid;
    flex-shrink: 0;
    place-items: center;
    width: 2.5rem;
    height: 2.5rem;
    border-radius: 999px;
    color: var(--spot);
    background: color-mix(in srgb, var(--spot) 14%, transparent);
}
@keyframes sm-spot-in {
    from { opacity: 0; transform: translateY(-6px) scale(0.98); }
    to { opacity: 1; transform: none; }
}
/* 說話中：頭像外圈一圈一圈往外擴 */
@keyframes sm-spot-ring {
    0% { box-shadow: 0 0 0 2px var(--spot), 0 0 0 0 color-mix(in srgb, var(--spot) 45%, transparent); }
    100% { box-shadow: 0 0 0 2px var(--spot), 0 0 0 14px transparent; }
}
@media (prefers-reduced-motion: reduce) {
    .sm-spot, .sm-spot-avatar { animation: none; }
}
</style>
