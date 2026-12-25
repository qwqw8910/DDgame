<template>
    <!-- 短片的一個鏡頭：平面圖（人物頭像走到定位）或整張插畫，加上主角的大立繪 -->
    <!-- fired：演到最後一句字幕，特效（重擊、關燈、失去顏色）在這時發生 -->
    <div :class="['sm-film-scene', { 'is-hit': fired && shot.fx === 'hit' }]" aria-hidden="true">
        <div class="sm-film-frame">
            <div :class="['sm-film-camera', { 'is-art': shot.image, 'is-drained': shot.image && fired && shot.fx === 'drain' }]" :style="cameraStyle">
                <img :src="assetUrl(script.id, shot.image || map?.image)" alt="" class="block size-full object-cover" />
                <template v-if="loc">
                    <span v-if="victimPos" :class="['sm-film-marker transition-[filter] duration-700', { grayscale: fired }]" :style="markerStyle(victimPos)">
                        <SmPortrait victim :size="2.4" />
                    </span>
                    <span v-if="shot.role !== 'victim'" class="sm-film-marker sm-film-walk" :style="markerStyle(actorPos, shot.from)">
                        <SmPortrait :role-id="shot.role" :size="2.4" />
                    </span>
                </template>
            </div>
            <div :class="['sm-film-shade', { 'is-left': actorLeft }]" />
        </div>
        <div :class="['sm-film-actor', { 'is-left': actorLeft, 'is-drained': fired && shot.fx === 'drain' }]">
            <img v-if="portrait" :src="portrait" alt="" />
        </div>
        <div :class="['sm-film-black', { 'is-on': fired && shot.fx === 'blackout' }]" />
        <div v-if="fired && shot.fx === 'hit'" class="sm-film-flash" />
    </div>
</template>

<script setup>
import { computed } from 'vue'
import SmPortrait from '../common/SmPortrait.vue'
import { assetUrl } from '../../data/constants.js'

const props = defineProps({
    shot: { type: Object, required: true },
    script: { type: Object, required: true },
    fired: { type: Boolean, default: false },
})

const BESIDE = 8 // 主角停在死者旁邊，隔多遠（平面圖百分比）
const locOf = id => props.script.locations?.find(l => l.id === id) ?? null
const loc = computed(() => (props.shot.image ? null : locOf(props.shot.loc)))
const map = computed(() => props.script.maps?.find(m => m.id === loc.value?.map) ?? null)
const person = computed(() => (props.shot.role === 'victim' ? props.script.victim : props.script.roles.find(r => r.id === props.shot.role)))
const portrait = computed(() => assetUrl(props.script.id, person.value?.portrait))

const victimPos = computed(() => {
    const l = locOf(props.shot.role === 'victim' ? props.shot.loc : props.shot.victimAt)
    return l && [l.x, l.y]
})
const actorPos = computed(() => {
    const { x, y } = loc.value
    if (!props.shot.victimAt) return [x, y]
    return [x + ((props.shot.from?.[0] ?? 100) >= x ? BESIDE : -BESIDE), y]
})
// 地點在平面圖右半邊時，立繪改放左邊，不蓋住正在發生的事
const actorLeft = computed(() => (loc.value?.x ?? 0) > 55)

const cameraStyle = computed(() => ({ transformOrigin: loc.value ? `${loc.value.x}% ${loc.value.y}%` : '50% 50%' }))
const markerStyle = ([x, y], from) => ({ left: `${x}%`, top: `${y}%`, '--x0': `${from?.[0] ?? x}%`, '--y0': `${from?.[1] ?? y}%` })
</script>

