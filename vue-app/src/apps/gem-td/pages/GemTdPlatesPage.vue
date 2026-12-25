<template>
    <!-- 擺盤模式：單人、離線可玩。版面有三種：手機直向（操作在下）、寬螢幕與手機橫放（操作在右） -->
    <div class="gt-root gtp-root fixed inset-0 overflow-hidden select-none" @contextmenu.prevent="input.onContextMenu">
        <div class="relative mx-auto grid h-full pt-[max(6px,env(safe-area-inset-top))] pr-[max(8px,env(safe-area-inset-right))] pb-[max(8px,env(safe-area-inset-bottom))] pl-[max(8px,env(safe-area-inset-left))]"
            :class="side
                ? ['max-w-[1720px] grid-rows-[auto_minmax(0,1fr)]', dense ? 'grid-cols-[minmax(0,1fr)_332px] gap-x-3 gap-y-1.5' : 'grid-cols-[minmax(0,1fr)_400px] gap-x-5 gap-y-3 !p-3.5']
                : 'grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] gap-1.5'">
            <PlatesHud :view="game.view" :side="side" :class="side && 'col-span-2'" @speed="game.cycleSpeed" @pause="game.pause" />
            <main ref="stage" class="grid min-h-0 min-w-0 place-items-center">
                <PlatesTable ref="table" :view="game.view" :geo="game.geo" :tip="game.feel.tip" :banner="game.feel.banner.value" :big="side && !dense" @board-down="input.onBoardDown" />
            </main>
            <aside class="grid min-w-0" :class="side ? ['content-center', dense ? 'gap-1.5' : 'gap-3.5'] : 'gap-1.5'">
                <PlatesCards :cards="cards" :side="side" :dense="dense" @show="t => game.feel.showTip(t, 3000)" />
                <PlatesTray ref="tray" :plates="plates" :deal="deal" :ready="game.view.canPlace" :held-index="heldIndex" :side="side" :dense="dense" @plate-down="input.onPlateDown" />
                <PlatesActions :view="game.view" :spooning="spooning" :side="side" :dense="dense" @reroll="game.reroll" @spoon="input.setSpoon(!spooning)" @snack="game.snack" @skill="game.skill" />
            </aside>
        </div>

        <!-- 拖曳中、還沒到桌面的盤子 -->
        <div v-if="ghost.plate" class="pointer-events-none fixed top-0 left-0 z-10" :class="ghost.hidden && 'opacity-0'" aria-hidden="true"
            :style="{ transform: `translate(${ghost.x}px, ${ghost.y}px) translate(-50%, -${ghost.touch ? 110 : 50}%)` }">
            <PlatesShape :plate="ghost.plate" :cell="Math.round(game.geo.cell * 0.8)" />
        </div>
        <!-- 第一次玩：示範拖曳 -->
        <div v-if="hand" class="gtp-hand pointer-events-none fixed -top-[22px] -left-[22px] z-10 size-11" aria-hidden="true"
            :style="{ '--ax': `${hand.from[0]}px`, '--ay': `${hand.from[1]}px`, '--bx': `${hand.to[0]}px`, '--by': `${hand.to[1]}px` }" />

        <PlatesStart v-if="dialog === 'start'" :save="game.save" :today="today" @size="game.chooseMap" @play="begin(false)" @daily="begin(true)" />
        <PlatesOffer v-else-if="dialog === 'offer'" :offer="offer" @choose="game.choose" />
        <PlatesPause v-else-if="dialog === 'pause'" :muted="game.sfx.muted.value" @resume="game.resume" @mute="game.sfx.toggleMute" @quit="game.toTitle" />
        <PlatesResult v-else-if="dialog === 'result'" :result="result" @again="begin(result.daily)" @endless="game.playOn" @title="game.toTitle" />
    </div>
</template>

<script setup>
import { nextTick, onMounted, ref } from 'vue'
import '../styles/gem-td.css'
import '../styles/plates.css'
import { useMediaQuery } from '@/shared/composables/useMediaQuery.js'
import { usePlatesGame } from '../composables/usePlatesGame.js'
import { usePlatesInput } from '../composables/usePlatesInput.js'
import PlatesHud from '../components/plates/PlatesHud.vue'
import PlatesTable from '../components/plates/PlatesTable.vue'
import PlatesCards from '../components/plates/PlatesCards.vue'
import PlatesTray from '../components/plates/PlatesTray.vue'
import PlatesActions from '../components/plates/PlatesActions.vue'
import PlatesShape from '../components/plates/PlatesShape.vue'
import PlatesStart from '../components/plates/PlatesStart.vue'
import PlatesOffer from '../components/plates/PlatesOffer.vue'
import PlatesPause from '../components/plates/PlatesPause.vue'
import PlatesResult from '../components/plates/PlatesResult.vue'

const side = useMediaQuery('(min-width: 900px), (orientation: landscape) and (max-height: 500px)') // 操作區放右邊
const dense = useMediaQuery('(max-width: 899px) and (max-height: 700px), (max-height: 500px)') // 矮螢幕：盤子與按鈕縮小

const game = usePlatesGame()
const input = usePlatesInput(game)
const { plates, cards, deal, dialog, offer, result, today } = game
const { heldIndex, spooning, ghost, hand } = input

const stage = ref(null), table = ref(null), tray = ref(null)
onMounted(() => game.mount(table.value.canvas, stage.value, input))

async function begin(isDaily) {
    input.reset()
    game.begin(isDaily)
    if (game.save.tips.drag) return
    await nextTick()
    const el = tray.value?.plateEl(1)
    if (el) input.showHand(el)
}
</script>
