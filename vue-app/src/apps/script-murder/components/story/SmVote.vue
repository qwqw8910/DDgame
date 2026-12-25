<template>
    <section :class="tile" :aria-labelledby="titleId">
        <h3 :id="titleId" :class="sectionTitle">{{ isFinal ? '指認兇手' : '階段投票' }}</h3>
        <p class="m-0 mb-3 text-base text-ink-muted">
            已投 {{ progress.voters }} / {{ progress.total }} 人<template v-if="isFinal && myWeight > 1">・你有 {{ myWeight }} 票</template>
        </p>
        <div class="grid grid-cols-2 gap-2 max-sm:grid-cols-1" role="radiogroup" :aria-labelledby="titleId">
            <button v-for="r in suspects" :key="r.id" type="button" role="radio" :aria-checked="selected === r.id"
                :disabled="!canVote"
                :class="['flex min-h-14 items-center gap-3 rounded-inset border-0 px-3 py-2 text-left transition-[background-color,box-shadow] duration-150',
                    'enabled:cursor-pointer disabled:cursor-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                    selected === r.id ? 'bg-brand-soft shadow-[inset_0_0_0_2px_var(--color-brand)]' : 'bg-fill shadow-[inset_0_0_0_1px_var(--color-hairline)] enabled:hover:bg-hairline']"
                @click="choose(r.id)">
                <SmPortrait :role-id="r.id" :size="2.75" />
                <span class="flex min-w-0 flex-col gap-0.5">
                    <span class="text-lg text-ink"><SmText :text="r.name" /></span>
                    <span class="text-sm text-ink-muted">{{ r.title }}</span>
                </span>
            </button>
        </div>
        <p v-if="!canVote" class="m-0 mt-3 text-base text-ink-muted">{{ v.gm ? '主持人不投票，這裡看進度。' : '觀戰中，只能看。' }}</p>
        <!-- 最終指認：選了人還要確認才送出（scroll-mb：捲過來時不要被底部操作列蓋住） -->
        <div v-else-if="unsent" ref="confirmRef" class="mt-3 flex scroll-mb-28 flex-wrap items-center gap-x-4 gap-y-2">
            <button type="button" :class="primaryBtn" @click="emit('choose', picked)">{{ myChoice ? '改成指認' : '確認指認' }}{{ nameOf(picked) }}</button>
            <p class="m-0 text-base text-ink" role="status">{{ myChoice ? `還沒改，目前指認的是${nameOf(myChoice)}。` : '還沒送出，按下確認才算數。' }}</p>
        </div>
        <p v-else-if="myChoice" class="m-0 mt-3 text-base text-ink-muted" role="status">
            <template v-if="isFinal">已指認{{ nameOf(myChoice) }}。</template>全員投完前都可以改票。
        </p>
    </section>
</template>

<script setup>
import { computed, nextTick, ref, useId, watch } from 'vue'
import SmText from '../common/SmText.vue'
import SmPortrait from '../common/SmPortrait.vue'
import { tile, sectionTitle, primaryBtn } from '../../data/ui.js'
import { suspectsOf, findRole, roleName } from '../../data/view.js'

const props = defineProps({
    view: { type: Object, required: true },
    mode: { type: String, default: 'poll' }, // poll | vote
})
const emit = defineEmits(['choose'])

const titleId = useId()
const v = computed(() => props.view)
const isFinal = computed(() => props.mode === 'vote')
const suspects = computed(() => suspectsOf(v.value))
const canVote = computed(() => !!v.value.me)
const myChoice = computed(() => (isFinal.value ? v.value.me?.vote : v.value.me?.poll) ?? '')
const progress = computed(() => (isFinal.value ? v.value.vote : v.value.poll) ?? { voters: 0, total: 0 })
const myWeight = computed(() => findRole(v.value, v.value.me?.roleId)?.voteWeight ?? 1)
const nameOf = id => roleName(v.value, id)

// 階段投票點了就送出。最終指認分兩步：最後一個人一送出就直接公布真相，點錯沒機會改
const picked = ref(myChoice.value)
watch(myChoice, (id) => { picked.value = id })
const selected = computed(() => (isFinal.value ? picked.value : myChoice.value))
const unsent = computed(() => isFinal.value && !!picked.value && picked.value !== myChoice.value)
const confirmRef = ref(null)
async function choose(id) {
    if (!isFinal.value) { emit('choose', id); return }
    picked.value = id
    await nextTick()
    confirmRef.value?.scrollIntoView({ block: 'nearest' })
}
</script>
