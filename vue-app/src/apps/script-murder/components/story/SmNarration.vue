<template>
    <!-- 本幕劇情 -->
    <section v-if="view.narration?.length" :class="[tile, 'overflow-hidden']" :aria-labelledby="narrId">
        <img v-if="view.actImage" :src="assetUrl(view.script.id, view.actImage)" alt="" class="sm-act-image -mx-4 -mt-4 mb-3 block aspect-[2/1] w-[calc(100%+2rem)] max-w-none object-cover" />
        <h3 :id="narrId" :class="sectionTitle">{{ heading }}</h3>
        <!-- 以 ①②③… 開頭的行排成編號清單 -->
        <template v-for="(block, i) in blocks" :key="i">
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
import { narrationBlocks } from '../../data/narration.js'
import { actShortTitle } from '../../data/view.js'

const props = defineProps({ view: { type: Object, required: true } })
const narrId = useId()

// 讀手冊時顯示的是序幕旁白，標題跟著用幕名
const heading = computed(() => (props.view.phase === 'reading' ? actShortTitle(props.view, 0) : '本幕劇情'))
const blocks = computed(() => narrationBlocks(props.view.narration))
</script>

<style scoped>
/* 本幕主視覺：底部淡出，接到下面的文字 */
.sm-act-image { mask-image: linear-gradient(black 65%, transparent); }
</style>
