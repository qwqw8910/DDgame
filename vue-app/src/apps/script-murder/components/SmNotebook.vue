<template>
    <!-- 推理板＋筆記（外框是 SmNotes：電腦版浮動視窗、手機底部面板） -->
    <TabsRoot v-model="tab" class="flex min-h-0 flex-1 flex-col">
        <TabsList class="mx-3 mt-3 grid shrink-0 grid-cols-2 gap-1 rounded-full bg-fill p-1" aria-label="我的推理">
            <TabsTrigger v-for="t in TABS" :key="t.id" :value="t.id"
                class="min-h-9 pointer-coarse:min-h-11 cursor-pointer rounded-full border-0 bg-transparent text-base text-ink-muted transition-colors duration-150 data-[state=active]:bg-ink data-[state=active]:text-canvas focus-visible:outline-2 focus-visible:outline-brand">{{ t.label }}</TabsTrigger>
        </TabsList>
        <TabsContent value="board" class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3"><SmBoard :view="view" :my-id="myId" /></TabsContent>
        <TabsContent value="notes" class="flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden">
            <textarea v-model="text" aria-label="筆記" placeholder="記下誰說了什麼、時間對不上的地方、懷疑誰……"
                class="min-h-0 flex-1 resize-none border-0 bg-transparent p-3 font-text text-base leading-relaxed text-ink outline-none placeholder:text-ink-faint" />
        </TabsContent>
    </TabsRoot>
</template>

<script setup>
import { TabsRoot, TabsList, TabsTrigger, TabsContent } from 'reka-ui'
import SmBoard from './SmBoard.vue'

defineProps({
    view: { type: Object, required: true },
    myId: { type: String, default: '' },
})
const text = defineModel('text', { type: String })
const tab = defineModel('tab', { type: String })
const TABS = [{ id: 'board', label: '推理板' }, { id: 'notes', label: '筆記' }]
</script>
