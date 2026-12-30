<!-- 單機試畫：丟圖片，一個人輪流畫完整張。玩法和多人房一樣，不連線、不上傳 -->
<template>
    <main class="ng-pegboard fixed inset-0 flex flex-col overflow-hidden pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] text-ink">
        <TrySetup v-if="phase === 'setup'" :layout="layout" :photos="photos" :settings="settings" :saved="saved"
            @photos="list => photos = list" @begin="begin" @resume="resume" />

        <TryHandoff v-else-if="phase === 'handoff'" :layout="layout" :done="done" :current="cellId" :resumed="drawing.steps.length > 0" @ready="look" />

        <div v-else-if="phase === 'reveal'" class="flex min-h-0 flex-1 flex-col side:flex-row">
            <div class="flex min-h-0 min-w-0 flex-1 flex-col">
                <RevealBoard :layout="layout" :cells="cells" :topic="topic" :mode="mode" :blend="blend" @flip="flipped = true" @replaying="id => replaying = id" @replayed="mode = 'done'" />
                <BenchPlate :name="replaying ? `正在播：${layout.byId[replaying].name}` : flipped || mode !== 'done' ? '修好了' : '中間先放原圖'">
                    <button type="button" class="ng-btn-bench" @click="again">再修一張</button>
                </BenchPlate>
            </div>
            <RevealControls v-model:mode="mode" v-model:blend="blend" class="flex-none side:w-80 side:justify-center" :cells="cells" />
        </div>

        <DrawScreen v-else :drawing="drawing" :layout="layout" :clue="clue" :cell-id="cellId" :strips="strips" :done="done"
            :looking="phase === 'look'" :timed="settings.timed" :seconds-left="secondsLeft" :left="leftMs / totalMs"
            leave-label="離開（進度會留著）" @submit="submit" @leave="router.push({ name: 'portal' })" />
    </main>
</template>

<script setup>
import { ref, reactive, computed, watch, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import BenchPlate from '../components/BenchPlate.vue'
import DrawScreen from '../components/draw/DrawScreen.vue'
import RevealBoard from '../components/reveal/RevealBoard.vue'
import RevealControls from '../components/reveal/RevealControls.vue'
import TryHandoff from '../components/try/TryHandoff.vue'
import TrySetup from '../components/try/TrySetup.vue'
import { useDrawing } from '../composables/useDrawing.js'
import { useNineGridTheme } from '../composables/useNineGridTheme.js'
import { useTryGame } from '../composables/useTryGame.js'
import '../styles/nine-grid.css'

useNineGridTheme()
const router = useRouter()

const drawing = reactive(useDrawing({ onChange: () => store() }))
const {
    settings, phase, layout, photos, topic, clue, cells, saved, cellId, totalMs, leftMs, secondsLeft, strips,
    begin, resume, look, submit, restart, store,
} = useTryGame(drawing)

const done = computed(() => Object.keys(cells))

// ── 揭曉 ──
const mode = ref('done') // done | replay | compare
const blend = ref(50)
const replaying = ref('')
const flipped = ref(false) // 中間翻成補畫的了
watch(mode, () => { flipped.value = true }) // 自己切換檢視方式就不翻了
function again() {
    mode.value = 'done'
    restart()
    nextTick(() => { flipped.value = false })
}
</script>
