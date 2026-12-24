<template>
    <!-- 手機／平板：四個分頁，最終指認放在最上面 -->
    <SmVote v-if="view.phase === 'vote'" :view="view" mode="vote" @choose="game.vote" />

    <TabsRoot v-model="tab" class="flex flex-col gap-3 pb-20">
        <TabsList class="sticky top-0 z-10 grid grid-cols-4 gap-1 rounded-full bg-raised p-1 shadow-(--shadow-tile)" aria-label="遊戲內容">
            <SmTabTrigger v-for="t in TABS" :key="t.id" :tab="t" :badge="badges[t.id]" :active="t.id === tab" />
        </TabsList>
        <TabsContent value="story"><SmStory :view="view" :my-id="myId" @poll="game.poll" /></TabsContent>
        <TabsContent value="book"><SmBook :view="view" :my-id="myId" /></TabsContent>
        <TabsContent value="search"><SmSearch sheet :view="view" :my-id="myId" @search="game.search" @deep="game.deep" /></TabsContent>
        <TabsContent value="clues"><SmClues :view="view" :my-id="myId" @deep="game.deep" /></TabsContent>
    </TabsRoot>
</template>

<script setup>
import { TabsRoot, TabsList, TabsContent } from 'reka-ui'
import SmTabTrigger from './SmTabTrigger.vue'
import SmStory from '../story/SmStory.vue'
import SmBook from '../story/SmBook.vue'
import SmVote from '../story/SmVote.vue'
import SmSearch from '../clues/SmSearch.vue'
import SmClues from '../clues/SmClues.vue'
import { TABS } from '../../composables/useSmTabs.js'

defineProps({
    view: { type: Object, required: true },
    game: { type: Object, required: true },   // useScriptMurder()：送出動作
    myId: { type: String, default: '' },
    badges: { type: Object, required: true }, // 分頁提醒（useSmTabs）
})
const tab = defineModel('tab', { type: String })
</script>
