<template>
    <!-- 本幕劇情 -->
    <section v-if="view.narration?.length" :class="[tile, 'overflow-hidden']" :aria-labelledby="narrId">
        <img v-if="view.actImage" :src="assetUrl(view.script.id, view.actImage)" alt="" class="sm-act-image -mx-4 -mt-4 mb-3 block aspect-[2/1] w-[calc(100%+2rem)] max-w-none object-cover" />
        <h3 :id="narrId" :class="sectionTitle">本幕劇情</h3>
        <!-- 以 ①②③… 開頭的行排成編號清單 -->
        <template v-for="(block, i) in narrationBlocks" :key="i">
            <ol v-if="block.list" class="m-0 mb-3 flex list-none flex-col gap-1.5 rounded-inset bg-fill p-3 last:mb-0">
                <li v-for="(item, j) in block.items" :key="j" :class="[storyText, 'flex gap-2 text-lg']">
                    <span class="shrink-0 font-medium text-brand">{{ item.mark }}</span><span><SmText :text="item.text" /></span>
                </li>
            </ol>
            <p v-else :class="[storyText, 'm-0 mb-3 text-lg last:mb-0']"><SmText :text="block.text" /></p>
        </template>
    </section>
</template>

<script setup>
import { computed, useId } from 'vue'
import SmText from '../common/SmText.vue'
import { tile, sectionTitle, storyText } from '../../data/ui.js'
import { assetUrl } from '../../data/constants.js'

const props = defineProps({ view: { type: Object, required: true } })
const narrId = useId()

// 劇情文字：連續以圈號開頭的行合成一個清單
const MARK = /^([\u2460-\u2473])\s*/
const narrationBlocks = computed(() => {
    const out = []
    for (const line of props.view.narration ?? []) {
        const m = line.match(MARK)
        if (!m) { out.push({ text: line }); continue }
        const item = { mark: m[1], text: line.slice(m[0].length) }
        const last = out[out.length - 1]
        if (last?.list) last.items.push(item)
        else out.push({ list: true, items: [item] })
    }
    return out
})
</script>

<style scoped>
/* 本幕主視覺：底部淡出，接到下面的文字 */
.sm-act-image { mask-image: linear-gradient(black 65%, transparent); }
</style>
