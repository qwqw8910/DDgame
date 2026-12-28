<template>
    <!-- 結局短片（全螢幕）：一個鏡頭一個鏡頭自動播，可以暫停、跳段、離開。分鏡來自劇本 truth.film -->
    <DialogRoot :open="true" @update:open="emit('close')">
        <DialogPortal>
            <DialogContent :aria-describedby="undefined" @open-auto-focus.prevent="playBtn?.focus()"
                :class="['sm-on-dark fixed inset-0 z-50 flex flex-col gap-3 overflow-hidden bg-black px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] font-text text-white outline-none', { 'sm-film-paused': !playing && !ended }]">
                <!-- 進度：一個鏡頭一格 -->
                <div class="flex shrink-0 items-center gap-3">
                    <DialogTitle class="sr-only">案發重演</DialogTitle>
                    <div class="flex flex-1 gap-1" aria-hidden="true">
                        <span v-for="(s, i) in shots" :key="i" class="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
                            <span class="block h-full origin-left bg-white" :style="{ transform: `scaleX(${i < idx ? 1 : i > idx ? 0 : elapsed / timing.total})` }" />
                        </span>
                    </div>
                    <DialogClose :class="darkBtn">{{ ended ? '關閉' : '跳過' }}</DialogClose>
                </div>

                <!-- 橫放的手機很矮：字幕改放畫面右邊 -->
                <div class="flex min-h-0 flex-1 flex-col gap-3 [@media(max-height:500px)]:flex-row">
                    <!-- 畫面 -->
                    <div class="relative min-h-0 flex-1">
                        <Transition name="sm-film">
                            <SmFilmLineup v-if="shot.lineup" :key="`l${run}`" :view="view" :fired="fired" />
                            <SmFilmSecret v-else-if="shot.secret" :key="`s${run}`" :script="view.script" :role-id="shot.role" :fired="fired" />
                            <SmFilmScene v-else :key="run" :shot="shot" :script="view.script" :fired="fired" />
                        </Transition>
                    </div>

                    <!-- 字幕 -->
                    <div class="mx-auto flex min-h-44 w-full max-w-3xl shrink-0 flex-col [@media(max-height:500px)]:min-h-0 [@media(max-height:500px)]:w-2/5 [@media(max-height:500px)]:justify-center gap-1.5 px-2">
                        <p v-if="!shot.lineup" class="m-0 flex flex-wrap items-baseline gap-x-3">
                            <SmFilmClock v-if="shot.t" :from="shots[idx - 1]?.t" :to="shot.t" :elapsed="elapsed" :stopped="fired && shot.fx === 'drain'" />
                            <span class="font-display text-xl"><SmText :text="personName" /></span>
                            <span v-if="shot.secret" class="text-base text-white/75">{{ findRole(view, shot.role)?.title }}</span>
                        </p>
                        <div aria-live="polite">
                            <p v-for="line in shot.lines.slice(0, cue)" :key="`${run}${line}`" class="sm-film-line sm-story m-0 text-lg text-white sm:text-xl">
                                <SmText :text="line" :nick="false" />
                            </p>
                        </div>
                    </div>
                </div>

                <!-- 操作 -->
                <div class="flex shrink-0 flex-wrap items-center justify-center gap-2">
                    <template v-if="ended">
                        <button type="button" :class="darkBtn" @click="replay">再看一次</button>
                        <button type="button" :class="primaryBtn" @click="emit('next')">看大家的秘密</button>
                    </template>
                    <template v-else>
                        <button type="button" :class="darkBtn" :disabled="idx === 0" @click="go(idx - 1)">上一段</button>
                        <button v-if="!still" ref="playBtn" type="button" :class="[darkBtn, 'min-w-24']" @click="playing ? pause() : play()">{{ playing ? '暫停' : '播放' }}</button>
                        <button type="button" :class="darkBtn" :disabled="isLast" @click="go(idx + 1)">下一段</button>
                    </template>
                </div>
            </DialogContent>
        </DialogPortal>
    </DialogRoot>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { DialogRoot, DialogPortal, DialogContent, DialogTitle, DialogClose } from 'reka-ui'
import SmText from '../common/SmText.vue'
import SmFilmScene from './SmFilmScene.vue'
import SmFilmLineup from './SmFilmLineup.vue'
import SmFilmSecret from './SmFilmSecret.vue'
import SmFilmClock from './SmFilmClock.vue'
import { btnBase, primaryBtn } from '../../data/ui.js'
import { findRole, roleName } from '../../data/view.js'
import { useFilmPlayer } from '../../composables/useFilmPlayer.js'
import { useSmSound } from '../../composables/useSmSound.js'

const props = defineProps({ view: { type: Object, required: true } })
const emit = defineEmits(['close', 'next'])
const darkBtn = `${btnBase} bg-white/12 text-white enabled:hover:bg-white/22`

const shots = props.view.reveal.truth.film
const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const { idx, elapsed, playing, run, shot, timing, cue, isLast, ended, play, pause, go, replay } = useFilmPlayer(shots, { still })
const playBtn = ref(null)

const fired = computed(() => cue.value >= shot.value.lines.length) // 最後一句出現＝特效的時間點
const personName = computed(() => (shot.value.role === 'victim' ? props.view.script.victim.name : roleName(props.view, shot.value.role)))

// 聲音：鏡頭開始與第一句各一聲滴答，特效各有自己的聲音；短片期間播劇本的環境音
const sound = useSmSound()
const FX_SOUND = { hit: 'impact', blackout: 'switch', drain: 'heartbeat' }
watch(run, () => { if (!still && !shot.value.lineup) sound.play('tick') })
watch([run, cue], ([r, c], [prevRun]) => {
    if (still || r !== prevRun || !c) return
    if (fired.value) sound.play(shot.value.lineup ? 'sting' : shot.value.secret ? 'ballot' : FX_SOUND[shot.value.fx])
    else if (c === 1 && !shot.value.lineup) sound.play('tick', { tock: true })
})
onMounted(() => sound.setAmbient(props.view.script.ambient ?? null))
onUnmounted(() => sound.setAmbient(null))
</script>

<style scoped>
.sm-film-line { animation: sm-fade-up 700ms ease-out; }
/* 暫停時，畫面裡進行到一半的動畫一起停住 */
.sm-film-paused :deep(*) { animation-play-state: paused !important; }
.sm-film-enter-active, .sm-film-leave-active { transition: opacity 500ms ease; }
.sm-film-enter-from, .sm-film-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
    .sm-film-line { animation: none; }
    .sm-film-enter-active, .sm-film-leave-active { transition: none; }
}
</style>
