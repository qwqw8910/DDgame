<template>
    <!-- 短片收尾：嫌疑人並排，演到最後一句時只剩兇手亮著 -->
    <div class="absolute inset-0 flex items-center justify-center" aria-hidden="true">
        <ul class="m-0 grid list-none grid-cols-2 gap-x-6 gap-y-4 p-0 sm:grid-cols-4 lg:gap-x-10">
            <li v-for="(r, i) in suspects" :key="r.id" class="sm-film-suspect" :style="{ animationDelay: `${i * 180}ms`, '--who': roleColorVar(view.script, r.id) }">
                <div :class="['sm-film-person flex flex-col items-center gap-2', fired && (r.id === killerId ? 'is-killer' : 'is-dim')]">
                    <SmPortrait shape="card" :role-id="r.id" :size="size" />
                    <span class="font-display text-lg text-white">{{ r.name }}</span>
                </div>
            </li>
        </ul>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import SmPortrait from '../common/SmPortrait.vue'
import { roleColorVar } from '../../data/roleColors.js'
import { suspectsOf } from '../../data/view.js'
import { useMediaQuery } from '@/shared/composables/useMediaQuery.js'

const props = defineProps({
    view: { type: Object, required: true },
    fired: { type: Boolean, default: false },
})
const suspects = computed(() => suspectsOf(props.view))
const killerId = computed(() => props.view.reveal.killerRoleId)
const roomy = useMediaQuery('(min-width: 1024px) and (min-height: 700px)')
const short = useMediaQuery('(max-height: 700px)')
const size = computed(() => (roomy.value ? 12 : short.value ? 5.25 : 6.5))
</script>

<style scoped>
.sm-film-suspect { animation: sm-fade-up 900ms ease-out backwards; }
.sm-film-person { transition: opacity 1400ms ease, filter 1400ms ease, scale 1400ms ease; }
.sm-film-person.is-dim { opacity: 0.3; filter: grayscale(1); }
.sm-film-person.is-killer { scale: 1.08; filter: drop-shadow(0 0 1.5rem var(--who)); }
@media (prefers-reduced-motion: reduce) {
    .sm-film-suspect { animation: none; }
    .sm-film-person { transition: none; }
}
</style>
