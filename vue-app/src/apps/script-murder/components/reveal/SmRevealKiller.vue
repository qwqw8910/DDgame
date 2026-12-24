<template>
    <!-- 兇手：檔案卡翻面、蓋章，接著是勝負 -->
    <section :class="tile + ' overflow-hidden text-center lg:mx-auto lg:w-full lg:max-w-3xl lg:pb-10'" aria-live="polite" :aria-labelledby="titleId">
        <img v-if="res.truth.images?.killer" :src="assetUrl(view.script.id, res.truth.images.killer)" alt="" class="sm-finale-bg -mx-4 -mt-4 mb-1 block aspect-video w-[calc(100%+2rem)] max-w-none object-cover lg:aspect-[5/2]" />
        <p class="m-0 text-base text-ink-muted">真正的兇手是</p>
        <div class="sm-dossier mx-auto mt-4 max-w-xs" :style="{ '--who': killerColor }">
            <div class="sm-dossier-inner">
                <SmPortrait shape="card" :role-id="res.killerRoleId" :size="8" />
                <h2 :id="titleId" :class="[storyText, 'm-0 mt-3 text-4xl font-normal']"><SmText :text="killer?.name" /></h2>
                <p class="m-0 mt-1 text-base text-ink-muted">{{ killer?.title }}</p>
                <span class="sm-dossier-stamp">兇手</span>
            </div>
        </div>
        <p class="m-0 mt-6 font-display text-3xl text-ink">{{ headline }}</p>
        <p class="m-0 mt-2 text-base text-ink-muted"><SmText :text="detail" /></p>
        <p v-if="myOutcome" class="m-0 mt-3 text-xl font-medium" :class="myOutcome.win ? 'text-brand-ink' : 'text-ink'">{{ myOutcome.text }}</p>
        <div class="mt-6 flex justify-end">
            <button type="button" :class="primaryBtn" @click="emit('next')">聽聽真相</button>
        </div>
    </section>
</template>

<script setup>
import { computed, useId } from 'vue'
import SmText from '../common/SmText.vue'
import SmPortrait from '../common/SmPortrait.vue'
import { assetUrl } from '../../data/constants.js'
import { roleColorVar } from '../../data/roleColors.js'
import { tile, storyText, primaryBtn } from '../../data/ui.js'
import { useRevealOutcome } from '../../composables/useRevealOutcome.js'

const props = defineProps({ view: { type: Object, required: true } })
const emit = defineEmits(['next'])

const titleId = useId()
const { res, killer, headline, detail, myOutcome } = useRevealOutcome(() => props.view)
const killerColor = computed(() => roleColorVar(props.view.script, res.value.killerRoleId) ?? 'var(--color-brand)')
</script>

<style scoped>
/* 兇手檔案卡：翻面登場、蓋上「兇手」章 */
.sm-dossier { perspective: 900px; }
.sm-dossier-inner {
    position: relative;
    padding: 1.75rem 1rem 1.5rem;
    border-radius: var(--radius-tile, 1rem);
    background:
        radial-gradient(ellipse at 50% 0%, color-mix(in srgb, var(--who) 25%, transparent), transparent 70%),
        var(--color-fill);
    box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--who) 60%, transparent), 0 14px 40px rgb(0 0 0 / 0.45);
    animation: sm-dossier-flip 900ms cubic-bezier(0.2, 0.8, 0.2, 1) 200ms both;
}
.sm-dossier-stamp {
    position: absolute;
    top: 1rem;
    right: 0.9rem;
    padding: 0.1rem 0.6rem;
    border: 3px solid var(--color-brand);
    outline: 1px solid var(--color-brand);
    outline-offset: 2px;
    border-radius: 0.3rem;
    color: var(--color-brand);
    font-family: var(--font-display);
    font-size: 1.1rem;
    font-weight: 700;
    letter-spacing: 0.3em;
    transform: rotate(-12deg);
    animation: sm-dossier-stamp 450ms cubic-bezier(0.3, 1.6, 0.5, 1) 1100ms both;
}
@keyframes sm-dossier-flip {
    from { transform: rotateY(-180deg); opacity: 0; filter: brightness(2); }
    55% { opacity: 1; }
    to { transform: none; opacity: 1; filter: none; }
}
@keyframes sm-dossier-stamp {
    from { transform: rotate(-12deg) scale(2.6); opacity: 0; }
    to { transform: rotate(-12deg) scale(1); opacity: 0.9; }
}

@media (prefers-reduced-motion: reduce) {
    .sm-dossier-inner, .sm-dossier-stamp { animation: none; }
}
</style>
