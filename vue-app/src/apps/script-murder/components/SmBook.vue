<template>
    <div class="flex flex-col gap-3">
        <section v-if="!book" :class="tile">
            <p class="m-0 text-base text-ink-muted">觀戰者沒有角色手冊。</p>
        </section>
        <template v-else>
            <header :class="tile + ' flex items-center justify-between gap-3'">
                <div class="min-w-0">
                    <p class="m-0 text-sm text-ink-muted">你的角色</p>
                    <h3 class="m-0 font-display text-2xl font-normal text-ink">{{ role?.name }}</h3>
                    <p class="m-0 text-base text-ink-muted">{{ role?.title }}</p>
                </div>
                <span v-if="faction === 'killer'" class="shrink-0 rounded-full bg-brand px-3 py-1 text-base font-medium text-on-brand">你是兇手</span>
            </header>

            <section v-for="sec in sections" :key="sec.key" :class="tile" :aria-labelledby="`${uid}-${sec.key}`">
                <div class="mb-2 flex items-center justify-between gap-2">
                    <h3 :id="`${uid}-${sec.key}`" class="m-0 font-display text-xl font-normal text-ink">{{ sec.title }}</h3>
                    <button v-if="voiceSupported" type="button" :class="smallBtn + ' bg-fill text-ink hover:bg-hairline'"
                        :aria-label="`朗讀「${sec.title}」`" @click="toggleRead(sec)">
                        {{ reading === sec.key && speaking ? '停止' : '朗讀' }}
                    </button>
                </div>
                <ul v-if="sec.list" class="m-0 flex list-none flex-col gap-2 p-0">
                    <li v-for="(line, i) in sec.lines" :key="i"
                        :class="['text-base leading-relaxed transition-colors duration-200', speakingKey === `${sec.key}-${i}` ? 'text-brand' : 'text-ink']">{{ line }}</li>
                </ul>
                <p v-for="(line, i) in (sec.list ? [] : sec.lines)" :key="i"
                    :class="['m-0 text-base leading-relaxed transition-colors duration-200', speakingKey === `${sec.key}-${i}` ? 'text-brand' : 'text-ink']">{{ line }}</p>
            </section>

            <details :class="tile">
                <summary class="cursor-pointer font-display text-xl text-ink">規則與共同背景</summary>
                <ol class="mt-3 mb-2 flex flex-col gap-1.5 pl-5">
                    <li v-for="(r, i) in script.rules" :key="i" class="text-base leading-relaxed text-ink">{{ r }}</li>
                </ol>
                <p class="m-0 text-base leading-relaxed text-ink-muted">{{ script.background }}</p>
            </details>
        </template>
    </div>
</template>

<script setup>
import { computed, ref, useId } from 'vue'
import { useScriptVoice } from '../composables/useScriptVoice.js'
import { tile, smallBtn } from '../data/ui.js'

const props = defineProps({
    view: { type: Object, required: true },
})

const uid = useId()
const { voiceSupported, speaking, speakingKey, speak, stop } = useScriptVoice()

const script = computed(() => props.view.script)
const book = computed(() => props.view.me?.book ?? null)
const faction = computed(() => props.view.me?.faction ?? '')
const role = computed(() => script.value.roles.find(r => r.id === props.view.me?.roleId))

const ACT_NAMES = ['序幕', '第一幕', '第二幕', '第三幕', '第四幕', '第五幕', '第六幕']

// 必說：最新的一幕放最前面
const sections = computed(() => {
    const b = book.value
    if (!b) return []
    const out = []
    const acts = Object.keys(b.mustSay).map(Number).sort((a, c) => c - a)
    for (const a of acts) out.push({ key: `must${a}`, title: `${ACT_NAMES[a] ?? `第 ${a} 幕`}必說`, lines: b.mustSay[a], list: true })
    out.push({ key: 'intro', title: '你是誰', lines: [b.intro] })
    if (b.knowledge.length) out.push({ key: 'know', title: '你知道的事', lines: b.knowledge, list: true })
    if (b.memory.length) out.push({ key: 'mem', title: '你這天的記憶（只有你知道）', lines: b.memory, list: true })
    if (b.advice.length) out.push({ key: 'adv', title: '給你的建議', lines: b.advice, list: true })
    if (b.goal) out.push({ key: 'goal', title: '你的目標', lines: [b.goal] })
    return out
})

const reading = ref('')
function toggleRead(sec) {
    if (reading.value === sec.key && speaking.value) { stop(); reading.value = ''; return }
    reading.value = sec.key
    speak(sec.lines.map((text, i) => ({ key: `${sec.key}-${i}`, text })), { force: true })
}
</script>
