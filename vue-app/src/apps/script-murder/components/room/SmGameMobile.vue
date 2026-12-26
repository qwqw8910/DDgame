<template>
    <!-- 手機／平板：四個分頁，要操作的投票（階段投票、最終指認）放在最上面 -->
    <div v-if="voting" ref="voteRef" class="scroll-mt-3 scroll-mb-28">
        <SmVote v-if="view.phase === 'vote'" :view="view" mode="vote" @choose="game.vote" />
        <SmVote v-else :view="view" mode="poll" @choose="game.poll" />
    </div>

    <TabsRoot ref="tabsRef" v-model="tab" class="flex flex-col gap-3 pb-20">
        <TabsList class="sticky top-0 z-10 grid grid-cols-4 gap-1 rounded-full bg-raised p-1 shadow-(--shadow-tile)" aria-label="遊戲內容">
            <SmTabTrigger v-for="t in TABS" :key="t.id" :tab="t" :badge="badges[t.id]" :active="t.id === tab" />
        </TabsList>
        <TabsContent value="story"><SmStory :view="view" :my-id="myId" :show-poll="false" /></TabsContent>
        <TabsContent value="book"><SmBook :view="view" :my-id="myId" /></TabsContent>
        <TabsContent value="search"><SmSearch sheet :view="view" :my-id="myId" @search="game.search" @deep="game.deep" /></TabsContent>
        <TabsContent value="clues"><SmClues :view="view" :my-id="myId" @deep="game.deep" /></TabsContent>
    </TabsRoot>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { TabsRoot, TabsList, TabsContent } from 'reka-ui'
import SmTabTrigger from './SmTabTrigger.vue'
import SmStory from '../story/SmStory.vue'
import SmBook from '../story/SmBook.vue'
import SmVote from '../story/SmVote.vue'
import SmSearch from '../clues/SmSearch.vue'
import SmClues from '../clues/SmClues.vue'
import { TABS } from '../../composables/useSmTabs.js'
import { isVoting } from '../../data/view.js'

const props = defineProps({
    view: { type: Object, required: true },
    game: { type: Object, required: true },   // useScriptMurder()：送出動作
    myId: { type: String, default: '' },
    badges: { type: Object, required: true }, // 分頁提醒（useSmTabs）
})
const tab = defineModel('tab', { type: String })

// 開始投票、或照「劇情」的紅點點回來時，把投票卡捲進畫面（討論時可能已經往下捲了一大段）
const voting = computed(() => isVoting(props.view))
const voteRef = ref(null)
const tabsRef = ref(null)
// 換步驟會自動切分頁：從最上面看起，不要停在上一頁捲到的位置
watch(() => `${props.view.phase}|${props.view.actIndex}|${props.view.step}`,
    () => { if (!voting.value) tabsRef.value?.$el.closest('main')?.scrollTo({ top: 0 }) }, { flush: 'post' })
watch(() => (voting.value && tab.value === 'story' ? `${props.view.phase}|${props.view.actIndex}` : ''),
    (k) => { if (k) showVote() }, { flush: 'post' })
function showVote(smooth = false) {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    voteRef.value?.scrollIntoView({ block: 'nearest', behavior: smooth && !still ? 'smooth' : 'auto' })
}
// 底部列的「去投票」
defineExpose({ showVote })
</script>
