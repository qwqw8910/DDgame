<template>
    <div class="flex flex-col gap-3">
        <section v-if="!book" :class="tile">
            <p class="m-0 text-base text-ink-muted">觀戰者沒有角色手冊。</p>
        </section>
        <template v-else>
            <header :class="tile + ' flex items-center justify-between gap-3'">
                <SmPortrait shape="card" :role-id="view.me?.roleId ?? ''" :size="4.5" />
                <div class="min-w-0 flex-1">
                    <p class="m-0 text-sm text-ink-muted">{{ gm ? '角色手冊' : '你的角色' }}</p>
                    <h3 class="m-0 font-display text-2xl font-normal text-ink"><SmText :text="role?.name" :nick="false" /></h3>
                    <p class="m-0 text-base text-ink-muted">{{ role?.title }}</p>
                </div>
                <span v-if="faction === 'killer' && !gm" class="shrink-0 rounded-full bg-brand px-3 py-1 text-base font-medium text-on-brand">你是兇手</span>
            </header>

            <!-- 這一幕要做的事：依幕次切換（序幕、第一幕、第二幕…，只列已解鎖的）。投票時紅框讓給投票卡 -->
            <section :class="[tile, !isVoting(view) && 'shadow-[inset_0_0_0_2px_var(--color-brand)]']" :aria-labelledby="`${uid}-act`">
                <div class="mb-3 flex items-center justify-between gap-2">
                    <h3 :id="`${uid}-act`" :class="labelTitle">這一幕要做的事</h3>
                    <span v-if="myTurn && selected === currentAct" class="shrink-0 rounded-full bg-brand px-2.5 py-0.5 text-sm font-medium text-on-brand">{{ gm ? '正在發言' : '輪到你了' }}</span>
                </div>
                <div class="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label="幕次">
                    <button v-for="a in actTabs" :key="a" type="button" role="tab" :aria-selected="selected === a"
                        :class="['relative min-h-9 pointer-coarse:min-h-11 cursor-pointer rounded-full border-0 px-3.5 text-base transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                            selected === a ? 'bg-ink text-canvas' : 'bg-fill text-ink-muted hover:bg-hairline']"
                        @click="selected = a">
                        {{ actName(a) }}<span v-if="a === currentAct" class="ml-1 text-sm opacity-70">・現在</span>
                    </button>
                </div>
                <template v-if="selected === 0 && !book.mustSay[0]">
                    <p class="m-0 text-base leading-relaxed text-ink">輪到你時，用一句話介紹自己，以及你和死者的關係。當天的經過先不說。</p>
                </template>
                <template v-else>
                    <div class="mb-1 flex items-center gap-2">
                        <span :class="['shrink-0 rounded-full px-2.5 py-0.5 text-sm leading-snug font-medium', mustHint?.cls]">{{ mustHint?.label }}</span>
                        <span class="text-sm text-ink-muted">{{ mustHint?.note }}</span>
                    </div>
                    <ul class="mt-2 mb-0 mx-0 flex list-none flex-col gap-2 p-0">
                        <li v-for="(line, i) in book.mustSay[selected] ?? []" :key="i" :class="[storyText, 'text-lg']"><SmText :text="line" /></li>
                    </ul>
                </template>
                <SmCues class="mt-3" :lines="book.cues?.[selected]" />
            </section>

            <section v-for="sec in sections" :key="sec.key" :class="tile" :aria-labelledby="`${uid}-${sec.key}`">
                <div class="flex items-center gap-2">
                    <div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <h3 :id="`${uid}-${sec.key}`" :class="labelTitle">{{ sec.title }}</h3>
                        <!-- 能不能說：標籤＋下方註解，見 data/bookHints.js -->
                        <span v-if="sec.hint" :class="['shrink-0 rounded-full px-2.5 py-0.5 text-sm leading-snug font-medium', sec.hint.cls]">{{ sec.hint.label }}</span>
                    </div>
                </div>
                <p v-if="sec.hint?.note" class="mt-1 mb-0 text-sm leading-relaxed text-ink-muted">{{ sec.hint.note }}</p>
                <ul v-if="sec.list" class="mt-2 mb-0 mx-0 flex list-none flex-col gap-2 p-0">
                    <li v-for="(line, i) in sec.lines" :key="i"
                        :class="lineClass(sec)"><SmText :text="line" /></li>
                </ul>
                <p v-for="(line, i) in (sec.list ? [] : sec.lines)" :key="i"
                    :class="['mt-2 mb-0', lineClass(sec)]"><SmText :text="line" /></p>
            </section>
        </template>
    </div>
