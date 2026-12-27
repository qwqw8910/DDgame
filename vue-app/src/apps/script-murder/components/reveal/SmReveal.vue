<template>
    <!--
      真相揭曉：分段演出，每個人在自己的手機上往下點
        開票 → 兇手 → 真相 → 重演（結局短片，劇本有寫 truth.film 才有）→ 時間線（平面圖） → 結算（身分、風向、記憶誤差）
      剛從投票進來（live）從開票開始播；重新整理、中途加入直接停在上次看到的段落（沒有紀錄就到結算）。
    -->
    <div ref="root" class="flex flex-col gap-3 pb-6">
        <!-- 段落切換 -->
        <!-- 黏在頂端：往上補一塊底色，捲動的內容不會從上方縫隙露出來 -->
        <nav class="sticky top-0 z-10 -mx-1 -mt-3 overflow-x-auto bg-canvas px-1 pt-3 pb-1" aria-label="真相段落">
            <ol class="m-0 flex list-none gap-1 rounded-full bg-raised p-1 shadow-(--shadow-tile)">
                <li v-for="(s, i) in STAGES" :key="s.id" class="flex-1">
                    <button type="button" :aria-current="i === stage ? 'step' : undefined"
                        :class="['min-h-10 w-full cursor-pointer whitespace-nowrap rounded-full border-0 px-2 text-base sm:px-3 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                            i === stage ? 'bg-ink text-canvas' : i < stage ? 'bg-transparent text-ink' : 'bg-transparent text-ink-faint']"
                        @click="goStage(i)">{{ s.label }}</button>
                </li>
            </ol>
        </nav>

        <SmRevealVote v-if="stageId === 'vote'" :view="view" :my-id="myId" @next="nextStage" />
        <SmRevealKiller v-else-if="stageId === 'killer'" :view="view" @next="nextStage" />
        <SmRevealTruth v-else-if="stageId === 'truth'" :view="view" @next="nextStage" />
        <SmRevealFilm v-else-if="stageId === 'film'" :view="view" :autoplay="filmAutoplay" @next="nextStage" />
        <template v-else-if="stageId === 'timeline'">
            <SmRevealTimeline :timeline="view.reveal.truth.timeline" :script="view.script" />
            <div class="flex justify-end">
                <button type="button" :class="primaryBtn" @click="nextStage">看結算</button>
            </div>
        </template>
        <SmRevealSummary v-else :view="view" />

        <div class="flex flex-wrap justify-center gap-2 pt-2">
            <button v-if="isHost" type="button" :class="stageId === 'summary' ? primaryBtn : secondaryBtn" @click="emit('restart')">回大廳</button>
            <p v-else-if="stageId === 'summary'" class="m-0 text-base text-ink-muted">等房主回大廳…</p>
            <SwitchGameButton v-if="stageId === 'summary'" :class="secondaryBtn" />
        </div>
    </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import SwitchGameButton from '@/shared/components/room/SwitchGameButton.vue'
import SmRevealVote from './SmRevealVote.vue'
import SmRevealKiller from './SmRevealKiller.vue'
import SmRevealTruth from './SmRevealTruth.vue'
import SmRevealFilm from './SmRevealFilm.vue'
import SmRevealTimeline from './SmRevealTimeline.vue'
import SmRevealSummary from './SmRevealSummary.vue'
import { primaryBtn, secondaryBtn } from '../../data/ui.js'
import { useSmSound } from '../../composables/useSmSound.js'

const props = defineProps({
    view: { type: Object, required: true },
    isHost: { type: Boolean, default: false },
    myId: { type: String, default: '' },
    live: { type: Boolean, default: false },       // 剛從投票進來：從開票開始播
    storageKey: { type: String, default: '' },     // 記住看到哪一段（sessionStorage）
})
const emit = defineEmits(['restart'])
const { play } = useSmSound()

const root = ref(null)
const STAGES = [
    { id: 'vote', label: '開票' },
    { id: 'killer', label: '兇手' },
    { id: 'truth', label: '真相' },
    ...(props.view.reveal.truth.film?.length ? [{ id: 'film', label: '重演' }] : []),
    { id: 'timeline', label: '時間線' },
    { id: 'summary', label: '結算' },
]

function savedStage() {
    if (!props.storageKey) return null
    try {
        const raw = sessionStorage.getItem(props.storageKey)
        return raw === null ? null : Number(raw)
    } catch { return null }
}
const stage = ref(savedStage() ?? (props.live ? 0 : STAGES.length - 1))
const stageId = computed(() => STAGES[stage.value]?.id ?? 'summary')
// 短片只在第一次走到那一段時自動開播；重新整理停在那一段、或之後再點回來都不自動播
const filmAutoplay = ref(false)
let filmSeen = stageId.value === 'film'
function goStage(i) {
    const toFilm = STAGES[i]?.id === 'film'
    filmAutoplay.value = toFilm && !filmSeen
    filmSeen ||= toFilm
    stage.value = Math.max(0, Math.min(STAGES.length - 1, i))
    // 房間頁捲動的是 <main>，不是 window
    root.value?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' })
}
const nextStage = () => goStage(stage.value + 1)
const stingPlayed = ref(false)
watch(stage, (i) => {
    try { if (props.storageKey) sessionStorage.setItem(props.storageKey, String(i)) } catch { /* 略過 */ }
    // 第一次翻開兇手時一聲重音
    if (STAGES[i]?.id === 'killer' && !stingPlayed.value) { stingPlayed.value = true; play('sting') }
})
</script>
