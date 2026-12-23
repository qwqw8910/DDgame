<template>
    <!-- 規則與共同背景：頂部列 📖 按鈕打開（同月夜村莊），大廳、遊戲中、觀戰都看得到 -->
    <GameGuideModal v-model="open" :title="script ? `${script.title}・規則` : '劇本殺・規則'" confirm-text="關閉">
        <div class="flex flex-col gap-5 leading-relaxed text-ink">
            <section v-if="script?.rules?.length">
                <h3 class="m-0 mb-2 font-display text-lg font-normal text-ink">規則</h3>
                <ol class="m-0 flex list-decimal flex-col gap-1.5 pl-5">
                    <li v-for="(r, i) in script.rules" :key="i" class="text-base"><SmText :text="r" /></li>
                </ol>
            </section>

            <section v-if="script?.background">
                <h3 class="m-0 mb-2 font-display text-lg font-normal text-ink">共同背景</h3>
                <p class="m-0 text-base text-ink-muted"><SmText :text="script.background" /></p>
            </section>

            <section>
                <h3 class="m-0 mb-2 font-display text-lg font-normal text-ink">手冊標籤怎麼看</h3>
                <ul class="m-0 flex list-none flex-col gap-2 p-0">
                    <li v-for="item in legend" :key="item.level" class="flex items-start gap-2.5 text-base">
                        <span :class="['mt-0.5 w-[5.5em] shrink-0 rounded-full text-center px-2.5 py-0.5 text-sm leading-snug font-medium', item.cls]">{{ item.label }}</span>
                        <span>{{ item.text }}</span>
                    </li>
                </ul>
            </section>
        </div>
    </GameGuideModal>
</template>

<script setup>
import GameGuideModal from '@/shared/components/GameGuideModal.vue'
import SmText from './SmText.vue'
import { SAY_LEVELS, SAY_LEGEND } from '../data/bookHints.js'

defineProps({
    script: { type: Object, default: null }, // view.script（公開劇本資料）
})

const open = defineModel({ type: Boolean })

const legend = SAY_LEGEND.map(item => ({ ...item, ...SAY_LEVELS[item.level] }))
</script>
