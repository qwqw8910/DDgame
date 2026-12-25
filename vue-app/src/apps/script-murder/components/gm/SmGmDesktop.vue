<template>
    <!-- 主持人・電腦版：左 流程、中 線索／真相、右 角色手冊（排法同玩家的 SmGameDesktop） -->
    <div class="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1fr)] gap-3">
        <section class="flex min-h-0 flex-col" aria-labelledby="sm-gm-story">
            <h2 id="sm-gm-story" :class="colTitle">流程</h2>
            <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1 pb-3">
                <SmVote v-if="view.phase === 'vote'" :view="view" mode="vote" />
                <SmStory :view="view" :my-id="myId" />
                <div v-if="isHost" class="flex justify-center pt-2">
                    <button type="button" :class="secondaryBtn" @click="emit('abort')">中止這一局</button>
                </div>
            </div>
        </section>

        <TabsRoot v-model="mid" class="flex min-h-0 flex-col">
            <h2 :class="colTitle">主持人資料（只有你看得到）</h2>
            <TabsList class="mb-2 grid shrink-0 grid-cols-2 gap-1 rounded-full bg-raised p-1 shadow-(--shadow-tile)" aria-label="線索與真相">
                <SmTabTrigger v-for="t in MID" :key="t.id" :tab="t" :active="t.id === mid" />
            </TabsList>
            <TabsContent value="clues" class="min-h-0 flex-1 overflow-y-auto pr-1 pb-3"><SmGmClues :view="view" /></TabsContent>
            <TabsContent value="truth" class="min-h-0 flex-1 overflow-y-auto pr-1 pb-3"><SmGmTruth v-model:shown="truthShown" :view="view" /></TabsContent>
            <slot name="actions" />
        </TabsRoot>

        <section class="flex min-h-0 flex-col" aria-labelledby="sm-gm-roles">
            <h2 id="sm-gm-roles" :class="colTitle">角色與手冊</h2>
            <div class="min-h-0 flex-1 overflow-y-auto pr-1 pb-3"><SmGmRoles :view="view" :truth-shown="truthShown" /></div>
        </section>
    </div>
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
import { secondaryBtn } from '../../data/ui.js'

defineProps({
    view: { type: Object, required: true },
    myId: { type: String, default: '' },
    isHost: { type: Boolean, default: false },
})
const emit = defineEmits(['abort'])

const MID = [{ id: 'clues', label: '線索' }, { id: 'truth', label: '真相' }]
const mid = ref('clues')
const truthShown = ref(false)
const colTitle = 'm-0 mb-2 shrink-0 px-1 font-text text-base font-semibold tracking-wider text-ink-muted'
</script>