<style scoped>
/* 尺寸都照鏡頭區的大小算（cqw／cqh）：直式時平面圖在上、立繪在下；橫式時立繪疊在旁邊 */
.sm-film-scene { position: absolute; inset: 0; container-type: size; }
.sm-film-frame {
    position: relative;
    width: min(100cqw, 100cqh * 16 / 9);
    aspect-ratio: 16 / 9;
    margin: 0 auto;
    overflow: hidden;
    border-radius: 0.6rem;
}
.sm-film-camera { position: absolute; inset: 0; transform: scale(1.3); animation: sm-film-push 9s ease-out; }
/* 整張插畫：主體常在畫面邊緣，推近少一點才不會切掉；失去顏色時整張一起褪 */
.sm-film-camera.is-art { transform: scale(1.1); transition: filter 3500ms ease-out; }
.sm-film-camera.is-drained { filter: grayscale(1) brightness(0.6); }
.sm-film-marker { position: absolute; transform: translate(-50%, -50%); scale: 0.7; }
.sm-film-walk { animation: sm-film-walk 1300ms cubic-bezier(0.4, 0, 0.2, 1) 300ms backwards; }

/* 大立繪：四邊淡出，融進畫面 */
.sm-film-actor {
    --slide: 2.5rem;
    position: absolute;
    bottom: 0;
    left: 50%;
    height: calc(100cqh - 100cqw * 9 / 16 + 1.5rem);
    aspect-ratio: 3 / 4;
    overflow: hidden;
    transform: translateX(-50%);
    mask-image: linear-gradient(to right, transparent, black 22% 78%, transparent), linear-gradient(to bottom, transparent, black 14% 80%, transparent);
    mask-composite: intersect;
    transition: filter 3500ms ease-out;
}
.sm-film-actor img { display: block; width: 100%; height: 100%; object-fit: cover; animation: sm-film-enter 1000ms ease-out, sm-film-zoom 14s linear forwards; }
.sm-film-actor.is-drained { filter: grayscale(1) brightness(0.45); }
/* 橫式：立繪那一側的平面圖壓暗，人物才跳得出來 */
.sm-film-shade { display: none; position: absolute; inset: 0; background: linear-gradient(to left, rgb(0 0 0 / 0.92) 22%, transparent 48%); }
.sm-film-shade.is-left { background: linear-gradient(to right, rgb(0 0 0 / 0.92) 22%, transparent 48%); }
@container (min-aspect-ratio: 6 / 5) {
    .sm-film-shade { display: block; }
    .sm-film-marker { scale: 1; }
    .sm-film-actor {
        right: calc((100cqw - min(100cqw, 100cqh * 16 / 9)) / 2);
        left: auto;
        top: calc(min(100cqw, 100cqh * 16 / 9) * 9 / 16 * 0.06); /* 跟著平面圖的高度走，不是整個鏡頭區 */
        bottom: auto;
        height: calc(min(100cqw, 100cqh * 16 / 9) * 9 / 16 * 0.94);
        transform: none;
    }
    .sm-film-actor.is-left { right: auto; left: calc((100cqw - min(100cqw, 100cqh * 16 / 9)) / 2); --slide: -2.5rem; }
}

.sm-film-black, .sm-film-flash { position: absolute; inset: 0; pointer-events: none; }
.sm-film-black { background: #000; opacity: 0; transition: opacity 900ms ease-in 1200ms; }
.sm-film-black.is-on { opacity: 1; }
.sm-film-flash { background: #fff; opacity: 0; animation: sm-film-flash 420ms ease-out; }
.is-hit .sm-film-frame, .is-hit .sm-film-actor { animation: sm-film-shake 480ms linear; }

@keyframes sm-film-push { from { transform: scale(1); } }
@keyframes sm-film-walk { from { left: var(--x0); top: var(--y0); } }
@keyframes sm-film-enter { from { opacity: 0; translate: var(--slide) 0; } }
@keyframes sm-film-zoom { to { scale: 1.08; } }
@keyframes sm-film-flash { from { opacity: 0.75; } }
/* 用 translate 屬性，不蓋掉立繪置中的 transform */
@keyframes sm-film-shake {
    15% { translate: -10px 5px; }
    35% { translate: 9px -6px; }
    55% { translate: -6px -3px; }
    75% { translate: 4px 3px; }
}
@media (prefers-reduced-motion: reduce) {
    .sm-film-scene, .sm-film-scene * { animation: none !important; transition: none !important; }
    .sm-film-black.is-on { opacity: 0.65; } /* 靜態版只停在最後一格，全黑就什麼都看不到 */
}
</style>
