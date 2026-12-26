<template>
    <!-- 看得到內容：物證紙張（和手冊的「證詞」用深色卡片分開，一眼看出這是絕對可信的物證） -->
    <article v-if="clue.text" :class="['sm-paper flex flex-col rounded-inset px-4 pt-3 pb-4', `sm-paper--${clue.kind ?? 'object'}`, flipping && 'sm-flip']">
        <p class="sm-paper-tag m-0 flex flex-wrap gap-x-3 gap-y-0.5 pr-24 text-xs text-(--sm-paper-muted)">
            <span>{{ KIND_TAG[clue.kind] ?? 'EVIDENCE' }} No.{{ clue.id }}</span>
            <span class="flex flex-wrap">
                <span v-for="(seg, i) in metaParts" :key="i" class="whitespace-nowrap">{{ seg }}<template v-if="i < metaParts.length - 1">・</template></span>
            </span>
        </p>
        <h4 class="m-0 mt-1.5 pr-20 font-display text-lg font-semibold">{{ clue.title }}</h4>
        <span v-if="stamp" class="sm-stamp">{{ stamp }}</span>

        <SmEvidenceBody :clue="clue" :script-id="scriptId" />

        <!-- mt-auto：並排時卡片會拉成一樣高，按鈕都貼在底部才對得齊 -->
        <div v-if="canDeep || canPin || deepNote" class="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2 pt-3">
            <button v-if="canDeep" type="button" :class="smallBtn + ' bg-(--sm-paper-ink) text-(--sm-paper) enabled:hover:opacity-85'"
                :disabled="points <= 0" @click="emit('deep', clue.id)">
                深入調查（1 點）
            </button>
            <!-- 釘到自己的推理板（只存在本機，別人看不到） -->
            <SmPinMenu v-if="canPin" label="釘給哪位嫌疑人" :items="pinItems" @toggle="id => board.togglePin(id, clue.id)">
                <button type="button" :class="smallBtn + ' bg-transparent text-(--sm-paper-ink) ring-1 ring-(--sm-paper-muted) hover:bg-black/5'">{{ pinLabel }}</button>
            </SmPinMenu>
            <!-- 接在按鈕右邊同一行；剩不到 10rem 才換到下一行 -->
            <p v-if="deepNote" class="m-0 flex-[1_1_10rem] text-sm text-(--sm-paper-muted)">{{ deepNote }}</p>
        </div>
    </article>

    <!-- 還沒翻開／被別人拿走：封起來的證物袋 -->
    <article v-else :class="['flex flex-col rounded-inset px-4 pt-3 pb-4', clue.available ? 'sm-sealed' : 'bg-fill opacity-75']">
        <header class="flex flex-wrap items-baseline justify-between gap-2">
            <h4 class="m-0 text-lg font-medium text-ink">{{ clue.title }}</h4>
            <span class="sm-paper-tag text-xs text-ink-faint">{{ clue.taken ? 'TAKEN' : 'SEALED' }}</span>
        </header>
        <div v-if="clue.available" class="mt-auto pt-2">
            <button type="button" :class="smallBtn + ' bg-brand text-on-brand'" :disabled="!canSearch || points <= 0" @click="emit('search', clue.id)">
                搜查（1 點）
            </button>
        </div>
        <p v-else-if="clue.taken" class="m-0 mt-1 text-base text-ink-muted">已被 {{ ownerName }} 取得</p>
    </article>
</template>

<script setup>
import { ref, computed, watch, onMounted, inject } from 'vue'
import SmEvidenceBody from './SmEvidenceBody.vue'
import SmPinMenu from '../board/SmPinMenu.vue'
import { SM_SCRIPT } from '../../data/constants.js'
import { smallBtn } from '../../data/ui.js'
import { SM_BOARD } from '../../composables/useSmBoard.js'
import { useSmSound } from '../../composables/useSmSound.js'

const props = defineProps({
    clue: { type: Object, required: true },
    scriptId: { type: String, required: true },
    myId: { type: String, default: '' },
    names: { type: Object, default: () => ({}) },
    canSearch: { type: Boolean, default: false },
    points: { type: Number, default: 0 },
    animateIn: { type: Boolean, default: false }, // 一出現就播翻面（主持公布道具時）
    pinnable: { type: Boolean, default: true },   // 推理板裡展開的卡不用再放釘選按鈕
})
const emit = defineEmits(['search', 'deep'])
const script = inject(SM_SCRIPT, null)

// 推理板（觀戰者沒有）
const board = inject(SM_BOARD, null)
const canPin = computed(() => props.pinnable && !!board?.value)
const pinItems = computed(() => (script?.value?.roles ?? []).filter(r => r.suspect)
    .map(r => ({ id: r.id, label: r.name, checked: board.value.isPinned(r.id, props.clue.id) })))
const pinLabel = computed(() => {
    const names = pinItems.value.filter(i => i.checked).map(i => i.label)
    return names.length ? `已釘：${names.join('、')}` : '釘到推理板'
})

// 文件種類的標籤（物證卡左上角那一列）
const KIND_LABEL = {
    object: '現場物證', report: '鑑定報告', phone: '通訊紀錄', log: '紀錄表',
    note: '手寫筆記', photo: '照片', statement: '證詞', map: '平面圖', memory: '記憶',
}
// 不是物證的卡，抬頭不寫 EVIDENCE
const KIND_TAG = { statement: 'STATEMENT', memory: 'MEMORY' }

const kindLabel = computed(() => KIND_LABEL[props.clue.kind] ?? KIND_LABEL.object)
const mine = computed(() => !!props.myId && props.clue.owner === props.myId)
const ownerName = computed(() => props.names[props.clue.owner] ?? '某人')
const canDeep = computed(() => props.clue.deep === 'available' && props.canSearch && (mine.value || props.clue.public))

// 不能深入調查時，說明原因
const DEEP_NOTE = {
    later: '好像還能查得更深，但現在查不出來，之後的幕次再試試。',
    taken: '已經有人深入調查過了。',
}
const deepNote = computed(() => DEEP_NOTE[props.clue.deep] ?? '')

// 印章：這張物證的狀態
const stamp = computed(() => {
    if (props.clue.public) return '已公開'
    if (mine.value) return '僅你可見'
    return ''
})

// 標籤列：取得地點・幕次（深入調查所得的另外註明）
const meta = computed(() => {
    const c = props.clue
    const s = script?.value
    const loc = c.location ? s?.locations?.find(l => l.id === c.location)?.name : (c.public ? '主持公布' : '私人資料')
    const act = Number.isInteger(c.act) ? s?.acts?.[c.act]?.title.split('：')[0] : ''
    return [loc, act, c.deepOf && '深入調查'].filter(Boolean).join('・')
})
// 標籤列第二行：文件種類・地點・幕次，每段不拆行
const metaParts = computed(() => [kindLabel.value, ...meta.value.split('・')].filter(Boolean))

// 剛翻到時播翻面＋蓋章：從「沒有內容」變成「有內容」的那一下
// 同時配上翻紙聲（只有自己看得到內容時才會發生，不會洩漏別人翻了什麼）
const { play } = useSmSound()
const flipping = ref(false)
function flip() {
    flipping.value = true
    play('paper')
}
watch(() => !!props.clue.text, (now, before) => { if (now && !before) flip() })
onMounted(() => { if (props.animateIn && props.clue.text) flip() })
</script>