</template>

<script setup>
import { computed, ref, watch, useId } from 'vue'
import SmText from '../common/SmText.vue'
import SmPortrait from '../common/SmPortrait.vue'
import SmCues from './SmCues.vue'
import { tile, labelTitle, storyText } from '../../data/ui.js'
import { sectionHint } from '../../data/bookHints.js'
import { isVoting } from '../../data/view.js'

const props = defineProps({
    view: { type: Object, required: true },
    myId: { type: String, default: '' },
    gm: { type: Boolean, default: false }, // 主持人在看別人的手冊（SmGmRoles）：只換標示，內容相同
})

const uid = useId()

const book = computed(() => props.view.me?.book ?? null)
const faction = computed(() => props.view.me?.faction ?? '')
const role = computed(() => props.view.script.roles.find(r => r.id === props.view.me?.roleId))

const ACT_NAMES = ['序幕', '第一幕', '第二幕', '第三幕', '第四幕', '第五幕', '第六幕']

const actName = a => ACT_NAMES[a] ?? `第 ${a} 幕`

// 幕次分頁：序幕＋已解鎖必說的幕；預設停在現在這一幕（閱讀階段先看第一幕）
const currentAct = computed(() => Math.max(props.view.actIndex ?? 0, 0))
const actTabs = computed(() => {
    const acts = Object.keys(book.value?.mustSay ?? {}).map(Number)
    return [...new Set([0, ...acts])].sort((a, b) => a - b)
})
const defaultAct = () => (props.view.phase === 'reading' ? Math.min(1, actTabs.value.at(-1) ?? 0) : currentAct.value)
const selected = ref(defaultAct())
watch(() => `${props.view.phase}|${props.view.actIndex}`, () => { selected.value = defaultAct() })

const mustHint = computed(() => sectionHint('must', faction.value === 'killer', book.value?.hints))
const myTurn = computed(() => {
    const b = props.view.brief
    const it = b?.items?.[b.idx]
    return it?.kind === 'speak' && it.playerId === props.myId
})

const lineClass = sec => (sec.story ? [storyText, 'text-base'] : 'max-w-[40em] text-base leading-relaxed text-ink')

// 角色手冊的固定段落（必說在上面的「這一幕要做的事」）
const sections = computed(() => {
    const b = book.value
    if (!b) return []
    const out = []
    // story：角色自己的故事（襯線字）；其餘是給玩家的遊戲指引（無襯線字）
    out.push({ key: 'intro', title: '你是誰', lines: [b.intro], story: true })
    if (b.secret.length) out.push({ key: 'secret', title: '你的秘密', lines: b.secret, list: true, story: true })
    if (b.knowledge.length) out.push({ key: 'know', title: '你知道的事', lines: b.knowledge, list: true, story: true })
    if (b.ability.length) out.push({ key: 'ability', title: '你的能力', lines: b.ability, list: true })
    if (b.memory.length) out.push({ key: 'mem', title: '你這天的記憶', lines: b.memory, list: true, story: true })
    if (b.advice.length) out.push({ key: 'adv', title: '給你的建議', lines: b.advice, list: true })
    const goal = [].concat(b.goal ?? []).filter(Boolean) // 一個元素一段
    if (goal.length) out.push({ key: 'goal', title: '你的目標', lines: goal })
    // 要挖的和可以潑的髒水都是討論時對別人用的，合成一段
    const smear = b.smear ?? []
    if (b.dig.length || smear.length) out.push({ key: 'dig', title: smear.length ? '你要挖的・可以潑的髒水' : '你要挖的', lines: [...b.dig, ...smear], list: true })
    const killer = faction.value === 'killer'
    for (const sec of out) sec.hint = sectionHint(sec.key, killer, b.hints)
    return out
})
</script>
