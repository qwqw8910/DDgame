<template>
    <!-- 電腦版（≥1024px）：滿版三欄，左 劇情、中 搜證／線索、右 手冊；每欄各自捲動、位置固定（同甜點守衛戰）。
         欄寬不設下限：1024px 時三欄加間距剛好塞滿，設了下限右欄會被切掉 -->
    <div class="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1fr)] gap-3">
        <section class="flex min-h-0 flex-col" aria-labelledby="sm-col-story">
            <h2 id="sm-col-story" :class="colTitle">流程</h2>
            <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1 pb-3">
                <SmStory :view="view" :my-id="myId" :show-must-say="false" :show-poll="false" />
                <div v-if="isHost" class="flex justify-center pt-2">
                    <button type="button" :class="secondaryBtn" @click="emit('abort')">中止這一局</button>
                </div>
            </div>
        </section>

        <TabsRoot v-model="midTab" class="flex min-h-0 flex-col" aria-label="搜證與線索">
            <h2 :class="colTitle">現場</h2>
            <!-- 要操作的投票放在中間欄最上面 -->
            <div v-if="view.phase === 'vote' || (view.phase === 'act' && view.step === 'poll')" class="mb-3 max-h-[60%] shrink-0 overflow-y-auto">
                <SmVote v-if="view.phase === 'vote'" :view="view" mode="vote" @choose="game.vote" />
                <SmVote v-else :view="view" mode="poll" @choose="game.poll" />
            </div>
            <TabsList class="mb-2 grid shrink-0 grid-cols-2 gap-1 rounded-full bg-raised p-1 shadow-(--shadow-tile)" aria-label="搜證與線索">
                <SmTabTrigger v-for="t in MID_TABS" :key="t.id" :tab="t" :badge="badges[t.id]" :active="t.id === midTab" />
            </TabsList>
            <TabsContent value="search" class="min-h-0 flex-1 overflow-y-auto pr-1 pb-3">
                <SmSearch :view="view" :my-id="myId" @search="game.search" @deep="game.deep" />
            </TabsContent>
            <TabsContent value="clues" class="min-h-0 flex-1 overflow-y-auto pr-1 pb-3">
                <SmClues :view="view" :my-id="myId" @deep="game.deep" />
            </TabsContent>
            <slot name="actions" />
        </TabsRoot>

        <section class="flex min-h-0 flex-col" aria-labelledby="sm-col-book">
            <h2 id="sm-col-book" :class="colTitle">手冊</h2>
            <div class="min-h-0 flex-1 overflow-y-auto pr-1 pb-3">
                <SmBook :view="view" :my-id="myId" />
            </div>
        </section>
    </div>
</template>

<script setup>
import { TabsRoot, TabsList, TabsContent } from 'reka-ui'
import SmTabTrigger from './SmTabTrigger.vue'
import SmStory from '../story/SmStory.vue'
import SmBook from '../story/SmBook.vue'
import SmVote from '../story/SmVote.vue'
import SmSearch from '../clues/SmSearch.vue'
import SmClues from '../clues/SmClues.vue'
import { MID_TABS } from '../../composables/useSmTabs.js'
import { secondaryBtn } from '../../data/ui.js'

defineProps({
    view: { type: Object, required: true },
    game: { type: Object, required: true },   // useScriptMurder()：送出動作
    myId: { type: String, default: '' },
    badges: { type: Object, required: true }, // 分頁提醒（useSmTabs）
    isHost: { type: Boolean, default: false },
})
const emit = defineEmits(['abort'])
const midTab = defineModel('midTab', { type: String })

const colTitle = 'm-0 mb-2 shrink-0 px-1 font-text text-base font-semibold tracking-wider text-ink-muted'
</script>
