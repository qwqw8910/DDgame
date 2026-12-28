<template>
    <!-- 重演：結局短片的入口。第一次走到這一段自動開播，之後想看再按 -->
    <section :class="tile + ' overflow-hidden text-center lg:mx-auto lg:w-full lg:max-w-3xl lg:p-8'" :aria-labelledby="titleId">
        <img v-if="view.script.cover" :src="assetUrl(view.script.id, view.script.cover)" alt="" class="sm-finale-bg -mx-4 -mt-4 mb-2 block aspect-video w-[calc(100%+2rem)] max-w-none object-cover lg:-mx-8 lg:-mt-8 lg:w-[calc(100%+4rem)]" />
        <h2 :id="titleId" class="m-0 font-display text-3xl font-normal text-ink">案發重演</h2>
        <p class="m-0 mt-2 text-base text-ink-muted">約 {{ length }}，有聲音</p>
        <div class="mt-6 flex flex-wrap justify-center gap-2">
            <button type="button" :class="ghostBtn" @click="open = true">播放動畫</button>
            <button type="button" :class="primaryBtn" @click="emit('next')">看真相大白</button>
        </div>
        <SmFilm v-if="open" :view="view" @close="open = false" @next="emit('next')" />
    </section>
</template>

<script setup>
import { ref, computed, useId } from 'vue'
import SmFilm from './SmFilm.vue'
import { assetUrl } from '../../data/constants.js'
import { shotTiming } from '../../data/film.js'
import { tile, primaryBtn, ghostBtn } from '../../data/ui.js'

const props = defineProps({
    view: { type: Object, required: true },
    autoplay: { type: Boolean, default: false },
})
const emit = defineEmits(['next'])
const titleId = useId()
const open = ref(props.autoplay)
const length = computed(() => {
    const sec = Math.round(props.view.reveal.truth.film.reduce((sum, s) => sum + shotTiming(s).total, 0) / 1000)
    return sec < 60 ? `${sec} 秒` : `${Math.floor(sec / 60)} 分 ${sec % 60} 秒`
})
</script>
