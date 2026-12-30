<!-- 投票：先選獎項，再點一塊。投完一個自動跳到下一個還沒投的 -->
<template>
    <div class="ng-review">
        <RevealBoard :layout="layout" :cells="cells" :topic="topic" mode="done" instant>
            <div class="absolute inset-0">
                <button v-for="p in layout.pieces" :key="p.id" type="button" :disabled="!!blocked(p.id)" :aria-pressed="votes[award.id] === p.id" :style="shapeOf(p)"
                    :aria-label="`${p.name}，${names[view.authors[p.id]] ?? ''}畫的${blocked(p.id) ? `，${blocked(p.id)}` : ''}`"
                    class="absolute inset-0 cursor-pointer border-0 bg-transparent p-0 enabled:hover:bg-brand/10 disabled:cursor-not-allowed disabled:bg-white/75 focus-visible:bg-brand/30 focus-visible:outline-none"
                    @click="cast(p.id)"></button>
            </div>
            <PieceShapes :layout="layout" :piece-class="() => 'fill-none stroke-ink/30 stroke-1'" class="absolute inset-0 size-full" />
            <PieceShapes :layout="layout" :piece-class="id => (votes[award.id] === id ? 'fill-none stroke-brand stroke-[5]' : 'hidden')" class="absolute inset-0 size-full" />
            <PieceLabels v-slot="{ id }" :layout="layout" low>
                <span class="flex gap-1">
                    <span v-for="a in AWARDS.filter(a => votes[a.id] === id)" :key="a.id" class="grid size-8 place-items-center rounded-full bg-brand text-on-brand"><NgIcon :name="a.id" class="size-5!" /></span>
                </span>
                <span class="max-w-full truncate rounded-lg bg-white/90 px-2 text-base font-bold text-ink">{{ blocked(id) || names[view.authors[id]] }}</span>
            </PieceLabels>
        </RevealBoard>
        <div class="ng-review-side">
            <div class="flex-none bg-raised p-2">
                <div class="ng-seg mx-auto max-w-xl" role="group" aria-label="獎項">
                    <button v-for="a in AWARDS" :key="a.id" type="button" class="px-1!" :aria-pressed="award.id === a.id" @click="current = a.id">
                        <NgIcon :name="votes[a.id] ? 'check' : a.id" class="size-5! max-lg:hidden" />{{ a.title }}<span v-if="votes[a.id]" class="sr-only">（投好了）</span>
                    </button>
                </div>
            </div>
            <BenchPlate :name="allDone ? '投好了' : award.desc" :note="allDone ? '時間到之前都可以改' : votes[award.id] ? '點別塊可以改' : '點圖上的一塊'"><slot /></BenchPlate>
        </div>
    </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import BenchPlate from '../BenchPlate.vue'
import NgIcon from '../NgIcon.vue'
import PieceLabels from '../PieceLabels.vue'
import PieceShapes from '../PieceShapes.vue'
import RevealBoard from '../reveal/RevealBoard.vue'
import { AWARDS } from '../../data/constants.js'

const props = defineProps({
    view: { type: Object, required: true },
    layout: { type: Object, required: true },
    cells: { type: Object, required: true },
    topic: { type: Object, required: true },
    myId: { type: String, default: '' },
})
const emit = defineEmits(['vote'])

// 按鈕都蓋滿整張圖，再裁成那一塊的形狀，點得到的範圍才會剛好
const shapeOf = p => ({ clipPath: `polygon(${p.outline.map(([x, y]) => `${x * 100}% ${y * 100}%`).join(',')})` })

const names = computed(() => props.view.names)
const votes = computed(() => props.view.myVotes)
const current = ref(AWARDS[0].id)
const award = computed(() => AWARDS.find(a => a.id === current.value))
const allDone = computed(() => AWARDS.every(a => votes.value[a.id]))

// 不能投的原因；可以投就是空字串
function blocked(id) {
    if (!props.view.authors[id]) return '沒有人畫' // 切片畫到一半離開的人
    if (props.view.authors[id] === props.myId) return '你畫的'
    return award.value.outerOnly && id === 'C' ? '只選外圍' : ''
}

function cast(id) {
    const voted = { ...votes.value, [current.value]: id }
    emit('vote', current.value, id)
    current.value = AWARDS.find(a => !voted[a.id])?.id ?? current.value
}
</script>
