<template>
    <!-- 換幕過場：黑幕＋大字幕名，幾秒後自己淡出；點一下也能關。幕中間換到討論、階段投票時也播一次（短一點）。
         只在「遊戲中真的換過去」時出現，重新整理、斷線重連不會重播。
         圖層要高過手機的底部面板（z-50）和釘選選單（z-60）；面板開著時 body 不收點擊，所以這裡自己打開，
         pointerdown 不往外傳，點掉過場才不會連面板一起關掉 -->
    <Teleport to="body">
        <Transition name="sm-curtain">
            <div v-if="card" class="sm-on-dark pointer-events-auto fixed inset-0 z-[70] grid cursor-pointer place-items-center overflow-hidden bg-black px-6 text-white"
                role="status" aria-live="assertive" @pointerdown.stop @click="close">
                <img v-if="cover" :src="cover" alt="" :class="['sm-curtain-cover pointer-events-none absolute inset-0 size-full object-cover', card.image ? 'opacity-45' : 'opacity-15', card.image && !card.centered && 'max-sm:object-[35%_50%]']" />
                <div class="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,black_85%)]" />
                <div class="relative z-10 flex flex-col items-center text-center">
                    <p class="sm-curtain-in m-0 text-sm tracking-[0.5em] text-white/55" style="animation-delay: 150ms">{{ card.eyebrow }}</p>
                    <h2 class="sm-curtain-in m-0 mt-4 font-display text-5xl font-normal tracking-[0.25em] max-sm:text-4xl" style="animation-delay: 300ms">
                        {{ card.title }}
                    </h2>
                    <span class="sm-curtain-line mt-6 block h-px w-48 bg-[#D9584E]" />
                    <p v-if="card.subtitle" class="sm-curtain-in m-0 mt-6 font-display text-2xl tracking-[0.15em] text-white/85 max-sm:text-xl" style="animation-delay: 700ms">
                        {{ card.subtitle }}
                    </p>
                </div>
            </div>
        </Transition>
    </Teleport>
</template>

<script setup>
import { ref, computed, watch, onUnmounted } from 'vue'
import { assetUrl } from '../../data/constants.js'
import { actShortTitle, isPollStep, isLastDiscuss, discussLabel } from '../../data/view.js'

const props = defineProps({
    view: { type: Object, default: null },
})

const HOLD_MS = 2800
const STEP_HOLD_MS = 2000 // 幕中間的過場：已經在倒數了（階段投票只有 60 秒），不要佔太久
const card = ref(null)
// 有本幕主視覺就用它，沒有（最終指認、真相，或劇本沒給圖）用封面墊底
const cover = computed(() => assetUrl(props.view?.script?.id, card.value?.image || props.view?.script?.cover))

// 幕中間要提醒的步驟：討論（名稱見 discussLabel）、階段投票。序幕很短，不另外播
function stepText(v) {
    if (v.phase !== 'act' || v.actIndex === 0) return null
    if (isPollStep(v)) return { title: '階段投票', subtitle: '你現在最懷疑誰？' }
    if (isLastDiscuss(v)) return { title: discussLabel(v), subtitle: '討論完，就要指認兇手' }
    if (v.step === 'discuss') return { title: discussLabel(v), subtitle: v.script?.acts?.[v.actIndex]?.poll ? '投票前，說出你最懷疑誰' : '' }
    return null
}

// 目前所在的「段落」：自我介紹、第 N 幕、第 N 幕的討論或投票、最終指認、真相
const segment = computed(() => {
    const v = props.view
    if (!v) return null
    return v.phase === 'act' ? `${v.gameNo}|act|${v.actIndex}${stepText(v) ? `|${v.step}` : ''}` : `${v.gameNo}|${v.phase}`
})

// 手機直式只看得到圖的一小條：各幕主視覺的主體偏左，自我介紹的主體在正中間（centered）
function cardFor(v) {
    const title = v.script?.title ?? ''
    // 序幕旁白在讀手冊前看過了，這裡開始的是自我介紹
    if (v.phase === 'act' && v.actIndex === 0) return { eyebrow: title, title: '自我介紹', subtitle: '', image: v.actImage ?? '', centered: true }
    const step = stepText(v)
    if (step) return { eyebrow: actShortTitle(v, v.actIndex), ...step, image: v.actImage ?? '', hold: STEP_HOLD_MS }
    if (v.phase === 'act') {
        const [head, sub] = (v.script?.acts?.[v.actIndex]?.title ?? '').split('：')
        return { eyebrow: title, title: head, subtitle: sub ?? '', image: v.actImage ?? '' }
    }
    if (v.phase === 'vote') return { eyebrow: title, title: '最終指認', subtitle: '誰是兇手' }
    if (v.phase === 'reveal') return { eyebrow: title, title: '真相', subtitle: '' }
    return null
}

let timer = null
function close() {
    clearTimeout(timer)
    card.value = null
}
// 第一次拿到視圖（剛進房、重新整理）只記下目前段落，不播
watch(segment, (now, before) => {
    if (!now || !before || now === before) return
    const next = cardFor(props.view)
    if (!next) { close(); return }
    card.value = next
    clearTimeout(timer)
    timer = setTimeout(close, next.hold ?? HOLD_MS)
})
onUnmounted(() => clearTimeout(timer))
</script>

<style scoped>
.sm-curtain-in { animation: sm-curtain-in 900ms ease-out both; }
.sm-curtain-line { animation: sm-curtain-line 900ms cubic-bezier(0.2, 0.8, 0.2, 1) 500ms both; transform-origin: center; }
.sm-curtain-cover { animation: sm-curtain-drift 4s ease-out both; }

@keyframes sm-curtain-in {
    from { opacity: 0; transform: translateY(10px); filter: blur(6px); letter-spacing: 0.5em; }
    to { opacity: 1; transform: none; filter: none; }
}
@keyframes sm-curtain-line {
    from { transform: scaleX(0); opacity: 0; }
    to { transform: scaleX(1); opacity: 1; }
}
@keyframes sm-curtain-drift {
    from { transform: scale(1.12); }
    to { transform: scale(1.02); }
}

.sm-curtain-enter-active { transition: opacity 400ms ease; }
.sm-curtain-leave-active { transition: opacity 700ms ease; }
.sm-curtain-enter-from, .sm-curtain-leave-to { opacity: 0; }

@media (prefers-reduced-motion: reduce) {
    .sm-curtain-in, .sm-curtain-line, .sm-curtain-cover { animation: none; }
}
</style>
