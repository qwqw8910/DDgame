<template>
    <!-- 真相：旁白一段一段浮現。只有沒做短片的劇本才會用到 -->
    <section :class="tile + ' overflow-hidden lg:mx-auto lg:w-full lg:max-w-3xl lg:p-8'" :aria-labelledby="titleId">
        <img v-if="view.reveal.truth.images?.truth" :src="assetUrl(view.script.id, view.reveal.truth.images.truth)" alt="" class="sm-finale-bg -mx-4 -mt-4 mb-2 block aspect-video w-[calc(100%+2rem)] max-w-none object-cover lg:-mx-8 lg:-mt-8 lg:w-[calc(100%+4rem)]" />
        <h2 :id="titleId" class="m-0 mb-4 font-display text-3xl font-normal text-ink">真相</h2>
        <p v-for="(line, i) in view.narration" :key="i" class="sm-truth-line"
            :class="[storyText, 'm-0 mb-4 text-lg last:mb-0']" :style="{ animationDelay: `${i * 700}ms` }"><SmText :text="line" /></p>
        <div class="mt-6 flex justify-end">
            <button type="button" :class="primaryBtn" @click="emit('next')">看真相大白</button>
        </div>
    </section>
</template>

<script setup>
import { useId } from 'vue'
import SmText from '../common/SmText.vue'
import { assetUrl } from '../../data/constants.js'
import { tile, storyText, primaryBtn } from '../../data/ui.js'

defineProps({ view: { type: Object, required: true } })
const emit = defineEmits(['next'])
const titleId = useId()
</script>

<style scoped>
.sm-truth-line { animation: sm-fade-up 900ms ease-out both; }

@media (prefers-reduced-motion: reduce) {
    .sm-truth-line { animation: none; }
}
</style>
