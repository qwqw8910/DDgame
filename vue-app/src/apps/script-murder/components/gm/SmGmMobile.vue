<template>
    <!-- 主持人・手機／平板：四個分頁 -->
    <TabsRoot v-model="tab" class="flex flex-col gap-3 pb-20">
        <TabsList class="sticky top-0 z-10 grid grid-cols-4 gap-1 rounded-full bg-raised p-1 shadow-(--shadow-tile)" aria-label="主持人資料">
            <SmTabTrigger v-for="t in TABS" :key="t.id" :tab="t" :active="t.id === tab" />
        </TabsList>
        <TabsContent value="story" class="flex flex-col gap-3">
            <SmVote v-if="view.phase === 'vote'" :view="view" mode="vote" />
            <SmStory :view="view" :my-id="myId" />
        </TabsContent>
        <TabsContent value="roles"><SmGmRoles :view="view" :truth-shown="truthShown" /></TabsContent>
        <TabsContent value="clues"><SmGmClues :view="view" /></TabsContent>
        <TabsContent value="truth"><SmGmTruth v-model:shown="truthShown" :view="view" /></TabsContent>
    </TabsRoot>
</template>

<script setup>
import { ref } from 'vue'
import { TabsRoot, TabsList, TabsContent } from 'reka-ui'
import SmTabTrigger from '../room/SmTabTrigger.vue'
import SmStory from '../story/SmStory.vue'
import SmVote from '../story/SmVote.vue'
import SmGmClues from './SmGmClues.vue'
import SmGmRoles from './SmGmRoles.vue'
import SmGmTruth from './SmGmTruth.vue'

defineProps({
    view: { type: Object, required: true },
    myId: { type: String, default: '' },
})
const TABS = [
    { id: 'story', label: '劇情' }, { id: 'roles', label: '角色' },
    { id: 'clues', label: '線索' }, { id: 'truth', label: '真相' },
]
const tab = ref('story')
const truthShown = ref(false)
</script>
