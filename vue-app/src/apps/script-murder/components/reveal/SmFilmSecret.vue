<template>
    <!-- 短片開頭：一個人一個鏡頭，介紹他的秘密。先只看得到輪廓，演到最後一句才亮起來、蓋上「秘密」 -->
    <div class="absolute inset-0 grid place-items-center" aria-hidden="true">
        <div class="sm-film-secret relative" :style="{ '--who': color }">
            <div :class="['sm-film-face', { 'is-lit': fired }]"><SmPortrait shape="card" :role-id="roleId" :size="size" /></div>
            <span v-if="fired" class="sm-film-stamp">秘密</span>
        </div>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import SmPortrait from '../common/SmPortrait.vue'
import { roleColorVar } from '../../data/roleColors.js'
import { useMediaQuery } from '@/shared/composables/useMediaQuery.js'

const props = defineProps({
    script: { type: Object, required: true },
    roleId: { type: String, required: true },
    fired: { type: Boolean, default: false },
})
const color = computed(() => roleColorVar(props.script, props.roleId))
const roomy = useMediaQuery('(min-width: 1024px) and (min-height: 700px)')
const short = useMediaQuery('(max-height: 700px)')
const size = computed(() => (roomy.value ? 20 : short.value ? 8 : 15))
</script>

<style scoped>
.sm-film-secret { animation: sm-fade-up 900ms ease-out backwards; }
.sm-film-face { filter: grayscale(1) brightness(0.3); transition: filter 1200ms ease; }
.sm-film-face.is-lit { filter: drop-shadow(0 0 1.5rem color-mix(in srgb, var(--who) 60%, transparent)); }
.sm-film-stamp {
    position: absolute;
    right: -0.75rem;
    bottom: 1.25rem;
    padding: 0.1rem 0.6rem;
    border: 3px solid var(--color-brand);
    border-radius: 0.3rem;
    background: rgb(0 0 0 / 0.7);
    color: #ff8a80;
    font-family: var(--font-display);
    font-size: 1.5rem;
    font-weight: 700;
    letter-spacing: 0.3em;
    transform: rotate(-12deg);
    animation: sm-film-stamp 450ms cubic-bezier(0.3, 1.6, 0.5, 1) both;
}
@keyframes sm-film-stamp { from { transform: rotate(-12deg) scale(2.6); opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
    .sm-film-secret, .sm-film-stamp { animation: none; }
    .sm-film-face { transition: none; }
}
</style>
