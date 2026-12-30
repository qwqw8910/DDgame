<!-- 單機試畫：一支手機輪流畫完整張。用來測畫布手感、時間長短、接起來好不好笑 -->
<template>
    <main class="ng-pegboard fixed inset-0 flex flex-col overflow-hidden pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] text-ink">
        <TrySetup v-if="phase === 'setup'" :layout="layout" :topic="topic" :settings="settings" :saved="saved"
            @photo="src => setTopic({ type: 'photo', src })" @reroll="reroll" @begin="begin" @resume="resume" />

        <TryHandoff v-else-if="phase === 'handoff'" :layout="layout" :done="done" :current="cellId" :first="cell.stage === 0" :resumed="drawing.steps.length > 0" @ready="look" />

        <div v-else-if="phase === 'reveal'" class="flex min-h-0 flex-1 flex-col side:flex-row">
            <div class="flex min-h-0 min-w-0 flex-1 flex-col">
                <RevealBoard :layout="layout" :cells="cells" :topic="topic" :mode="mode" :blend="blend" @replaying="id => replaying = id" @replayed="mode = 'done'" />
                <BenchPlate :name="replaying ? `正在播：${layout.byId[replaying].name}` : '修好了'">
                    <button type="button" class="ng-btn-bench" @click="again">再修一張</button>
                </BenchPlate>
            </div>
            <RevealControls v-model:mode="mode" v-model:blend="blend" class="flex-none side:w-80 side:justify-center" :cells="cells" :photo="topic.type === 'photo'" />
        </div>

        <DrawScreen v-else :drawing="drawing" :layout="layout" :clue="cells.C" :cell-id="cellId" :strips="strips" :strip-base="settings.strip / 100" :done="done" :topic="cell.stage === 0 ? topic : null"
            :looking="phase === 'look'" :timed="settings.timed" :seconds-left="secondsLeft" :left="leftMs / totalMs"
            leave-label="離開（進度會留著）" @submit="submit" @leave="router.push({ name: 'portal' })" />
    </main>
</template>

<script setup>
import { ref, reactive, computed } from 'vue'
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
    settings, phase, layout, topic, cells, saved, cellId, cell, totalMs, leftMs, secondsLeft, strips,
    begin, resume, look, submit, restart, reroll, store, setTopic,
} = useTryGame(drawing)

const done = computed(() => Object.keys(cells))

// ── 揭曉 ──
const mode = ref('done') // done | replay | compare
const blend = ref(50)
const replaying = ref('')
function again() {
    mode.value = 'done'
    restart()
}
</script>
